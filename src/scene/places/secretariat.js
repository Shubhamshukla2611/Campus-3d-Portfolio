import {
  CircleGeometry, CylinderGeometry, LatheGeometry, MeshStandardMaterial, PlaneGeometry, Shape, ShapeGeometry, SphereGeometry, Vector2,
} from 'three'
import { Kit, place } from '../kit'
import { signTexture } from '../materials'
import { addHedge } from '../plants'
import { addPlants } from '../scatter'
import { bowlLamp } from './pathside'
import { weather } from '../surface'
import { NEUTRAL } from '../lamps'

// Floor of the porch above the road
const FLOOR = 0.45

// Arched roof from z0 to z1 on two trussed beams. The eaves are at height y, x = ±half.
function vault(b, m, z0, z1, y, posts) {
  const [r, half] = [3.3, 2.7]
  const spread = Math.asin(half / r)
  const centre = y - Math.cos(spread) * r
  const length = z1 - z0
  const roof = new CylinderGeometry(r, r, length, 18, 1, true, -spread, spread * 2).rotateX(-Math.PI / 2).rotateZ(Math.PI)
  // The barrel's open arc has to look up, whichever way the turn above leaves it.
  roof.computeBoundingBox()
  if (roof.boundingBox.max.y < r * 0.9) roof.rotateZ(Math.PI)
  b.add(m.canopy, roof, place(0, centre, (z0 + z1) / 2))

  const ribs = Math.round(length / 1.1)
  for (let i = 0; i <= ribs; i++) {
    const z = z0 + (length * i) / ribs
    for (let k = 0; k < 10; k++) {
      const [p, q] = [k, k + 1].map((n) => -spread + (n * spread * 2) / 10)
      b.strut(m.brown, [Math.sin(p) * r, centre + Math.cos(p) * r, z], [Math.sin(q) * r, centre + Math.cos(q) * r, z], i % ribs ? 0.035 : 0.06)
    }
  }
  for (const s of [-1, 1]) {
    const x = s * 2.42
    for (const h of [y - 0.02, y - 0.4]) b.strut(m.brown, [x, h, z0], [x, h, z1], 0.045, 6)
    const steps = Math.round(length / 0.45)
    for (let i = 0; i < steps; i++) {
      const [a, c] = [z0 + (length * i) / steps, z0 + (length * (i + 1)) / steps]
      b.strut(m.brown, [x, i % 2 ? y - 0.02 : y - 0.4, a], [x, i % 2 ? y - 0.4 : y - 0.02, c], 0.022, 4)
    }
    b.box(m.brown, 0.07, 0.14, length, s * half, y - 0.1, (z0 + z1) / 2)
    for (const z of posts) b.cylinder(m.rust, 0.15, y - 0.3, x, 0, z, { sides: 16 })
  }
  for (const z of posts) b.strut(m.brown, [-2.42, y - 0.4, z], [2.42, y - 0.4, z], 0.035)
  return { r, half, spread, centre }
}

