import { CatmullRomCurve3, CylinderGeometry, Matrix4, Quaternion, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { Kit, place, random } from '../kit'
import { addTrees } from '../plants'
import { addPlants } from '../scatter'
import { bowlLamp } from './pathside'
import { addSign } from './sign'

// The three white figures on two wooden benches, in a round red bed under old trees. Local +z looks out over the plaza;
// the wall comes nearest to it at the origin.

const UP = new Vector3(0, 1, 0)
const [WIDE, DEEP, HEIGHT] = [4.1, 2.9, 0.82] // half axes of the bed, height of its wall
const SEAT = 0.47

// Tapered limb with a rounded end at b.
function limb(kit, material, a, b, ra, rb) {
  const from = new Vector3(...a)
  const along = new Vector3(...b).sub(from)
  const length = along.length()
  const matrix = new Matrix4().compose(
    from.addScaledVector(along, 0.5),
    new Quaternion().setFromUnitVectors(UP, along.normalize()),
    new Vector3(1, 1, 1),
  )
  kit.add(material, new CylinderGeometry(rb, ra, length, 14), matrix)
  kit.add(material, new SphereGeometry(rb, 14, 10), place(...b))
}

// Smooth body part swept through rings of [x, y, z, half width, half depth].
function loft(kit, material, rings, sides = 20) {
  const g = new CylinderGeometry(1, 1, 1, sides, (rings.length - 1) * 4)
  const at = g.attributes.position
  const curve = new CatmullRomCurve3(rings.map(([x, y, z]) => new Vector3(x, y, z)))
  const sizes = new CatmullRomCurve3(rings.map(([, , , w, d]) => new Vector3(w, d, 0)))
  const [centre, size] = [new Vector3(), new Vector3()]
  for (let i = 0; i < at.count; i++) {
    const t = at.getY(i) + 0.5
    curve.getPoint(t, centre)
    sizes.getPoint(t, size)
    at.setXYZ(i, centre.x + at.getX(i) * size.x, centre.y, centre.z + at.getZ(i) * size.y)
  }
  g.computeVertexNormals()
  kit.add(material, g)
}

// White plaster figure sitting at the origin, looking towards +z. Points are in metres. Of each pair the first is on -x.
function seated(m, { lean = 0, head = [0, 0], hair, slim = 1, elbows, hands, raised = [true, true], knees, feet }) {
  const b = new Kit()
  const s = m.plasterWhite
  const ball = (x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => b.add(s, new SphereGeometry(1, 22, 16), place(x, y, z, ry, [sx, sy, sz], rx, rz))
  // Loose shirt over hips, waist, chest and shoulders, then the neck
  loft(b, s, [
    [0, 0, 0, 0.22, 0.18], [0, 0.1, 0, 0.22, 0.175], [lean * 0.35, 0.25, -0.01, 0.18 * slim, 0.135], [lean * 0.7, 0.42, -0.01, 0.205 * slim, 0.145],
    [lean * 0.92, 0.545, -0.015, 0.2 * slim, 0.115], [lean, 0.61, -0.015, 0.1, 0.075], [lean * 1.08, 0.665, 0, 0.056, 0.058], [lean * 1.15, 0.74, 0.01, 0.054, 0.056],
  ])
  const [ry, rx] = head
  const face = new Kit()
  const part = (x, y, z, sx, sy, sz, tilt = 0) => face.add(s, new SphereGeometry(1, 20, 14), place(x, y, z, 0, [sx, sy, sz], 0, tilt))
  part(0, 0.1, 0.01, 0.078, 0.108, 0.094)
  part(0, 0.035, 0.045, 0.05, 0.045, 0.05)
  part(0, 0.085, 0.108, 0.013, 0.026, 0.018)
  part(0, 0.045, 0.092, 0.024, 0.009, 0.01)
  for (const e of [-1, 1]) {
    part(e * 0.032, 0.122, 0.092, 0.02, 0.007, 0.012, -e * 0.1)
    if (!hair) part(e * 0.08, 0.09, 0.005, 0.012, 0.026, 0.018)
  }
  // Hair stands a little proud of the skull; worn long it falls past the shoulders, parted over the face.
  part(0, 0.135, -0.022, 0.092, 0.094, 0.097)
  if (hair) {
    const fall = hair === 'long' ? 0.2 : 0.12
    part(0, 0.17 - fall, -0.062, 0.1, fall + 0.02, 0.058)
    for (const e of [-1, 1]) {
      part(e * 0.074, 0.15 - fall * 0.72, 0.012, 0.03, fall * 0.92, 0.05, e * 0.12)
      part(e * 0.046, 0.176, 0.05, 0.052, 0.024, 0.048, -e * 0.6)
    }
  }
  b.absorb(face, place(lean * 1.18, 0.735, 0.01, ry, 1.06, rx))
  for (const [i, side] of [-1, 1].entries()) {
    const shoulder = [lean + side * 0.18 * slim, 0.545, -0.015]
    const [elbow, hand] = [elbows[i], hands[i]]
    ball(...shoulder, 0.077, 0.074, 0.078)
    limb(b, s, shoulder, elbow, 0.074, 0.056)
    limb(b, s, elbow, hand, 0.052, 0.033)
    if (raised[i]) {
      // Palm and fingers, turned up to the face
      ball(hand[0], hand[1] + 0.035, hand[2], 0.03, 0.046, 0.026, 0, -0.2)
      for (let f = 0; f < 4; f++) limb(b, s, [hand[0] + (f - 1.5) * 0.013, hand[1] + 0.065, hand[2] - 0.004], [hand[0] + (f - 1.5) * 0.012 - side * 0.006, hand[1] + 0.118 - Math.abs(f - 1.3) * 0.008, hand[2] - 0.026], 0.0085, 0.0065)
    } else ball(hand[0] + side * 0.05, hand[1], hand[2] + 0.02, 0.075, 0.018, 0.04, side * 0.35)
    limb(b, s, [side * 0.1, 0.1, 0.03], knees[i], 0.115, 0.08)
    limb(b, s, knees[i], feet[i], 0.077, 0.047)
    // Shoe with a heel, pointing the way the shin leads
    const swing = Math.atan2(feet[i][0] - knees[i][0], 0.3)
    b.absorb(new Kit()
      .add(s, new SphereGeometry(1, 18, 12), place(0, -0.035, 0.07, 0, [0.05, 0.04, 0.128]))
      .add(s, new SphereGeometry(1, 14, 10), place(0, -0.03, -0.01, 0, [0.048, 0.047, 0.053])), place(...feet[i], swing))
  }
  return b
}

const FIGURES = [
  // Legs crossed, chin on one hand, the other arm resting along the seat
  { x: -1.75, turn: -0.55, lean: 0.05, slim: 0.9, head: [0.5, 0.06], hair: 'bob', raised: [true, false],
    elbows: [[-0.2, 0.3, 0.2], [0.34, 0.3, -0.06]], hands: [[-0.055, 0.64, 0.2], [0.46, 0.05, 0.03]],
    knees: [[0.0, 0.11, 0.46], [-0.03, 0.25, 0.47]], feet: [[-0.03, -0.41, 0.42], [-0.2, -0.13, 0.6]] },
  // Upright, both hands before his mouth
  { x: 0.42, turn: 0.05, head: [0, 0.08], elbows: [[-0.23, 0.29, 0.13], [0.23, 0.29, 0.13]], hands: [[-0.05, 0.6, 0.21], [0.05, 0.6, 0.21]],
    knees: [[-0.13, 0.11, 0.46], [0.15, 0.11, 0.46]], feet: [[-0.11, -0.41, 0.42], [0.18, -0.41, 0.44]] },
  // Bent forward a little, knees together, one leg swung over the other
  { x: 1.78, turn: -0.05, lean: -0.02, slim: 0.86, head: [-0.25, 0.12], hair: 'long', elbows: [[-0.21, 0.31, 0.15], [0.19, 0.31, 0.15]], hands: [[-0.055, 0.61, 0.2], [0.03, 0.61, 0.21]],
    knees: [[0.05, 0.25, 0.46], [0.02, 0.11, 0.46]], feet: [[0.27, -0.1, 0.58], [0.0, -0.41, 0.42]] },
]

// Varnished slats between black cast ends, 2 m long, facing +z
function woodenBench(m) {
  const b = new Kit()
  for (let i = 0; i < 5; i++) b.box(m.teak, 1.96, 0.032, 0.088, 0, SEAT - 0.032, -0.2 + i * 0.1)
  for (let i = 0; i < 5; i++) b.box(m.teak, 1.96, 0.088, 0.03, 0, SEAT + 0.07 + i * 0.1, -0.29 - i * 0.022)
  for (const s of [-1, 1]) {
    const tube = (points, r) => b.add(m.gate, new TubeGeometry(new CatmullRomCurve3(points.map(([y, z]) => new Vector3(s * 0.99, y, z))), 18, r, 7))
    tube([[0, -0.36], [0.2, -0.25], [SEAT - 0.04, -0.25], [0.75, -0.33], [1, -0.4]], 0.024)
    tube([[0, 0.3], [0.2, 0.2], [SEAT - 0.04, 0.22], [0.62, 0.27], [0.69, 0.2], [0.68, 0], [0.7, -0.3]], 0.024)
    tube([[SEAT - 0.04, -0.25], [0.3, 0], [SEAT - 0.04, 0.22]], 0.018)
    tube([[0.5, -0.2], [0.62, -0.1], [0.54, 0.02], [0.62, 0.14], [0.5, 0.2]], 0.014)
  }
  return b
}

// A trunk that gets thinner upwards; r is its radius at both ends.
function trunk(kit, material, points, [r0, r1]) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
  const [rings, sides] = [20, 14]
  const g = new TubeGeometry(curve, rings, 1, sides)
  const { position, normal, uv } = g.attributes
  const length = curve.getLength()
  for (let i = 0; i < position.count; i++) {
    const t = Math.floor(i / (sides + 1)) / rings
    // Flares at the foot, and is never quite round
    const r = (r0 + (r1 - r0) * t) * (1 + 0.35 * Math.exp(-t * 14) + 0.05 * Math.sin((i % (sides + 1)) * 1.346 + t * 5))
    for (let k = 0; k < 3; k++) position.setComponent(i, k, position.getComponent(i, k) + normal.getComponent(i, k) * (r - 1))
    uv.setXY(i, uv.getY(i) * Math.max(1, Math.round(r0 * 5)), t * length)
  }
  g.computeVertexNormals()
  kit.add(material, g)
  return curve
}

const oval = (kit, material, inset, y, h) =>
  kit.add(material, new CylinderGeometry(1, 1, h, 72), place(0, y + h / 2, -DEEP, 0, [WIDE - inset, 1, DEEP - inset]))

export async function buildSeated(kit, m, plants, at, rest) {
  const b = new Kit()
  const wall = new CylinderGeometry(1, 1.012, HEIGHT - 0.06, 72, 1, true)
  const { uv } = wall.attributes
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 5)
  b.add(m.peeling, wall, place(0, (HEIGHT - 0.06) / 2, -DEEP, 0, [WIDE, 1, DEEP]))
  oval(b, m.riser, -0.05, HEIGHT - 0.06, 0.06)
  oval(b, m.soil, 0.32, HEIGHT, 0.015)

  const back = -0.98
  for (const x of [-1.06, 1.06]) b.absorb(woodenBench(m), place(x, HEIGHT, back))
  for (const { x, turn, ...pose } of FIGURES) {
    await rest()
    b.absorb(seated(m, pose), place(x, HEIGHT + SEAT, back + 0.03, turn, 1.08))
  }
  await rest()

  // Pale trunks of the old peepal, close together, and the dark one leaning out at the end with its painted band
  trunk(b, m.paleBark, [[-1.15, 0.6, -2.35], [-1.3, 2.2, -2.45], [-2, 4.1, -2.7], [-3.1, 6.4, -3.1]], [0.3, 0.14])
  trunk(b, m.paleBark, [[-0.75, 0.6, -2.75], [-0.95, 2.4, -2.9], [-1.2, 4.6, -3], [-1.1, 7.6, -3.2]], [0.27, 0.13])
  trunk(b, m.paleBark, [[0, 0.6, -2.5], [0.05, 2.2, -2.5], [0.3, 4.2, -2.6], [0.5, 7.6, -2.8]], [0.33, 0.16])
  trunk(b, m.paleBark, [[0.1, 2.4, -2.5], [0.55, 3.5, -2.35], [1.4, 4.7, -2.2], [2.2, 6.6, -2.2]], [0.17, 0.1])
  trunk(b, m.paleBark, [[1, 0.6, -2.9], [0.95, 2.2, -2.9], [0.85, 4, -3.1], [0.7, 7, -3.4]], [0.24, 0.12])
  const leaning = [[2.72, 0.6, -1.85], [2.95, 2.1, -1.85], [3.4, 4.1, -1.9], [3.8, 6.8, -2.1]]
  const line = trunk(b, m.bark, leaning, [0.25, 0.15])
  const band = (from, to, material) => {
    const [a, c] = [line.getPoint(from), line.getPoint(to)]
    b.strut(material, a.toArray(), c.toArray(), 0.31 - from * 0.16, 18)
  }
  band(0.075, 0.15, m.kerbLight)
  band(0.15, 0.215, m.redPaint)
  const mark = line.getPoint(0.33)
  addSign(b, '20', 0.17, 0.14, place(mark.x, mark.y, mark.z + 0.252, 0, 1, 0, -0.2), { background: '#d9d5c8', color: '#23282b', size: 0.8 })

  await rest()
  // Lamp and tall poles beside the bed
  bowlLamp(b, m, -3.25, -0.35)
  b.box(m.green, 0.2, 0.3, 0.14, -3.13, 0.75, -0.3)
  for (const [x, z, h] of [[4.7, -3.3, 8.4], [-4.7, -3.6, 9.4]]) {
    await rest()
    b.cylinder(m.silver, 0.085, h, x, 0, z, { top: 0.055, sides: 10 })
    b.box(m.silver, 0.7, 0.05, 0.05, x - 0.3, h - 1.6, z).box(m.paint, 0.2, 0.16, 0.34, x - 0.62, h - 1.78, z + 0.06)
  }
  kit.absorb(b, at)

  await rest()
  // Purple and green growth round the benches, taller tufts behind them
  const rnd = random(83)
  const spots = { purple: [], green: [], tuft: [], shrub: [] }
  const put = (kind, x, z, size) => spots[kind].push(at.clone().multiply(place(x, HEIGHT, z, 0, size)))
  for (let i = 0; i < 330; i++) {
    await rest()
    const a = rnd() * Math.PI * 2
    const d = 0.55 + rnd() * 0.36
    const [x, z] = [Math.sin(a) * d * WIDE, -DEEP + Math.cos(a) * d * DEEP]
    // Nothing grows where the benches stand or through the figures' legs.
    if (Math.abs(x) < 2.15 && z > -1.4 && (z > -0.62 || z < -0.4) && FIGURES.some((f) => Math.abs(f.x - 0.15 - x) < 0.42)) continue
    if (Math.abs(x) < 2.15 && z > -1.4 && z < -0.72) put(i % 2 ? 'purple' : 'green', x, z, 0.34)
    else if (z > -1.1) put(i % 3 ? 'purple' : 'green', x, z, i % 3 ? 0.5 : 0.25)
    else put(i % 4 ? 'green' : 'purple', x, z, i % 4 ? 0.38 : 0.6)
  }
  for (let i = 0; i < 15; i++) put('tuft', -2.6 + i * 0.37, -1.62 - (i % 3) * 0.16, 1 + (i % 4) * 0.12)
  for (const [x, z, s] of [[-3.1, -2.1, 0.62], [-2.5, -3.6, 0.7], [3.3, -2.7, 0.55], [2.2, -3.9, 0.7], [0, -4.6, 0.75], [-3.35, -1.65, 0.42]]) put('shrub', x, z, s)
  addPlants(kit, m.leaf, plants.purpleHeart, spots.purple, { cast: false })
  addPlants(kit, m.leafDense, plants.seedling, spots.green.map((spot) => spot.multiply(place(0, 0, 0, 0, 0.9))), { cast: false })
  addPlants(kit, m.leaf, plants.spiky, spots.tuft)
  addPlants(kit, m.leafDense, plants.bush, spots.shrub)
  await rest()
  // The crowns above
  const under = (x, z) => new Vector3(x, 0, z).applyMatrix4(at)
  addTrees(kit, plants, [[-1.6, -3.7, 12.4, 1], [1.3, -4, 13.6, 3], [3.6, -4.9, 11.6, 5]].map(([x, z, height, turn]) => {
    const p = under(x, z)
    return { x: p.x, z: p.z, height, turn }
  }))
}

// Is this spot on the bed or right beside it? For whatever is planted around it.
export function besideSeated(at, x, z) {
  const p = new Vector3(x, 0, z).applyMatrix4(at.clone().invert())
  return Math.hypot(p.x / (WIDE + 0.35), (p.z + DEEP) / (DEEP + 0.35)) < 1
}
