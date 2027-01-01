import { CatmullRomCurve3, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { profile } from '../../data/profile'
import { boards } from '../../data/route'
import { Kit, place, random } from '../kit'
import { addHedge, addTrees } from '../plants'
import { addPlants } from '../scatter'
import { lampPost } from './avenue'
import { brickTower } from './block'
import { addBoard } from './boards'
import { glassBlock } from './glassblock'
import { lawnBlock } from './lawnblock'
import { addBench, addFlowers, bannerPole, bowlLamp } from './pathside'
import { addSign } from './sign'

const HALF = 3.8

// Blue-grey slabs crossed by rosy bands, a tan tactile strip left of the middle and a pale stone edge.
export function pavedPath(kit, m, z0, z1, { left = true, right = true } = {}) {
  const length = z0 - z1
  const mid = (z0 + z1) / 2
  kit.box(m.paving, HALF * 2, 0.1, length, 0, -0.07, mid)
  for (let z = z0 - 3; z > z1 + 0.7; z -= 6) kit.box(m.rosePaving, HALF * 2, 0.1, 1.15, 0, -0.062, z)
  kit.box(m.tactile, 0.45, 0.1, length, -1.35, -0.052, mid)
  if (left) kit.box(m.concrete, 0.32, 0.3, length, -HALF - 0.16, -0.05, mid)
  if (right) kit.box(m.concrete, 0.32, 0.24, length, HALF + 0.16, -0.05, mid)
}

function swan(kit, m, x, z) {
  kit.box(m.concrete, 1.3, 0.8, 1.3, x, 0, z)
  kit.add(m.marble, new SphereGeometry(0.5, 20, 14), place(x, 1.2, z, 0, [1.35, 0.85, 0.8]))
  const neck = new CatmullRomCurve3([[-0.4, 1.3], [-0.95, 1.75], [-0.6, 2.3], [-0.85, 2.7], [-1.2, 2.5]].map(([a, b]) => new Vector3(x + a, b, z)))
  kit.add(m.marble, new TubeGeometry(neck, 24, 0.13, 10))
  kit.add(m.marble, new SphereGeometry(0.2, 14, 10), place(x - 1.2, 2.52, z, 0, [1.3, 0.85, 0.8]))
  for (const s of [-1, 1]) kit.add(m.marble, new SphereGeometry(0.5, 16, 10), place(x + 0.25, 1.45, z + s * 0.3, 0, [1.2, 0.7, 0.22], 0, 0.35))
}

// Seminar hall entrance on the right: a beamed white porch between slanted brick piers.
function eBlock(kit, m) {
  const z = -186
  brickTower(kit, m, { x: 27, z, length: 40, depth: 16, floors: 4, facing: -Math.PI / 2 })
  kit.box(m.concrete, 13.4, 0.45, 12, 12.2, 0, z)
  for (let i = 0; i < 2; i++) kit.box(m.step, 0.5, 0.15 * (i + 1), 12, 4.85 + i * 0.4, 0, z)
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 11; j++) kit.box((i + j) % 2 ? m.kerbDark : m.marble, 1.06, 0.02, 1.06, 6.4 + i * 1.08, 0.445, z - 5.4 + j * 1.08)
  }
  kit.box(m.white, 13, 0.3, 12.6, 12.4, 5.3, z)
  for (let i = 0; i < 9; i++) kit.box(m.white, 0.3, 0.75, 12.6, 6.4 + i * 1.5, 4.6, z)
  kit.box(m.white, 0.4, 1.5, 13.4, 5.9, 4.5, z)
  for (const s of [-1, 1]) {
    for (const px of [7, 13]) {
      const pier = new Kit().box(m.brick, 1.1, 5.2, 1.5, 0, 0, 0)
      kit.absorb(pier, place(px, 0, z + s * 5.4, 0, 1, s * 0.13))
    }
    kit.box(m.brick, 1.4, 0.9, 3, 6, 0, z + s * 7.8).box(m.capstone, 1.6, 0.1, 3.2, 6, 0.9, z + s * 7.8)
  }
  kit.box(m.glass, 0.2, 3.6, 10.4, 18.6, 0.45, z)
  for (let i = 0; i <= 5; i++) kit.box(m.silver, 0.3, 3.6, 0.08, 18.55, 0.45, z - 5 + i * 2)
  addSign(kit, 'SEMINAR HALL, E-BLOCK', 9.4, 0.85, place(5.68, 5.25, z, -Math.PI / 2), { background: '#7d2a33', color: '#f6efe2' })
  swan(kit, m, 5.6, z + 10.4)
}

