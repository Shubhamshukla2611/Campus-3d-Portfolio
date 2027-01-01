import { CircleGeometry, CylinderGeometry, Group, MathUtils, MeshStandardMaterial, PlaneGeometry } from 'three'
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js'
import { Kit, place } from '../kit'
import { signTexture } from '../materials'
import { addTrees } from '../plants'
import { addPlants } from '../scatter'
import { addBarricade } from './barricade'
import { arc, edge } from './kerbs'
import { addSign } from './sign'
import { weather } from '../surface'
import { NEUTRAL, SOFT, WARM } from '../lamps'

// Where along the walk, in screens, the gates swing open.
const OPENS = [0.35, 1.35]
const HINGE = { inner: 2.36, outer: 7.42 }
const LEAF = 2.5

async function spaceFrame(kit, m, rest) {
  const cell = 2.3
  const nx = 16
  const nz = 7
  const x0 = (-nx * cell) / 2
  const z0 = -3
  const sag = (x) => -0.002 * x * x
  const low = (i, j) => [x0 + i * cell, 10.1 + sag(x0 + i * cell), z0 + j * cell]
  const top = (i, j) => [x0 + (i + 0.5) * cell, 11.7 + sag(x0 + (i + 0.5) * cell), z0 + (j + 0.5) * cell]
  const bar = (a, b, r = 0.035) => kit.strut(m.frame, a, b, r, 4)
  for (let i = 0; i <= nx; i++) {
    await rest()
    for (let j = 0; j <= nz; j++) {
      if (i < nx) bar(low(i, j), low(i + 1, j), 0.045)
      if (j < nz) bar(low(i, j), low(i, j + 1), 0.045)
      if (i < nx && j < nz) {
        for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) bar(low(i + a, j + b), top(i, j))
        if (i < nx - 1) bar(top(i, j), top(i + 1, j), 0.045)
        if (j < nz - 1) bar(top(i, j), top(i, j + 1), 0.045)
      }
    }
  }
}

// Black steel grille from x0 to x1, standing in the plane z.
function grille(kit, m, x0, x1, height, z = 0, y = 0.24) {
  const width = x1 - x0
  const middle = (x0 + x1) / 2
  for (const x of [x0 + 0.04, x1 - 0.04]) kit.box(m.gate, 0.08, height, 0.07, x, y, z)
  for (const h of [0, 0.62, 1.5, 1.86, height - 0.08]) kit.box(m.gate, width, 0.07, 0.06, middle, y + h, z)
  kit.box(m.gate, width - 0.1, 0.58, 0.025, middle, y + 0.05, z)
  const bars = Math.round(width / 0.145)
  for (let i = 1; i < bars; i++) {
    const x = x0 + (width * i) / bars
    kit.box(m.gate, 0.022, height - 0.62, 0.022, x, y + 0.62, z)
    kit.box(m.gate, 0.034, 0.12, 0.034, x, y + height, z, Math.PI / 4)
  }
  // Row of squares between the middle rails
  const squares = Math.max(2, Math.round(width / 0.36))
  for (let i = 0; i < squares; i++) kit.box(m.gate, 0.2, 0.2, 0.03, x0 + ((i + 0.5) * width) / squares, y + 1.615, z)
}

async function tower(kit, m, s, rest) {
  // Just in front of the guard room it stands against, whose bricks would show through otherwise
  kit.box(m.concrete, 1.9, 8.2, 2.08, s * 14.6, 0, 0)
  // Capital that widens upwards in steps
  ;[[2.2, 0.3], [2.7, 0.35], [3.2, 0.4], [3.6, 0.75]].reduce((y, [w, h]) => {
    kit.box(m.concrete, w, h, w + 0.1, s * 14.6, y, 0)
    return y + h
  }, 8.2)
}

