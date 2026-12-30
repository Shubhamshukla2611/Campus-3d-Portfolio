import { RingGeometry, SphereGeometry } from 'three'
import { Kit, place } from '../kit'
import { addClimber, addHedge, addTrees, banyanGeometry } from '../plants'
import { addPlants } from '../scatter'
import { lampPost } from './avenue'
import { brickTower } from './block'
import { addBoard } from './boards'
import { marbleSculpture } from './marble'
import { pavedPath } from './path'
import { addLoopBench } from './pathside'
import { addSign } from './sign'
import { APRON, buildUnderpass } from './underpass'

const TREE = [-9.4, -258]

// Where the path is crossed by one from the school on the right to the block on the left. The marble sculpture
// stands in the middle, on a small round of grass, and everybody walks around it.
const CROSS = -270
const [ISLAND, ROUND, ARM] = [1.2, 5.4, 1.6] // radius of the grass and of the paving round it, half the width of the side paths

// Flat ring with its texture in metres; along: the ribs of the tactile slabs follow the ring.
function flatRing(kit, material, r0, r1, y, along = false) {
  const g = new RingGeometry(r0, r1, 72)
  const { position, uv } = g.attributes
  for (let i = 0; i < uv.count; i++) {
    const [x, y2] = [position.getX(i), position.getY(i)]
    if (along) uv.setXY(i, Math.hypot(x, y2) - r0, ((i % 73) / 72) * Math.PI * (r0 + r1))
    else uv.setXY(i, x, y2)
  }
  kit.add(material, g, place(0, y, CROSS, 0, 1, -Math.PI / 2))
}

async function sculpture(kit, m, rest) {
  const mound = new SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2)
  const { uv, position } = mound.attributes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) * ISLAND, position.getZ(i) * ISLAND)
  kit.add(m.turf, mound, place(0, 0, CROSS, 0, [ISLAND, 0.26, ISLAND]))
  kit.kerbRing(m, 0, CROSS, ISLAND)
  // A block of rough cream stone on a thin slab
  kit.box(m.creamStone, 1.3, 0.16, 1, 0, 0.15, CROSS).box(m.creamStone, 1.16, 0.48, 0.84, 0, 0.31, CROSS)
  const tall = 1.9
  kit.absorb(await marbleSculpture(m, rest), place(0, 0.785, CROSS, 0, tall))
}

async function crossing(kit, m, rest) {
  const reach = 5.25
  // The block on the left is entered from this path, through a small porch.
  const porch = new Kit()
  porch.box(m.brick, 3.9, 3.3, 2.3, 0, 0, 1.15).box(m.white, 4.7, 0.26, 3.2, 0, 3.3, 1.5).box(m.riser, 2.6, 0.12, 0.5, 0, 0, 2.5)
  porch.box(m.white, 2.3, 2.62, 0.08, 0, 0.12, 2.3).box(m.staffed, 2.1, 2.5, 0.08, 0, 0.12, 2.33)
  for (const x of [-1.05, 0, 1.05]) porch.box(m.silver, 0.07, 2.5, 0.12, x, 0.12, 2.34)
  porch.box(m.silver, 2.1, 0.07, 0.12, 0, 2.2, 2.34)
  for (const x of [-0.14, 0.14]) porch.box(m.silver, 0.04, 0.6, 0.06, x, 0.95, 2.42)
  kit.absorb(porch, place(-25, 0, CROSS, Math.PI / 2))
  kit.box(m.paving, 7.6, 0.1, reach * 2, 0, -0.07, CROSS)
  flatRing(kit, m.paving, ISLAND - 0.1, ROUND, 0.043)
  // The tactile strip parts from its line and leads around the island
  flatRing(kit, m.tactile, 2, 2.45, 0.054, true)
  const edge = Math.sqrt(ROUND ** 2 - 3.96 ** 2)
  const side = Math.sqrt(ROUND ** 2 - (ARM + 0.16) ** 2)
  for (const s of [-1, 1]) {
    kit.box(m.tactile, 0.45, 0.1, reach - 1.72, -1.35, -0.048, CROSS + (s * (reach + 1.72)) / 2)
    const end = s < 0 ? 25 : 21.4
    kit.box(m.paving, end - 3.8, 0.1, ARM * 2, (s * (end + 3.8)) / 2, -0.07, CROSS)
    for (const d of [-1, 1]) {
      kit.box(m.concrete, 0.32, 0.27, reach - edge, s * 3.96, -0.05, CROSS + (d * (reach + edge)) / 2)
      kit.box(m.concrete, end - side, 0.24, 0.32, (s * (end + side)) / 2, -0.05, CROSS + d * (ARM + 0.16))
      const [a0, a1] = [Math.atan2(3.96, edge), Math.atan2(side, ARM + 0.16)]
      for (let i = 0; i < 4; i++) {
        const a = a0 + ((a1 - a0) * (i + 0.5)) / 4
        kit.box(m.concrete, 0.32, 0.255, (ROUND * (a1 - a0)) / 4 + 0.08, s * Math.sin(a) * ROUND, -0.05, CROSS + d * Math.cos(a) * ROUND, s * d * (a + Math.PI / 2))
      }
    }
  }
  await sculpture(kit, m, rest)
}

