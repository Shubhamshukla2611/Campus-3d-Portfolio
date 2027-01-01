import { ExtrudeGeometry, Shape } from 'three'
import { Kit, place } from '../kit'

const STOREY = 3.7

// Upright prism over an outline of [x, z] points.
export function prism(kit, material, points, height, y) {
  const shape = new Shape()
  points.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)))
  kit.add(material, new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }), place(0, y, 0, 0, 1, -Math.PI / 2))
}

const cut = (hw, hd, c, grow = 0) => {
  const [w, d] = [hw + grow, hd + grow]
  const k = c + grow * 0.59
  return [[-w + k, d], [w - k, d], [w, d - k], [w, -d + k], [w - k, -d], [-w + k, -d], [-w, -d + k], [-w, d - k]]
}

// One bay of a floor: a long window set back under the band, with a brick sill and a white rail.
function bay(kit, m, width, y) {
  kit.box(m.dark, width, 2.05, 0.1, 0, y + 0.95, 0.02)
  kit.box(m.teal, width - 0.16, 1.15, 0.12, 0, y + 1.75, 0.06)
  const n = Math.round(width / 0.8)
  for (let i = 0; i <= n; i++) kit.box(m.green, 0.07, 1.2, 0.16, -width / 2 + 0.08 + (i * (width - 0.16)) / n, y + 1.72, 0.06)
  kit.box(m.green, width, 0.07, 0.16, 0, y + 2.3, 0.06)
  kit.box(m.brick, width - 0.5, 0.42, 0.32, 0, y + 1.12, 0.2)
  kit.box(m.white, width, 0.16, 0.5, 0, y + 0.9, 0.24)
}

async function face(kit, m, points, i, floors, bays, { recess = false } = {}, rest) {
  const [[x0, z0], [x1, z1]] = [points[i], points[(i + 1) % points.length]]
  const length = Math.hypot(x1 - x0, z1 - z0)
  const b = new Kit()
  const w = Math.min(5.2, (length - 1.4) / Math.max(1, bays) - 0.9)
  for (let f = 0; f < floors; f++) {
    for (let k = 0; k < bays; k++) {
      await rest()
      const at = new Kit()
      bay(at, m, w, f * STOREY)
      b.absorb(at, place((k - (bays - 1) / 2) * (w + 0.9), 0, 0))
    }
  }
  if (recess) b.box(m.brown, 1.5, floors * STOREY - 5, 0.12, 0, 2.4, 0.06)
  kit.absorb(b, place((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(z0 - z1, x1 - x0)))
}

function body(kit, m, points, grown, floors) {
  prism(kit, m.brick, points, floors * STOREY, 0)
  for (let f = 0; f < floors; f++) prism(kit, m.white, grown, 0.72, (f + 1) * STOREY - 0.72)
}

// The large red block beside the lawn: cut corners, a white band over every floor, brick turrets on the roof.
export async function lawnBlock(kit, m, x, z, rest) {
  const b = new Kit()
  const floors = 6
  const [hw, hd, corner] = [17, 14.5, 6.5]
  const main = cut(hw, hd, corner)
  body(b, m, main, cut(hw, hd, corner, 0.16), floors)
  const top = floors * STOREY
  await face(b, m, main, 0, floors, 3, {}, rest)
  await face(b, m, main, 1, floors, 0, { recess: true }, rest)
  await face(b, m, main, 2, floors, 2, {}, rest)
  await face(b, m, main, 3, floors, 1, {}, rest)
  await face(b, m, main, 5, floors, 1, {}, rest)
  await face(b, m, main, 6, floors, 2, {}, rest)
  await face(b, m, main, 7, floors, 0, { recess: true }, rest)

  // Turrets on the corners, white boxes and planting between them
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const [tx, tz] = [sx * (hw - corner / 2 - 0.9), sz * (hd - corner / 2 - 0.9)]
      b.box(m.brick, 7.6, 3.4, 3, tx, top, tz, (sx * sz * Math.PI) / 4)
      b.box(m.white, 7.9, 0.2, 3.3, tx, top + 3.4, tz, (sx * sz * Math.PI) / 4)
    }
    b.box(m.brick, 2.2, 4.1, 2.2, sx * 10.6, top, hd - 1.3)
    b.box(m.white, 2.4, 0.2, 2.4, sx * 10.6, top + 4.1, hd - 1.3)
  }
  b.box(m.white, 14, 1.7, 1, 0, top, hd - 0.7)
  b.box(m.white, 1, 1.7, 12, hw - 0.7, top, 0)
  b.box(m.brick, 2.4, 2.8, 2, 0, top, hd - 2.4)
  for (const dx of [-5, 5]) {
    b.box(m.white, 3, 2.4, 3, dx, top, 4)
    b.box(m.dark, 4.4, 0.18, 3, dx, top + 2.7, 5, 0.2)
  }

  // Wings that step down towards the main path
  for (const [wx, w, d, n] of [[-20.2, 6.6, 11, 4], [-25.6, 5, 9, 3]]) {
    await rest()
    const h = n * STOREY
    b.box(m.brick, w, h, d * 2, wx, 0, 0)
    for (let f = 0; f < n; f++) b.box(m.white, w + 0.3, 0.72, d * 2 + 0.32, wx, (f + 1) * STOREY - 0.72, 0)
    b.box(m.white, w - 1.4, 1.1, 1, wx + 0.4, h, d - 0.7)
    b.box(m.brick, 1.7, 2.3, 2.4, wx - w / 2 + 0.85, h, d - 1.2)
    for (const s of [-1, 1]) {
      const end = new Kit()
      for (let f = 0; f < n; f++) bay(end, m, w - 1.6, f * STOREY)
      b.absorb(end, place(wx, 0, s * d, s > 0 ? 0 : Math.PI))
    }
    // White stair head and planter on each terrace
    b.box(m.white, 2, 2.2, 0.16, wx + 0.6, h, d - 3.4).box(m.white, 2, 2.2, 0.16, wx + 0.6, h, d - 6.4).box(m.white, 2.2, 0.16, 3.4, wx + 0.6, h + 2.2, d - 4.9)
    if (n === 3) {
      const side = new Kit()
      for (let f = 0; f < n; f++) for (const k of [-1, 0, 1]) side.absorb(((t) => (bay(t, m, 4.4, f * STOREY), t))(new Kit()), place(k * 5.6, 0, 0))
      b.absorb(side, place(wx - w / 2, 0, 0, -Math.PI / 2))
    }
  }
  await kit.absorbSlowly(b, place(x, 0, z), rest)
}
