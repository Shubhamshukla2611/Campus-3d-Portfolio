import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, LatheGeometry, SphereGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { Kit, place } from '../kit'
import { SOFT } from '../lamps'

// The statue of Saraswati on the landing above the library steps: white marble, with the veena, the swan and a garland of
// marigolds, in a glass case on a stepped plinth of red granite. Facing +z, about a metre tall.

const v = (list) => list.map((p) => new Vector3(...p))
const ball = (kit, material, x, y, z, sx, sy = sx, sz = sx, turn = 0, fine = 20) => kit.add(material, new SphereGeometry(1, fine, Math.round(fine * 0.7)), place(x, y, z, 0, [sx, sy, sz], 0, turn))
const lathe = (points, sides = 32) => new LatheGeometry(new CatmullRomCurve3(v(points.map(([r, y]) => [r, y, 0]))).getPoints(points.length * 6).map((p) => new Vector2(Math.max(p.x, 0), p.y)), sides)

// A limb that gets thinner towards its end
function limb(kit, material, points, r0, r1) {
  const g = new TubeGeometry(new CatmullRomCurve3(v(points)), 20, 1, 12)
  const { position, normal } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const r = r0 + (r1 - r0) * (Math.floor(i / 13) / 20)
    // The tube is one unit thick: go back to its middle line, then out again by the wanted radius.
    for (let k = 0; k < 3; k++) position.setComponent(i, k, position.getComponent(i, k) + normal.getComponent(i, k) * (r - 1))
  }
  kit.add(material, g)
  ball(kit, material, ...points.at(-1), r1 * 1.05, r1 * 1.05, r1 * 1.05, 0, 12)
}

