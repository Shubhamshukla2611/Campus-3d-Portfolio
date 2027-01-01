import { BoxGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion, Shape, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js'
import { Kit, place, random } from '../kit'
import { signTexture } from '../materials'
import { addTrees } from '../plants'
import { addPlants } from '../scatter'
import { pavedPath } from './path'
import { weather } from '../surface'
import { NEUTRAL, SOFT } from '../lamps'
import { buildSaraswati } from './saraswati'
import { addSign } from './sign'

// The building is modelled facing +z with its floor at y = 0, then turned to face the path from the left.
const FLOOR = 2.6
const ORIGIN = [-24, FLOOR, -223]
const BACK = -30
const HALF = 17
const CEILING = 4.7
const PORCH = 10.15
const DOORS = [-4.9, 3.7]

function waffle(kit, m, x0, x1, z0, z1, y, deep) {
  const step = 2.8
  const [w, d, cx, cz] = [x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2]
  kit.box(m.ceiling, w, 0.15, d, cx, y + deep, cz)
  for (let x = x0 + step; x < x1 - 0.5; x += step) kit.box(m.ceiling, 0.42, deep, d, x, y, cz)
  for (let z = z1 - step; z > z0 + 0.5; z -= step) kit.box(m.ceiling, w, deep - 0.02, 0.42, cx, y + 0.01, z)
}

// Two bronze hands that reach out of the wall, palms up, with an open book lying on them. Modelled facing +z; the wall
// is at z = 0. The book opens upwards: its spine runs out from the wall and the covers rise to both sides.
const COVER = { wide: 1.7, deep: 1.6, rise: 0.56, out: 0.22 }
function bookSculpture(kit, m) {
  const { wide, deep, rise, out } = COVER
  // The front end is raised, so that the hands under the book are seen from the path.
  const tilt = place(0, 0, 0, 0, 1, -0.44)
  // A piece of a finger or an arm, with the flat faces of the cast bronze
  const bone = (material, a, b, r0, r1, sides = 6) => {
    const along = b.clone().sub(a)
    const g = new CylinderGeometry(r1, r0, along.length(), sides).toNonIndexed()
    g.computeVertexNormals()
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.clone().normalize())
    kit.add(material, g, new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), turn, new Vector3(1, 1, 1)))
  }
  for (const s of [-1, 1]) {
    // u: along the cover from the spine, v: up from it, z: out from the wall
    const on = (u, v, z) => new Vector3(s * (u * Math.cos(rise) - v * Math.sin(rise)), u * Math.sin(rise) + v * Math.cos(rise), z).applyMatrix4(tilt)
    const lean = tilt.clone().multiply(place(0, 0, 0, 0, 1, 0, s * rise))
    kit.add(m.bookCover, new BoxGeometry(wide, 0.06, deep), lean.clone().multiply(place((s * wide) / 2, 0, out + deep / 2)))
    // The pages arch up beside the gutter and thin out towards the edge.
    const leaves = new Shape()
    leaves.moveTo(0, 0.03)
    leaves.lineTo(s * (wide - 0.09), 0.03)
    leaves.lineTo(s * (wide - 0.11), 0.13)
    leaves.bezierCurveTo(s * wide * 0.6, 0.2, s * wide * 0.2, 0.42, 0, 0.12)
    kit.add(m.paint, new ExtrudeGeometry(leaves, { depth: deep - 0.12, bevelEnabled: false, curveSegments: 10 }), lean.clone().multiply(place(0, 0, out + 0.06)))

    // Plate on the wall, forearm, and a palm that fans out to the knuckles
    kit.add(m.bronze, new BoxGeometry(0.72, 0.62, 0.07), place(s * 0.6, -0.86, 0.035, 0, 1, 0, s * 0.42))
    const heel = on(0.72, -0.5, 0.42)
    bone(m.bronze, new Vector3(s * 0.6, -0.86, 0.04), heel, 0.25, 0.29, 7)
    for (const [u, length] of [[0.3, 0.6], [0.6, 0.74], [0.9, 0.78], [1.2, 0.66]]) {
      const knuckle = on(u, -0.2, 0.9)
      const joint = on(u + 0.02, -0.19, 0.9 + length * 0.52)
      bone(m.bronze, heel, knuckle, 0.29, 0.155)
      bone(m.bronze, knuckle, joint, 0.155, 0.12)
      // The finger ends are worn bright.
      bone(m.gold, joint, on(u + 0.03, -0.07, 0.9 + length), 0.118, 0.062)
    }
    const root = on(1.32, -0.24, 0.62)
    bone(m.bronze, heel, root, 0.27, 0.15)
    bone(m.bronze, root, on(1.72, -0.1, 0.84), 0.15, 0.115)
    bone(m.gold, on(1.72, -0.1, 0.84), on(1.86, 0.2, 1.06), 0.113, 0.06)
  }
}

