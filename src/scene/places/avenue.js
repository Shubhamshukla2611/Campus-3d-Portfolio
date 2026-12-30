import { Kit, place } from '../kit'
import { addHedge, addPalms, addTrees } from '../plants'
import { addPlants } from '../scatter'
import { campusBlock } from './block'
import { addBoard } from './boards'
import { edge } from './kerbs'
import { WARM } from '../lamps'
import { addMedian } from './median'

export function lampPost(kit, m, x, z, side) {
  kit.cylinder(m.green, 0.1, 0.5, x, 0, z, { sides: 10 })
  kit.cylinder(m.green, 0.05, 4.2, x, 0, z, { sides: 8 })
  kit.strut(m.green, [x, 4.1, z], [x + side * 0.7, 4.35, z], 0.03)
  kit.cylinder(m.green, 0.32, 0.08, x + side * 0.7, 4.5, z, { top: 0.1, sides: 14 })
  kit.cylinder(m.lampShade, 0.1, 0.3, x + side * 0.7, 4.2, z, { top: 0.28, sides: 14 })
  kit.light([x + side * 0.7, 4.25, z], { color: WARM, power: 62, reach: 15, halo: 1.5 })
}

export async function buildAvenue({ m, plants, rest }) {
  const kit = new Kit()
  const from = -23.6
  const to = -71
  kit.box(m.road, 13.8, 0.1, 49, 0, -0.08, -47.4)
  edge(kit, m, [[-7, from], [-7, to]], 0.5)
  edge(kit, m, [[7, to], [7, from]], 0.5)
  await rest()
  await addMedian(kit, m, plants, -23.8, -65.6, rest)
  await rest()
  addHedge(kit, m, plants.lowHedge, -7.7, from - 1, -7.7, to)
  addHedge(kit, m, plants.lowHedge, 7.7, from - 1, 7.7, to)
  addHedge(kit, m, plants.tallHedge, -9.1, from - 3, -9.1, to)

  await rest()
  // The first one stands behind the board
  addPalms(kit, m, plants, Array.from({ length: 7 }, (_, i) => [-11.8 + (i % 2) * 0.5, -36.6 - i * 5.6]))
  await rest()
  addTrees(kit, plants, [
    { x: 12.6, z: -33, height: 12 }, { x: 13.6, z: -42, height: 11 }, { x: 12.8, z: -55, height: 12.5 }, { x: 14.6, z: -66, height: 11 },
    { x: 21, z: -38, height: 14 }, { x: 19, z: -52, height: 13 }, { x: 24, z: -62, height: 13 },
    { x: -16.4, z: -36, height: 9 }, { x: -16.6, z: -60, height: 9 },
  ])
  await rest()
  const bushes = Array.from({ length: 13 }, (_, i) => [9.7 + Math.sin(i * 3.3) * 0.5, -26 - i * 3.6, 0.9 + ((i * 7) % 5) * 0.13])
  addPlants(kit, m.leafDense, plants.bush, bushes.map(([x, z, s]) => place(x, 0, z, z, [s, s * 0.95, s])))
  await rest()
  for (let i = 0; i < 5; i++) {
    await rest()
    lampPost(kit, m, -10.1, -26.5 - i * 10.4, 1)
    lampPost(kit, m, 8.7, -26.5 - i * 10.4, -1)
  }

  await rest()
  addBoard(kit, m, 'about')
  await rest()
  await campusBlock(kit, m, { x: -27, z: -46, length: 40, depth: 14, facing: Math.PI / 2 }, rest)
  return kit.finishSlowly(rest)
}