async function cabin(kit, m, s, rest) {
  // Guard room, a gap with its own small gate, then a brick pier beside the lane
  kit.box(m.brick, 3.3, 2.9, 5, s * 12.75, 0, -1.5)
  kit.box(m.brick, 1.25, 2.9, 4.4, s * 9.35, 0, -1.2)
  kit.box(m.pinkPaving, 1.2, 0.12, 5, s * 10.5, 0.02, -1.5)
  grille(kit, m, s * 10.5 - 0.58, s * 10.5 + 0.58, 2.5, 0.5, 0.16)
  kit.box(m.gate, 1.25, 0.09, 0.09, s * 10.5, 2.74, 0.5)

  // Window with a white frame, sill and guard bars
  const x = s * 12.85
  kit.box(m.white, 2.3, 1.5, 0.1, x, 1.05, 1.02).box(m.staffed, 2.06, 1.28, 0.1, x, 1.16, 1.05)
  for (const dx of [-0.35, 0.35]) kit.box(m.white, 0.06, 1.28, 0.12, x + dx, 1.16, 1.06)
  kit.box(m.white, 2.5, 0.09, 0.42, x, 0.98, 1.16)
  // Light from the guard's room falls out of the window
  kit.light([x, 1.95, 1.2], { color: NEUTRAL, power: 2.6, reach: 7, towards: [0, -0.4, 1], cut: 0.05, soft: 0.6 })
  // Layered roof
  ;[[6.4, 6.2, 2.9, 0.2], [7, 6.8, 3.1, 0.2], [7.5, 7.3, 3.3, 0.2], [7.9, 7.7, 3.5, 0.24]].forEach(([w, d, y, h]) => kit.box(m.concrete, w, h, d, s * 11.2, y, -1.5))
  // Column to the name beam, on a block on the roof
  kit.box(m.concrete, 0.5, 0.42, 0.5, s * 7.95, 3.74, 0)
  for (const dx of [-0.11, 0.11]) kit.cylinder(m.pole, 0.08, 2.4, s * 7.95 + dx, 4.1, 0, { sides: 10 })

  await rest()
  addSign(kit, s < 0 ? 'SECURITY' : 'VISITORS', 0.95, 0.34, place(s * 9.35, 2.4, 1.02), { background: '#e9dfc2', color: '#5b1a1a' })
  for (const [dx, y] of [[-0.2, 1.75], [0.22, 1.8], [0.02, 1.35]]) kit.box(m.paint, 0.26, 0.34, 0.01, s * 9.35 + dx, y, 1.01)
  await rest()
  if (s < 0) addSign(kit, 'ENQUIRY', 1.5, 0.3, place(x, 2.72, 1.03), { background: '#8f2023', color: '#f6efe2' })
}

function chair(kit, m, x, z, turn) {
  const c = new Kit()
  c.box(m.orange, 0.46, 0.05, 0.44, 0, 0.42, 0).box(m.orange, 0.46, 0.44, 0.05, 0, 0.5, -0.22)
  for (const dx of [-0.2, 0.2]) for (const dz of [-0.19, 0.19]) c.box(m.orange, 0.045, 0.42, 0.045, dx, 0, dz)
  for (const dx of [-0.23, 0.23]) c.box(m.orange, 0.05, 0.04, 0.42, dx, 0.66, 0).box(m.orange, 0.045, 0.22, 0.045, dx, 0.44, 0.18)
  kit.absorb(c, place(x, 0.12, z, turn))
}

