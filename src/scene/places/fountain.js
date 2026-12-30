import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, MathUtils, Mesh, MeshStandardMaterial, RingGeometry, Vector3,
} from 'three'
import { profile } from '../../data/profile'
import { Kit, place } from '../kit'
import { signTexture } from '../materials'
import { addHedge, addPalms } from '../plants'
import { addPlants } from '../scatter'
import { lampPost } from './avenue'
import { campusBlock } from './block'
import { addSecretariat } from './secretariat'
import { SOFT } from '../lamps'
import { weather } from '../surface'
import { drops, plume, splash, waterDisc, waterMaterial } from '../water'

export const FOUNTAIN_Z = -88
const PORCH_Z = -86.22

// Half a petal. The two halves meet in a crease, like the folded steel sheets of the sculpture.
function petalHalf(side, { width, reach, height, close }) {
  const rows = 22
  const cols = 5
  const positions = []
  const index = []
  for (let i = 0; i <= rows; i++) {
    const v = i / rows
    const half = width * Math.sin(Math.PI * (0.13 + 0.87 * v)) ** 0.85
    const bow = Math.sin(Math.PI * Math.min(1, v * 0.92)) * reach * close
    const r = 0.35 + reach * (1 - close) * v ** 0.85 + bow
    const y = height * (v ** (close > 0.5 ? 1 : 1.45))
    for (let j = 0; j <= cols; j++) {
      const u = j / cols
      positions.push(side * half * u, y, r - half * u * 0.42 - half * u * u * 0.18)
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j
      const b = a + cols + 1
      if (side > 0) index.push(a, a + 1, b, b, a + 1, b + 1)
      else index.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array((positions.length / 3) * 2), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function lotus(kit, m, y) {
  const rings = [
    { count: 8, turn: 0, width: 0.95, reach: 4.1, height: 3.3, close: 0.12 },
    { count: 8, turn: Math.PI / 8, width: 0.98, reach: 2.9, height: 4.3, close: 0.3 },
    { count: 6, turn: 0.2, width: 0.92, reach: 1.55, height: 5.1, close: 0.86 },
  ]
  for (const ring of rings) {
    for (const side of [-1, 1]) {
      const half = petalHalf(side, ring)
      for (let i = 0; i < ring.count; i++) kit.add(m.steel, half, place(0, y, FOUNTAIN_Z, ring.turn + (i / ring.count) * Math.PI * 2))
    }
  }
}

// The basin the lotus stands in: dark, still water, stirred by eight low foaming jets round its foot.
const BASIN = 0.67 // height of the water
const JETS = 8
const JET_RING = 2.95
async function basin(m, rest) {
  const Z = FOUNTAIN_Z
  const centre = new Kit()
  centre.cylinder(m.stone, 2.4, 0.9, 0, 0.3, Z, { top: 1.7, sides: 24 })
  centre.cylinder(m.dark, 1.5, 0.5, 0, 1.1, Z, { top: 0.9, sides: 24 })
  lotus(centre, m, 1.35)
  const foam = []
  const turn = Math.PI / JETS
  await rest()
  for (let i = 0; i < JETS; i++) {
    await rest()
    const a = turn + (i / JETS) * Math.PI * 2
    const [x, z] = [Math.sin(a) * JET_RING, Z + Math.cos(a) * JET_RING]
    centre.cylinder(m.brown, 0.03, 0.1, x, BASIN - 0.07, z, { sides: 8 })
    foam.push(...plume([x, BASIN + 0.02, z], 0.46 + (i % 3) * 0.05, { count: 190, spread: 0.3, size: 0.0145, seed: 20 + i }))
    foam.push(...splash([x, BASIN, z], { count: 10, high: 0.07, seed: 60 + i, reach: 0.2 }))
  }
  const surface = waterMaterial({
    at: [0, BASIN, Z], radius: 5.1, depth: 0.5, column: 2.1, bed: '#3c4a3f', wall: '#4a5148', columnColor: '#4c5a55', absorb: [1.5, 0.75, 1], murk: '#1f2d1c',
    spouts: [JETS, JET_RING, turn, 0.9],
    bodies: [{ size: [2.4, 0.3, 1.7, 1.2], color: '#74837d' }, { size: [0.9, 1.5, 4.2, 4.6], color: '#a2a8a9' }],
  })
  const centrepiece = new Group()
  centrepiece.add(centre.finish(), drops(foam))
  const group = new Group()
  group.add(waterDisc(surface, [0, BASIN, Z], 5.12, 72), centrepiece)
  const water = { centre: new Vector3(0, BASIN + 0.35, Z), radius: 5.5, sight: 45, surroundings: 18, screen: 8, materials: [surface], centrepiece }
  return { group, water }
}

// The board on the wall beside the Secretariat. It is made of upright slats that turn one after the other while the visitor
// comes near: WELCOME on one side, the skills on the other. The turn follows the scroll, so it works both ways.
const BOARD = { x: -23.08, y: 6.1, z: -101, wide: 8.6, high: 3.5, slats: 14, thick: 0.05 }
function boardTexture() {
  const [w, h] = [1664, 677]
  return signTexture(w, h * 2, '#7d1f29', (ctx) => {
    const frame = (y) => {
      ctx.strokeStyle = '#e8c36a'
      ctx.lineWidth = 9
      ctx.strokeRect(24, y + 24, w - 48, h - 48)
    }
    frame(0)
    ctx.fillStyle = '#fbf3df'
    ctx.font = '800 226px "Anek Latin Variable", sans-serif'
    ctx.fillText('WELCOME', w / 2, 254, w - 130)
    ctx.fillStyle = '#e8c36a'
    ctx.font = '800 156px "Anek Latin Variable", sans-serif'
    ctx.fillText('TO THE CAMPUS', w / 2, 474, w - 130)
    frame(h)
    ctx.textAlign = 'left'
    profile.skills.board.forEach(({ name, items }, i) => {
      const x = 76 + [0, 616, 1120][i]
      const room = [560, 452, 396][i]
      ctx.fillStyle = '#e8c36a'
      ctx.font = '800 62px "Anek Latin Variable", sans-serif'
      ctx.fillText(name.toUpperCase(), x, h + 92, room)
      ctx.fillRect(x, h + 130, room - 4, 5)
      ctx.fillStyle = '#fbf3df'
      ctx.font = '700 70px "Anek Latin Variable", sans-serif'
      items.forEach((item, k) => ctx.fillText(item, x, h + 188 + k * 80, room))
    })
  })
}

async function turningBoard(kit, m, rest) {
  const { x, y, z, wide, high, slats, thick } = BOARD
  // The box the slats turn in
  const depth = 0.72
  const middle = x - 0.12
  kit.box(m.brown, 0.1, high + 0.16, wide + 0.2, x - 0.45, y - high / 2 - 0.08, z)
  for (const s of [-1, 1]) {
    await rest()
    kit.box(m.brown, depth, 0.1, wide + 0.3, middle, y + s * (high / 2 + 0.07) - 0.05, z)
    kit.box(m.brown, depth, high + 0.24, 0.12, middle, y - high / 2 - 0.12, z + s * (wide / 2 + 0.09))
  }

  // Lamps on short arms light it from above at night.
  const top = y + high / 2 + 0.12
  for (const s of [-1, 0, 1]) {
    await rest()
    const at = z + s * 2.9
    kit.strut(m.black, [x + 0.1, top, at], [x + 0.45, top + 0.5, at], 0.025, 8).strut(m.black, [x + 0.45, top + 0.5, at], [x + 1.25, top + 0.42, at], 0.025, 8)
    kit.add(m.black, new CylinderGeometry(0.07, 0.17, 0.22, 16, 1, true), place(x + 1.3, top + 0.32, at, 0, 1, 0, -0.5))
    kit.add(m.lampShade, new CylinderGeometry(0.14, 0.14, 0.02, 16), place(x + 1.25, top + 0.24, at, 0, 1, 0, -0.5))
  }
  await rest()
  for (const s of [-1, 1]) kit.light([x + 2.3, top + 0.5, z + s * 2.2], { color: SOFT, power: 34, reach: 8, towards: [-0.78, -0.62, 0], cut: 0.1, soft: 0.5 })

  // Four long faces to a slat, each with corners of its own; only the front and the back carry the picture.
  const geometry = new BufferGeometry()
  const corners = slats * 16
  const position = new BufferAttribute(new Float32Array(corners * 3), 3).setUsage(DynamicDrawUsage)
  const normal = new BufferAttribute(new Float32Array(corners * 3), 3).setUsage(DynamicDrawUsage)
  const uv = new BufferAttribute(new Float32Array(corners * 2), 2)
  const index = []
  // A hair wider than its share, so that no dark gaps show between the letters
  const [a, b] = [wide / slats / 2 + 0.0008, thick / 2]
  const faces = [[[-a, b], [a, b], 0, 1], [[a, b], [a, -b], 1, 0], [[a, -b], [-a, -b], 0, -1], [[-a, -b], [-a, b], -1, 0]]
  for (let i = 0; i < slats; i++) {
    await rest()
    faces.forEach((face, f) => {
      const first = (i * 4 + f) * 4
      index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3)
      // The welcome fills the upper half of the picture, the skills the lower one. The edges show the red of the rim.
      const [u0, u1] = f % 2 ? [0.004, 0.006] : [i / slats, (i + 1) / slats]
      const [v0, v1] = f % 2 ? [0.504, 0.506] : f ? [0, 0.5] : [0.5, 1]
      for (const [k, u, v] of [[0, u0, v0], [1, u1, v0], [2, u0, v1], [3, u1, v1]]) uv.setXY(first + k, u, v)
    })
  }
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  await rest()
  geometry.setAttribute('uv', uv)
  geometry.setIndex(index)

  let drawn = -1
  const turn = (share) => {
    if (share === drawn) return false
    drawn = share
    for (let i = 0; i < slats; i++) {
      const angle = Math.PI * MathUtils.smoothstep(share * 1.9 - (i / (slats - 1)) * 0.9, 0, 1)
      const [c, s] = [Math.cos(angle), Math.sin(angle)]
      const centre = -wide / 2 + ((i + 0.5) * wide) / slats
      faces.forEach(([p, q, nx, nz], f) => {
        const first = (i * 4 + f) * 4
        for (const [k, [px, pz], up] of [[0, p, -1], [1, q, -1], [2, p, 1], [3, q, 1]]) {
          position.setXYZ(first + k, centre + px * c + pz * s, (up * high) / 2, pz * c - px * s)
          normal.setXYZ(first + k, nx * c + nz * s, 0, nz * c - nx * s)
        }
      })
    }
    position.needsUpdate = true
    normal.needsUpdate = true
    return true
  }
  turn(0)
  geometry.computeBoundingSphere()
  const object = new Mesh(geometry, weather(new MeshStandardMaterial({ map: boardTexture(), roughness: 0.6 }), 'paint'))
  await rest()
  object.applyMatrix4(place(x, y, z, Math.PI / 2))
  object.castShadow = true
  object.receiveShadow = true
  const { smoothstep } = MathUtils
  return { object, update: (s) => turn(Math.round((smoothstep(s, 6.25, 6.8) - smoothstep(s, 7.5, 8)) * 400) / 400) }
}

export async function buildFountain({ m, plants, rest }) {
  const kit = new Kit()
  const Z = FOUNTAIN_Z
  const flat = (geometry, material, y, r = 1) => kit.add(material, geometry, place(0, y, Z, 0, r, -Math.PI / 2))

  const plaza = new CircleGeometry(18, 64)
  const uv = plaza.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 36, uv.getY(i) * 36)
  flat(plaza, m.road, 0.03)
  kit.kerbRing(m, 0, Z, 18, (a) => Math.abs(Math.sin(a)) * 18 < (Math.cos(a) > 0 ? 7 : 4.3) || Math.abs(a - 1.5) < 0.2 || Math.abs(a - 2.34) < 0.13 || Math.abs(a - 4.81) < 0.18)

  await rest()
  // Where people and cars cross it the kerb is let down to the road.
  for (const [a0, a1] of [[1.3, 1.7], [2.2, 2.48], [4.62, 5]]) {
    await rest()
    const n = Math.round((a1 - a0) / 0.034)
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + 0.5) * (a1 - a0)) / n
      kit.box(m.concrete, 0.3, 0.055, ((a1 - a0) * 18) / n + 0.01, Math.sin(a) * 18, 0, Z + Math.cos(a) * 18, a + Math.PI / 2)
    }
  }

  await rest()
  // Island
  kit.kerbRing(m, 0, Z, 8.2)
  flat(new RingGeometry(6.9, 8.1, 64), m.terracotta, 0.16)
  kit.cylinder(m.redPaint, 5.5, 0.55, 0, 0, Z, { sides: 48 })
  kit.cylinder(m.concrete, 5.6, 0.1, 0, 0.55, Z, { sides: 48 })
  // Lip that holds the water in
  kit.add(m.concrete, new CylinderGeometry(5.6, 5.6, 0.1, 64, 1, true), place(0, 0.7, Z))
  kit.add(m.concrete, new CylinderGeometry(5.1, 5.1, 0.1, 64, 1, true).scale(-1, 1, 1), place(0, 0.7, Z))
  flat(new RingGeometry(5.1, 5.6, 64), m.concrete, 0.75)
  await rest()
  const pool = await basin(m, rest)
  kit.group.add(pool.group)
  kit.group.userData.water = pool.water

  await rest()
  const ring = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2
    return [Math.sin(a) * r, Z + Math.cos(a) * r, a]
  })
  addPlants(kit, m.leafDense, plants.lowHedge, ring(30, 6.3).map(([x, z, a]) => place(x, 0, z, a + Math.PI / 2, [0.75, 0.72, 0.95])))
  const pots = ring(18, 7.5)
  for (const [x, z] of pots) kit.cylinder(m.terracotta, 0.2, 0.38, x, 0.16, z, { top: 0.29, sides: 14 })
  addPlants(kit, m.leaf, plants.spiky, pots.map(([x, z, a]) => place(x, 0.46, z, a * 5, 1.05)))
  await rest()
  const blooms = ['#d8452f', '#f2b53a', '#f4efe2', '#d95f8c'].map((c) => new Color(c))
  const petals = new CircleGeometry(0.07, 6)
  const bloomSpots = pots.flatMap(([x, z], p) => Array.from({ length: 10 }, (_, i) => [x + Math.sin(i * 2.4) * 0.25, 0.75 + ((i * 7) % 5) * 0.07, z + Math.cos(i * 2.4) * 0.25, p]))
  kit.instances(petals, m.flower, bloomSpots.map(([x, y, z], i) => place(x, y, z, i, 1, -0.9)), { cast: false, colors: (i) => blooms[bloomSpots[i][3] % 4] })

  await rest()
  // Main block wraps the plaza on the left and behind
  await campusBlock(kit, m, { x: -31, z: -92, length: 52, depth: 14, facing: Math.PI / 2, leaveOut: [3] }, rest)
  await rest()
  await campusBlock(kit, m, { x: -28.5, z: -124, length: 19, depth: 12 }, rest)
  await rest()
  // The door stands where the block has its third bay from the middle
  await addSecretariat(kit, m, plants, place(-24, 0, PORCH_Z, Math.PI / 2), rest)
  await rest()
  const board = await turningBoard(kit, m, rest)

  await rest()
  for (const [x, z, s] of [[-19.6, -74.6, 1.1], [-21.4, -76.6, 0.9], [-20, -99, 1], [-19.5, -103, 0.8], [-18, -108, 1.2]]) {
    await rest()
    addPlants(kit, m.leafDense, plants.bush, [place(x, 0, z, x, s)])
  }
  addHedge(kit, m, plants.lowHedge, -18.8, -93, -18.8, -98)
  await rest()
  addPalms(kit, m, plants, [[-21, -71.5], [-17.5, -108], [13, -72.5]])
  addPlants(kit, m.leaf, plants.fanPalm, [place(-12, 0, -106, 1, 1.5)])
  lampPost(kit, m, -10.6, -104.2, 1)
  lampPost(kit, m, 8.7, -71.6, -1)
  const group = await kit.finishSlowly(rest)
  group.add(board.object)
  group.userData.update = board.update
  return group
}
