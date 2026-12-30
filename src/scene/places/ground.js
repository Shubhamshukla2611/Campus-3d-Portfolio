import { Group, RingGeometry } from 'three'
import { Kit, place, random } from '../kit'
import { addTrees } from '../plants'
import { addPlants } from '../scatter'
import { lampPost } from './avenue'
import { addBoard } from './boards'
import { NEUTRAL } from '../lamps'

function goal(kit, m, x, z, dir) {
  const post = (a, b, r = 0.06) => kit.strut(m.white, a, b, r, 8)
  post([x, 0, z - 3.6], [x, 2.44, z - 3.6])
  post([x, 0, z + 3.6], [x, 2.44, z + 3.6])
  post([x, 2.44, z - 3.6], [x, 2.44, z + 3.6])
  for (const dz of [-3.6, 3.6]) {
    post([x, 2.44, z + dz], [x + dir * 0.9, 2.44, z + dz], 0.03)
    post([x + dir * 0.9, 2.44, z + dz], [x + dir * 2, 0, z + dz], 0.03)
  }
  for (let i = 0; i <= 24; i++) post([x + dir * 0.9, 2.44, z - 3.6 + i * 0.3], [x + dir * 2, 0, z - 3.6 + i * 0.3], 0.008)
  for (let i = 1; i < 9; i++) {
    const t = i / 9
    post([x + dir * (0.9 + 1.1 * t), 2.44 * (1 - t), z - 3.6], [x + dir * (0.9 + 1.1 * t), 2.44 * (1 - t), z + 3.6], 0.008)
  }
}

// Across the cross road, on its left side.
const CX = -85
const CZ = -503
// The sunken area and how far it lies below the road. Its edges follow the 5 m grid of the land.
export const GROUND = { x0: -165, x1: -5, z0: -460, z1: -560 }
const DROP = 2
const STAIR_X = -22
const [HALF_X, HALF_Z] = [35, 23]

function edges(kit, m) {
  const { x0, x1, z0, z1 } = GROUND
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  kit.box(m.turf, x1 - x0, 0.1, z0 - z1, cx, -0.12, cz)
  // Grass banks on three sides
  const reach = 4
  const length = Math.hypot(reach, DROP)
  const tilt = -Math.atan2(DROP, reach)
  const bank = (w, x, z, ry) => kit.absorb(new Kit().box(m.turfDark, w, 0.1, length, 0, -0.12, 0), place(x, DROP / 2, z, ry, 1, tilt))
  bank(x1 - x0, cx, z1 + reach / 2, Math.PI)
  bank(z0 - z1, x0 + reach / 2, cz, -Math.PI / 2)
  bank(z0 - z1, x1 - reach / 2, cz, Math.PI / 2)
  // Brick wall below the road
  kit.box(m.brick, x1 - x0, DROP, 0.4, cx, -0.05, z0 - 0.2)
  for (const [a, b] of [[x0, STAIR_X - 4], [STAIR_X + 4, x1]]) kit.box(m.concrete, b - a, 0.14, 0.7, (a + b) / 2, DROP - 0.06, z0 - 0.15)
}

