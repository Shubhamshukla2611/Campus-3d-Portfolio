import { CylinderGeometry, ExtrudeGeometry, Group, RingGeometry, Shape, TorusGeometry, Vector3 } from 'three'
import { Kit, place, random } from '../kit'
import { addTrees } from '../plants'
import { buildCanteen } from './canteen'
import { addSign } from './sign'
import { PASSAGE, STAIR_HEAD } from './underpass'
import { WARM } from '../lamps'
import { airTime, drops, plume, splash, strands, waterDisc, waterMaterial } from '../water'

function heritageLamp(kit, m, x, z) {
  kit.cylinder(m.black, 0.22, 0.6, x, 0, z, { top: 0.12, sides: 10 })
  kit.cylinder(m.black, 0.06, 3.6, x, 0.5, z, { sides: 8 })
  for (const s of [-1, 1]) {
    kit.strut(m.black, [x, 3.7, z], [x + s * 0.55, 3.85, z], 0.03)
    kit.cylinder(m.lampShade, 0.12, 0.34, x + s * 0.55, 3.85, z, { top: 0.18, sides: 8 })
    kit.light([x + s * 0.55, 4, z], { color: WARM, power: 26, reach: 13, cut: -0.5, soft: 0.5, halo: 1.1 })
    kit.cylinder(m.black, 0.22, 0.16, x + s * 0.55, 4.19, z, { top: 0.03, sides: 8 })
  }
}

// Low pink wall with a pierced lattice.
function jaali(kit, m, x0, x1, z) {
  const n = Math.round((x1 - x0) / 2.4)
  const w = (x1 - x0) / n
  kit.box(m.pinkWall, x1 - x0, 0.3, 0.3, (x0 + x1) / 2, 0, z).box(m.pinkWall, x1 - x0, 0.16, 0.36, (x0 + x1) / 2, 1.2, z)
  for (let i = 0; i <= n; i++) kit.box(m.pinkWall, 0.32, 1.5, 0.38, x0 + i * w, 0, z)
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 6; k++) {
      const a = x0 + i * w + 0.16 + (k * (w - 0.32)) / 6
      const b = a + (w - 0.32) / 6
      for (const [y0, y1] of [[0.3, 0.75], [0.75, 1.2]]) {
        kit.strut(m.pinkWall, [a, y0, z], [b, y1, z], 0.035, 4)
        kit.strut(m.pinkWall, [b, y0, z], [a, y1, z], 0.035, 4)
      }
    }
  }
}

// A round table on a post, with three curved benches round it
function roundTable(kit, m, x, z, turn) {
  kit.cylinder(m.concrete, 0.24, 0.66, x, 0, z, { top: 0.16, sides: 16 }).cylinder(m.slat, 0.62, 0.07, x, 0.66, z, { sides: 32 })
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * Math.PI * 2) / 3
    const seat = new Shape()
    seat.absarc(0, 0, 1.36, a - 0.62, a + 0.62, false)
    seat.absarc(0, 0, 1.02, a + 0.62, a - 0.62, true)
    kit.add(m.slat, new ExtrudeGeometry(seat, { depth: 0.07, bevelEnabled: false, curveSegments: 10 }), place(x, 0.47, z, 0, 1, -Math.PI / 2))
    for (const d of [-0.42, 0.42]) kit.box(m.concrete, 0.24, 0.4, 0.16, x + Math.cos(a + d) * 1.19, 0, z - Math.sin(a + d) * 1.19, a + d)
  }
}

function kiosk(kit, m, x, z, text, stripes) {
  kit.box(stripes[0], 3.4, 1, 3.4, x, 0, z)
  kit.box(m.dark, 3.1, 1.3, 3.1, x, 1, z)
  for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box(m.white, 0.14, 1.4, 0.14, x + a * 1.6, 1, z + b * 1.6)
  kit.box(stripes[0], 3.7, 0.7, 3.7, x, 2.35, z)
  for (let i = 0; i < 8; i++) {
    const at = new Kit().box(stripes[i % 2], 0.46, 0.05, 1.3, 0, 0, 0)
    kit.absorb(at, place(x - 1.62 + i * 0.463, 2.2, z + 2.3, 0, 1, 0.35))
    const side = new Kit().box(stripes[i % 2], 0.46, 0.05, 1.3, 0, 0, 0)
    kit.absorb(side, place(x - 2.3, 2.2, z - 1.62 + i * 0.463, -Math.PI / 2, 1, 0.35))
  }
  const colours = { background: '#f3efe4', color: '#23282b', size: 0.62 }
  addSign(kit, text, 3.3, 0.55, place(x, 2.7, z + 1.87), colours)
  addSign(kit, text, 3.3, 0.55, place(x - 1.87, 2.7, z, -Math.PI / 2), colours)
}

