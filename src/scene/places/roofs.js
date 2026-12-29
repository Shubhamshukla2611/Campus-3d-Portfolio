import { ConeGeometry, CylinderGeometry } from 'three'
import { Kit, place, random } from '../kit'
import { prism } from './lawnblock'

// What stands on the roofs. Nobody on the ground sees any of it, so it is drawn for the view from the air only.

// Rows of solar panels, tilted to the south, on thin legs
export function solar(b, m, x, z, y, columns, rows, turn = 0) {
  const field = new Kit()
  for (let r = 0; r < rows; r++) {
    const at = place(0, 0.62, r * 2.5, 0, 1, 0.38)
    const panel = new Kit()
    panel.box(m.silver, columns * 1.06, 0.05, 1.94, 0, 0, 0)
    for (let c = 0; c < columns; c++) panel.box(m.solar, 1, 0.04, 0.93, (c - (columns - 1) / 2) * 1.06, 0.03, -0.48).box(m.solar, 1, 0.04, 0.93, (c - (columns - 1) / 2) * 1.06, 0.03, 0.48)
    field.absorb(panel, at)
    for (const s of [-1, 1]) field.box(m.pole, 0.06, 1, 0.06, (s * columns) / 2.4, 0, r * 2.5 - 0.7).box(m.pole, 0.06, 0.4, 0.06, (s * columns) / 2.4, 0, r * 2.5 + 0.7)
  }
  b.absorb(field, place(x, y, z, turn))
}

// Cooling units in a row: pale boxes with dark fans on top
export function coolers(b, m, x, z, y, n, turn = 0) {
  const row = new Kit()
  for (let i = 0; i < n; i++) {
    row.box(m.grey, 2, 1.5, 2.2, i * 2.35, 0.2, 0).box(m.dark, 1.7, 0.7, 2.24, i * 2.35, 0.4, 0)
    row.cylinder(m.black, 0.72, 0.16, i * 2.35, 1.68, 0, { sides: 14 }).cylinder(m.silver, 0.2, 0.2, i * 2.35, 1.68, 0, { sides: 8 })
  }
  b.absorb(row, place(x, y, z, turn))
}

function tank(b, m, x, z, y, black) {
  if (black) b.cylinder(m.black, 0.75, 1.35, x, y + 0.25, z, { sides: 14 }).cylinder(m.black, 0.75, 0.28, x, y + 1.6, z, { top: 0.25, sides: 14 })
  else b.box(m.paint, 2, 1.5, 1.6, x, y + 0.5, z)
  b.box(m.concrete, 1.9, 0.25, 1.9, x, y, z)
}

// A flat roof w by d with its middle at (x, z): stained concrete inside a parapet, a stair head and the usual clutter.
export function roof(kit, m, { x, z, w, d, y, turn = 0, seed = 1, wall = m.white, high = 0.85, plain = false, panels = true, head = m.warmBrick }) {
  const b = new Kit()
  const rnd = random(seed * 31 + 7)
  b.box(m.roofDeck, w, 0.12, d, 0, 0, 0)
  for (const s of [-1, 1]) b.box(wall, w, high, 0.3, 0, 0, s * (d / 2 - 0.15)).box(wall, 0.3, high, d - 0.6, s * (w / 2 - 0.15), 0, 0)
  if (!plain) {
    // Strips where the felt was mended, and pipes along the edge
    for (let i = 0; i < (w * d) / 90; i++) b.box(rnd() < 0.5 ? m.grey : m.concrete, 0.8 + rnd() * 2.6, 0.015, 0.8 + rnd() * 3.4, (rnd() - 0.5) * (w - 4.4), 0.115, (rnd() - 0.5) * (d - 4.6))
    b.strut(m.pole, [-w / 2 + 0.9, 0.25, -d / 2 + 0.8], [w / 2 - 0.9, 0.25, -d / 2 + 0.8], 0.07, 5)
    const [hx, hz] = [(rnd() < 0.5 ? -1 : 1) * w * 0.27, -d * 0.2]
    const size = Math.min(3.6, d * 0.4)
    b.box(head, size + 0.6, 2.5, size, hx, 0.1, hz).box(m.white, size + 1.1, 0.22, size + 0.5, hx, 2.6, hz).box(m.dark, 0.9, 1.9, 0.08, hx, 0.12, hz + size / 2 + 0.03)
    tank(b, m, hx + (hx > 0 ? -1 : 1) * (size / 2 + 2), hz, 0.1, rnd() < 0.6)
    if (w > 18) tank(b, m, -hx, -d * 0.24, 0.1, true)
    const room = Math.floor((w - 7) / 3)
    if (panels && room > 2) solar(b, m, -hx * 0.55, d * 0.08, 0.12, Math.min(9, room), d > 13 ? 2 : 1)
  }
  kit.absorb(b, place(x, y, z, turn))
}