async function island(kit, m, plants, rest) {
  const nose = 2.6
  kit.box(m.concrete, 3.8, 0.16, 9.1, 0, 0, nose - 4.55)
  kit.add(m.concrete, new CircleGeometry(1.95, 40), place(0, 0.16, nose, 0, 1, -Math.PI / 2))
  const outline = [[-2, nose - 9.1], [-2, nose], ...arc(0, nose, 2, Math.PI, 0, 11).slice(1), [2, nose - 9.1]]
  edge(kit, m, outline, -0.4)
  kit.kerb(m, 2, nose - 9.1, -2, nose - 9.1)

  // Brick piers with stepped stone caps carry the middle columns
  for (const s of [-1, 1]) {
    const x = s * 1.5
    kit.box(m.brick, 1.05, 3.75, 1.05, x, 0, 0)
    ;[[1.2, 0.16], [1.02, 0.34], [0.78, 0.34]].reduce((y, [w, h]) => {
      kit.box(m.capstone, w, h, w, x, y, 0)
      return y + h
    }, 3.75)
    for (const dx of [-0.11, 0.11]) kit.cylinder(m.pole, 0.085, 1.95, x + dx, 4.55, 0, { sides: 10 })
    await rest()
    addSign(kit, s < 0 ? 'IN' : 'OUT', 0.68, 0.36, place(x + s * 0.02, 2.42, 0.56), { background: '#1c5fc0', color: '#ffffff', size: 0.86 })
    kit.box(m.paint, 0.26, 0.5, 0.01, x, 1.5, 0.53)
  }

  await rest()
  // Black stone between them with the university's name in gold
  kit.box(m.black, 2, 2.35, 0.2, 0, 0.1, 0.1).box(m.capstone, 2, 0.1, 0.34, 0, 2.45, 0.1)
  const name = signTexture(768, 300, '#131415', (ctx, w) => {
    ctx.fillStyle = '#d8ae4e'
    ctx.font = '700 56px "Anek Latin Variable", sans-serif'
    ctx.fillText('GURU GOBIND SINGH', w / 2, 62)
    ctx.fillText('INDRAPRASTHA UNIVERSITY', w / 2, 142)
    ctx.font = '600 44px "Anek Latin Variable", sans-serif'
    ctx.fillText('DWARKA, NEW DELHI', w / 2, 226)
  })
  kit.add(weather(new MeshStandardMaterial({ map: name, roughness: 0.35 }), 'paint'), new PlaneGeometry(1.8, 0.7), place(0, 1.18, 0.21))
  kit.add(m.gold, new CylinderGeometry(0.4, 0.4, 0.03, 40), place(0, 1.98, 0.21, 0, 1, Math.PI / 2))
  kit.add(m.emblem, new CircleGeometry(0.36, 40), place(0, 1.98, 0.235))

  await rest()
  // Clipped hedge around taller domes, pots in front
  const hedge = []
  for (const x of [-0.75, 0.75]) for (const z of [1.55, 2.95]) hedge.push(place(x, 0.12, z, Math.PI / 2, [1, 1.05, 1.02]))
  for (const x of [-1.28, 1.28]) hedge.push(place(x, 0.12, 2.25, 0, [0.8, 1.05, 1]))
  addPlants(kit, m.leafDense, plants.lowHedge, hedge)
  addPlants(kit, m.leafDense, plants.clipped, [[-0.72, 2.2, 0.66], [0.74, 2.2, 0.62], [0, 2.35, 0.78]].map(([x, z, r], i) => place(x, 0.35, z, i * 2, [r, r * 0.95, r])))

  // Raised barrier arm on its yellow post
  kit.box(m.barricade, 0.4, 1.15, 0.4, -2.1, 0, 1.7).box(m.dark, 0.3, 0.12, 0.3, -2.1, 1.15, 1.7)
  for (let i = 0; i < 11; i++) kit.box(i % 2 ? m.kerbLight : m.redPaint, 0.09, 0.56, 0.05, -2.1, 1.1 + i * 0.56, 1.92)
}

// Tall green lamp with two mushroom heads, as on the road outside
function streetLamp(kit, m, x, z, s) {
  kit.cylinder(m.green, 0.13, 0.9, x, 0, z, { sides: 12 }).cylinder(m.green, 0.075, 7.2, x, 0, z, { sides: 10 })
  for (const [y, reach] of [[7.1, 1.3], [4.7, 0.6]]) {
    kit.strut(m.green, [x, y - 0.1, z], [x + s * reach, y + 0.12, z], 0.045, 8)
    kit.cylinder(m.green, 0.42, 0.24, x + s * reach, y + 0.08, z, { top: 0.12, sides: 18 })
    kit.cylinder(m.lampShade, 0.2, 0.14, x + s * reach, y - 0.05, z, { top: 0.32, sides: 18 })
    kit.light([x + s * reach, y - 0.02, z], { color: WARM, power: y > 6 ? 150 : 60, reach: y > 6 ? 22 : 15, halo: 1.6 })
  }
}