// The round fountain: a jet over two marble bowls that spill into each other, and a ring of nozzles in the pool.
const POOL = 0.5 // height of the water
const JETS = 16
const JET_RING = 2.72
function runningFountain(m, fx, fz) {
  const centre = new Kit()
  centre.cylinder(m.marble, 0.55, 0.7, fx, 0.1, fz, { top: 0.35, sides: 20 })
  centre.cylinder(m.marble, 0.3, 0.22, fx, 0.8, fz, { top: 1.3, sides: 28 })
  centre.cylinder(m.marble, 0.16, 0.8, fx, 1, fz, { sides: 14 })
  centre.cylinder(m.marble, 0.15, 0.16, fx, 1.75, fz, { top: 0.7, sides: 24 })
  // Pipe with upright nozzles, as in the real pool
  centre.add(m.brown, new TorusGeometry(JET_RING, 0.028, 8, 72), place(fx, POOL + 0.012, fz, 0, 1, Math.PI / 2))
  centre.cylinder(m.brown, 0.03, 0.05, fx, 1.91, fz, { sides: 10 })

  const around = (n, turn = 0) => Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2
    return [Math.sin(a), Math.cos(a), i]
  })
  const rnd = random(47)
  const [threads, spray] = [[], []]
  // Thin arcs from the ring towards the middle
  const landing = 1.95
  const from = POOL + 0.13
  for (const [sx, sz, i] of around(JETS)) {
    const [x, z] = [fx + sx * JET_RING, fz + sz * JET_RING]
    centre.cylinder(m.brown, 0.016, 0.12, x, POOL, z, { top: 0.011, sides: 8 })
    const up = 4.35 + rnd() * 0.16
    const time = airTime(up, from - POOL)
    const inwards = -(JET_RING - landing) / time
    threads.push({ origin: [x, from, z], speed: [sx * inwards, up, sz * inwards], life: [time, rnd(), 0.0105, 0.34] })
    for (let k = 0; k < 7; k++) {
      const off = () => (rnd() - 0.5) * 0.22
      spray.push({ origin: [x, from, z], speed: [sx * inwards + off(), up * (0.95 + rnd() * 0.06), sz * inwards + off()], life: [time, rnd(), 0.0045 + rnd() * 0.004, 0.2] })
    }
    spray.push(...splash([fx + sx * landing, POOL, fz + sz * landing], { count: 7, seed: 100 + i }))
  }
  // The bowls run over: threads of water all round, falling from rim to rim
  for (const [n, rim, y, floor, radius] of [[44, 0.7, 1.905, 1.03, 0.0085], [84, 1.3, 1.015, POOL, 0.0095]]) {
    for (const [sx, sz, i] of around(n)) {
      const turn = (rnd() - 0.5) * 0.09
      const [dx, dz] = [sx + sz * turn, sz - sx * turn]
      const out = 0.24 + rnd() * 0.16
      const time = airTime(0, y - floor)
      threads.push({ origin: [fx + dx * rim, y, fz + dz * rim], speed: [dx * out, 0, dz * out], life: [time, rnd(), radius * (0.6 + rnd()), 0.1 + rnd() * 0.5] })
      if (i % 2) spray.push(...splash([fx + dx * (rim + out * time), floor, fz + dz * (rim + out * time)], { count: 3, high: 0.06, seed: n * 7 + i }))
    }
  }
  spray.push(...plume([fx, 1.96, fz], 0.62, { count: 420, spread: 0.4, size: 0.0105, seed: 9, drop: 0.04 }))

  const marble = '#cfc7c0'
  const pool = waterMaterial({
    at: [fx, POOL, fz], radius: 3.35, depth: 0.38, column: 0.46, bed: '#86ab98', wall: '#4c6a5f', columnColor: marble, absorb: [1.25, 0.4, 0.42], murk: '#3f6558',
    spouts: [JETS, landing, 0, 0.55], curtain: [1.39, 0.8],
    bodies: [{ size: [0.44, 0.45, 0.35, 0.82], color: '#a8a19a' }, { size: [0.3, 0.8, 1.3, 1.02], color: '#8d8781' }],
  })
  const lower = waterMaterial({ at: [fx, 1.03, fz], radius: 1.4, depth: 0.03, column: 0.16, bed: marble, columnColor: marble, absorb: [0.9, 0.3, 0.3], curtain: [0.83, 0.7], bodies: [{ size: [0.16, 1, 0.16, 1.76], color: '#a8a19a' }, { size: [0.15, 1.75, 0.7, 1.91], color: '#8d8781' }] })
  const upper = waterMaterial({ at: [fx, 1.92, fz], radius: 0.8, depth: 0.03, bed: marble, absorb: [0.9, 0.3, 0.3], curtain: [0.12, 1] })

  const centrepiece = new Group()
  centrepiece.add(centre.finish(), waterDisc(lower, [fx, 1.03, fz], 1.29, 40), waterDisc(upper, [fx, 1.92, fz], 0.69, 32), strands(threads), drops(spray))
  const group = new Group()
  group.add(waterDisc(pool, [fx, POOL, fz], 3.36), centrepiece)
  const water = { centre: new Vector3(fx, POOL + 0.35, fz), radius: 4, sight: 45, surroundings: 17, screen: 30.6, materials: [pool, lower, upper], centrepiece }
  return { group, water }
}