// The sari: falls in folds from the waist and spreads a little over the feet.
function sari() {
  const [rows, columns] = [26, 96]
  const outline = new CatmullRomCurve3(v([[0.185, 0.03, 0], [0.165, 0.09, 0], [0.142, 0.22, 0], [0.132, 0.36, 0], [0.122, 0.46, 0], [0.078, 0.55, 0]]))
  const points = []
  const index = []
  for (let j = 0; j <= rows; j++) {
    const t = j / rows
    const { x: r, y } = outline.getPoint(t)
    for (let i = 0; i <= columns; i++) {
      const a = (i / columns) * Math.PI * 2
      const front = Math.max(Math.sin(a), 0)
      // Deep pleats in front, shallow ones round the sides; they close up at the waist.
      const fold = (0.055 * front * Math.sin(a * 22) + 0.028 * Math.sin(a * 11 + y * 9)) * (1 - t) ** 0.7
      points.push(Math.cos(a) * r * (1 + fold), y, Math.sin(a) * r * 0.82 * (1 + fold))
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const at = j * (columns + 1) + i
      index.push(at, at + columns + 1, at + 1, at + 1, at + columns + 1, at + columns + 2)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array((points.length / 3) * 2), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

async function figure(m, rest) {
  const b = new Kit()
  const stone = m.statue
  b.add(stone, lathe([[0.001, 0.045], [0.24, 0.045], [0.265, 0.03], [0.265, 0.001]]), place(0, 0, 0, 0, [1.1, 1, 0.92]))
  await rest()
  b.add(stone, sari())
  await rest()
  // Body, neck and head
  b.add(stone, lathe([[0.076, 0.53], [0.074, 0.565], [0.088, 0.625], [0.096, 0.665], [0.09, 0.71], [0.06, 0.742], [0.034, 0.757], [0.031, 0.8]]), place(0, 0, 0, 0, [1.08, 1, 0.8]))
  await rest()
  for (const s of [-1, 1]) ball(b, stone, s * 0.042, 0.655, 0.052, 0.036, 0.036, 0.03)
  ball(b, stone, 0, 0.845, 0.006, 0.05, 0.064, 0.054)
  ball(b, stone, 0, 0.805, 0.028, 0.022, 0.018, 0.02)
  ball(b, stone, 0, 0.838, 0.06, 0.0075, 0.014, 0.01, 0, 10)
  await rest()
  ball(b, stone, 0, 0.819, 0.055, 0.013, 0.005, 0.007, 0, 10)
  for (const s of [-1, 1]) {
    await rest()
    ball(b, stone, s * 0.019, 0.851, 0.052, 0.012, 0.0055, 0.008, -s * 0.1, 10)
    b.strut(stone, [s * 0.008, 0.864, 0.057], [s * 0.032, 0.866, 0.048], 0.0022, 5)
    ball(b, stone, s * 0.051, 0.832, 0.008, 0.009, 0.02, 0.012, 0, 10)
  }
  ball(b, m.redPaint, 0, 0.87, 0.0585, 0.0045, 0.0045, 0.002, 0, 8)
  // Hair falls down the back; the crown rises in tiers.
  ball(b, stone, 0, 0.856, -0.016, 0.059, 0.066, 0.055)
  await rest()
  ball(b, stone, 0, 0.72, -0.066, 0.068, 0.15, 0.03)
  b.add(stone, lathe([[0.056, 0.882], [0.066, 0.895], [0.052, 0.908], [0.054, 0.928], [0.038, 0.944], [0.039, 0.962], [0.022, 0.98], [0.018, 1], [0.001, 1.03]], 24), place(0, 0, -0.004))
  for (let i = -3; i <= 3; i++) ball(b, stone, Math.sin(i * 0.36) * 0.06, 0.916 - Math.abs(i) * 0.004, Math.cos(i * 0.36) * 0.06 - 0.004, 0.01, 0.018, 0.008, 0, 8)
  // The end of the sari over her left shoulder
  limb(b, stone, [[0.07, 0.735, 0.03], [0.02, 0.69, 0.082], [-0.05, 0.6, 0.075], [-0.085, 0.54, 0.02]], 0.022, 0.026)
  await rest()
  limb(b, stone, [[0.08, 0.735, 0], [0.115, 0.62, -0.05], [0.14, 0.42, -0.07], [0.16, 0.2, -0.075]], 0.026, 0.034)

  // Four arms: two play the veena, two are raised with the beads and the book.
  for (const s of [-1, 1]) {
    await rest()
    ball(b, stone, s * 0.098, 0.712, 0, 0.036)
    limb(b, stone, [[s * 0.1, 0.712, 0.004], [s * 0.152, 0.61, 0.012], [s * 0.158, 0.535, 0.05], [s * 0.1, 0.485, 0.125]], 0.031, 0.017)
    limb(b, stone, [[s * 0.1, 0.72, -0.012], [s * 0.18, 0.675, -0.012], [s * 0.222, 0.725, 0.012], [s * 0.212, 0.83, 0.036]], 0.03, 0.015)
    await rest()
    // Hands and bangles
    ball(b, stone, s * 0.088, 0.48, 0.133, 0.028, 0.015, 0.02, s * 0.3, 12)
    ball(b, stone, s * 0.21, 0.85, 0.038, 0.014, 0.027, 0.011, 0, 12)
    for (const r of [0, 1]) ball(b, stone, s * (0.217 - r * 0.002), 0.785 - r * 0.018, 0.028, 0.0225, 0.005, 0.0225, 0, 14)
  }
  b.add(stone, new BoxGeometry(0.075, 0.1, 0.026), place(0.212, 0.905, 0.045, 0, 1, 0, -0.15))
  await rest()
  for (let i = 0; i < 16; i++) ball(b, stone, -0.212 + Math.sin(i * 0.3927) * 0.025, 0.828 + Math.cos(i * 0.3927) * 0.044, 0.054, 0.0065, 0.0065, 0.0065, 0, 7)

  // Veena: a neck with a gourd at each end, frets and a scroll
  const [low, high] = [[0.235, 0.415, 0.115], [-0.255, 0.515, 0.125]]
  await rest()
  b.strut(stone, low, high, 0.016, 12)
  await rest()
  ball(b, stone, 0.19, 0.392, 0.118, 0.074, 0.066, 0.06, 0.2)
  ball(b, stone, -0.18, 0.452, 0.114, 0.056, 0.052, 0.05, 0.2)
  for (let i = 0; i < 13; i++) {
    await rest()
    const t = 0.2 + i * 0.052
    b.box(stone, 0.007, 0.03, 0.02, low[0] + (high[0] - low[0]) * t, low[1] + (high[1] - low[1]) * t - 0.004, 0.13)
  }
  await rest()
  limb(b, stone, [high, [-0.29, 0.52, 0.125], [-0.302, 0.49, 0.125], [-0.28, 0.478, 0.125]], 0.015, 0.009)

  // The swan at her side
  ball(b, stone, -0.2, 0.118, 0.07, 0.1, 0.066, 0.062, 0.12)
  ball(b, stone, -0.155, 0.14, 0.102, 0.075, 0.042, 0.022, -0.32, 14)
  ball(b, stone, -0.12, 0.16, 0.06, 0.05, 0.026, 0.03, 0.5, 12)
  await rest()
  limb(b, stone, [[-0.262, 0.13, 0.075], [-0.315, 0.2, 0.08], [-0.285, 0.275, 0.085], [-0.262, 0.335, 0.09], [-0.292, 0.362, 0.095]], 0.034, 0.018)
  ball(b, stone, -0.302, 0.356, 0.097, 0.026, 0.021, 0.02, 0.3, 14)
  b.add(m.orange, new CylinderGeometry(0.001, 0.009, 0.034, 8), place(-0.334, 0.343, 0.099, 0, 1, 0, 1.9))

  // Garland: from both shoulders to below the knees, marigolds with roses where the strands meet
  for (const s of [-1, 1]) {
    await rest()
    const strand = new CatmullRomCurve3(v([[s * 0.062, 0.742, 0.012], [s * 0.066, 0.7, 0.078], [s * 0.052, 0.6, 0.1], [s * 0.04, 0.5, 0.155], [s * 0.03, 0.38, 0.142], [s * 0.017, 0.24, 0.15]]))
    for (const [i, p] of strand.getSpacedPoints(24).entries()) {
      await rest()
      ball(b, i % 6 === 5 ? m.redPaint : m.marigold, p.x, p.y, p.z, 0.0165, 0.013, 0.0155, i, 9)
    }
  }
  await rest()
  for (let i = 0; i < 6; i++) ball(b, i < 2 ? m.marigold : m.garland, 0, 0.226 - i * 0.019, 0.156, 0.027 - i * 0.0015, 0.015, 0.024, 0, 10)
  return b
}

const LEVELS = [[1.9, 0.26], [1.5, 0.42], [1.06, 1.12]] // width and height of the plinth, from the ground up
const CASE = [0.84, 1.2]

export async function buildSaraswati(kit, m, at, rest) {
  const b = new Kit()
  let y = 0
  for (const [w, h] of LEVELS) {
    await rest()
    b.box(m.plinth, w, h - 0.04, w, 0, y, 0)
    b.box(m.plinth, w + 0.07, 0.04, w + 0.07, 0, y + h - 0.04, 0)
    y += h
  }
  // Turned a little towards those who come along the path
  await b.absorbSlowly(await figure(m, rest), place(0, y + 0.02, -0.02, -0.6, 1.06), rest)

  const [w, h] = CASE
  const e = w / 2
  b.box(m.white, w, 0.025, w, 0, y, 0)
  await rest()
  for (const [x, z, sx, sz] of [[0, e, w, 0.012], [0, -e, w, 0.012], [e, 0, 0.012, w], [-e, 0, 0.012, w]]) {
    await rest()
    b.box(m.caseGlass, sx, h, sz, x, y, z)
    b.box(m.silver, sx + 0.006, 0.014, sz + 0.006, x, y + h - 0.007, z)
  }
  for (const x of [-e, e]) for (const z of [-e, e]) b.box(m.silver, 0.016, h, 0.016, x, y, z)
  b.box(m.caseGlass, w, 0.012, w, 0, y + h, 0)
  // The back of the case is a pale blue board, which sets off the marble.
  b.box(m.caseBack, w - 0.05, h - 0.05, 0.012, 0, y + 0.03, -e + 0.03)
  // Small lights under the top of the case, faint by day
  await rest()
  for (const x of [-0.22, 0.22]) b.box(m.lampShade, 0.14, 0.018, 0.05, x, y + h - 0.02, 0.33)
  b.light([0, y + h + 0.05, 0.62], { color: SOFT, power: 3.4, reach: 6, towards: [0, -0.75, -0.6], cut: -0.2, soft: 0.6, day: 1 })
  await kit.absorbSlowly(b, at, rest)
}
