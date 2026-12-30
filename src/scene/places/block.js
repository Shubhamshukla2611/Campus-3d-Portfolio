import { Kit, place } from '../kit'

// Two-storey maroon block with pale bands and a stepped parapet. facing turns the front, which starts out towards +z.
// leaveOut lists bays, counted from the left, that stay blank.
export async function campusBlock(kit, m, { x, z, length, depth, facing = 0, leaveOut = [] }, rest) {
  const b = new Kit()
  const front = depth / 2
  b.box(m.brick, length, 8.6, depth, 0, 0, 0)
  b.box(m.band, length + 0.16, 0.75, depth + 0.16, 0, 3.7, 0)
  b.box(m.band, length + 0.3, 1.9, depth + 0.3, 0, 7.6, 0)
  await rest()
  b.box(m.white, length + 0.7, 0.18, depth + 0.7, 0, 9.5, 0)

  const bays = Math.round(length / 5.6)
  for (let i = 0; i < bays; i++) {
    await rest()
    const cx = -length / 2 + ((i + 0.5) * length) / bays
    if (leaveOut.includes(i)) continue
    if (i % 3 === 1) {
      // Full-height glazed recess between brick piers
      b.box(m.brick, 0.6, 9.9, 1.3, cx - 1.7, 0, front + 0.5)
      b.box(m.brick, 0.6, 9.9, 1.3, cx + 1.7, 0, front + 0.5)
      b.box(m.glass, 2.8, 8.4, 0.12, cx, 0.3, front + 0.2)
      for (const y of [2.1, 4.2, 6.3]) b.box(m.green, 2.8, 0.09, 0.2, cx, y, front + 0.2)
      b.box(m.green, 0.09, 8.4, 0.2, cx, 0.3, front + 0.2)
      b.box(m.band, 4.2, 0.5, 1.6, cx, 9.7, front + 0.45)
    } else {
      for (const y of [1.3, 5.2]) {
        b.box(m.white, 2.5, 1.7, 0.1, cx, y - 0.1, front + 0.03)
        b.box(m.glass, 2.3, 1.5, 0.12, cx, y, front + 0.05)
        b.box(m.white, 0.07, 1.5, 0.18, cx, y, front + 0.05)
        b.box(m.band, 2.9, 0.12, 0.6, cx, y + 1.68, front + 0.3)
      }
    }
  }

  kit.absorb(b, place(x, 0, z, facing))
}

// Tall teaching block: red brick with a pale band at every floor. facing works as above.
export function brickTower(kit, m, { x, z, length, depth, floors, facing = 0 }) {
  const b = new Kit()
  const storey = 3.6
  const height = floors * storey
  const front = depth / 2
  b.box(m.brick, length, height + 0.9, depth, 0, 0, 0)
  b.box(m.white, length + 0.5, 0.3, depth + 0.5, 0, height + 0.9, 0)
  const bays = Math.round(length / 4.4)
  for (let f = 0; f < floors; f++) {
    const y = f * storey
    b.box(m.white, length + 0.24, 0.62, depth + 0.24, 0, y + storey - 0.62, 0)
    for (let i = 0; i < bays; i++) {
      const cx = -length / 2 + ((i + 0.5) * length) / bays
      b.box(m.white, 2.9, 1.75, 0.1, cx, y + 0.95, front + 0.03)
      b.box(m.glass, 2.7, 1.55, 0.12, cx, y + 1.05, front + 0.05)
      b.box(m.white, 0.07, 1.55, 0.18, cx, y + 1.05, front + 0.05)
    }
    for (const s of [-1, 1]) {
      for (const dz of [-depth / 4, depth / 4]) {
        b.box(m.white, 0.1, 1.75, 2.3, s * (length / 2 + 0.03), y + 0.95, dz)
        b.box(m.glass, 0.12, 1.55, 2.1, s * (length / 2 + 0.05), y + 1.05, dz)
      }
    }
  }
  // Brick stair towers break up the front
  for (const s of [-1, 1]) {
    b.box(m.brick, 3.4, height + 3, 2.6, (s * length) / 4, 0, front + 0.6)
    b.box(m.white, 3.8, 0.35, 3, (s * length) / 4, height + 3, front + 0.6)
    b.box(m.glass, 0.7, height - 2, 0.1, (s * length) / 4, 1.6, front + 1.92)
  }
  kit.absorb(b, place(x, 0, z, facing))
}