// White open grid over the path, between the glass entrances of two blocks.
function portal(kit, m, plants) {
  const [z0, z1] = [-280, -289]
  for (let x = -9; x <= 9.01; x += 2.25) kit.box(m.white, 0.24, 0.6, z0 - z1, x, 4.7, (z0 + z1) / 2)
  for (let z = z0; z >= z1; z -= 2.25) kit.box(m.white, 18.4, 0.55, 0.24, 0, 4.72, z)
  kit.box(m.white, 18.8, 0.95, 0.35, 0, 4.55, z0 + 0.1).box(m.white, 18.8, 0.95, 0.35, 0, 4.55, z1 - 0.1)
  for (const s of [-1, 1]) {
    for (const z of [-281, -288]) {
      kit.box(m.brick, 1, 4.6, 1, s * 5.2, 0, z)
      addClimber(kit, m, plants, place(s * 4.7, 0, z, (-s * Math.PI) / 2, [0.96, 3.9, 1]))
    }
    for (let i = 0; i < 4; i++) kit.box(m.step, 0.45, 0.16 * (i + 1), 13, s * (8.2 + i * 0.45), 0, -289)
    kit.box(m.porch, 4, 0.64, 13, s * 11.8, 0, -289)
    kit.box(m.white, 9, 6, 17, s * 18, 0, -289)
    kit.box(m.teal, 0.15, 3.5, 12, s * 13.45, 0.64, -289)
    for (let i = 0; i <= 6; i++) kit.box(m.white, 0.25, 3.5, 0.1, s * 13.4, 0.64, -295 + i * 2)
    kit.box(m.white, 0.25, 0.1, 12, s * 13.4, 2.8, -289)
    addSign(kit, s < 0 ? 'BLOCK C' : 'BLOCK D', 3.4, 0.6, place(s * 13.42, 5, -289, (-s * Math.PI) / 2), { background: '#7d2a33', color: '#f6efe2' })
  }
}

async function lowBridge(kit, m, plants, font, rest) {
  const z = -308
  kit.box(m.concrete, 96, 1, 7, 0, 3.7, z)
  for (const s of [-1, 1]) {
    await rest()
    kit.box(m.white, 96, 0.9, 0.25, 0, 4.7, z + s * 3.4)
  }
  await buildUnderpass(kit, m, plants, font, rest)
}

export async function buildWisdom({ m, plants, font, rest }) {
  const kit = new Kit()
  pavedPath(kit, m, -243, CROSS + 5.25)
  await rest()
  await crossing(kit, m, rest)
  pavedPath(kit, m, CROSS - 5.25, APRON)
  pavedPath(kit, m, APRON, -297, { left: false, right: false })
  // Where the paving widens its edge turns out to the steps on both sides.
  for (const s of [-1, 1]) kit.box(m.concrete, 4.15, s < 0 ? 0.3 : 0.24, 0.32, s * 6.05, -0.05, APRON + 0.16)
  await rest()
  const [tx, tz] = TREE
  kit.cylinder(m.riser, 5, 0.5, tx, 0, tz, { sides: 48 })
  kit.cylinder(m.step, 5.15, 0.12, tx, 0.5, tz, { sides: 48 })
  kit.cylinder(m.concrete, 2.6, 0.45, tx, 0.6, tz, { sides: 32 })
  await rest()
  const banyan = await banyanGeometry(rest)
  for (const g of banyan.wood) {
    await rest()
    kit.add(m.bark, g, place(tx, 0, tz))
  }
  addPlants(kit, m.leafDense, { shapes: [banyan.crown], tone: 0, turn: false }, [place(tx, 0, tz)])
  await rest()
  addBoard(kit, m, 'learning')
  // Name stone at the edge of the platform
  kit.box(m.riser, 2.1, 1.15, 0.35, -4.3, 0, -251.8, 0.35)
  addSign(kit, 'WISDOM TREE', 1.9, 0.6, place(-4.3, 0.68, -251.8, 0.35).multiply(place(0, 0, 0.185)), { background: '#5a2a24', color: '#f3d9a0', size: 0.6 })

  await rest()
  brickTower(kit, m, { x: -32, z: -281, length: 34, depth: 14, floors: 5, facing: Math.PI / 2 })
  await rest()
  portal(kit, m, plants)
  await rest()
  await lowBridge(kit, m, plants, font, rest)

  await rest()
  addHedge(kit, m, plants.lowHedge, 4.5, -243, 4.5, -264.6)
  addHedge(kit, m, plants.lowHedge, 4.5, -275.2, 4.5, -279.6)
  addHedge(kit, m, plants.lowHedge, -4.5, -275.2, -4.5, -279.6)
  await rest()
  addTrees(kit, plants, [
    { x: 14.5, z: -276.5, height: 8 }, { x: -20, z: -275.4, height: 10 }, { x: 12.4, z: -256.6, height: 6.6 },
  ])
  await rest()
  addPlants(kit, m.leafDense, plants.bush, [[-7, -274.6, 1], [-9.8, -276, 1.2], [7.4, -265.4, 1], [8.2, -274.8, 1.1], [9.6, -259.2, 0.9], [14.4, -260.4, 1.1], [15.6, -254.8, 0.8]].map(([x, z, s]) => place(x, 0, z, x, s)))
  // Three seats in a row on both sides, only after the crossing; nothing stands in front of the Wisdom Tree
  for (const z of [-276.4, -279, -281.6]) for (const s of [-1, 1]) {
    await rest()
    addLoopBench(kit, m, s * 3.25, z, (-s * Math.PI) / 2)
  }
  lampPost(kit, m, 5.6, -266, -1)
  lampPost(kit, m, -5.4, -274, 1)
  return kit.finishSlowly(rest)
}
