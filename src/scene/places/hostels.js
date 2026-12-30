import { CatmullRomCurve3, ExtrudeGeometry, MeshStandardMaterial, PlaneGeometry, Shape, Vector3 } from 'three'
import { Kit, place } from '../kit'
import { muralTexture } from '../materials'
import { weather } from '../surface'
import { addTrees } from '../plants'
import { addPlants } from '../scatter'
import { lampPost } from './avenue'
import { addCars } from './cars'
import { addSign } from './sign'

const FLOORS = 10
const STOREY = 3.05
const HEIGHT = FLOORS * STOREY + 1.2
const FRONT = -358

// Slab with a railing, projecting towards +z from the wall at z.
function balcony(kit, m, x, y, z, w, reach) {
  kit.box(m.cream, w, 0.2, reach, x, y, z + reach / 2)
  kit.box(m.grey, w, 0.55, 0.12, x, y + 0.2, z + reach - 0.06)
  for (const h of [0.95, 1.15]) kit.box(m.black, w, 0.04, 0.04, x, y + h, z + reach - 0.06)
  for (const s of [-1, 1]) kit.box(m.grey, 0.12, 0.55, reach, x + s * (w / 2 - 0.06), y + 0.2, z + reach / 2)
}

// Open stairs up the outer side, in front of the balconies: from a landing at the outer edge each flight climbs one
// floor towards the tower. x is where the flight starts, y the level it starts from, z the wall side.
function flight(kit, m, x, y, z) {
  const [run, wide, steps] = [3.5, 1.05, 14]
  const [tread, rise] = [run / steps, STOREY / steps]
  const mid = z + wide / 2
  const front = z + wide - 0.05
  kit.box(m.cream, 1.5, 0.2, wide, x + 0.7, y, mid).box(m.cream, 1.1, 0.2, wide, x - run - 0.5, y + STOREY, mid)
  for (let i = 0; i < steps; i++) kit.box(m.cream, tread + 0.02, rise + 0.2, wide, x - (i + 0.5) * tread, y + 0.2 + i * rise - 0.2, mid)
  // Black railing: along the landing, up the flight and round the open end
  const at = (t, h) => [x - run * t, y + 0.2 + STOREY * t + h, front]
  for (const h of [0.35, 0.65, 0.95]) {
    kit.strut(m.black, at(0, h), at(1, h), h > 0.9 ? 0.032 : 0.018, 5)
    kit.box(m.black, 1.45, 0.04, 0.04, x + 0.72, y + 0.18 + h, front).box(m.black, 0.04, 0.04, wide, x + 1.42, y + 0.18 + h, mid)
    kit.box(m.black, 1.05, 0.04, 0.04, x - run - 0.5, y + STOREY + 0.18 + h, front)
  }
  for (let i = 0; i <= 7; i++) kit.strut(m.black, at(i / 7, 0), at(i / 7, 0.95), 0.016, 4)
  for (const dx of [0.36, 0.72, 1.08, 1.42]) kit.strut(m.black, [x + dx, y + 0.2, front], [x + dx, y + 1.15, front], 0.016, 4)
}

// The same shapes on the other side of the road
function mirrored(piece) {
  // Seen in a mirror a triangle runs the other way round, so two of its corners change places.
  const turned = (list, size, sign) => list.map((_, i) => {
    const corner = Math.floor(i / size)
    const source = corner - (corner % 3) + [0, 2, 1][corner % 3]
    return list[source * size + (i % size)] * (i % size ? 1 : sign)
  })
  return { position: turned(piece.position, 3, -1), normal: turned(piece.normal, 3, -1), uv: turned(piece.uv, 2, 1) }
}

