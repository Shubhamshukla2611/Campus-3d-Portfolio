import { Kit, place } from '../kit'
import { addHedge, addPalms, addTrees } from '../plants'
import { addPlants } from '../scatter'
import { lampPost } from './avenue'
import { addSign } from './sign'

const FLOORS = 9
const STOREY = 3.05
const HEIGHT = FLOORS * STOREY + 0.8

function balcony(kit, m, x, y, z, w, d) {
  kit.box(m.concrete, w, 0.18, d, x, y, z)
  for (const s of [-1, 1]) {
    kit.box(m.balcony, w, 0.5, 0.1, x, y + 0.18, z + s * (d / 2 - 0.05))
    kit.box(m.balcony, 0.1, 0.5, d, x + s * (w / 2 - 0.05), y + 0.18, z)
    for (const h of [0.9, 1.15]) {
      kit.box(m.black, w, 0.04, 0.04, x, y + h, z + s * (d / 2 - 0.05))
      kit.box(m.black, 0.04, 0.04, d, x + s * (w / 2 - 0.05), y + h, z)
    }
  }
}

// Two yellow towers joined by a recessed, open stair, with balconies stacked on the outer corners.
export function apartments(kit, m, x, z, facing = 0) {
  const b = new Kit()
  for (const s of [-1, 1]) {
    b.box(m.quarters, 8, HEIGHT, 14, s * 7, 0, 0)
    b.box(m.quarters, 3.2, HEIGHT - 1.2, 10, s * 12, 0, -1)
    b.box(m.grey, 8.8, 1.5, 14.8, s * 7, HEIGHT, 0)
    b.box(m.grey, 3.8, 1.3, 10.6, s * 12.2, HEIGHT - 1.2, -1)
  }
  b.box(m.hall, 6.4, HEIGHT - 0.4, 9, 0, 0, -1.6)
  b.box(m.quarters, 7, 2.6, 6, 0, HEIGHT - 0.4, -2)
  for (let f = 0; f < FLOORS; f++) {
    const y = f * STOREY + 0.4
    b.box(m.concrete, 6, 0.2, 2, 0, y, 3.4)
    b.box(m.balcony, 6, 0.6, 0.12, 0, y + 0.2, 4.3)
    for (const s of [-1, 1]) {
      b.box(m.dark, 1.5, 2.1, 0.1, s * 9.7, y + 0.15, 7.02)
      b.box(m.white, 1.7, 1.4, 0.1, s * 5, y + 0.9, 7.02).box(m.glass, 1.5, 1.2, 0.12, s * 5, y + 1, 7.04)
      if (f) balcony(b, m, s * 9.9, y, 7.7, 2.6, 1.5)
      b.box(m.dark, 0.1, 2.1, 1.5, s * 13.62, y + 0.15, 1.4)
      b.box(m.glass, 0.1, 1.2, 1.4, s * 13.62, y + 1, -3)
      if (f) balcony(b, m, s * 14.3, y, 1.4, 1.5, 2.6)
    }
  }
  kit.absorb(b, place(x, 0, z, facing))
}

export async function buildQuarters({ m, plants, rest }) {
  const kit = new Kit()

  // The road ends in a cross road: the ground to the left, the staff quarters to the right
  const Z = -450.3
  kit.box(m.asphalt, 260, 0.1, 7.6, 0, -0.068, Z)
  kit.kerb(m, -130, -446.4, -4, -446.4).kerb(m, 4, -446.4, 130, -446.4).kerb(m, -130, -454.2, -26, -454.2).kerb(m, -18, -454.2, 130, -454.2)
  for (let x = -126; x < 128; x += 6) kit.box(m.line, 2.6, 0.1, 0.14, x, -0.058, Z)

  await rest()
  // Direction board facing the walker at the junction
  for (const s of [-1, 1]) kit.box(m.dark, 0.16, 3.5, 0.16, s * 1.75, 0, -456.4)
  kit.box(m.dark, 3.5, 2, 0.12, 0, 1.3, -456.4)
  const board = { background: '#2b2021', color: '#f6efe2', size: 0.5 }
  addSign(kit, '← SPORTS GROUND', 3.3, 0.86, place(0, 2.78, -456.32), board)
  addSign(kit, 'STAFF QUARTERS →', 3.3, 0.86, place(0, 1.82, -456.32), { ...board, background: '#c9492f' })

  await rest()
  apartments(kit, m, 34, -481)
  await rest()
  apartments(kit, m, 70, -486)
  await rest()
  apartments(kit, m, 52, -516)
  await rest()
  apartments(kit, m, 104, -482)

  await rest()
  // Boundary wall with a gateway
  for (const [x0, x1] of [[11, 24], [31, 125]]) {
    await rest()
    kit.box(m.cream, x1 - x0, 1.7, 0.3, (x0 + x1) / 2, 0, -459)
    kit.box(m.concrete, x1 - x0, 0.18, 0.5, (x0 + x1) / 2, 1.7, -459)
  }
  kit.box(m.cream, 0.3, 1.7, 66, 11, 0, -492).box(m.concrete, 0.5, 0.18, 66, 11, 1.7, -492)
  for (const x of [24, 31]) kit.box(m.maroon, 0.9, 3.1, 0.9, x, 0, -459).box(m.concrete, 1.2, 0.22, 1.2, x, 3.1, -459)
  kit.box(m.asphalt, 6, 0.1, 18, 27.5, -0.072, -462.5)
  addSign(kit, 'STAFF QUARTERS', 6.4, 0.85, place(19.6, 1.05, -458.83), { size: 0.66 })

  await rest()
  addHedge(kit, m, plants.lowHedge, 12.5, -457.4, 23, -457.4)
  addHedge(kit, m, plants.lowHedge, 32.5, -457.4, 70, -457.4)
  await rest()
  addPalms(kit, m, plants, [[21, -465.5], [47, -466]])
  addPlants(kit, m.leaf, plants.fanPalm, [place(8.4, 0, -458, 1, 1.4), place(15, 0, -463, 2, 1.6)])
  addPlants(kit, m.leafDense, plants.bush, [[7, -462, 1.1], [8.2, -467, 1.2], [14, -468, 1.3], [40, -464, 1.2], [55, -465, 1.3], [-4.5, -457.6, 0.8], [4.6, -457.8, 0.8]].map(([x, z, s]) => place(x, 0, z, x, s)))
  await rest()
  addTrees(kit, plants, [
    { x: 6.5, z: -474, height: 11 }, { x: 15.5, z: -476, height: 9 }, { x: 6, z: -487, height: 12 }, { x: 52, z: -470, height: 9 }, { x: 7, z: -500, height: 12 },
    { x: 88, z: -470, height: 11 }, { x: 16, z: -498, height: 11 }, { x: 5, z: -514, height: 13 }, { x: 22, z: -508, height: 12 },
    { x: 30, z: -440, height: 11 }, { x: 44, z: -441, height: 12 }, { x: 60, z: -439, height: 11 }, { x: 78, z: -441, height: 12 },
  ])
  lampPost(kit, m, 7, -445.6, -1)
  lampPost(kit, m, 17, -455.2, 1)
  lampPost(kit, m, 40, -455.2, 1)
  return kit.finishSlowly(rest)
}