async function outside(kit, m, plants, font, rest) {
  // Broad sandstone steps
  const width = 36
  kit.box(m.porch, width, FLOOR, PORCH, 0, -FLOOR, PORCH / 2)
  for (let i = 1; i <= 16; i++) {
    await rest()
    const top = -i * (FLOOR / 17)
    const z = PORCH + (i - 0.5) * 0.55
    kit.box(m.riser, width, FLOOR + top - 0.05, 0.5, 0, -FLOOR, z - 0.02)
    kit.box(m.step, width, 0.05, 0.55, 0, top - 0.05, z)
  }
  // Coffered slab on heavy, leaning brick piers
  waffle(kit, m, -20, 20, 0.3, 15.4, 5.4, 1)
  await rest()
  kit.box(m.white, 40.6, 1.75, 0.45, 0, 5.3, 15.5)
  for (const s of [-1, 1]) kit.box(m.white, 0.45, 1.75, 15.4, s * 20.1, 5.3, 7.9)
  for (const x of [-15.5, 15.5]) {
    await rest()
    const pier = new Kit().box(m.brick, 2.5, 8.1, 1.7, 0, 0, 0)
    kit.absorb(pier, place(x, -1.6, 12.2, 0.5, 1, 0.09))
    kit.box(m.brick, 3.4, 1.8, 2.4, x, -2.3, 12, 0.5)
  }
  const sign = new TextGeometry('LIBRARY', { font, size: 0.95, depth: 0.14, curveSegments: 5 })
  sign.computeBoundingBox()
  await rest()
  kit.add(m.redPaint, sign, place(-sign.boundingBox.max.x / 2, 5.7, 15.7))
  // Three lamps on short arms light the letters from above at night.
  for (const x of [-2.3, 0, 2.3]) {
    await rest()
    kit.strut(m.black, [x, 7.03, 15.6], [x, 7.3, 16.2], 0.025, 8).strut(m.black, [x, 7.3, 16.2], [x, 7.24, 16.55], 0.025, 8)
    kit.add(m.black, new CylinderGeometry(0.06, 0.15, 0.2, 16, 1, true), place(x, 7.16, 16.6, 0, 1, 0.5))
    kit.add(m.lampShade, new CylinderGeometry(0.12, 0.12, 0.02, 16), place(x, 7.09, 16.56, 0, 1, 0.5))
  }
  // One light for all three: only a few lamps can reach the same spot (see lamps.js).
  kit.light([0, 7.3, 17.6], { color: SOFT, power: 42, reach: 8, towards: [0, -0.45, -0.9], cut: 0.1, soft: 0.5 })

  // Upper storeys set back above the slab
  kit.box(m.brick, 38, 6.4, 30, 0, 5.6, -15)
  await rest()
  for (const y of [8.2, 11.6]) kit.box(m.white, 38.3, 0.7, 30.3, 0, y, -15)
  for (let i = 0; i < 8; i++) kit.box(m.glass, 3.2, 1.7, 0.12, -16 + i * 4.57, 9.4, 0.04)

  // Brick wings; the near one carries the sculpture on its front, left of the steps, as on the real building
  for (const [x, w, front] of [[-24.6, 12, 8.6], [23.6, 10, 5.5]]) {
    await rest()
    kit.box(m.brick, w, FLOOR + 6.6, front + 30, x, -FLOOR, (front - 30) / 2)
    kit.box(m.white, w + 0.4, 0.9, front + 30.4, x, 6.4, (front - 30) / 2)
    kit.add(m.teal, new PlaneGeometry(w - 1.6, 2.3), place(x, 3.9, front + 0.42, 0, 1, -0.32))
    kit.box(m.brick, w, 0.5, 0.95, x, 2.3, front + 0.4)
    for (let i = 1; i < 6; i++) kit.strut(m.white, [x - w / 2 + 0.8 + ((w - 1.6) * i) / 6, 2.85, front + 0.8], [x - w / 2 + 0.8 + ((w - 1.6) * i) / 6, 5, front + 0.08], 0.035)
  }
  const relief = new Kit()
  bookSculpture(relief, m)
  await rest()
  kit.absorb(relief, place(-22.7, -0.12, 8.6, 0, 1.2))
  // Two floodlights in the grass shine up at it at night.
  for (const x of [-24.5, -20.9]) {
    await rest()
    const aim = [(-22.7 - x) * 0.32, 0.62, -0.72]
    kit.box(m.concrete, 0.34, 0.1, 0.34, x, -FLOOR, 12).box(m.black, 0.05, 0.2, 0.05, x, -FLOOR + 0.1, 12)
    kit.add(m.black, new BoxGeometry(0.34, 0.24, 0.16), place(x, -FLOOR + 0.4, 12, Math.PI + Math.atan2(aim[0], aim[2]) + Math.PI, 1, -0.65))
    kit.add(m.lampShade, new BoxGeometry(0.28, 0.18, 0.02), place(x, -FLOOR + 0.4, 12, Math.atan2(aim[0], aim[2]), 1, -0.65).multiply(place(0, 0, 0.09)))
    kit.light([x, -FLOOR + 0.55, 11.85], { color: SOFT, power: 21, reach: 9, towards: aim, cut: 0.45, soft: 0.4 })
  }

  // Palm in a clay pot on the steps
  {
    const x = -17.1
    const y = -1.75
    kit.cylinder(m.terracotta, 0.62, 1.5, x, y - 0.5, 16.2, { top: 0.9, sides: 20 })
    kit.cylinder(m.bark, 0.8, 0.06, x, y + 0.92, 16.2, { sides: 18 })
    addPlants(kit, m.leaf, plants.fanPalm, [place(x, y + 0.9, 16.2, x, 1.25)])
  }
  // Potted plants climb the steps on both sides of the way up, and stand by the doors.
  const stair = (z) => -Math.max(0, Math.ceil((z - PORCH) / 0.55)) * (FLOOR / 17)
  const pots = [[-14.9, 17.55], [-13.6, 15.9], [-12.5, 14.25], [-11.5, 12.6], [-10.5, 10.95], [-9.6, 9.6], [5.6, 17.55], [6.6, 15.9], [7.6, 14.25], [8.6, 12.6], [9.6, 10.95], [10.4, 9.6], [-8.2, 0.9], [7, 0.9]]
  for (const [x, z] of pots) {
    await rest()
    kit.cylinder(m.terracotta, 0.17, 0.4, x, stair(z), z, { top: 0.25, sides: 18 }).cylinder(m.terracotta, 0.28, 0.07, x, stair(z) + 0.36, z, { sides: 18 })
  }
  await rest()
  addPlants(kit, m.leaf, plants.spiky, pots.map(([x, z], i) => place(x, stair(z) + 0.4, z, i * 1.7, 1.35 + (i % 3) * 0.12)))
  // Seen on the landing by everyone who climbs the steps
  await buildSaraswati(kit, m, place(-1, 0, 6.6, 0, 1.15), rest)

  // White columns along the porch, and the lights in its coffers
  for (const x of [-15, -9.6, 9.6, 15]) kit.box(m.white, 0.8, 5.5, 0.8, x, 0, 3.4)
  for (const x of [-9.8, 1.4, 12.6]) {
    await rest()
    for (const z of [5.6, 11.2]) {
      kit.box(m.silver, 0.66, 0.05, 0.66, x, 6.33, z).box(m.lampShade, 0.54, 0.03, 0.54, x, 6.31, z)
    }
    kit.light([x, 6.2, 8.4], { color: NEUTRAL, power: 62, reach: 12.5, cut: -0.1, soft: 0.6 })
  }
  await rest()
  for (const s of [-1, 1]) {
    await rest()
    kit.box(m.riser, 1.2, 0.85, 8.6, s * 18.7, -FLOOR, 15)
    addPlants(kit, m.leafDense, plants.clipped, [12.2, 14.4, 16.6, 18.4].map((z, i) => place(s * 18.7, -1.95, z, i, 0.62)))
  }
}

