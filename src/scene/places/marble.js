import { BufferAttribute, BufferGeometry, CatmullRomCurve3, SphereGeometry, Vector3 } from 'three'
import { Kit, place } from '../kit'

// The marble sculpture in the middle of the crossing after the Wisdom Tree, from the user's photo: a bell of overlapping
// folds with a narrow waist, and above it broad bands of stone that swing out into loops, with a horn at the upper left.
// One unit is the height of the stone. Its front is +z.

// Points were read off the photo: 1650 parts are the full height, the foot is at 1700 and the middle at 495.
const spot = (px, py) => [(px - 495) / 1650, (1700 - py) / 1650]
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Skin over a net of points, rows by columns, closed round the columns. uv: in units of the stone.
async function skin(rest, rows, columns, at) {
  const [points, uvs, index] = [[], [], []]
  for (let j = 0; j <= rows; j++) {
    await rest()
    for (let i = 0; i <= columns; i++) {
      const { p, uv } = at(j / rows, i / columns)
      points.push(...p)
      uvs.push(...uv)
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const a = j * (columns + 1) + i
      index.push(a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  // The two edges of the seam are one line of the stone
  const { normal } = g.attributes
  const [a, b] = [new Vector3(), new Vector3()]
  for (let j = 0; j <= rows; j++) {
    const [first, last] = [j * (columns + 1), j * (columns + 1) + columns]
    a.fromBufferAttribute(normal, first).add(b.fromBufferAttribute(normal, last)).normalize()
    normal.setXYZ(first, ...a)
    normal.setXYZ(last, ...a)
  }
  return g
}

// Value at a height, between given ones: [[height, value], ...] from the foot up
function along(list, t) {
  const k = Math.max(1, list.findIndex(([h]) => h >= t))
  const [[h0, a], [h1, b]] = [list[k - 1], list[k]]
  return a + (b - a) * smooth(h0, h1, t)
}

// The bell. Where one fold lies over the next, the lower one is set back, with a clear edge between them.
const TOP = 0.42
const outline = [[0.505, 0], [0.51, 0.08], [0.495, 0.24], [0.45, 0.42], [0.37, 0.62], [0.262, 0.8], [0.172, 0.92], [0.185, 1]]
const bell = new CatmullRomCurve3(outline.map(([r, t]) => new Vector3(r / 2, t * TOP, 0)))
// Edges of the hollows as angles from the front, positive to the right, turning a little on their way up
const hollows = [
  { left: [[0, -0.2], [0.45, -0.4], [0.75, -0.36], [1, -0.1]], right: [[0, 0.34], [0.25, 0.24], [0.6, -0.08], [0.85, -0.14], [1, 0.2]], deep: 0.2 },
  { left: [[0, 1.95], [0.5, 1.6], [1, 1.2]], right: [[0, 2.4], [0.5, 2.05], [1, 1.5]], deep: 0.24 },
  { left: [[0, 3.35], [0.5, 3.1], [1, 2.7]], right: [[0, 3.95], [0.5, 3.6], [1, 3.05]], deep: 0.27 },
]
const skirt = (rest) => skin(rest, 72, 300, (t, round) => {
  const angle = round * Math.PI * 2 - Math.PI
  const { x: r, y } = bell.getPoint(t)
  let reach = 1
  for (const { left, right, deep } of hollows) {
    const [a, b] = [along(left, t), along(right, t)]
    for (const turn of [0, Math.PI * 2, -Math.PI * 2]) {
      const at = angle + turn
      const inside = smooth(a - 0.03, a + 0.05, at) * (1 - smooth(b - 0.05, b + 0.03, at))
      reach -= inside * deep * (1 - 0.45 * t)
      // Folds swell a little towards their edge
      reach += 0.07 * (Math.exp(-(((at - b - 0.16) / 0.16) ** 2)) + Math.exp(-(((at - a + 0.16) / 0.16) ** 2)))
    }
  }
  return { p: [Math.sin(angle) * r * reach, y, Math.cos(angle) * r * reach * 0.84], uv: [angle * 0.2, y + Math.sin(angle * 2) * 0.05] }
})

const SLIM = 0.76 // breadth of all bands, for a stone that is about as deep as its foot

// A band of stone along a line. Each point: [x and y in the photo, how far to the front, half its breadth, half its
// thickness, how far it is turned about its own line]. At turn 0 the broad side faces up or down and the edge the front.
function band(points, rest) {
  const line = new CatmullRomCurve3(points.map(([px, py, z]) => new Vector3(...spot(px, py), z)), false, 'centripetal')
  const n = points.length - 1
  const between = (t, k) => {
    const i = Math.min(n - 1, Math.floor(t * n))
    const f = smooth(0, 1, t * n - i)
    return points[i][k] * (1 - f) + points[i + 1][k] * f
  }
  const long = line.getLength()
  const rows = Math.max(24, Math.round(long * 90))
  const [front, side, up, p, tangent] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  return skin(rest, rows, 40, (t, round) => {
    line.getPoint(t, p)
    line.getTangent(t, tangent)
    front.set(0, 0, 1).addScaledVector(tangent, -tangent.z).normalize()
    side.crossVectors(tangent, front)
    const turn = between(t, 5) * 1.35
    up.copy(side).multiplyScalar(Math.cos(turn)).addScaledVector(front, -Math.sin(turn))
    front.multiplyScalar(Math.cos(turn)).addScaledVector(side, Math.sin(turn))
    // Both ends are rounded off
    const end = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - Math.min(t, 1 - t) * long / 0.03) ** 2))
    const a = round * Math.PI * 2
    const [c, s] = [Math.cos(a), Math.sin(a)]
    // Flat sides, soft edges, and the broad side slightly hollow
    const across = Math.sign(c) * Math.abs(c) ** 0.4
    const thick = Math.sign(s) * Math.abs(s) ** 0.42 * (0.8 + 0.2 * across * across) * 0.78
    p.addScaledVector(front, across * between(t, 3) * SLIM * end).addScaledVector(up, thick * between(t, 4) * end)
    return { p: [...p], uv: [across * between(t, 3), t * long] }
  })
}

