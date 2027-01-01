import { Kit, place, random } from '../kit'
import { addHedge, addTrees } from '../plants'
import { addPlants } from '../scatter'
import { prism } from './lawnblock'
import { addFlowers, bannerPole, bowlLamp } from './pathside'

const STOREY = 3.6
const WALK_Z = -239

// A window under its white lintel, now and then with an air conditioner on the sill.
function window(b, m, x, y, w, cooled) {
  b.box(m.green, w, 1.62, 0.1, x, y, 0.02)
  b.box(m.pane, w - 0.12, 1.5, 0.1, x, y + 0.06, 0.05)
  b.box(m.green, 0.06, 1.5, 0.14, x, y + 0.06, 0.05).box(m.green, w, 0.06, 0.14, x, y + 1.06, 0.05)
  b.box(m.whitewash, w + 0.24, 0.12, 0.34, x, y - 0.12, 0.14)
  if (!cooled) return
  b.box(m.paint, 0.68, 0.46, 0.5, x + w * 0.12, y + 0.02, 0.28)
  for (let i = 0; i < 4; i++) b.box(m.grey, 0.56, 0.03, 0.01, x + w * 0.12, y + 0.11 + i * 0.08, 0.535)
}

// Red mass with a white band at every floor. The outline runs along the front from left to right, then back.
// doorway: the side whose ground floor has no windows, because one goes in there
async function mass(b, m, outline, floors, seed, rest, { pairs = true, doorway = -1 } = {}) {
  const rnd = random(seed)
  const height = floors * STOREY + 0.9
  prism(b, m.warmBrick, outline, height, 0)
  for (const [i, [x0, z0]] of outline.entries()) {
    await rest()
    const [x1, z1] = outline[(i + 1) % outline.length]
    const length = Math.hypot(x1 - x0, z1 - z0)
    const wall = new Kit()
    for (let f = 1; f <= floors; f++) wall.box(m.whitewash, length + 0.12, 0.85, 0.16, 0, f * STOREY - 0.85, 0.02)
    wall.box(m.whitewash, length + 0.2, 0.2, 0.36, 0, height, 0)
    if (pairs && length > 3) {
      const groups = Math.max(1, Math.floor(length / 5.6))
      const double = length > 4.4
      for (let g = 0; g < groups; g++) {
        const cx = ((g + 0.5) / groups - 0.5) * length
        for (let f = 0; f < floors; f++) {
          for (const dx of double ? [-0.98, 0.98] : [0]) {
            const cooled = rnd() < 0.5
            if (f || i !== doorway) window(wall, m, cx + dx, f * STOREY + 0.98, 1.56, cooled)
          }
        }
        // White box that hangs over the top windows
        if (double) wall.box(m.whitewash, 4.7, 2.3, 0.75, cx, height - 1.3, 0.36)
      }
    }
    b.absorb(wall, place((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(z0 - z1, x1 - x0)))
  }
}

// Open white frame on a roof terrace
function pergola(b, m, x, y, z, w = 2.6, h = 2.7) {
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) b.box(m.whitewash, 0.3, h, 0.3, x + (dx * (w - 0.3)) / 2, y, z + (dz * (w - 0.3)) / 2)
  b.box(m.whitewash, w, 0.45, w, x, y + h, z)
}

// Glass doors in a white frame under a canopy with a red edge, in a wall that faces +z at the given depth
function entrance(b, m, x, y, z) {
  b.box(m.whitewash, 2.76, 1.86, 0.2, x, y, z + 0.06).box(m.staffed, 2.5, 1.76, 0.08, x, y, z + 0.14)
  for (const dx of [-1.25, -0.62, 0, 0.62, 1.25]) b.box(m.silver, 0.07, 1.76, 0.14, x + dx, y, z + 0.15)
  for (const dx of [-0.13, 0.13]) b.box(m.silver, 0.04, 0.5, 0.06, x + dx, y + 0.75, z + 0.24)
  b.box(m.whitewash, 4.3, 0.2, 2, x, y + 1.95, z + 1).box(m.redPaint, 4.36, 0.34, 0.1, x, y + 1.88, z + 2.02)
}