async function shell(kit, m, rest) {
  const mid = BACK / 2
  // Front wall: dark glass above low brick at the sides, clear glass with two open doorways in the middle
  for (const s of [-1, 1]) {
    kit.box(m.brick, 9.6, 1.1, 0.5, s * 12.2, 0, 0).box(m.capstone, 9.6, 0.06, 0.56, s * 12.2, 1.1, 0)
    kit.box(m.staffed, 9.6, 4.4, 0.2, s * 12.2, 1.16, 0)
    for (let i = 0; i <= 5; i++) kit.box(m.silver, 0.07, 4.4, 0.28, s * (7.44 + i * 1.9), 1.16, 0)
    kit.box(m.silver, 9.6, 0.07, 0.27, s * 12.2, 3.2, 0)
    kit.box(m.white, 0.3, CEILING + 0.9, -BACK, s * HALF, 0, mid)
  }
  kit.box(m.staffed, 14.8, 2.36, 0.2, 0, 3.24, 0).box(m.silver, 14.8, 0.08, 0.28, 0, 3.18, 0)
  for (let i = 1; i < 8; i++) kit.box(m.silver, 0.07, 2.36, 0.27, -7.4 + i * 1.85, 3.24, 0)
  for (const [x0, x1] of [[-7.4, DOORS[0] - 1.6], [DOORS[0] + 1.6, DOORS[1] - 1.6], [DOORS[1] + 1.6, 7.4]]) {
    kit.box(m.clearGlass, x1 - x0, 3.2, 0.05, (x0 + x1) / 2, 0, 0)
    for (const x of [x0, x1]) kit.box(m.silver, 0.1, 3.2, 0.16, x, 0, 0)
  }
  // The name board hangs between the doors.
  kit.box(m.paint, 2.5, 1.36, 0.05, -0.6, 3.5, 0.42)
  for (const x of [-1.6, 0.4]) kit.box(m.silver, 0.02, 0.6, 0.02, x, 4.86, 0.42)
  for (const [i, line] of ['UNIVERSITY', 'INFORMATION AND', 'RESOURCE CENTRE'].entries()) {
    await rest()
    addSign(kit, line, 2.3, 0.4, place(-0.6, 4.6 - i * 0.42, 0.455), { background: '#f1f0ea', color: '#2c3a4a', size: 0.74 })
  }
  await rest()
  // Light from the reading hall falls out through the doors onto the porch
  for (const x of DOORS) kit.light([x, 2.7, 0.7], { color: NEUTRAL, power: 34, reach: 12, towards: [0, -0.1, 1], cut: 0, soft: 0.7 })
  kit.box(m.stone, HALF * 2, 0.06, -BACK, 0, -0.01, mid)
  kit.box(m.white, HALF * 2, 5.6, 0.3, 0, 0, BACK)
  await rest()
  waffle(kit, m, -HALF, HALF, BACK, 0, CEILING, 0.75)
  await rest()
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 10; j++) {
      if ((i + j * 2) % 3) continue
      kit.box(m.lamp, 1, 0.05, 0.5, -HALF + (i + 0.5) * 2.8, CEILING + 0.68, -(j + 0.5) * 2.8)
    }
  }
  for (const x of [-7.6, 7.6]) {
    for (const z of [-8.5, -17.5, -26]) {
      kit.box(m.white, 0.9, CEILING, 0.9, x, 0, z)
      kit.box(m.stone, 1, 0.18, 1, x, 0.02, z)
    }
  }
}

