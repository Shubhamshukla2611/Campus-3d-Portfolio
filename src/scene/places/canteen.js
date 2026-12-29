import { BufferAttribute, BufferGeometry, CylinderGeometry, LatheGeometry, Vector2 } from 'three'
import { Kit, place } from '../kit'
import { NEUTRAL } from '../lamps'
import { addSign } from './sign'

// The canteen along the left side of the plaza: a long red room under a lean-to roof of corrugated sheet, and behind
// it the round room with its band of windows and the tiled roofs. Its front faces the plaza (+x).
const FRONT = -11.6
const NEAR = -314.6
const FAR = -339.4
const EAVE = [FRONT + 1.15, 2.95] // x and height of the edge of the sheet roof
const RIDGE = [-17.4, 4.5]

// Corrugated sheet between two edges that run along z
function sheet([x0, y0], [x1, y1], z0, z1) {
  const wave = 0.24
  const n = Math.round((Math.abs(z1 - z0) / wave) * 6)
  const long = Math.hypot(x1 - x0, y1 - y0)
  const up = [Math.abs(y1 - y0) / long, Math.abs(x1 - x0) / long] // across the slope: x and y
  const position = []
  const normal = []
  const uv = []
  for (let i = 0; i <= n; i++) {
    const z = z0 + ((z1 - z0) * i) / n
    const a = ((z - z0) / wave) * Math.PI * 2
    const lift = Math.sin(a) * 0.03
    const lean = -((Math.cos(a) * 0.03 * Math.PI * 2) / wave)
    const l = Math.hypot(1, lean)
    for (const [x, y, v] of [[x0, y0, 0], [x1, y1, long]]) {
      position.push(x + up[0] * lift, y + up[1] * lift, z)
      normal.push(up[0] / l, up[1] / l, lean / l)
      uv.push(z, v)
    }
  }
  const index = []
  for (let i = 0; i < n; i++) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  return g
}

// A roof laid with rows of clay tiles, each row lying a little over the one below. sides 4 gives a tent roof.
function tiledRoof(radius, rise, sides, rows) {
  const profile = []
  for (let i = 0; i < rows; i++) {
    const [low, high] = [i / rows, (i + 1) / rows]
    profile.push(new Vector2(radius * (1 - low), rise * low + 0.05), new Vector2(radius * (1 - high) + 0.03, rise * high + 0.02))
  }
  const g = new LatheGeometry([new Vector2(radius - 0.25, -0.06), new Vector2(radius, -0.02), ...profile, new Vector2(0.001, rise + 0.08)], sides).toNonIndexed()
  g.computeVertexNormals()
  return g
}

function roundRoom(kit, m, x, z) {
  const [r, sill, head] = [3.7, 4.55, 6.35]
  kit.cylinder(m.white, r, sill, x, 0, z, { sides: 48 }).cylinder(m.white, r + 0.12, 0.16, x, sill, z, { sides: 48 })
  kit.cylinder(m.staffed, r - 0.12, head - sill, x, sill, z, { sides: 24 })
  kit.cylinder(m.white, r + 0.05, 0.4, x, head, z, { sides: 48 })
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const wide = i % 4 === 0
    kit.box(wide ? m.white : m.black, wide ? 0.42 : 0.07, head - sill, wide ? 0.3 : 0.1, x + Math.sin(a) * (r - 0.1), sill, z + Math.cos(a) * (r - 0.1), a)
  }
  kit.add(m.black, new CylinderGeometry(r - 0.08, r - 0.08, 0.06, 24, 1, true), place(x, (sill + head) / 2 + 0.2, z))
  kit.add(m.tileRoof, tiledRoof(r + 0.95, 1.55, 16, 9), place(x, head + 0.4, z))
}