function floodlight(kit, m, x, z) {
  kit.cylinder(m.silver, 0.16, 11.4, x, 0, z, { top: 0.09, sides: 12 })
  kit.box(m.silver, 2.6, 0.08, 0.08, x, 11.3, z).box(m.silver, 0.08, 0.08, 1.8, x, 11.3, z)
  for (const [dx, dz] of [[-1.2, 0.2], [-0.4, 0.5], [0.4, 0.5], [1.2, 0.2], [-0.8, -0.6], [0.8, -0.6]]) {
    kit.box(m.dark, 0.5, 0.42, 0.18, x + dx, 11.36, z + dz).box(m.flood, 0.42, 0.34, 0.02, x + dx, 11.4, z + dz + 0.1)
  }
  // Six heads close together, aimed at the forecourt
  kit.light([x, 11.5, z + 0.3], { color: SOFT, power: 330, reach: 34, towards: [-0.5, -0.75, 0.45], cut: 0.15, soft: 0.6, halo: 2.2, dusk: 0.12 })
}

// One half of a lane's gate. It hangs from the hinge at its origin and reaches along +x or -x.
function leaf(m, direction, banner) {
  const kit = new Kit()
  grille(kit, m, direction > 0 ? 0 : -LEAF, direction > 0 ? LEAF : 0, 2.95)
  kit.box(m.silver, 0.05, 0.34, 0.12, direction * (LEAF - 0.14), 1.5, 0.02)
  for (const y of [0.5, 2.7]) kit.cylinder(m.gate, 0.06, 0.24, 0, y, 0, { sides: 10 })
  if (banner) {
    const cloth = signTexture(768, 460, '#1f9f98', (ctx, w, h) => {
      ctx.strokeStyle = '#d9f1ec'
      ctx.lineWidth = 10
      ctx.strokeRect(22, 22, w - 44, h - 44)
      ctx.fillStyle = '#fff'
      ctx.font = '800 104px "Anek Latin Variable", sans-serif'
      ctx.fillText('WELCOME', w / 2, 190)
      ctx.font = '600 50px "Anek Latin Variable", sans-serif'
      ctx.fillText('Please show your ID card', w / 2, 310)
    })
    kit.box(m.net, 2.02, 1.22, 0.01, (direction * LEAF) / 2, 1.42, 0.05)
    kit.add(weather(new MeshStandardMaterial({ map: cloth, roughness: 0.85 }), 'cloth'), new PlaneGeometry(2, 1.2), place((direction * LEAF) / 2, 2.03, 0.062))
  }
  return kit.finish()
}