// Seen from the front with the road at x = 0 and the tower running away towards +x.
async function tower(kit, m, rest) {
  const inner = 9
  const w = 17
  const depth = 17
  const cx = inner + w / 2
  const cz = FRONT - depth / 2
  kit.box(m.hostel, w, HEIGHT, depth, cx, 0, cz)
  kit.box(m.maroon, w + 0.24, 3, depth + 0.24, cx, 0, cz)
  kit.box(m.grey, w + 0.4, 0.55, depth + 0.4, cx, HEIGHT - 0.1, cz)
  await rest()
  kit.box(m.hostel, 5, 3.2, 6, cx, HEIGHT, cz)
  kit.box(m.grey, 5.4, 0.3, 6.4, cx, HEIGHT + 3.2, cz)
  // Tall panel nearest the road; the mural hangs here
  kit.box(m.hostel, 6.2, HEIGHT + 1.6, 1.4, inner + 3.1, 0, FRONT + 0.5)
  kit.box(m.grey, 6.5, 0.4, 1.7, inner + 3.1, HEIGHT + 1.6, FRONT + 0.5)
  await rest()
  kit.box(m.maroon, 6.4, 3, 1.6, inner + 3.1, 0, FRONT + 0.5)
  // Fins between the balconies
  for (const dx of [9.45, 11.95, 14.45, 16.8]) kit.box(m.hostel, 0.5, HEIGHT + 0.5, 1.3, inner + dx, 0, FRONT + 0.6)

  for (let f = 0; f < FLOORS; f++) {
    await rest()
    const y = f * STOREY + 0.5
    // Open stairwell
    kit.box(m.hall, 2.7, 2.1, 0.12, inner + 7.8, y + 0.9, FRONT + 0.02)
    kit.box(m.cream, 2.9, 0.95, 0.3, inner + 7.8, y, FRONT + 0.2)
    if (f) {
      // Tall slots by the road, small square windows by the stairs
      if (f % 3) kit.box(m.cream, 0.95, 2.3, 0.06, inner + 0.95, y + 0.4, FRONT + 1.22).box(m.dark, 0.75, 2.1, 0.08, inner + 0.92, y + 0.5, FRONT + 1.23)
      kit.box(m.grey, 0.8, 0.75, 0.06, inner + 5.4, y + 1.1, FRONT + 1.22).box(m.hall, 0.66, 0.6, 0.08, inner + 5.4, y + 1.17, FRONT + 1.23)
    }
    // Rooms with balconies
    for (const dx of [10.7, 13.2, 15.6]) {
      kit.box(m.dark, 1.7, 2.2, 0.1, inner + dx, y + 0.15, FRONT + 0.03)
      kit.box(m.glass, 0.7, 1.2, 0.12, inner + dx + 0.4, y + 1.05, FRONT + 0.04)
      if (f) balcony(kit, m, inner + dx, y, FRONT, 1.95, 1.05)
    }
    // Side that faces the road
    for (let i = 0; i < 4; i++) {
      const z = FRONT - 2.4 - i * 4.1
      kit.box(m.white, 0.1, 1.4, 1.5, inner - 0.02, y + 0.8, z)
      kit.box(m.glass, 0.12, 1.2, 1.3, inner - 0.04, y + 0.9, z)
      kit.box(m.cream, 0.55, 0.12, 1.9, inner - 0.27, y + 2.3, z)
    }
  }
  // Wing that steps down floor by floor on the outer side
  for (let i = 0; i < 5; i++) {
    await rest()
    const floors = FLOORS - 1 - i * 2
    if (floors < 1) break
    const x = inner + w + 1.9 + i * 3.8
    const h = floors * STOREY + 0.6
    kit.box(m.hostel, 3.8, h, depth - 3, x, 0, cz - 1.5)
    kit.box(m.grey, 4, 0.6, depth - 2.8, x, h, cz - 1.5)
    kit.box(m.maroon, 3.9, 3, depth - 2.8, x, 0, cz - 1.5)
    for (let f = 0; f < floors; f++) {
      const y = f * STOREY + 0.5
      kit.box(m.dark, 1, 2.1, 0.1, x - 0.7, y + 0.15, FRONT - 2.98)
      kit.box(m.glass, 1.1, 1.1, 0.1, x + 0.7, y + 1.05, FRONT - 2.98)
      if (f) balcony(kit, m, x, y, FRONT - 3, 3.5, 1.9)
    }
  }
  // The outermost column that still has a floor carries the stairs there.
  await rest()
  for (let f = 1; f < FLOORS - 1; f++) {
    await rest()
    const column = Math.floor((FLOORS - 2 - f) / 2)
    flight(kit, m, inner + w + 1.9 + column * 3.8 + 0.7, f * STOREY + 0.5, FRONT - 1.08)
  }
}

function backTower(kit, m, x, z) {
  kit.box(m.hostel, 16, HEIGHT - 3, 20, x, 0, z)
  kit.box(m.grey, 16.4, 0.55, 20.4, x, HEIGHT - 3, z)
  kit.box(m.maroon, 16.2, 3, 20.2, x, 0, z)
  const s = Math.sign(x)
  for (let f = 0; f < FLOORS - 1; f++) {
    const y = f * STOREY + 0.5
    for (let i = 0; i < 5; i++) {
      kit.box(m.glass, 0.12, 1.3, 1.4, x - s * 8.02, y + 0.9, z - 8 + i * 4)
      kit.box(m.cream, 0.6, 0.14, 2, x - s * 8.2, y + 2.35, z - 8 + i * 4)
    }
    for (const dx of [-5, 0, 5]) kit.box(m.glass, 1.6, 1.3, 0.12, x + dx, y + 0.9, z + 10.02)
  }
}

