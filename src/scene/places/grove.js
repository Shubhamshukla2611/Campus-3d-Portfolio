import { CylinderGeometry } from 'three'
import { place, random } from '../kit'
import { addTrees } from '../plants'
import { addPlants } from '../scatter'
import { addFlowers } from './pathside'
import { besideSeated, buildSeated } from './seated'

const PLAZA_Z = -88

// The round bed with the three seated figures, on the edge of the plaza
const TURN = 2.69
const SEATED = place(Math.sin(TURN) * 20.9, 0, PLAZA_Z + Math.cos(TURN) * 20.9, TURN - Math.PI)

// Round white wall around a stand of old trunks.
function raisedBed(kit, m, plants, x, z) {
  const [r, h] = [3.9, 0.82]
  kit.add(m.whitewash, new CylinderGeometry(r, r + 0.06, h, 48), place(x, h / 2, z))
  kit.cylinder(m.soil, r - 0.24, 0.04, x, h, z, { sides: 48 })
  const rnd = random(37)
  const beds = []
  for (let i = 0; i < 95; i++) {
    const a = rnd() * Math.PI * 2
    const d = 1.5 + Math.sqrt(rnd()) * (r - 2)
    beds.push([x + Math.sin(a) * d, z + Math.cos(a) * d, 0.8 + rnd() * 0.6, rnd() < 0.6 ? '#f39a1c' : '#f6d02c'])
  }
  addFlowers(kit, m, plants, beds, { y: h - 0.02 })
  const pots = Array.from({ length: 11 }, (_, i) => (i / 11) * Math.PI * 2).map((a) => [x + Math.sin(a) * (r - 0.14), z + Math.cos(a) * (r - 0.14), a])
  for (const [px, pz] of pots) kit.cylinder(m.terracotta, 0.12, 0.24, px, h, pz, { top: 0.18, sides: 12 })
  addPlants(kit, m.leaf, plants.spiky, pots.map(([px, pz, a]) => place(px, h + 0.18, pz, a * 5, 0.7)))
}

// The corner between the lotus plaza, the lawn and the main path.
export async function addGrove(kit, m, plants, rest) {
  await buildSeated(kit, m, plants, SEATED, rest)
  await rest()
  const [bx, bz] = [19, -112]
  raisedBed(kit, m, plants, bx, bz)
  addTrees(kit, plants, [
    { x: bx - 1, z: bz + 0.5, height: 13.5, turn: 0.4 }, { x: bx + 1.1, z: bz + 0.7, height: 12.4, turn: 2.6 }, { x: bx + 0.2, z: bz - 1.1, height: 14.6, turn: 4.4 },
    { x: 7.8, z: -116, height: 10, turn: 2 },
  ])

  // Hedges follow the kerb of the plaza on both sides of the figures, with pots at their foot
  const along = (from, to, n, r) => Array.from({ length: n }, (_, i) => {
    const a = from + ((to - from) * (i + 0.5)) / n
    return [Math.sin(a) * r, PLAZA_Z + Math.cos(a) * r, a]
  })
  const hedge = (from, to, n, r) => along(from, to, n, r).map(([x, z, a]) => place(x, 0, z, a + Math.PI / 2, [1, 1.05, (Math.abs(to - from) * r) / n / 1.5]))
  addPlants(kit, m.leafDense, plants.lowHedge, hedge(1.68, 2.18, 7, 19.1))
  // Three clipped balls end the flower bed beside the path.
  addPlants(kit, m.leafDense, plants.clipped, [[2.835, 0.4], [2.88, 0.5], [2.925, 0.42]].map(([a, r]) => place(Math.sin(a) * 19.1, 0, PLAZA_Z + Math.cos(a) * 19.1, a, [r, r * 1.25, r])))
  addPlants(kit, m.leafDense, plants.medianHedge, [...hedge(1.72, 2.14, 6, 20.3)])
  const pots = [...along(2.8, 2.84, 1, 18.55), ...along(1.7, 2.16, 7, 18.5)]
  for (const [x, z] of pots) kit.cylinder(m.terracotta, 0.16, 0.32, x, 0, z, { top: 0.24, sides: 14 })
  addPlants(kit, m.leaf, plants.croton, pots.filter((_, i) => i % 3 === 0).map(([x, z, a]) => place(x, 0.26, z, a * 9, 0.9)))
  addPlants(kit, m.leaf, plants.spiky, pots.filter((_, i) => i % 3).map(([x, z, a]) => place(x, 0.26, z, a * 9, 0.95)))

  await rest()
  // Petunias between the two round beds
  const rnd = random(58)
  const petunias = Array.from({ length: 90 }, () => {
    const t = rnd()
    return [13.6 + t * 3.4 + rnd() * 0.6, -106.2 - t * 1.8 - rnd() * 1.4, 0.75 + rnd() * 0.5, ['#ffffff', '#f7d3e4', '#d94f92', '#c02f6e'][Math.floor(rnd() * 4)]]
  }).filter(([x, z]) => !besideSeated(SEATED, x, z))
  addFlowers(kit, m, plants, petunias, { bloom: 0.065 })

  addPlants(kit, m.leaf, plants.fanPalm, [place(15, 0, -110.6, 1, 1.2)])
  addPlants(kit, m.leafDense, plants.bush, [[15.8, -112.4, 1], [24, -110.6, 1.1], [23.6, -114, 1.2], [14.6, -116, 1.1], [18, -117.6, 1.1], [11, -117, 1.1], [7.4, -113.4, 0.8]].map(([x, z, s]) => place(x, 0, z, x, s)))
}