// Letters on the wall to the right of the gate, with a second line on a frame above it; they are lit from inside at night.
async function jubilee(kit, m, font, rest) {
  // Well clear of the gate tower, and still within the opening view
  const left = 19.8
  const size = 0.97
  const line = async (text, x0, x1, y) => {
    // Set letter by letter with air between them, and thin: seen at an angle, thick or tight letters run together.
    const { glyphs, resolution } = font.data
    const air = 0.2
    let width = -air
    const letters = [...text].map((letter) => {
      const at = width + air
      width = at + (letter === ' ' ? 0.42 : glyphs[letter].ha / resolution)
      return [letter, at]
    })
    const wide = (size * (x1 - x0)) / width
    for (const [letter, at] of letters) {
      if (letter === ' ') continue
      await rest()
      kit.add(m.lettering, new TextGeometry(letter, { font, size: 1, depth: 0.03, curveSegments: 4 }), place(left + size * x0 + at * wide, y, 0.24, 0, [wide, 0.56 * size, 1]))
    }
  }
  await line('GURU GOBIND SINGH INDRAPRASTHA UNIVERSITY', 0, 8.9, 1.46)
  await line('CELEBRATING', 1.85, 4.4, 2.78)
  await line('YEARS', 6.02, 7.21, 2.78)
  kit.add(m.jubilee, new PlaneGeometry(1.32 * size, 1.65 * size), place(left + size * 5.19, 3.12, 0.36))
  for (const y of [2.86, 3.12]) kit.box(m.gate, size * 5.1, 0.05, 0.05, left + size * 4.5, y, 0.22)
  for (const x of [2.1, 3.6, 5.19, 6.9]) kit.box(m.gate, 0.06, 1, 0.06, left + size * x, 2.3, 0.17)
  for (const x of [1.6, 4.7, 7.8]) kit.light([left + size * x, 2.35, 0.95], { color: NEUTRAL, power: 1.5, reach: 6, towards: [0, -0.15, -1], cut: -0.2, soft: 0.7 })
}