// Beside the lawn: the wall steps forward twice, and its near corner is cut off. Front +z.
async function mainSchool(m, rest) {
  const b = new Kit()
  await mass(b, m, [[-13.6, -12], [-13.6, -4.4], [-10, -0.6], [-7.6, 0], [0, 0], [0, 0.8], [7.4, 0.8], [7.4, 1.6], [15, 1.6], [15, -12]], 4, 5, rest)
  for (const [x, z] of [[-0.12, 0.1], [7.28, 0.9], [-7.5, 0.12]]) b.cylinder(m.grey, 0.07, 14.4, x, 0, z, { sides: 8 })
  b.box(m.warmBrick, 5.4, 3.2, 6, 11, 15.3, -5).box(m.whitewash, 5.8, 0.3, 6.4, 11, 18.5, -5)
  // Ground-floor doorway at the right, with its grille and ramp rail
  b.box(m.hall, 1.5, 2.3, 0.1, 13.4, 0.1, 1.72).box(m.whitewash, 2, 0.14, 1, 13.4, 2.5, 2.1)
  for (const y of [0.45, 0.75, 1.05]) b.strut(m.silver, [10.6, y, 5.4], [15, y, 5.4], 0.022, 6)
  for (let x = 10.6; x <= 15; x += 1.1) b.cylinder(m.silver, 0.03, 1.08, x, 0, 5.4, { sides: 8 })
  return b
}

// Across the side path: an eight-sided tower, a set-back wing that steps down in terraces, and a low link.
async function farSchool(m, rest) {
  const b = new Kit()
  const [cx, cz, r] = [-13, -6.4, 7]
  const corner = Array.from({ length: 8 }, (_, i) => {
    const a = Math.PI * (1.125 - i / 4)
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]
  })
  await mass(b, m, corner, 4, 9, rest, { doorway: 2 })
  await mass(b, m, [[-7.5, -13], [-7.5, -3.4], [-0.6, -3.4], [-0.6, -13]], 4, 12, rest)
  await mass(b, m, [[-0.6, -13], [-0.6, -5], [5.6, -5], [5.6, -13]], 3, 15, rest)
  await mass(b, m, [[5.6, -13], [5.6, -6.6], [11, -6.6], [11, -13]], 2, 16, rest)
  prism(b, m.warmBrick, corner.map(([x, z]) => [cx + (x - cx) * 0.8, cz + (z - cz) * 0.8]), 2.4, 15.2)
  pergola(b, m, -5.6, 15.3, -6)
  pergola(b, m, -2.2, 15.3, -6.4)
  pergola(b, m, 3.8, 11.7, -7.4, 2.6, 2.4)
  // Stair that climbs the terraces
  for (let i = 0; i < 9; i++) b.box(m.whitewash, 0.62, 0.4 + i * 0.4, 1.3, 8.6 - i * 0.6, 8.1, -7.6)
  // The entrance at the end of the side path: steps up to a landing before the doors, under a canopy
  const [door, wall] = [-12, 0.07]
  b.box(m.whitewash, 3.9, 0.9, 1.75, door, 0, wall + 0.85)
  for (let i = 0; i < 5; i++) b.box(m.whitewash, 3.9, 0.15 * (i + 1), 0.36, door, 0, 3.37 - i * 0.36)
  for (const s of [-1, 1]) b.box(m.whitewash, 0.22, 1.5, 1.8, door + s * 2.02, 0, wall + 0.9)
  entrance(b, m, door, 0.9, wall)
  return b
}

// Wing at the back that joins the two, with an open passage on its first floor.
async function linkWing(m, rest) {
  const b = new Kit()
  await mass(b, m, [[-12, -8], [-12, 0], [12, 0], [12, -8]], 3, 21, rest)
  await mass(b, m, [[-5, -8], [-5, 1.2], [0.4, 1.2], [0.4, -8]], 4, 22, rest, { doorway: 1 })
  b.box(m.whitewash, 4.4, 0.16, 1.7, -2.3, 0, 2)
  entrance(b, m, -2.3, 0.16, 1.2)
  pergola(b, m, 5, 11.7, -3)
  return b
}