const bands = [
  // Out of the middle to the left, round the loop there and down across the front into the waist
  [[470, 500, 0.02, 0.07, 0.022, 0.5], [385, 462, 0.03, 0.09, 0.024, 0.6], [290, 515, 0.02, 0.1, 0.026, 0.5], [195, 480, 0, 0.11, 0.026, 0.3], [125, 400, -0.02, 0.1, 0.026, 0], [105, 455, 0.01, 0.1, 0.028, -0.35], [240, 590, 0.05, 0.1, 0.03, -0.4], [395, 700, 0.075, 0.1, 0.03, -0.35], [505, 790, 0.08, 0.1, 0.03, -0.15], [570, 900, 0.06, 0.1, 0.034, 0], [585, 990, 0.03, 0.08, 0.036, 0], [540, 1070, 0, 0.05, 0.04, 0]],
  // The curtain at the lower left: down the outside, forward and through a wave to the waist
  [[125, 420, -0.09, 0.07, 0.024, 0.2], [80, 600, -0.07, 0.1, 0.03, 0.3], [68, 800, -0.05, 0.12, 0.032, 0.3], [95, 985, -0.05, 0.1, 0.03, 0.2], [180, 1000, -0.04, 0.06, 0.028, 0]],
  [[70, 860, -0.02, 0.09, 0.024, 0.15], [85, 730, 0.01, 0.11, 0.026, 0.1], [140, 690, 0.03, 0.12, 0.026, 0], [185, 770, 0.04, 0.12, 0.027, 0], [200, 900, 0.045, 0.12, 0.028, 0], [255, 1000, 0.05, 0.11, 0.03, 0.1], [335, 930, 0.055, 0.11, 0.028, 0.15], [395, 830, 0.06, 0.1, 0.026, 0.1], [450, 820, 0.06, 0.09, 0.028, 0], [475, 930, 0.05, 0.09, 0.034, 0], [500, 1060, 0.01, 0.07, 0.045, 0]],
  // The wave on the right: from the hollow of the head outwards, over the edge and back in below
  [[455, 490, 0.01, 0.06, 0.024, 0.2], [415, 580, 0.03, 0.08, 0.024, 0.2], [425, 680, 0.05, 0.1, 0.026, 0.3], [520, 700, 0.06, 0.12, 0.026, 0.4], [640, 735, 0.06, 0.13, 0.028, 0.4], [760, 690, 0.05, 0.13, 0.028, 0.3], [855, 662, 0.04, 0.12, 0.027, 0.1], [905, 740, 0.03, 0.12, 0.028, -0.1], [885, 860, 0.02, 0.12, 0.03, -0.2], [815, 975, 0.01, 0.1, 0.03, -0.1], [735, 1015, 0, 0.09, 0.032, 0], [640, 990, 0, 0.08, 0.036, 0], [590, 1060, 0, 0.06, 0.04, 0]],
  // Its lining, which shows through the opening
  [[570, 740, -0.03, 0.08, 0.024, 0], [590, 870, -0.02, 0.09, 0.028, 0], [650, 940, -0.01, 0.1, 0.028, 0], [730, 900, 0, 0.1, 0.026, 0], [795, 800, 0.01, 0.1, 0.024, 0.1], [770, 700, 0.01, 0.09, 0.022, 0.1]],
  // The arch over the head and down its right side
  [[455, 640, -0.03, 0.07, 0.024, 0], [450, 500, 0, 0.09, 0.028, -0.1], [420, 380, 0.02, 0.11, 0.03, -0.2], [440, 280, 0.02, 0.12, 0.028, -0.3], [500, 245, 0.02, 0.13, 0.026, -0.5], [580, 310, 0.02, 0.14, 0.027, -0.7], [670, 415, 0.02, 0.14, 0.028, -0.75], [760, 500, 0.02, 0.12, 0.028, -0.6], [825, 545, 0.02, 0.1, 0.028, -0.2], [828, 610, 0.02, 0.1, 0.028, 0.1], [765, 650, 0.01, 0.1, 0.026, 0.2], [690, 640, -0.01, 0.09, 0.024, 0.1], [630, 560, -0.03, 0.08, 0.024, 0]],
  // The trunk in the middle of the head
  [[520, 330, 0, 0.034, 0.03, 1.57], [525, 430, 0.045, 0.045, 0.036, 1.57], [535, 540, 0.065, 0.052, 0.04, 1.57], [540, 640, 0.05, 0.05, 0.036, 1.57], [520, 720, 0.02, 0.05, 0.03, 1.57]],
  // The horn at the upper left, broad and hollow, and its underside
  [[195, 62, -0.01, 0.026, 0.026, 1.2], [188, 140, 0, 0.03, 0.028, 1.15], [205, 225, 0.01, 0.042, 0.028, 1.1], [285, 290, 0.02, 0.055, 0.028, 1.0], [375, 350, 0.02, 0.06, 0.028, 0.9], [450, 470, 0.01, 0.05, 0.026, 0.7]],
  [[165, 250, -0.03, 0.06, 0.022, 0.6], [190, 345, -0.03, 0.08, 0.026, 0.5], [300, 400, -0.02, 0.09, 0.026, 0.4], [420, 450, -0.01, 0.08, 0.026, 0.3]],
  // The short end on the right
  [[690, 385, -0.05, 0.05, 0.022, 0.2], [760, 395, -0.04, 0.055, 0.026, 0.2], [840, 455, -0.03, 0.055, 0.026, 0.1], [875, 505, -0.02, 0.05, 0.024, 0], [835, 570, 0, 0.05, 0.022, 0]],
]

// Half as wide as it is high; its foot is at y = 0.
export async function marbleSculpture(m, rest) {
  const b = new Kit()
  await m.veined.map.userData.draw?.(rest)
  await rest()
  b.add(m.veined, await skirt(rest))
  for (const points of bands) {
    await rest()
    b.add(m.veined, await band(points, rest))
  }
  // Where all bands grow out of the waist
  b.add(m.veined, new SphereGeometry(1, 28, 20), place(...spot(515, 1020), 0, 0, [0.105, 0.062, 0.085]))
  // The eye on the trunk and the ball beside it
  b.add(m.veined, new SphereGeometry(1, 16, 12), place(...spot(465, 668), 0.1, 0, 0.015))
  return b
}