async function shelves(kit, m, rest) {
  const rnd = random(14)
  const covers = ['#7b2230', '#23405f', '#2f5b47', '#b58a3c', '#d9d2c0', '#5b3a63', '#8c4a2a', '#35383d'].map((c) => new Color(c))
  const spines = []
  const unit = (x, z, ry) => {
    const at = place(x, 0, z, ry)
    const put = (w, h, d, px, py, pz) => {
      const b = new Kit()
      b.box(m.wood, w, h, d, px, py, pz)
      for (const g of b.parts.get(m.wood)) kit.add(m.wood, g, at)
    }
    for (const s of [-1, 1]) put(0.05, 2.3, 0.62, s * 1.5, 0, 0)
    put(3, 2.3, 0.03, 0, 0, 0)
    for (let f = 0; f < 6; f++) {
      put(3, 0.04, 0.6, 0, 0.1 + f * 0.43, 0)
      if (f === 5) continue
      for (const s of [-1, 1]) {
        for (let bx = -1.42; bx < 1.36; ) {
          const w = 0.03 + rnd() * 0.035
          if (rnd() > 0.1) spines.push(at.clone().multiply(place(bx + w / 2, 0.14 + f * 0.43 + 0.15, s * 0.15, 0, [w * 0.92, 0.24 + rnd() * 0.1, 0.2])))
          bx += w
        }
      }
    }
  }
  for (const s of [-1, 1]) {
    await rest()
    for (let i = 0; i < 6; i++) for (const dx of [0, 3.05]) {
      await rest()
      unit(s * (10.2 + dx), -6 - i * 3.7, 0)
    }
  }
  for (let i = 0; i < 6; i++) {
    await rest()
    unit(-8 + i * 3.1, -28.6, 0)
  }
  for (const s of [-1, 1]) for (const z of [-2.1, -5.2]) unit(s * 16.4, z, Math.PI / 2)
  await rest()
  kit.instances(new BoxGeometry(1, 1, 1), m.books, spines, { cast: false, colors: () => covers[Math.floor(rnd() * covers.length)] })
}