const octagon = (r, cx = 0, cz = 0) => Array.from({ length: 8 }, (_, i) => {
  const a = (i + 0.5) * (Math.PI / 4)
  return [cx + Math.cos(a) * r, cz - Math.sin(a) * r]
})

// Pavilion of the Secretariat from above: eight sides, a wide white parapet, and in the middle a brick lantern under
// a grey tent roof with glass in it.
export function pavilion(kit, m, x, z, r, y, turn = 0) {
  const b = new Kit()
  prism(b, m.brick, octagon(r), y, 0)
  for (const h of [3.7, 7.2]) prism(b, m.white, octagon(r + 0.14), 0.8, h)
  prism(b, m.white, octagon(r + 0.35), 1.5, y - 0.5)
  prism(b, m.roofDeck, octagon(r - 0.55), 0.1, y + 0.95)
  prism(b, m.warmBrick, octagon(r * 0.5), 2.4, y + 0.9)
  prism(b, m.white, octagon(r * 0.5 + 0.3), 0.3, y + 3.2)
  b.add(m.slate, new ConeGeometry(r * 0.52, 2.3, 8, 1).rotateY(Math.PI / 8), place(0, y + 4.6, 0))
  b.add(m.teal, new CylinderGeometry(0.1, 1.5, 0.9, 8), place(0, y + 5.5, 0))
  for (const [dx, dz, ry] of [[r * 0.72, 0, Math.PI / 2], [-r * 0.72, r * 0.1, Math.PI / 2]]) solar(b, m, dx, dz, y + 1.05, 3, 1, ry)
  b.box(m.white, 1.6, 2.2, 0.2, 0, y + 1, r * 0.72).box(m.white, 1.6, 0.2, 2.2, 0, y + 3.1, r * 0.66)
  kit.absorb(b, place(x, 0, z, turn))
}

// Red teaching block with cut corners and a white band over every floor; its upper floors step back in terraces.
export function terraced(kit, m, x, z, { w, d, floors, turn = 0, seed = 1 }) {
  const b = new Kit()
  const storey = 3.6
  const rnd = random(seed * 17)
  const outline = (hw, hd, c) => [[-hw + c, hd], [hw - c, hd], [hw, hd - c], [hw, -hd + c], [hw - c, -hd], [-hw + c, -hd], [-hw, -hd + c], [-hw, hd - c]]
  const steps = [[1, 0, Math.ceil(floors / 2)], [0.74, 0.1, floors - 1], [0.44, 0.16, floors]]
  let from = 0
  for (const [share, shift, to] of steps) {
    const [hw, hd] = [(w / 2) * share, (d / 2) * Math.min(1, share + 0.12)]
    const part = new Kit()
    const [y0, y1] = [from * storey, to * storey]
    prism(part, m.warmBrick, outline(hw, hd, 3.2), y1 - y0, y0)
    for (let f = from; f < to; f++) {
      prism(part, m.whitewash, outline(hw + 0.16, hd + 0.16, 3.25), 0.7, (f + 1) * storey - 0.7)
      for (const s of [-1, 1]) {
        part.box(m.glass, hw * 2 - 7.6, 1.45, 0.14, 0, f * storey + 1, s * (hd + 0.03)).box(m.glass, 0.14, 1.45, hd * 2 - 7.6, s * (hw + 0.03), f * storey + 1, 0)
      }
    }
    prism(part, m.whitewash, outline(hw + 0.25, hd + 0.25, 3.3), 1, y1 - 0.1)
    prism(part, m.roofDeck, outline(hw - 0.35, hd - 0.35, 3.1), 0.08, y1 + 0.85)
    // Open white frames and stair heads on the terraces
    for (const s of [-1, 1]) {
      const [px, pz] = [s * (hw - 2.4), (rnd() - 0.5) * hd]
      part.box(m.whitewash, 2.4, 0.35, 2.4, px, y1 + 3.3, pz)
      for (const a of [-1, 1]) for (const c of [-1, 1]) part.box(m.whitewash, 0.28, 2.5, 0.28, px + a, y1 + 0.85, pz + c)
    }
    if (share < 0.5) {
      solar(part, m, 0, -hd * 0.3, y1 + 0.95, Math.max(3, Math.floor(hw * 0.9)), 2)
      tank(part, m, hw * 0.4, hd * 0.6, y1 + 0.95, true)
    } else solar(part, m, 0, hd - 3.4, y1 + 0.95, Math.max(3, Math.floor(hw * 0.8)), 1)
    b.absorb(part, place(0, 0, -d * shift))
    from = to
  }
  kit.absorb(b, place(x, 0, z, turn))
}