function stairs(kit, m) {
  const steps = 12
  const tread = 0.42
  const rise = DROP / steps
  const top = GROUND.z0 - 0.4
  for (let i = 1; i < steps; i++) {
    const h = DROP - i * rise
    const z = top - (i - 0.5) * tread
    kit.box(m.riser, 8, h - 0.05, tread - 0.03, STAIR_X, 0, z)
    kit.box(m.step, 8, 0.05, tread + 0.03, STAIR_X, h - 0.05, z)
    kit.box(m.riser, 8, 0.06, 0.09, STAIR_X, h - 0.05, z - tread / 2 + 0.03)
  }
  const run = steps * tread
  for (const s of [-1, 1]) {
    const x = STAIR_X + s * 4.25
    // Side walls step down with the flight; a green handrail follows them
    for (let k = 0; k < 4; k++) kit.box(m.brick, 0.5, DROP + 0.25 - (k * DROP) / 4, run / 4, x, 0, top - (k + 0.5) * (run / 4))
    for (let k = 0; k < 4; k++) kit.box(m.concrete, 0.62, 0.1, run / 4 + 0.06, x, DROP + 0.25 - (k * DROP) / 4, top - (k + 0.5) * (run / 4))
    const high = [x, DROP + 1.15, top]
    const low = [x, 1.15, top - run]
    kit.strut(m.green, high, low, 0.04, 8)
    for (let k = 0; k <= 4; k++) {
      const t = k / 4
      kit.strut(m.green, [x, DROP * (1 - t), top - run * t], [x, DROP * (1 - t) + 1.15, top - run * t], 0.035, 8)
    }
  }
  kit.box(m.paving, 9, 0.08, 4.4, STAIR_X, -0.055, top - run - 1.9)
  // From the foot of the stairs a path runs on to the track, which lies over its end.
  const foot = top - run - 4.1
  const reach = CZ + 19.4
  kit.box(m.paving, 6, 0.08, foot - reach, STAIR_X, -0.085, (foot + reach) / 2)
  for (const s of [-1, 1]) {
    kit.box(m.concrete, 0.26, 0.2, 4.4, STAIR_X + s * 4.6, -0.08, top - run - 1.9).box(m.concrete, 1.7, 0.2, 0.26, STAIR_X + s * 3.9, -0.08, foot - 0.1)
    const x = STAIR_X + s * 3.13
    const rim = CZ + Math.sqrt(33.5 ** 2 - (x - CX - 39) ** 2)
    kit.box(m.concrete, 0.26, 0.2, foot - rim, x, -0.08, (foot + rim) / 2)
  }
}

