import { CylinderGeometry } from 'three'
import { Kit, place } from '../kit'

const BANDS = [3.6, 7.4]

function turret(b, m, x, z, w, d, height) {
  b.box(m.brick, w, height, d, x, 0, z)
  for (const y of BANDS) b.box(m.white, w + 0.14, 0.75, d + 0.14, x, y, z)
  b.box(m.white, w + 0.24, 0.24, d + 0.24, x, height, z)
}

// Wall of blue glass, bowed out, from x0 to x1.
function curtain(b, m, x0, x1, front, height) {
  const r = 17
  const spread = Math.asin((x1 - x0) / 2 / r)
  const [cx, cz] = [(x0 + x1) / 2, front - Math.cos(spread) * r]
  const shell = (radius, h) => new CylinderGeometry(radius, radius, h, 28, 1, true, -spread, spread * 2)
  // Texture coordinates in metres, as on boxes, so that the rooms behind it can be told apart
  const glass = shell(r, height)
  for (let i = 0, { uv } = glass.attributes; i < uv.count; i++) uv.setXY(i, uv.getX(i) * spread * 2 * r, uv.getY(i) * height)
  b.add(m.curtain, glass, place(cx, height / 2, cz))
  b.add(m.dark, shell(r + 0.12, 0.5), place(cx, height + 0.05, cz))
  const at = (a, radius = r + 0.03) => [cx + Math.sin(a) * radius, cz + Math.cos(a) * radius]
  const columns = 11
  for (let i = 0; i <= columns; i++) {
    const a = -spread + (i * spread * 2) / columns
    const [x, z] = at(a)
    b.box(m.dark, 0.07, height, 0.1, x, 0, z, a)
  }
  for (let y = 1.2; y < height; y += 1.25) {
    for (let i = 0; i < columns; i++) {
      const a = -spread + ((i + 0.5) * spread * 2) / columns
      const [x, z] = at(a)
      b.box(m.dark, (spread * 2 * r) / columns + 0.03, 0.055, 0.08, x, y, z, a)
    }
  }
}

// Block on the left of the main path. The front faces +z, 44 m long, before `at` turns it.
export function glassBlock(kit, m, at) {
  const b = new Kit()
  const front = 6
  // The near corner is cut back, and the glass stands across it, turned towards whoever comes up the path
  for (const [x, z, w, d] of [[8, 0, 28, 12], [-13, -3.4, 14, 5.2]]) {
    b.box(m.brick, w, 9.6, d, x, 0, z)
    for (const y of BANDS) b.box(m.white, w + 0.14, 0.75, d + 0.14, x, y, z)
    b.box(m.white, w + 0.4, 0.25, d + 0.4, x, 9.6, z)
  }
  const glass = new Kit()
  curtain(glass, m, -6.2, 6.2, 0, 10.4)
  b.absorb(glass, place(-10.4, 0, 3, -0.62))
  turret(b, m, -16.9, -0.6, 3, 3.4, 13)
  turret(b, m, -4.2, 5.2, 3, 4.6, 12.6)
  turret(b, m, 3, 5.6, 2.4, 3.6, 11.4)
  turret(b, m, 10.6, 5.4, 3, 4, 12.2)
  turret(b, m, 19, 5.4, 3.2, 4, 11.8)
  // Tall windows, then pairs of smaller ones, between the later turrets
  for (const [x, w] of [[-0.6, 3.4], [6.7, 4.4], [14.8, 4.6]]) {
    for (const y of [0.8, 4.7]) {
      b.box(m.white, w + 0.2, 2.5, 0.1, x, y - 0.1, front + 0.03)
      b.box(m.teal, w, 2.3, 0.12, x, y, front + 0.06)
      const n = Math.round(w / 1.1)
      for (let i = 0; i <= n; i++) b.box(m.dark, 0.07, 2.3, 0.16, x - w / 2 + (i * w) / n, y, front + 0.06)
    }
  }
  kit.absorb(b, at)
}