function boundary(kit, m, s, name) {
  const [x0, x1, z] = [5.4, 48, -353.4]
  const mid = (s * (x0 + x1)) / 2
  kit.box(m.cream, x1 - x0, 1.5, 0.3, mid, 0, z)
  kit.box(m.maroon, x1 - x0, 0.4, 0.42, mid, 1.5, z)
  for (let x = x0 + 0.4; x < x1; x += 0.45) kit.strut(m.black, [s * x, 1.9, z], [s * x, 2.45, z], 0.025, 4)
  kit.box(m.maroon, 1, 3.4, 1, s * x0, 0, z).box(m.cream, 1.3, 0.25, 1.3, s * x0, 3.4, z)
  kit.box(m.maroon, 7.8, 1, 0.34, s * 10.2, 1.95, z)
  addSign(kit, name, 7.5, 0.8, place(s * 10.2, 2.45, z + 0.18), { size: 0.64 })
}

// Between the hostels the road opens into a wide concrete yard: cars stand along both walls, the way runs through the
// middle. Kerbed corners narrow it at both ends.
const YARD = { half: 8.5, from: -356, to: -406, walls: -404.5 }

function corner(kit, m, s, z, away) {
  const line = new CatmullRomCurve3([[4.2, 0.4], [4.3, 3.4], [5.4, 6.4], [YARD.half - 0.3, 8.2]].map(([x, d]) => new Vector3(s * x, 0, z + away * d)))
  const points = line.getSpacedPoints(8)
  for (let i = 0; i < 8; i++) kit.kerb(m, points[i].x, points[i].z, points[i + 1].x, points[i + 1].z)
  const ground = new Shape()
  points.forEach((p, i) => (i ? ground.lineTo(p.x, -p.z) : ground.moveTo(p.x, -p.z)))
  ground.lineTo(s * YARD.half, -points[0].z)
  kit.add(m.concrete, new ExtrudeGeometry(ground, { depth: 0.13, bevelEnabled: false }), place(0, 0, 0, 0, 1, -Math.PI / 2))
}

// Cream panels between red posts, with a black railing on top and an iron gate in the middle of the hostel
function yardWall(kit, m, s) {
  const x = s * (YARD.half + 0.1)
  const [start, end, gate] = [-354, YARD.walls, -376.4]
  const n = Math.round((start - end) / 3.2)
  const step = (start - end) / n
  for (let i = 0; i <= n; i++) kit.box(m.redPaint, 0.3, 2.62, 0.3, x, 0, start - i * step)
  for (let i = 0; i < n; i++) {
    const [z0, z1] = [start - i * step - 0.15, start - (i + 1) * step + 0.15]
    const mid = (z0 + z1) / 2
    if (Math.abs(mid - gate) < step / 2) {
      for (let k = 0; k <= 18; k++) kit.box(m.gate, 0.03, 2.2, 0.03, x, 0.08, z0 + ((z1 - z0) * k) / 18)
      for (const y of [0.1, 1.15, 2.24]) kit.box(m.gate, 0.045, 0.05, z0 - z1, x, y, mid)
      continue
    }
    kit.box(m.cream, 0.2, 1.62, z0 - z1, x, 0, mid)
    for (const y of [1.72, 2.36]) kit.box(m.gate, 0.03, 0.035, z0 - z1, x, y, mid)
    for (let k = 1; k < 16; k++) kit.box(m.gate, 0.02, 0.9, 0.02, x, 1.6, z0 + ((z1 - z0) * k) / 16)
  }
}

// A tree in its own kerbed patch between the rows of cars
const PATCH = { x: 6.6, z: -381.2, w: 2.9, d: 2.5 }
function patch(kit, m, plants, s) {
  const { x, z, w, d } = PATCH
  const [a, b, c, e] = [s * x - w / 2, s * x + w / 2, z - d / 2, z + d / 2]
  kit.box(m.soil, w, 0.14, d, s * x, 0, z)
  kit.kerb(m, a, c, b, c).kerb(m, b, c, b, e).kerb(m, b, e, a, e).kerb(m, a, e, a, c)
  addPlants(kit, m.leafDense, plants.bush, [place(s * (x + 0.6), 0.1, z + 0.5, s, 0.55), place(s * (x - 0.7), 0.1, z - 0.5, s, 0.45)])
}