export async function buildGround({ m, plants, rest }) {
  // Everything in this kit stands on the lower level
  const kit = new Kit()
  edges(kit, m)
  await rest()
  stairs(kit, m)
  // Mown stripes
  for (let i = 0; i < 14; i++) kit.box(i % 2 ? m.turf : m.turfDark, 5.6, 0.05, 50, CX - 36.4 + i * 5.6, -0.05, CZ)

  await rest()
  // Running track: two straights joined by half rings
  const [inner, outer] = [26.5, 33.5]
  for (const s of [-1, 1]) {
    await rest()
    kit.box(m.terracotta, 78, 0.05, outer - inner, CX, -0.045, CZ + (s * (inner + outer)) / 2)
    kit.add(m.terracotta, new RingGeometry(inner, outer, 48, 1, s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), place(CX + s * 39, 0.005, CZ, 0, 1, -Math.PI / 2))
    for (let lane = 0; lane <= 6; lane++) {
      const r = inner + (lane * (outer - inner)) / 6
      kit.box(m.line, 78, 0.05, 0.12, CX, -0.03, CZ + s * r)
      kit.add(m.line, new RingGeometry(r - 0.06, r + 0.06, 64, 1, s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), place(CX + s * 39, 0.02, CZ, 0, 1, -Math.PI / 2))
    }
  }

  await rest()
  // Football pitch
  const line = (w, d, x, z) => kit.box(m.line, w, 0.03, d, x, 0, z)
  for (const s of [-1, 1]) {
    await rest()
    line(HALF_X * 2, 0.12, CX, CZ + s * HALF_Z)
    line(0.12, HALF_Z * 2, CX + s * HALF_X, CZ)
    line(0.12, 22, CX + s * (HALF_X - 11), CZ)
    line(11, 0.12, CX + s * (HALF_X - 5.5), CZ - 11)
    line(11, 0.12, CX + s * (HALF_X - 5.5), CZ + 11)
    goal(kit, m, CX + s * HALF_X, CZ, s)
  }
  line(0.12, HALF_Z * 2, CX, CZ)
  for (let i = 0; i < 48; i++) {
    await rest()
    const a = (i / 48) * Math.PI * 2
    kit.box(m.line, 0.12, 0.03, 0.98, CX + Math.cos(a) * 7.3, 0, CZ + Math.sin(a) * 7.3, -a)
  }

  await rest()
  // Stand on the far side, floodlights at the corners
  for (let i = 0; i < 6; i++) kit.box(i % 2 ? m.concrete : m.pinkWall, 52, 0.45 * (i + 1), 0.95, CX, 0, CZ - 36 - i * 0.95)
  kit.box(m.white, 54, 0.25, 6.4, CX, 6.6, CZ - 40)
  for (let i = 0; i < 8; i++) kit.box(m.white, 0.25, 6.6, 0.25, CX - 26 + i * 7.43, 0, CZ - 42.4)
  for (const side of [-1, 1]) {
    await rest()
    for (const s of [-1, 1]) {
      // No mast at the corner where the walk comes in.
      if (side > 0 && s > 0) continue
      const x = CX + side * 44
      kit.cylinder(m.silver, 0.24, 18, x, 0, CZ + s * 37, { top: 0.12, sides: 10 })
      kit.box(m.dark, 3.4, 1.6, 0.3, x, 17.6, CZ + s * 37, x > CX ? -0.7 : 0.7)
      for (let i = 0; i < 8; i++) kit.box(m.flood, 0.5, 0.5, 0.36, x + ((i % 4) - 1.5) * 0.8 * Math.cos(0.7), 17.75 + (i >> 2) * 0.7, CZ + s * 37 + ((i % 4) - 1.5) * 0.8 * Math.sin(0.7) * Math.sign(x - CX), x > CX ? -0.7 : 0.7)
      kit.light([x, 18.3, CZ + s * 37], { color: NEUTRAL, power: 4200, reach: 88, towards: [-side * 0.62, -0.42, -s * 0.5], cut: 0.35, soft: 0.5, halo: 3 })
    }
  }

  const low = await kit.finishSlowly(rest)
  low.position.y = -DROP

  await rest()
  // Road level: trees around the edge, railing, and the way to the stairs
  const land = new Kit()
  const rnd = random(9)
  addTrees(land, plants, [
    ...Array.from({ length: 24 }, (_, i) => ({ x: -166 + i * 7 + rnd() * 6, z: GROUND.z1 - 3 - rnd() * 14, height: 8 + rnd() * 9 })),
    ...Array.from({ length: 11 }, (_, i) => ({ x: GROUND.x0 - 3 - rnd() * 7, z: -440 - i * 11 - rnd() * 7, height: 8 + rnd() * 9 })),
    ...Array.from({ length: 10 }, (_, i) => ({ x: -152 + i * 12 + rnd() * 6, z: -441 + rnd() * 3, height: 9 + rnd() * 5 })),
  ])
  await rest()
  // Roadside trees in the strip with the lamp posts, clear of the lamps and the stairs
  const roadside = [-32, -39.5, -46.5, -54, -66, -74, -82.5, -97, -106, -115, -125, -136, -147, -158]
  addTrees(land, plants, roadside.map((x, i) => ({ x, z: (i ? -457.4 : -459) + (i % 2) * 0.5, height: 8.8 + ((i * 5) % 4) * 0.8 })))
  addPlants(land, m.leafDense, plants.bush, [-35.5, -43, -50.5, -58, -70, -78, -87].map((x, i) => place(x, 0, -458.2, i, 0.75 + (i % 3) * 0.12)))
  await rest()
  addBoard(land, m, 'beyond')
  land.box(m.paving, 8, 0.09, 6.3, STAIR_X, -0.07, -457.35)
  for (const s of [-1, 1]) land.box(m.concrete, 0.26, 0.22, 5.8, STAIR_X + s * 4.12, -0.05, -457.2)
  await rest()
  for (const [x0, x1] of [[-164, STAIR_X - 4.3], [STAIR_X + 4.3, -5.2]]) {
    await rest()
    for (const y of [0.5, 1]) land.box(m.green, x1 - x0, 0.06, 0.06, (x0 + x1) / 2, y, GROUND.z0 - 0.15)
    const n = Math.round((x1 - x0) / 2.4)
    for (let i = 0; i <= n; i++) land.box(m.green, 0.08, 1.05, 0.08, x0 + ((x1 - x0) * i) / n, 0, GROUND.z0 - 0.15)
  }
  // Brick posts end the railing
  for (const x of [GROUND.x0 + 0.4, GROUND.x1]) land.box(m.brick, 0.6, 1.2, 0.6, x, 0, GROUND.z0 - 0.15).box(m.concrete, 0.76, 0.12, 0.76, x, 1.2, GROUND.z0 - 0.15)
  for (const x of [-34, -60, -90]) lampPost(land, m, x, -456.2, 1)

  const group = new Group()
  group.add(low, await land.finishSlowly(rest))
  return group
}
