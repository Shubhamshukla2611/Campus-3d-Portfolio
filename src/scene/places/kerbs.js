// Points along a circle around a centre, from angle a to b (0 along +x, a quarter turn along +z).
export const arc = (cx, cz, r, a, b, n = 7) => Array.from({ length: n + 1 }, (_, i) => {
  const t = a + ((b - a) * i) / n
  return [cx + Math.cos(t) * r, cz + Math.sin(t) * r]
})

export function edge(kit, m, points, lineOffset) {
  for (let i = 0; i < points.length - 1; i++) {
    const [[x0, z0], [x1, z1]] = [points[i], points[i + 1]]
    const length = Math.hypot(x1 - x0, z1 - z0)
    // Round a corner each short step is one block of the pattern
    if (length < 1.2) kit.box(i % 2 ? m.kerbDark : m.kerbLight, 0.22, 0.2, length + 0.03, (x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0))
    else kit.kerb(m, x0, z0, x1, z1)
    // White line painted on the road side of the kerb
    const [nx, nz] = [((z1 - z0) / length) * lineOffset, (-(x1 - x0) / length) * lineOffset]
    kit.box(m.line, 0.13, 0.02, length + 0.08, (x0 + x1) / 2 + nx, 0.03, (z0 + z1) / 2 + nz, Math.atan2(x1 - x0, z1 - z0))
  }
}