export async function buildPlaza({ m, plants, rest }) {
  const kit = new Kit()
  const from = -311.8
  const to = -342.6
  // The passage under the bridge comes up here, so the slabs start on both sides of it and behind it.
  const start = PASSAGE.z1
  // The fountain stands well back, with open ground between it and the steps.
  const [fx, fz] = [0, -333]
  kit.box(m.paving, 46, 0.1, start - to, 0, -0.07, (start + to) / 2)
  for (const s of [-1, 1]) kit.box(m.paving, 23 - 5.18, 0.1, from + 0.6 - start, s * (23 + 5.18) / 2, -0.07, (from + 0.6 + start) / 2)
  // Stone edge towards the grass
  kit.box(m.concrete, 0.3, 0.26, start - to, 23.1, -0.05, (start + to) / 2).box(m.concrete, 0.3, 0.26, start - to, -23.1, -0.05, (start + to) / 2)
  // Two red bands lead to the fountain and on to the hostels, crossed by others
  for (const x of [-3.1, 3.1]) kit.box(m.pinkPaving, 1.25, 0.1, start - to, x, -0.056, (start + to) / 2)
  for (const z of [-316.6, -324.4]) kit.box(m.pinkPaving, 21.4, 0.1, 1.1, 0, -0.058, z)
  kit.box(m.pinkPaving, 21.4, 0.1, 1.1, 0, -0.058, fz)
  // The path parts around the fountain in the middle of the plaza
  for (const [a, b] of [[STAIR_HEAD, fz + 5], [fz - 5, to]]) kit.box(m.tactile, 0.45, 0.1, a - b, -1.35, -0.052, (a + b) / 2)
  // Each ring lies a few millimetres above the slabs it crosses; at the same height the two would flicker.
  kit.add(m.pinkPaving, new RingGeometry(5.5, 7.4, 64), place(fx, 0.044, fz, 0, 1, -Math.PI / 2))
  await rest()
  const guide = new RingGeometry(4.85, 5.3, 96)
  const { position, uv } = guide.attributes
  // Its ribs run along the ring, as they do along the path
  for (let i = 0; i < uv.count; i++) {
    await rest()
    const [x, y] = [position.getX(i), position.getY(i)]
    uv.setXY(i, Math.hypot(x, y) - 4.85, (i % 97) * ((2 * Math.PI * 4.95) / 96))
  }
  kit.add(m.tactile, guide, place(fx, 0.052, fz, 0, 1, -Math.PI / 2))

  await rest()
  // Rim of the round fountain
  kit.add(m.grey, new CylinderGeometry(3.7, 3.8, 0.55, 48, 1, true), place(fx, 0.27, fz))
  for (let i = 0; i < 40; i++) {
    await rest()
    const a = (i / 40) * Math.PI * 2
    kit.box(m.basin, 0.5, 0.62, 0.62, fx + Math.sin(a) * 3.6, 0.02, fz + Math.cos(a) * 3.6, a + Math.PI / 2)
  }
  await rest()
  const fountain = runningFountain(m, fx, fz)
  kit.group.add(fountain.group)
  kit.group.userData.water = fountain.water

  await rest()
  // Round tables with curved benches along the right side, under the trees
  for (const [i, z] of [-315.8, -319.3, -322.8, -326.3, -329.8, -333.3].entries()) roundTable(kit, m, 11.2 + (i % 2) * 0.35, z, i * 0.7)

  await rest()
  buildCanteen(kit, m)
  await rest()
  kiosk(kit, m, 17.4, -319.5, 'JUICE', [m.blue, m.white])
  kiosk(kit, m, 18, -326.5, 'SNACKS', [m.redPaint, m.white])
  kiosk(kit, m, 17.4, -333.5, 'CHAI', [m.blue, m.white])

  await rest()
  jaali(kit, m, -20, -5.6, -341.6)
  jaali(kit, m, 5.6, 20, -341.6)
  for (const [x, z] of [[-9, -316.5], [8.8, -316.5], [-9, -337], [12.2, -339.8]]) heritageLamp(kit, m, x, z)

  await rest()
  // Road in front of the hostels
  kit.box(m.asphalt, 150, 0.1, 7.4, 0, -0.06, -346.6)
  kit.kerb(m, -75, -342.8, -4.2, -342.8).kerb(m, 4.2, -342.8, 75, -342.8)
  kit.kerb(m, -75, -350.4, -4.2, -350.4).kerb(m, 4.2, -350.4, 75, -350.4)
  for (let i = 0; i < 9; i++) kit.box(m.line, 0.5, 0.1, 6.4, -3.6 + i * 0.9, -0.045, -346.6)

  await rest()
  addTrees(kit, plants, [
    { x: 14.2, z: -317.6, height: 7.5 }, { x: 14, z: -324.6, height: 8.2 }, { x: 14.3, z: -331.6, height: 7.4 }, { x: 14.6, z: -338.4, height: 8 },
    { x: 23, z: -318, height: 12 }, { x: 24, z: -330, height: 11 }, { x: 25, z: -340, height: 12 }, { x: -34, z: -318, height: 12 }, { x: -36, z: -334, height: 12 },
  ])
  return kit.finishSlowly(rest)
}