async function reading(kit, m, rest) {
  const chairs = []
  const stacks = []
  const rnd = random(5)
  const covers = ['#7b2230', '#23405f', '#d9d2c0', '#2f5b47', '#b58a3c'].map((c) => new Color(c))
  for (const z of [-12, -16.5, -21, -25.5]) {
    await rest()
    for (const x of [-3.2, 3.2]) {
      kit.box(m.wood, 4.6, 0.05, 1.3, x, 0.73, z)
      kit.box(m.wood, 4.2, 0.12, 0.05, x, 0.6, z)
      for (const dx of [-2.1, 2.1]) {
        for (const dz of [-0.5, 0.5]) kit.box(m.silver, 0.05, 0.73, 0.05, x + dx, 0, z + dz)
        kit.box(m.silver, 0.05, 0.05, 1, x + dx, 0.66, z)
      }
      for (const dx of [-1.5, 0, 1.5]) {
        for (const s of [-1, 1]) chairs.push([x + dx + (rnd() - 0.5) * 0.2, z + s * (0.98 + rnd() * 0.2), (s > 0 ? 0 : Math.PI) + (rnd() - 0.5) * 0.35])
        if (rnd() > 0.45) {
          const n = 1 + Math.floor(rnd() * 4)
          for (let k = 0; k < n; k++) stacks.push(place(x + dx + rnd() * 0.1, 0.8 + k * 0.045, z + (rnd() - 0.5) * 0.5, rnd() * 0.6, [0.3, 0.042, 0.21]))
        }
      }
    }
  }
  const at = chairs.map(([x, z, ry]) => place(x, 0, z, ry))
  const part = (geometry, material, offset) => kit.instances(geometry, material, at.map((a) => a.clone().multiply(offset)))
  await rest()
  part(new RoundedBoxGeometry(0.5, 0.09, 0.48, 3, 0.04), m.chair, place(0, 0.47, 0))
  part(new RoundedBoxGeometry(0.5, 0.46, 0.08, 4, 0.04), m.chair, place(0, 0.86, 0.25, 0, 1, -0.14))
  for (const dx of [-0.22, 0.22]) {
    await rest()
    for (const z of [-0.2, 0.22]) kit.instances(new RoundedBoxGeometry(0.03, 0.45, 0.03, 1, 0.01), m.black, at.map((a) => a.clone().multiply(place(dx, 0.22, z))))
    kit.instances(new RoundedBoxGeometry(0.03, 0.5, 0.03, 1, 0.01), m.black, at.map((a) => a.clone().multiply(place(dx, 0.62, 0.23))))
  }
  await rest()
  kit.instances(new BoxGeometry(1, 1, 1), m.books, stacks, { colors: () => covers[Math.floor(rnd() * covers.length)] })
}