function doorway(b, m, eave, arch) {
  // Brick piers with a deep, dark recess between them
  for (const s of [-1, 1]) {
    b.box(m.brick, 1, 3.9, 1.5, s * 2.75, 0, 0.75)
    b.box(m.brick, 0.18, 3, 1.1, s * 2.16, FLOOR, 0.75)
  }
  b.box(m.dark, 4.5, 3.4, 0.1, 0, FLOOR, 0.12)
  // Pale wall that fills the arch under the roof
  const gable = new Shape()
  gable.absarc(0, arch.centre - eave, arch.r - 0.05, Math.PI / 2 + arch.spread, Math.PI / 2 - arch.spread, true)
  b.add(m.band, new ShapeGeometry(gable, 24), place(0, eave, 1.56))
  b.box(m.band, 5.4, 0.36, 0.1, 0, eave - 0.32, 1.5)

  const text = signTexture(1024, 224, '#dccb98', (ctx, w, h) => {
    const sheen = ctx.createLinearGradient(0, 0, w, h)
    sheen.addColorStop(0, '#c9b57c')
    sheen.addColorStop(0.5, '#efe3bb')
    sheen.addColorStop(1, '#c4ae74')
    ctx.fillStyle = sheen
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#1d2a4d'
    ctx.font = '800 80px "Anek Latin Variable", sans-serif'
    ctx.fillText("VICE CHANCELLOR'S", w / 2, 68)
    ctx.fillText('SECRETARIAT', w / 2, 160)
  })
  b.box(m.brown, 4.3, 0.98, 0.12, 0, 2.62, 1.28)
  b.add(weather(new MeshStandardMaterial({ map: text, roughness: 0.45 }), 'paint'), new PlaneGeometry(4.16, 0.86), place(0, 3.11, 1.35))
  for (const s of [-1, 1]) b.add(m.emblem, new CircleGeometry(0.33, 32), place(s * 1.68, 3.11, 1.36))

  // Sliding glass in the middle, a carved screen on each side
  const top = 2.6
  b.box(m.staffed, 1.9, top - FLOOR, 0.06, 0, FLOOR, 0.5)
  for (const x of [-0.98, 0, 0.98]) b.box(m.silver, 0.07, top - FLOOR, 0.1, x, FLOOR, 0.52)
  for (const s of [-1, 1]) {
    b.box(m.silver, 0.04, 0.6, 0.06, s * 0.13, 1.2, 0.6)
    for (let i = 0; i <= 5; i++) b.box(m.brown, 0.035, top - FLOOR, 0.05, s * (1.06 + i * 0.2), FLOOR, 0.54)
    for (let j = 0; j <= 10; j++) b.box(m.brown, 1.04, 0.035, 0.05, s * 1.56, FLOOR + (j * (top - FLOOR - 0.035)) / 10, 0.54)
    for (let i = 0; i < 5; i++) for (let j = i % 2; j < 10; j += 2) b.box(m.brown, 0.1, 0.11, 0.045, s * (1.16 + i * 0.2), FLOOR + 0.06 + j * 0.212, 0.54)
  }
  b.box(m.lamp, 1.6, 0.04, 0.12, 0, 2.55, 1)
  for (const x of [-0.45, 0.45]) b.light([x, 2.5, 1.02], { color: NEUTRAL, power: 4.2, reach: 9, cut: 0, soft: 0.7, day: 0.5 })
}

// Balanced pebbles, pale and dark by turns
function pebbles(b, m, x, z, base) {
  b.box(m.granite, 0.9, base, 0.9, x, 0, z)
  let y = base
  for (let i = 0; i < 9; i++) {
    const r = 0.36 - i * 0.026
    const h = r * 0.72
    b.add(i % 2 ? m.slate : m.pebble, new SphereGeometry(1, 18, 12), place(x + Math.sin(i * 2.1) * 0.07, y + h * 0.92, z + Math.cos(i * 1.7) * 0.05, i, [r, h, r * 0.86], 0, Math.sin(i * 2.6) * 0.28))
    y += h * 1.72
  }
}