function linkBridge(kit, m, z) {
  kit.box(m.white, 34, 0.5, 3.6, 0, 5, z)
  kit.box(m.white, 34, 0.4, 4, 0, 7.9, z)
  for (const s of [-1, 1]) {
    kit.box(m.white, 34, 0.95, 0.2, 0, 5.4, z + s * 1.7)
    for (let i = 0; i <= 14; i++) kit.box(m.white, 0.22, 1.6, 0.2, -16.8 + i * 2.4, 6.3, z + s * 1.7)
    for (const x of [-13, -5.6, 5.6, 13]) {
      kit.box(m.brick, 0.95, 5, 0.8, x, 0, z + s * 1.2)
      kit.box(m.white, 1.15, 0.25, 1, x, 4.75, z + s * 1.2)
    }
  }
}

function directionBoard(kit, m, at, rows) {
  const board = new Kit()
  for (const dx of [-0.95, 0.95]) board.box(m.brown, 0.1, 2.6, 0.1, dx, 0, 0)
  board.box(m.brown, 2.1, 1.35, 0.09, 0, 1.2, 0)
  kit.absorb(board, at)
  for (const [i, text] of rows.entries()) {
    addSign(kit, text, 1.9, 0.38, at.clone().multiply(place(0, 2.3 - i * 0.42, 0.06)), { background: '#5a3a2c', color: '#f6efe2', size: 0.62 })
  }
}

const PROJECTS = ['projects', 'projects-2', 'projects-3', 'projects-4']

// Whether a young tree would stand in front of a board or grow through it
const hides = (x, z) => PROJECTS.some((id) => {
  const { at } = boards[id]
  return x * at[0] > 0 && z > at[1] - 2.4 && z < at[1] + 5.5
})