export async function buildLibrary({ m, plants, font, rest }) {
  const kit = new Kit()
  await outside(kit, m, plants, font, rest)
  await rest()
  await shell(kit, m, rest)
  await rest()
  const contents = new Kit()
  await shelves(contents, m, rest)
  await rest()
  await reading(contents, m, rest)
  await rest()
  const quiet = signTexture(512, 160, '#22402f', (ctx, w, h) => {
    ctx.fillStyle = '#f3efe4'
    ctx.font = '700 68px "Anek Latin Variable", sans-serif'
    ctx.fillText('READING HALL', w / 2, h / 2 + 6)
  })
  kit.add(weather(new MeshStandardMaterial({ map: quiet, roughness: 0.6 }), 'paint'), new PlaneGeometry(2.4, 0.75), place(0, 3.5, BACK + 0.2))
  const wall = weather(new MeshStandardMaterial({ map: signTexture(512, 160, '#7d2a33', (ctx, w, h) => {
    ctx.fillStyle = '#f3efe4'
    ctx.font = '700 64px "Anek Latin Variable", sans-serif'
    ctx.fillText('SILENCE PLEASE', w / 2, h / 2 + 6)
  }), roughness: 0.6 }), 'paint')
  for (const s of [-1, 1]) kit.add(wall, new PlaneGeometry(2.8, 0.88), place(s * 16.83, 2.9, -3.6, -s * Math.PI / 2))
  const inside = await contents.finishSlowly(rest)
  const building = await kit.finishSlowly(rest)
  building.add(inside)
  building.position.set(...ORIGIN)
  building.rotation.y = Math.PI / 2

  await rest()
  const yard = new Kit()
  pavedPath(yard, m, -204, -237.1, { left: false })
  pavedPath(yard, m, -237.1, -240.9, { left: false, right: false })
  pavedPath(yard, m, -240.9, -243, { left: false })
  yard.box(m.paving, 2.4, 0.09, 38, -4.4, -0.07, -223)
  // The stone edge of the path turns in to the planters at both ends of the steps
  yard.box(m.concrete, 0.78, 0.3, 0.32, -4.51, -0.05, -203.84)
  yard.box(m.concrete, 1.1, 0.3, 0.32, -4.35, -0.05, -242.14).box(m.concrete, 0.32, 0.3, 0.7, -3.96, -0.05, -242.65)
  await rest()
  addPlants(yard, m.leafDense, plants.bush, [[-7, -191, 0.8], [-9.4, -191.6, 1], [-12, -196, 0.9], [-11.6, -201, 0.8], [-13, -246, 1]].map(([x, z, s]) => place(x, 0, z, x, s)))
  await rest()
  addTrees(yard, plants, [{ x: -40, z: -186, height: 13 }, { x: -52, z: -190, height: 13 }])
  const group = new Group()
  group.add(building, await yard.finishSlowly(rest))
  // The books and chairs are drawn only while the doors are near.
  group.userData.update = (screens) => {
    const near = screens > 18.4 && screens < 24.6
    if (inside.visible === near) return false
    inside.visible = near
    return true
  }
  return group
}