export function buildCanteen(kit, m) {
  const length = NEAR - FAR
  const mid = (NEAR + FAR) / 2
  const OPEN = 5 // the far end is open towards the plaza
  const closed = length - OPEN
  // Front wall with a door near the bridge, then windows
  const wall = new Kit()
  const openings = [[1.1, 2.3, 0, 2.2, 'door'], ...Array.from({ length: 5 }, (_, i) => [3.6 + i * 3.2, 5.4 + i * 3.2, 0.95, 2.25, 'window'])]
  let at = 0
  const piece = (a, b, y0, y1) => b - a > 0.01 && y1 - y0 > 0.01 && wall.box(m.warmBrick, 0.24, y1 - y0, b - a, 0, y0, -(a + b) / 2)
  for (const [a, b, sill, head, kind] of openings) {
    piece(at, a, 0, 3.1)
    piece(a, b, 0, sill)
    piece(a, b, head, 3.1)
    at = b
    const c = -(a + b) / 2
    const w = b - a
    if (kind === 'door') {
      wall.box(m.hall, 0.04, head, w, -0.1, 0, c)
      for (const s of [-1, 1]) wall.box(m.black, 0.12, head, 0.09, 0.02, 0, c + s * (w / 2 - 0.045))
      wall.box(m.black, 0.12, 0.09, w, 0.02, head - 0.09, c)
      continue
    }
    wall.box(m.staffed, 0.04, head - sill, w, -0.06, sill, c)
    for (const s of [-1, 0, 1]) wall.box(m.white, 0.1, head - sill, 0.07, 0.04, sill, c + s * (w / 2 - 0.035))
    for (const y of [sill - 0.04, head - 0.04]) wall.box(m.white, 0.16, 0.08, w + 0.1, 0.06, y, c)
  }
  piece(at, closed, 0, 3.1)
  kit.absorb(wall, place(FRONT, 0, NEAR))
  // End walls, the room behind the open part, and its counter
  kit.box(m.warmBrick, 5.6, 3.1, 0.24, FRONT - 2.8, 0, NEAR - 0.12)
  kit.box(m.warmBrick, 5.4, 3.1, 0.24, FRONT - 2.8, 0, NEAR - closed + 0.12)
  kit.box(m.hall, 0.1, 3.1, OPEN, FRONT - 3.6, 0, FAR + OPEN / 2).box(m.silver, 0.7, 1, OPEN - 1, FRONT - 2.7, 0, FAR + OPEN / 2)
  kit.box(m.warmBrick, 5.6, 3.1, 0.24, FRONT - 2.8, 0, FAR + 0.12)
  for (const z of [FAR + 0.3, FAR + OPEN / 2]) kit.box(m.white, 0.26, 2.95, 0.26, FRONT, 0, z)
  kit.light([FRONT - 1.2, 2.6, FAR + OPEN / 2], { color: NEUTRAL, power: 8, reach: 9, day: 0.3 })
  kit.box(m.lamp, 0.08, 0.05, 1.2, FRONT - 1.2, 2.72, FAR + OPEN / 2)

  // Sheet roof with its rafters and gutter
  kit.add(m.redRoof, sheet(EAVE, RIDGE, NEAR + 0.5, FAR - 0.5))
  for (let i = 0; i <= 10; i++) kit.strut(m.brown, [EAVE[0] - 0.05, EAVE[1] - 0.09, NEAR + 0.2 - (i * (length + 0.4)) / 10], [RIDGE[0], RIDGE[1] - 0.09, NEAR + 0.2 - (i * (length + 0.4)) / 10], 0.045, 4)
  kit.box(m.maroon, 0.1, 0.16, length + 1, EAVE[0] + 0.02, EAVE[1] - 0.12, mid)
  // Triangles that close the roof at its ends
  for (const z of [NEAR - 0.02, FAR + 0.02]) {
    const g = new BufferGeometry()
    const p = [FRONT, 3.05, z, RIDGE[0], 3.05, z, RIDGE[0], RIDGE[1] - 0.05, z]
    g.setAttribute('position', new BufferAttribute(new Float32Array(z > mid ? [...p.slice(0, 3), ...p.slice(6), ...p.slice(3, 6)] : p), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 5, 0, 5, 1.5]), 2))
    g.computeVertexNormals()
    kit.add(m.warmBrick, g)
  }

  // Kitchen block behind, with a pale parapet
  kit.box(m.pinkWall, 13.4, 5.2, length - 0.4, RIDGE[0] - 6.7, 0, mid).box(m.white, 13.8, 0.22, length, RIDGE[0] - 6.7, 5.2, mid)
  roundRoom(kit, m, -16.4, -331)
  for (const z of [-318.6, -325.2]) kit.add(m.tileRoof, tiledRoof(4.6, 1.7, 4, 8), place(-22.4, 5.4, z, Math.PI / 4))

  // Name board at right angles to the wall, by the door
  kit.box(m.black, 0.07, 2.75, 0.07, FRONT + 0.32, 0, NEAR - 0.35).box(m.black, 0.07, 2.75, 0.07, FRONT + 1.56, 0, NEAR - 0.35).box(m.black, 1.32, 0.66, 0.06, FRONT + 0.94, 2.06, NEAR - 0.35)
  addSign(kit, 'CANTEEN', 1.22, 0.5, place(FRONT + 0.94, 2.39, NEAR - 0.31), { background: '#3a2430', color: '#f6efe2', size: 0.6 })
  // Coolers on the wall, a bin, and the grating over the drain
  for (const z of [-326.1, -332.5]) {
    kit.box(m.paint, 0.34, 0.62, 0.86, FRONT + 0.34, 0.3, z).box(m.pole, 0.36, 0.06, 0.9, FRONT + 0.34, 0.22, z)
    kit.add(m.dark, new CylinderGeometry(0.23, 0.23, 0.02, 24), place(FRONT + 0.515, 0.61, z + 0.12, 0, 1, 0, Math.PI / 2))
  }
  kit.cylinder(m.green, 0.24, 0.75, FRONT + 0.6, 0, -322.9, { top: 0.29, sides: 18 })
  kit.box(m.slate, 0.7, 0.05, length, FRONT + 0.75, 0.0, mid)
}