// Paving that leaves the main path between the two blocks, held by white walls that rise in steps.
function sidePath(kit, m) {
  kit.box(m.paving, 32, 0.1, 3.6, 19.6, -0.05, WALK_Z)
  // At its end a small square in front of the doors of the wing at the back
  kit.box(m.paving, 5.4, 0.1, 8.6, 38.3, -0.05, -241.5)
  kit.box(m.concrete, 5.6, 0.24, 0.22, 38.2, -0.04, -245.9).box(m.concrete, 0.22, 0.24, 5, 35.5, -0.04, -243.4).box(m.concrete, 5.4, 0.24, 0.22, 38.3, -0.04, -237.1)
  kit.box(m.concrete, 20.1, 0.24, 0.22, 25.5, -0.04, WALK_Z - 1.9).box(m.concrete, 13.9, 0.24, 0.22, 28.65, -0.04, WALK_Z + 1.9)
  kit.box(m.tactile, 0.45, 0.1, 5.4, 1.5, -0.05, -231.4, Math.PI / 2)
  for (const s of [-1, 1]) kit.box(m.concrete, 11.5, 0.24, 0.22, 9.7, -0.04, WALK_Z + s * 1.9)
  for (const [x, w, h] of [[15.2, 2.6, 1.1], [17.6, 2.4, 1.9], [20.2, 3, 2.7]]) kit.box(m.whitewash, w, h, 0.4, x, 0, WALK_Z + 2.2)
  kit.box(m.whitewash, 0.4, 1.1, 3, 14, 0, WALK_Z + 3.7)
  // Raised porch by the cut corner of the main block
  kit.box(m.whitewash, 5.6, 1.5, 4, 19.4, 0, WALK_Z + 4.4)
  kit.box(m.whitewash, 5.8, 0.7, 4.4, 19.4, 4.3, WALK_Z + 4.4)
  for (const [x, z] of [[17, 2.8], [17, 5.9], [21.6, 2.8]]) kit.cylinder(m.whitewash, 0.24, 2.8, x, 1.5, WALK_Z + z, { sides: 14 })
}