// Planting, seats and lamps on both sides, up to the seminar hall.
async function verges(kit, m, plants, rest) {
  const [start, stop] = [-107, -192]
  addHedge(kit, m, plants.lowHedge, -5.5, start, -5.5, stop)
  addHedge(kit, m, plants.tallHedge, -7.4, start - 4, -7.4, -172)
  // On the right the hedge comes in lengths, behind the flowers
  for (let z = start - 9; z > -170; z -= 13) addHedge(kit, m, plants.lowHedge, 6.7, z, 6.7, z - 9)
  await rest()
  addHedge(kit, m, plants.lowHedge, 4.7, -194, 4.7, -202)

  const rnd = random(44)
  const beds = []
  for (let z = start; z > -174; z -= 0.42) {
    await rest()
    const patch = Math.floor((start - z) / 3.4) % 4
    for (const x of [4.75, 5.25, 5.75]) {
      if (rnd() < 0.16) continue
      const color = patch === 1 ? '#f08a1c' : patch === 3 ? '#f4cf2c' : '#fbfaf4'
      beds.push([x + (rnd() - 0.5) * 0.25, z + (rnd() - 0.5) * 0.25, 0.85 + rnd() * 0.5, color])
    }
  }
  addFlowers(kit, m, plants, beds, { bloom: 0.05 })

  const pots = []
  for (let z = start - 2; z > -176; z -= 3.6) pots.push([-4.55, z], [4.4, z - 1.7])
  await rest()
  for (const [x, z] of pots) kit.cylinder(m.terracotta, 0.17, 0.34, x, 0, z, { top: 0.25, sides: 14 })
  for (const [species, kind] of [[plants.spiky, 0], [plants.croton, 1]]) {
    await rest()
    addPlants(kit, m.leaf, species, pots.filter((_, i) => i % 5 === 3 === !!kind).map(([x, z]) => place(x, 0.28, z, z, 1)))
  }

  // Seats stand on the paving with their backs to the planting
  for (const [x, z] of [[-3.1, -129], [3.1, -112.6], [3.1, -143.4], [-3.1, -138], [3.1, -152.6], [-3.1, -160]]) addBench(kit, m, x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2)
  for (const [x, z] of [[-4.9, -113.4], [-4.9, -139], [4.9, -147], [-4.9, -169]]) bowlLamp(kit, m, x, z)
  // The projects, each on a board of its own. Seats, posts and trees leave the view of them free.
  await rest()
  for (const id of PROJECTS) {
    addBoard(kit, m, id)
    await rest()
  }
  addBoard(kit, m, 'journey')
  await rest()
  // Each pair of posts carries the name of a project
  const names = profile.projects.entries.map(({ banner }) => banner)
  for (const [i, z] of [-126.5, -140, -155.5, -169.5].entries()) {
    await rest()
    bannerPole(kit, m, 4.95, z, names[i])
  }
  for (const [i, z] of [-125.5, -141, -154.5, -166].entries()) {
    await rest()
    bannerPole(kit, m, -4.95, z, names[i])
  }
  await rest()
  for (const [x, z, s] of [[-5.4, -180, 1], [5.4, -203.4, -1]]) lampPost(kit, m, x, z, s)
  // Fire point
  kit.box(m.redPaint, 0.5, 0.65, 0.3, -6.4, 0.75, -117.5).box(m.paint, 0.34, 0.12, 0.01, -6.4, 1.08, -117.34).box(m.dark, 0.08, 0.8, 0.08, -6.4, 0, -117.5)

  // Young trees close to the path, so the buildings show above them
  const young = Array.from({ length: 28 }, (_, i) => {
    const s = i % 2 ? 1 : -1
    return { x: s * (8.3 + (i % 3) * 0.9 + rnd()), z: -111 - Math.floor(i / 2) * 4.6 - rnd() * 1.6, height: 4.7 + rnd() * 1.9 }
  })
  addTrees(kit, plants, [
    ...young.filter(({ x, z }) => (x < 0 || (z > -172 && z < -118)) && !hides(x, z)),
    { x: -11.5, z: -108.5, height: 10 }, { x: 12, z: -160, height: 8.5 }, { x: 11.6, z: -170, height: 8 }, { x: -11.6, z: -181, height: 9 }, { x: -12, z: -190, height: 10 },
  ])
  addPlants(kit, m.leafDense, plants.bush, [
    ...Array.from({ length: 11 }, (_, i) => place(8 + (i % 3) * 0.7, 0, -119.4 - i * 4.7, i, 0.6 + (i % 4) * 0.12)),
    ...Array.from({ length: 13 }, (_, i) => place(-9.4 - (i % 2) * 0.8, 0, -112 - i * 4.7, i * 2, 0.7 + (i % 3) * 0.14)),
  ])
}

export async function buildPath({ m, plants, emblem, rest }) {
  const kit = new Kit()
  pavedPath(kit, m, -105.8, -204, {})
  await rest()
  linkBridge(kit, m, -175)
  await rest()
  await lawnBlock(kit, m, 42, -141, rest)
  await rest()
  glassBlock(kit, m, place(-21.5, 0, -158, Math.PI / 2))
  await rest()
  eBlock(kit, m)
  await rest()
  // The banners along the path carry the emblem, whose picture may still be on its way.
  await emblem
  await verges(kit, m, plants, rest)

  await rest()
  directionBoard(kit, m, place(6.1, 0, -171.4, -0.3), ['LIBRARY', 'SEMINAR HALL', 'HOSTELS'])
  directionBoard(kit, m, place(-7.3, 0, -109.2, 0.42), ['LIBRARY', 'WISDOM TREE', 'HOSTELS'])
  return kit.finishSlowly(rest)
}