function garden(kit, b, m, plants, at) {
  const inBed = (list) => list.map(([x, y, z, turn = 0, scale = 1]) => place(x, y, z, turn, scale).premultiply(at))
  // Low brick planter in front of the wall, on both sides of the steps
  b.box(m.brick, 4.6, 0.38, 0.22, -5.7, 0, 6.1).box(m.marble, 4.8, 0.07, 0.34, -5.7, 0.38, 6.1)
  b.box(m.turfDark, 4.6, 0.3, 5.9, -5.7, 0, 3.05)
  b.box(m.brick, 2.6, 0.38, 0.22, 4.9, 0, 5.2).box(m.marble, 2.8, 0.07, 0.34, 4.9, 0.38, 5.2)
  b.box(m.turfDark, 2.6, 0.3, 5, 4.9, 0, 2.6)

  // Polished steel tulip buds on thin stalks
  const bud = new LatheGeometry([[0, 0], [0.07, 0.03], [0.125, 0.12], [0.13, 0.2], [0.085, 0.31], [0.03, 0.41], [0, 0.48]].map(([x, y]) => new Vector2(x, y)), 12)
  for (const [x, z, h] of [[-4, 5.6, 0.75], [-4.4, 5.1, 1.05], [-4.75, 5.6, 0.62], [-5.1, 5.2, 0.98], [-5.5, 5.65, 0.7], [-5.8, 5.1, 1.12], [-6.2, 5.6, 0.66], [-6.6, 5.2, 0.95], [-7, 5.6, 0.72], [-7.4, 5.2, 1.02]]) {
    b.cylinder(m.silver, 0.016, h, x, 0.3, z, { sides: 6 })
    b.add(m.steel, bud, place(x, 0.28 + h, z, x))
  }
  const flowers = new CircleGeometry(0.06, 6)
  kit.instances(flowers, m.marigold, inBed(Array.from({ length: 70 }, (_, i) => [-3.6 - ((i * 0.618) % 1) * 4.3, 0.42 + (i % 4) * 0.03, 5.45 + ((i * 0.37) % 1) * 0.5, i])).map((matrix) => matrix.multiply(place(0, 0, 0, 0, 1, -1))), { cast: false })

  // Trees clipped into clouds
  for (const [x, z, s] of [[-7.2, 3.9, 1], [-5.6, 2, 0.85]]) {
    const pads = [[0, 1.75, 0, 0.62], [0.72, 1.12, 0.2, 0.46], [-0.7, 1, 0.1, 0.5], [0.1, 0.72, 0.6, 0.36]]
    b.cylinder(m.bark, 0.07 * s, 1.7 * s, x, 0.2, z, { top: 0.04 * s, sides: 8 })
    for (const [px, py, pz] of pads.slice(1)) b.strut(m.bark, [x, (py - 0.25) * s + 0.2, z], [x + px * s, py * s + 0.2, z + pz * s], 0.03 * s)
    addPlants(kit, m.leafDense, plants.clipped, inBed(pads.map(([px, py, pz, r], i) => [x + px * s, py * s + 0.15, z + pz * s, i * 2, [r * s, r * s * 0.62, r * s]])))
  }
  addPlants(kit, m.leaf, plants.fanPalm, inBed([[5.3, 0.2, 2.2, 1, 0.95]]))
  const bed = new Kit()
  addHedge(bed, m, plants.lowHedge, -3.9, 4.3, -7.9, 4.3)
  addHedge(bed, m, plants.lowHedge, -3.9, 3.2, -6.4, 3.2)
  addHedge(bed, m, plants.lowHedge, 3.8, 4.4, 6, 4.4)
  bed.group.applyMatrix4(at)
  kit.group.add(bed.group)

  const pots = [[3.2, 7.1], [-3.2, 7.1]]
  for (const [x, z] of pots) b.cylinder(m.terracotta, 0.2, 0.38, x, 0.03, z, { top: 0.29, sides: 14 })
  addPlants(kit, m.leaf, plants.spiky, inBed(pots.map(([x, z]) => [x, 0.36, z, x * 3, 1.05])))
}

// The Vice Chancellor's Secretariat: a porch under two stepped arched roofs, its garden, and the doors behind.
// The front faces +z before `at` puts it against a wall.
export async function addSecretariat(kit, m, plants, at, rest) {
  const b = new Kit()
  const low = vault(b, m, 0.9, 6, 3.95, [2.3])
  vault(b, m, 5.2, 9.6, 4.35, [8.9])
  doorway(b, m, 3.95, low)

  b.box(m.paving, 6, FLOOR, 5.4, 0, 0, 2.7)
  await rest()
  for (let i = 0; i < 3; i++) {
    await rest()
    b.box(m.riser, 5.6, FLOOR - i * 0.15 - 0.03, 0.36, 0, 0, 5.4 + 0.18 + i * 0.36)
    b.box(m.step, 5.66, 0.03, 0.4, 0, FLOOR - i * 0.15 - 0.03, 5.4 + 0.19 + i * 0.36)
  }
  for (const s of [-1, 1]) {
    await rest()
    for (const h of [0.55, 0.9]) b.strut(m.silver, [s * 2.75, FLOOR + h, 5.3], [s * 2.75, h - 0.02, 6.5], 0.025, 8)
    b.cylinder(m.silver, 0.03, 0.95, s * 2.75, FLOOR, 5.3, { sides: 8 }).cylinder(m.silver, 0.03, 0.9, s * 2.75, 0, 6.5, { sides: 8 })
  }
  pebbles(b, m, -3.75, 2, 0.5)
  pebbles(b, m, 3.75, 3.4, 0.5)

  await rest()
  bowlLamp(b, m, -4.6, 3.75)

  garden(kit, b, m, plants, at)
  kit.absorb(b, at)
}