async function garden(kit, m, plants, rest) {
  const rnd = random(23)
  kit.box(m.turf, 12.6, 0.08, 34, 10.4, -0.05, -219.6)

  const beds = []
  const clump = (x, z, n, spread, color) => {
    for (let i = 0; i < n; i++) beds.push([x + (rnd() - 0.5) * spread, z + (rnd() - 0.5) * spread, 0.8 + rnd() * 0.6, color])
  }
  for (let z = -205; z > -236.5; z -= 0.75) if (rnd() > 0.3) clump(4.9, z, 2, 0.7, rnd() < 0.55 ? '#f5b81c' : '#fbfaf4')
  for (let x = 6; x < 13; x += 0.7) clump(x, WALK_Z + 2.7, 3, 0.7, '#f2a516')
  for (const [x, z] of [[7.6, -212], [8.4, -219], [7.4, -226.5], [10.6, -232]]) clump(x, z, 14, 2, '#fbfaf4')
  await rest()
  addFlowers(kit, m, plants, beds, { bloom: 0.055 })
  await rest()

  addTrees(kit, plants, [
    { x: 9.4, z: -226.6, height: 6.4 }, { x: 8, z: -219.8, height: 5 }, { x: 11.6, z: -230.4, height: 4.6 }, { x: 10.6, z: -213, height: 5.2 },
    { x: 7.8, z: -206.6, height: 8.6 }, { x: 13, z: -207.5, height: 6 }, { x: 14.6, z: -222.5, height: 5 },
    { x: 11, z: -244.6, height: 5.8 }, { x: 15, z: -248, height: 6.8 }, { x: 18.6, z: -243.8, height: 5 }, { x: 31, z: -243.4, height: 7 }, { x: 34, z: -235.6, height: 6.4 },
  ])
  await rest()
  // Bushes cut to a cone, and loose ones by the wall
  addPlants(kit, m.leafDense, plants.bush, [
    [8.2, 0.3, -216, 0.62, 1.1], [10.2, 0, -216.6, 0.7, 0.8], [13.6, 0, -227, 0.9, 0.8], [14.8, 0, -215, 0.8, 0.9], [14.4, 0, -231.6, 0.8, 0.8], [12.4, 0, -210.6, 0.8, 0.7],
    [6.6, 0, -243.2, 0.8, 0.7], [8.4, 0, -242.8, 0.9, 0.7], [13, 0, -243, 0.8, 0.8], [6, 0, -245.4, 0.7, 0.7],
  ].map(([x, y, z, r, h], i) => place(x, y, z, i, [r, h, r])))
  addHedge(kit, m, plants.lowHedge, 5.4, WALK_Z - 2.7, 13, WALK_Z - 2.7)

  for (const [x, z] of [[5.6, -213], [6.4, -224.6], [7.2, -236], [12.4, -241.6]]) bowlLamp(kit, m, x, z, 4)
  await rest()
  bannerPole(kit, m, 5.3, -208.5)
  await rest()
  bannerPole(kit, m, 7.6, -243.6)
  // Litter bin on its post
  kit.box(m.green, 0.42, 0.5, 0.36, 5.7, 0.35, -211).box(m.dark, 0.3, 0.12, 0.38, 5.7, 0.62, -211).box(m.green, 0.1, 0.35, 0.1, 5.7, 0, -211)
  // Dark notice stand
  kit.box(m.dark, 0.08, 2, 1.1, 9.4, 0.5, -223).box(m.black, 0.12, 0.5, 0.12, 9.4, 0, -223)
}

// Brick planter with bushes clipped to balls, at the foot of the library steps.
function planter(kit, m, plants) {
  const [x, z] = [-4.9, -236.8]
  kit.box(m.warmBrick, 3.2, 0.95, 3.2, x, 0, z).box(m.riser, 3.5, 0.14, 3.5, x, 0.95, z).box(m.soil, 2.7, 0.05, 2.7, x, 1.08, z)
  addPlants(kit, m.leafDense, plants.clipped, [
    [0.8, 0.25, 0.8, 0.5, 0.62], [-0.2, 0.35, 0.9, 0.56, 0.6], [0.75, 0.3, -0.4, 0.55, 0.66], [-0.75, 0.3, -0.1, 0.55, 0.6], [0.05, 0.05, 0.2, 0.75, 0.5], [-0.5, 0.2, -0.9, 0.5, 0.6],
  ].map(([dx, dy, dz, r, h], i) => place(x + dx, 1 + dy, z + dz, i, [r, h, r])))
  const pots = [[-2.9, -235.6], [-2.8, -236.7], [-2.9, -237.8]]
  for (const [px, pz] of pots) kit.cylinder(m.terracotta, 0.17, 0.34, px, 0, pz, { top: 0.25, sides: 14 })
  addPlants(kit, m.leaf, plants.spiky, pots.map(([px, pz]) => place(px, 0.28, pz, pz, 1)))
}

// What stands across the path from the library.
export async function buildSchools({ m, plants, emblem, rest }) {
  const kit = new Kit()
  const facingPath = -Math.PI / 2
  await kit.absorbSlowly(await mainSchool(m, rest), place(17.6, 0, -219.6, facingPath), rest)
  await rest()
  await kit.absorbSlowly(await farSchool(m, rest), place(25, 0, -258, facingPath), rest)
  await rest()
  await kit.absorbSlowly(await linkWing(m, rest), place(41, 0, -240, facingPath), rest)
  await rest()
  sidePath(kit, m)
  await rest()
  await emblem // see path.js
  await garden(kit, m, plants, rest)
  await rest()
  planter(kit, m, plants)
  return kit.finishSlowly(rest)
}