export async function buildGate({ m, plants, font, rest }) {
  const kit = new Kit()
  await spaceFrame(kit, m, rest)
  for (const s of [-1, 1]) {
    await rest()
    await tower(kit, m, s, rest)
    await rest()
    await cabin(kit, m, s, rest)
  }

  await rest()
  // Name beam
  const x1 = 13.7
  for (const y of [6.5, 7.75]) for (const z of [-0.3, 0.3]) kit.box(m.beam, x1 * 2, 0.13, 0.13, 0, y - 0.065, z)
  for (let i = 0; i < 22; i++) {
    await rest()
    const a = -x1 + (i * 2 * x1) / 22
    const b = a + (2 * x1) / 22
    for (const z of [-0.3, 0.3]) kit.strut(m.beam, [a, i % 2 ? 6.5 : 7.75, z], [b, i % 2 ? 7.75 : 6.5, z], 0.04, 5)
    kit.box(m.beam, 0.07, 1.25, 0.07, a, 6.5, 0.3).box(m.beam, 0.07, 1.25, 0.07, a, 6.5, -0.3)
  }

  await rest()
  const text = new TextGeometry('GGS INDRAPRASTHA UNIVERSITY', { font, size: 1, depth: 0.22, curveSegments: 5 })
  text.computeBoundingBox()
  const width = text.boundingBox.max.x
  const scale = 24.5 / width
  kit.add(m.lettering, text, place(-12.25, 6.62, 0.5, 0, [scale, 1.02, 1]))

  // University emblem above the beam
  for (const x of [-0.6, 0.6]) kit.cylinder(m.pole, 0.045, 0.5, x, 7.75, 0, { sides: 8 })
  kit.add(m.gateEmblem, new CircleGeometry(1.15, 64), place(0, 8.92, 0.4))
  kit.add(m.redPaint, new CylinderGeometry(1.16, 1.16, 0.14, 64), place(0, 8.92, 0.32, 0, 1, Math.PI / 2))

  await rest()
  await jubilee(kit, m, font, rest)
  await rest()
  await island(kit, m, plants, rest)
  await rest()
  addBarricade(kit, m, 5.6, -5.6, 0.12)

  await rest()
  // Road outside, with pavements that curve away from the gate
  kit.box(m.asphalt, 80, 0.1, 61.6, 0, -0.082, 25)
  for (const s of [-1, 1]) {
    await rest()
    const flip = (points) => points.map(([x, z]) => [s * x, z])
    // The wall and the pavement go on beyond what the widest window shows.
    kit.box(m.brick, 84.5, 2.2, 0.4, s * 57.75, 0, 0).box(m.white, 84.5, 0.16, 0.6, s * 57.75, 2.2, 0)
    kit.box(m.pinkPaving, 89.4, 0.12, 6, s * 55.3, 0, 3)
    kit.box(m.pinkPaving, 3, 0.12, 3, s * 9.1, 0, 1.5)
    kit.add(m.pinkPaving, new CircleGeometry(3, 32), place(s * 10.6, 0.12, 3, 0, 1, -Math.PI / 2))
    edge(kit, m, flip([[7.6, 3], ...arc(10.6, 3, 3, Math.PI, Math.PI / 2, 8).slice(1), [100, 6]]), s * 0.5)
    // Hinge post, with a fixed panel between it and the brick pier
    kit.box(m.gate, 0.14, 3.4, 0.14, s * (HINGE.outer + 0.08), 0, -0.2)
    grille(kit, m, s > 0 ? 7.56 : -8.74, s > 0 ? 8.74 : -7.56, 2.95, -0.2, 0.2)
    kit.box(m.gate, 0.12, 3.3, 0.14, s * 2.18, 0, -0.2)
  }

  await rest()
  chair(kit, m, -11.2, 1.9, 0.5)
  chair(kit, m, -9.5, 2, -0.3)
  chair(kit, m, 11, 1.9, -0.4)
  streetLamp(kit, m, 13.4, 5.3, 1)
  streetLamp(kit, m, -15.4, 5.3, -1)
  floodlight(kit, m, 18.6, -5.9)
  await rest()
  // Bins by the exit lane
  kit.cylinder(m.redPaint, 0.26, 0.8, 8.35, 0.1, -3.9, { top: 0.34, sides: 18 })
  for (const x of [9.9, 10.7]) kit.box(m.blue, 0.6, 0.95, 0.5, x, 0.1, -5).box(m.dark, 0.66, 0.1, 0.56, x, 1.05, -5)

  const pots = [[-0.9, 4.05], [0, 4.3], [0.9, 4.05], [-1.2, -5.4], [0, -5.6], [1.2, -5.4], [-8.5, 2.7], [8.5, 2.7], [-12.4, 2.3], [12.4, 2.3], [14, 2.3]]
  for (const [x, z] of pots) kit.cylinder(m.terracotta, 0.19, 0.36, x, 0.12, z, { top: 0.27, sides: 14 })
  await rest()
  addPlants(kit, m.leaf, plants.spiky, pots.map(([x, z]) => place(x, 0.4, z, x * 5, 1)))
  addPlants(kit, m.leafDense, plants.bush, [[-17.5, 1.6], [-20, 1.7], [20.8, 1.6], [23.4, 1.7], [26, 1.6]].map(([x, z], i) => place(x, 0, z, i, 1)))
  await rest()
  addTrees(kit, plants, [
    { x: 33.5, z: 3.4, height: 12 }, { x: -25, z: 3.4, height: 13 }, { x: -39, z: 3.2, height: 12 }, { x: -52, z: 3.5, height: 13 }, { x: 47, z: 3.4, height: 13 },
  ])

  await rest()
  // Both lanes open inwards, in step with the scroll
  const leaves = []
  for (const { x, reach, banner } of [-1, 1].flatMap((lane) => [
    { x: lane * HINGE.outer, reach: -lane, banner: lane < 0 },
    { x: lane * HINGE.inner, reach: lane },
  ])) {
    await rest()
    const hinge = new Group()
    hinge.position.set(x, 0, -0.2)
    hinge.add(leaf(m, reach, banner))
    kit.group.add(hinge)
    leaves.push({ hinge, turn: reach * MathUtils.degToRad(94) })
  }
  const group = await kit.finishSlowly(rest)
  let shadowAt = -1
  let was = -1
  // Returns true when the shadows need drawing again: in steps, since that is costly.
  group.userData.update = (screens) => {
    const open = MathUtils.smootherstep(screens, ...OPENS)
    if (open !== was) {
      for (const { hinge, turn } of leaves) {
        hinge.rotation.y = open * turn
        hinge.updateMatrixWorld(true)
      }
    }
    was = open
    const step = Math.round(open * 12)
    if (step === shadowAt) return false
    shadowAt = step
    return true
  }
  return group
}