async function yard(kit, m, plants, rest) {
  const { half, from, to } = YARD
  kit.box(m.yardSlab, half * 2, 0.1, from - to, 0, -0.06, (from + to) / 2)
  // Joints between the slabs of concrete
  for (let z = from - 5; z > to; z -= 5) kit.box(m.slate, half * 2, 0.1, 0.035, 0, -0.046, z)
  for (const x of [-4.2, 0, 4.2]) kit.box(m.slate, 0.035, 0.1, from - to, x, -0.045, (from + to) / 2)
  await rest()
  for (const s of [-1, 1]) {
    await rest()
    yardWall(kit, m, s)
    corner(kit, m, s, -350.6, -1)
    corner(kit, m, s, -409.4, 1)
    kit.kerb(m, s * (half - 0.24), -359, s * (half - 0.24), -401)
    patch(kit, m, plants, s)
  }
  // Nose to the wall at an angle, some the other way round, and a few empty places
  const [white, silver, blue, grey, black, red] = ['#c4c6c4', '#878d90', '#1d3f78', '#54595d', '#17191b', '#7e1a1c']
  const row = [
    [1, -363.4, 1, white], [1, -366.4, 0, silver], [1, -369.4, 1, blue], [1, -372.4, 0, white], [1, -378, 1, grey],
    [1, -385.6, 0, white], [1, -388.6, 1, red], [1, -394.6, 0, black], [1, -397.6, 1, white],
    [-1, -363.6, 0, white], [-1, -366.6, 1, blue], [-1, -369.6, 0, white], [-1, -372.6, 1, silver],
    [-1, -385.4, 1, white], [-1, -388.4, 0, grey], [-1, -391.4, 1, white], [-1, -397.4, 0, silver],
  ]
  addCars(kit, m, row.map(([s, z, kind, color], i) => [s * (5.95 + ((i * 7) % 3) * 0.06), z, (s > 0 ? 0.52 : Math.PI - 0.52) + ((i * 5) % 4 - 1.5) * 0.02 + (i % 6 === 3 ? Math.PI : 0), kind, color]))
}

export async function buildHostels({ m, plants, rest }) {
  const kit = new Kit()
  kit.box(m.asphalt, 13, 0.1, -350.3 - YARD.from, 0, -0.065, (YARD.from - 350.3) / 2).box(m.asphalt, 7.6, 0.1, YARD.to + 446.5, 0, -0.07, (YARD.to - 446.5) / 2)
  kit.kerb(m, -3.9, -409.6, -3.9, -446).kerb(m, 3.9, -409.6, 3.9, -446)
  await rest()
  await yard(kit, m, plants, rest)

  await rest()
  // Boys on the left, girls on the right. The left tower is the right one mirrored.
  const right = new Kit()
  await tower(right, m, rest)
  await rest()
  kit.absorb(right)
  await rest()
  const left = new Kit()
  await tower(left, m, rest)
  await rest()
  for (const [material, list] of left.parts) for (const g of list) kit.add(material, mirrored(g))
  await rest()
  const mural = muralTexture()
  mural.anisotropy = 8
  kit.add(weather(new MeshStandardMaterial({ map: mural, color: '#d6d6d6', roughness: 0.8 }), 'paintedWall'), new PlaneGeometry(6.2, HEIGHT - 1.4), place(-12.1, 3 + (HEIGHT - 1.4) / 2, FRONT + 1.21))

  await rest()
  boundary(kit, m, -1, 'SHIVALIK BOYS HOSTEL')
  await rest()
  boundary(kit, m, 1, 'SATPURA GIRLS HOSTEL')
  for (const s of [-1, 1]) backTower(kit, m, s * 19, -396)

  await rest()
  addTrees(kit, plants, [
    { x: PATCH.x, z: PATCH.z, height: 7 }, { x: -PATCH.x, z: PATCH.z, height: 7.6 }, { x: 7.8, z: -409.5, height: 10 }, { x: -7.6, z: -411, height: 10 },
    { x: 8, z: -418, height: 11 }, { x: -8, z: -421, height: 11 }, { x: 8, z: -430, height: 10 }, { x: -8.4, z: -433, height: 11 },
    { x: 17, z: -414, height: 12 }, { x: -17, z: -416, height: 12 }, { x: 18, z: -427, height: 12 }, { x: -18, z: -429, height: 12 },
  ])
  await rest()
  addPlants(kit, m.leafDense, plants.bush, Array.from({ length: 10 }, (_, i) => place((i % 2 ? 1 : -1) * 6, 0, -412 - i * 3.2, i, 0.9 + (i % 3) * 0.15)))
  for (const [z, s] of [[-374.9, 1], [-394.4, -1]]) lampPost(kit, m, s * 8, z, -s)
  for (const [z, s] of [[-414, 1], [-436, -1]]) lampPost(kit, m, s * 4.6, z, -s)
  return kit.finishSlowly(rest)
}
