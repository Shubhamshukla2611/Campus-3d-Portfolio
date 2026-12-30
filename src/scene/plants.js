import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, SphereGeometry, TubeGeometry, Vector3,
} from 'three'
import { place, random } from './kit'
import { addPlants, hash, patches, tint } from './scatter'
import { weather } from './surface'

class Leaves {
  positions = []
  normals = []
  colors = []

  triangle(a, b, c, normal, color, tip = color) {
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    this.normals.push(normal.x, normal.y, normal.z, normal.x, normal.y, normal.z, normal.x, normal.y, normal.z)
    this.colors.push(color.r, color.g, color.b, color.r, color.g, color.b, tip.r, tip.g, tip.b)
  }

  // The two halves of a leaf share corners. Kept once, they take a third less memory and work.
  geometry() {
    const { positions, normals, colors } = this
    const kept = []
    const alike = (list, a, b) => list[a] === list[b] && list[a + 1] === list[b + 1] && list[a + 2] === list[b + 2]
    const same = (a, b) => alike(positions, a * 3, b * 3) && alike(normals, a * 3, b * 3) && alike(colors, a * 3, b * 3)
    const index = []
    for (let i = 0; i < positions.length / 3; i++) {
      let k = -1
      for (let j = i - (i % 3) - 3; k < 0 && j >= 0 && j < i - (i % 3); j++) if (same(i, j)) k = index[j]
      index.push(k < 0 ? kept.push(i) - 1 : k)
    }
    const g = new BufferGeometry()
    for (const [name, list] of [['position', positions], ['normal', normals], ['color', colors]]) {
      const values = new Float32Array(kept.length * 3)
      kept.forEach((i, k) => {
        for (let c = 0; c < 3; c++) values[k * 3 + c] = list[i * 3 + c]
      })
      g.setAttribute(name, new BufferAttribute(values, 3))
    }
    g.setIndex(index)
    return g
  }
}

const vary = (hex, rnd, amount = 0.16) => {
  const c = new Color(hex)
  return c.offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * amount)
}

// lying: the leaf shows its broad side outwards instead of pointing that way
function scatterLeaf(leaves, point, normal, size, rnd, dark, light, lying = false) {
  const dir = new Vector3(rnd() - 0.5, rnd() - 0.25, rnd() - 0.5).addScaledVector(normal, lying ? 0.1 : 0.55).normalize()
  const across = new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)
  if (lying) across.addScaledVector(normal, 0.9)
  const side = new Vector3().crossVectors(dir, across).normalize()
  const length = size * (0.7 + rnd() * 0.7)
  const left = point.clone().addScaledVector(dir, length * 0.45).addScaledVector(side, length * 0.28)
  const right = point.clone().addScaledVector(dir, length * 0.45).addScaledVector(side, -length * 0.28)
  const tip = point.clone().addScaledVector(dir, length)
  // Shading leans on the shape of the whole bush, which reads as volume instead of noise.
  const shade = normal.clone().addScaledVector(dir, 0.45).normalize()
  const base = vary(dark, rnd)
  const end = vary(light, rnd)
  leaves.triangle(left, right, point, shade, base)
  leaves.triangle(left, right, tip, shade, base, end)
}

// What shows between the leaves of a clipped plant: more leaves, deeper in the shade. In a single flat colour it would
// look like a box or a ball inside the plant.
const depths = (dark, seed, least, most) => {
  const rnd = random(seed + 500)
  return () => new Color(dark).multiplyScalar(least + rnd() ** 1.5 * (most - least))
}

export function hedgeGeometry(length, height, depth, { count, dark, light, size = 0.13, seed = 1 }) {
  const rnd = random(seed)
  const leaves = new Leaves()
  const faces = [
    { n: new Vector3(1, 0, 0), area: length * height, lying: 0.5, at: (u, v) => new Vector3(depth / 2, v * height, (u - 0.5) * length) },
    { n: new Vector3(-1, 0, 0), area: length * height, lying: 0.5, at: (u, v) => new Vector3(-depth / 2, v * height, (u - 0.5) * length) },
    { n: new Vector3(0, 1, 0), area: length * depth * 1.3, at: (u, v) => new Vector3((v - 0.5) * depth, height, (u - 0.5) * length) },
  ]
  for (const s of [-1, 1]) {
    // Seen head-on where a hedge stops: more leaves than their size alone would give them, most of them lying flat
    faces.push({ n: new Vector3(0, 0, s), area: depth * height, extra: 1.9, lying: 0.75, at: (u, v) => new Vector3((u - 0.5) * depth, v * height, (s * length) / 2) })
  }
  const area = faces.reduce((sum, f) => sum + f.area, 0)
  for (const f of faces) {
    for (let i = 0; i < ((count * f.area) / area) * (f.extra ?? 1); i++) {
      const p = f.at(rnd(), rnd())
      p.addScaledVector(f.n, (rnd() - 0.6) * 0.14)
      scatterLeaf(leaves, p, f.n, size, rnd, dark, light, f.lying && i % 4 < f.lying * 4)
    }
  }
  const core = depths(dark, seed, 0.08, 0.4)
  // The ends face the sun with few leaves on them; left in shade they look like depth.
  const inside = depths(dark, seed + 1, 0.03, 0.4)
  const w = depth / 2 - 0.08
  const h = height - 0.08
  const l = length / 2 - 0.12
  const quad = (a, b, c, d, n, shade = core) => {
    const across = Math.max(2, Math.round(a.distanceTo(d) / 0.19))
    const up = Math.max(2, Math.round(a.distanceTo(b) / 0.19))
    // Pushed in unevenly. How far depends on the place alone, so that the sides still meet along their edges.
    const at = (i, j) => {
      const p = a.clone().lerp(d, i / across).lerp(b.clone().lerp(c, i / across), j / up)
      const much = hash(Math.round(p.x * 40) + Math.round(p.z * 40) * 3.7, Math.round(p.y * 40) + seed, 5)
      return p.set(p.x * (1 - 0.24 * much), p.y * (1 - 0.16 * much), p.z * (1 - 0.06 * much))
    }
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < up; j++) {
        const [p, q, r, t] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]
        leaves.triangle(p, q, r, n, shade(), shade())
        leaves.triangle(p, r, t, n, shade(), shade())
      }
    }
  }
  const v = (x, y, z) => new Vector3(x, y, z)
  quad(v(w, 0, -l), v(w, h, -l), v(w, h, l), v(w, 0, l), v(1, 0, 0))
  quad(v(-w, 0, l), v(-w, h, l), v(-w, h, -l), v(-w, 0, -l), v(-1, 0, 0))
  quad(v(-w, h, l), v(w, h, l), v(w, h, -l), v(-w, h, -l), v(0, 1, 0))
  quad(v(-w, 0, l), v(w, 0, l), v(w, h, l), v(-w, h, l), v(0, 0, 1), inside)
  quad(v(w, 0, -l), v(-w, 0, -l), v(-w, h, -l), v(w, h, -l), v(0, 0, -1), inside)
  return leaves.geometry()
}

export function bushGeometry({ count = 900, dark, light, size = 0.14, seed = 2, squash = 0.85 }) {
  const rnd = random(seed)
  const leaves = new Leaves()
  const core = depths(dark, seed, 0.1, 0.65)
  for (let i = 0; i < count; i++) {
    const y = rnd() * 1.25 - 0.25
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const n = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).normalize()
    const p = n.clone().multiplyScalar(1.04 - rnd() ** 1.6 * 0.24)
    p.y = (p.y + 0.25) * squash
    scatterLeaf(leaves, p, n, size, rnd, dark, light)
  }
  for (let i = 0; i < 18; i++) {
    for (let j = 0; j < 8; j++) {
      const at = (ii, jj) => {
        const phi = (jj / 8) * 1.8
        const th = (ii / 18) * Math.PI * 2
        return new Vector3(Math.sin(phi) * Math.cos(th) * 0.78, (Math.cos(phi) * 0.78 + 0.25) * squash, Math.sin(phi) * Math.sin(th) * 0.78)
      }
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
      leaves.triangle(a, b, c, a.clone().normalize(), core(), core())
      leaves.triangle(a, c, d, a.clone().normalize(), core(), core())
    }
  }
  return leaves.geometry()
}

// A shrub left to grow: uneven shoots over a few swellings, drawn in a little at the foot. As wide as bushGeometry.
export function shrubGeometry({ count = 780, dark, light, size = 0.185, seed = 2 }) {
  const rnd = random(seed)
  const leaves = new Leaves()
  const core = depths(dark, seed, 0.1, 0.65)
  const swells = Array.from({ length: 6 }, (_, i) => {
    const a = i * 1.15 + rnd() * 0.8
    const up = rnd() * 0.9 - 0.1
    return [new Vector3(Math.cos(a), up, Math.sin(a)).normalize(), 0.16 + rnd() * 0.2]
  })
  const surface = (n, k = 1) => {
    const reach = swells.reduce((r, [dir, much]) => r + much * Math.exp((n.dot(dir) - 1) * 7), 0.76) * k
    return new Vector3(n.x * reach, 0.4 + n.y * reach * 0.76, n.z * reach)
  }
  while (leaves.positions.length < count * 18) {
    const y = rnd() * 1.5 - 0.5
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(1 - y * y)
    const n = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    const shoot = rnd() < 0.09 ? rnd() * 0.16 : 0
    // Leaves at several depths, so that one looks between them into shade rather than onto a solid ball
    const p = surface(n, 1.05 - rnd() ** 1.5 * 0.33 + shoot)
    if (p.y < 0.03) continue
    scatterLeaf(leaves, p, n, size, rnd, dark, light)
  }
  const ball = new SphereGeometry(1, 10, 7).toNonIndexed().attributes.position
  for (let i = 0; i < ball.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => surface(new Vector3().fromBufferAttribute(ball, i + j), 0.7))
    if (Math.max(a.y, b.y, c.y) < 0) continue
    leaves.triangle(a, b, c, new Vector3().fromBufferAttribute(ball, i), core(), core())
  }
  return leaves.geometry()
}

export function palmGeometry(seed = 3, height = 5.4) {
  const rnd = random(seed)
  const lean = (rnd() - 0.5) * 0.5
  const curve = new CatmullRomCurve3([
    new Vector3(0, -0.1, 0),
    new Vector3(lean * 0.4, height * 0.5, 0),
    new Vector3(lean, height, 0),
  ])
  const trunk = new TubeGeometry(curve, 26, 0.27, 11)
  const pos = trunk.attributes.position
  const uv = trunk.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const t = uv.getX(i)
    const c = curve.getPoint(t)
    // Alternating rings give the stepped trunk of a date palm.
    const swell = (1 + (Math.round(t * 26) % 2) * 0.16) * (1.15 - t * 0.3)
    pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * swell, pos.getY(i), c.z + (pos.getZ(i) - c.z) * swell)
    uv.setXY(i, uv.getY(i) * 1.7, t * height)
  }
  trunk.computeVertexNormals()

  const leaves = new Leaves()
  const crown = new Vector3(lean, height, 0)
  const fronds = 30
  for (let f = 0; f < fronds; f++) {
    const a = f * 2.39996 + rnd() * 0.3
    const rise = 1.25 - (f / fronds) * 1.65 + rnd() * 0.15
    const out = new Vector3(Math.cos(a), 0, Math.sin(a))
    const across = new Vector3(-out.z, 0, out.x)
    const length = 2.5 + rnd() * 0.6
    const at = (t) =>
      crown.clone().addScaledVector(out, Math.cos(rise * (1 - t * 0.5)) * length * t).add(new Vector3(0, Math.sin(rise) * length * t - 1.5 * t * t, 0))
    const n = 24
    for (let i = 1; i <= n; i++) {
      const t = i / n
      const p = at(t)
      const along = at(Math.min(1, t + 0.03)).sub(at(t - 0.03)).normalize()
      const reach = 0.75 * Math.sin(Math.PI * (0.12 + t * 0.8)) + 0.08
      const dark = vary('#3d5c26', rnd, 0.08)
      const light = vary('#86a14a', rnd, 0.1)
      for (const s of [-1, 1]) {
        const tip = p.clone().addScaledVector(across, s * reach * 0.8).addScaledVector(along, reach * 0.6).add(new Vector3(0, 0.12 - reach * 0.25, 0))
        const width = along.clone().multiplyScalar(0.045)
        leaves.triangle(p.clone().sub(width), p.clone().add(width), tip, new Vector3(across.x * s * 0.4, 0.9, across.z * s * 0.4).normalize(), dark, light)
      }
      const back = at(t - 1 / n)
      const rib = across.clone().multiplyScalar(0.03)
      leaves.triangle(back.clone().sub(rib), back.clone().add(rib), p, new Vector3(0, 1, 0), vary('#8c9a52', rnd, 0.05))
    }
  }
  return { trunk, crown: leaves.geometry() }
}

export function fanPalmGeometry(seed = 5) {
  const rnd = random(seed)
  const leaves = new Leaves()
  for (let f = 0; f < 17; f++) {
    const a = f * 2.39996
    const rise = 1.3 - (f / 17) * 1.35
    const dir = new Vector3(Math.cos(a) * Math.cos(rise), Math.sin(rise), Math.sin(a) * Math.cos(rise))
    const side = new Vector3(-Math.sin(a), 0, Math.cos(a))
    const hub = dir.clone().multiplyScalar(1 + rnd() * 0.3).add(new Vector3(0, 0.9, 0))
    const root = new Vector3(0, 0.7, 0)
    const stalk = side.clone().multiplyScalar(0.03)
    leaves.triangle(root.clone().sub(stalk), root.clone().add(stalk), hub, side, vary('#7d9068', rnd, 0.05))
    const normal = new Vector3().crossVectors(side, dir).normalize()
    if (normal.y < 0) normal.negate()
    const blades = 24
    for (let i = 0; i < blades; i++) {
      const t0 = ((i + 0.5) / blades - 0.5) * 4.6
      const blade = dir.clone().multiplyScalar(Math.cos(t0)).addScaledVector(side, Math.sin(t0))
      const reach = 0.95 + rnd() * 0.15
      const edge = new Vector3().crossVectors(blade, normal).multiplyScalar(0.085)
      const mid = hub.clone().addScaledVector(blade, reach * 0.62)
      const tip = hub.clone().addScaledVector(blade, reach).add(new Vector3(0, -0.12, 0))
      const n = normal.clone().addScaledVector(edge, i % 2 ? 4 : -4).normalize()
      const c = vary('#8ba58e', rnd, 0.1)
      leaves.triangle(mid.clone().sub(edge), mid.clone().add(edge), hub, n, c)
      leaves.triangle(mid.clone().sub(edge), mid.clone().add(edge), tip, n, c)
    }
  }
  return leaves.geometry()
}

export function spikyGeometry(seed = 6, dark = '#47702d', light = '#a3bd58') {
  const rnd = random(seed)
  const leaves = new Leaves()
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2
    const lean = 0.25 + rnd() * 0.8
    const h = 0.5 + rnd() * 0.4
    const out = new Vector3(Math.cos(a), 0, Math.sin(a))
    const side = new Vector3(-out.z, 0, out.x).multiplyScalar(0.028)
    const mid = out.clone().multiplyScalar(h * lean * 0.45).add(new Vector3(0, h * 0.65, 0))
    const tip = out.clone().multiplyScalar(h * lean).add(new Vector3(0, h * (1.05 - lean * 0.35), 0))
    const n = out.clone().multiplyScalar(-0.3).add(new Vector3(0, 1, 0)).normalize()
    const d = vary(dark, rnd)
    const l = vary(light, rnd)
    leaves.triangle(mid.clone().sub(side), mid.clone().add(side), new Vector3(), n, d)
    leaves.triangle(mid.clone().sub(side), mid.clone().add(side), tip, n, d, l)
  }
  return leaves.geometry()
}

// A tuft of grass. bend lays the blades over, and gives each a second segment to do it with.
export function tuftGeometry(seed, dark, light, { blades = 9, low = 0.09, high = 0.21, root = 0.14, width = 0.012, bend = 0 } = {}) {
  const rnd = random(seed)
  const leaves = new Leaves()
  const up = new Vector3(0, 1, 0)
  // Drawn once from each side: a two-sided material would turn the far side's light upside down and blacken it.
  const both = (a, b, c, base, end) => {
    leaves.triangle(a, b, c, up, base, end)
    leaves.triangle(b, a, c, up, base, end)
  }
  for (let i = 0; i < blades; i++) {
    const a = rnd() * Math.PI * 2
    const foot = new Vector3((rnd() - 0.5) * 2 * root, 0, (rnd() - 0.5) * 2 * root)
    const side = new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(width)
    const out = foot.clone().multiplyScalar(0.5 / root).add(new Vector3(rnd() - 0.5, 0, rnd() - 0.5))
    const height = low + rnd() * (high - low)
    const [base, end] = [vary(dark, rnd), vary(light, rnd)]
    const half = base.clone().lerp(end, 0.55)
    const [left, right] = [foot.clone().sub(side), foot.clone().add(side)]
    if (!bend) {
      both(left, right, foot.clone().add(new Vector3((rnd() - 0.5) * 0.14, height, (rnd() - 0.5) * 0.14)), base, end)
      continue
    }
    const middle = foot.clone().addScaledVector(out, height * bend * 0.3).setY(height * 0.72)
    const tip = foot.clone().addScaledVector(out, height * bend).setY(height * (1.05 - bend * 0.3))
    const [ml, mr] = [middle.clone().addScaledVector(side, -0.8), middle.clone().addScaledVector(side, 0.8)]
    both(left, right, mr, base, half)
    both(left, mr, ml, base, half)
    both(ml, mr, tip, half, end)
  }
  return leaves.geometry()
}

// Low rosette of broad leaves, as comes up among rough grass.
export function rosetteGeometry(seed, dark, light) {
  const rnd = random(seed)
  const leaves = new Leaves()
  const up = new Vector3(0, 1, 0)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + rnd() * 0.5
    const out = new Vector3(Math.cos(a), 0, Math.sin(a))
    const side = new Vector3(-out.z, 0, out.x)
    const length = 0.09 + rnd() * 0.09
    const middle = out.clone().multiplyScalar(length * 0.55).setY(0.035 + rnd() * 0.05)
    const [l, r] = [middle.clone().addScaledVector(side, -length * 0.24), middle.clone().addScaledVector(side, length * 0.24)]
    const tip = out.clone().multiplyScalar(length).setY(0.02 + rnd() * 0.05)
    const [base, end] = [vary(dark, rnd), vary(light, rnd)]
    leaves.triangle(l, new Vector3(), r, up, base)
    leaves.triangle(l, r, tip, up, base, end)
    leaves.triangle(r, new Vector3(), l, up, base)
    leaves.triangle(r, l, tip, up, base, end)
  }
  return leaves.geometry()
}

// Dense, many-lobed crown that reaches down to the ground, one unit tall. Rows of it make a belt of trees.
export async function thicketGeometry(seed, dark, light, rest, count = 3700) {
  const rnd = random(seed)
  const inner = depths(dark, seed, 0.03, 0.16)
  const leaves = new Leaves()
  const lobes = [[0, 0.7, 0, 0.29]]
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + rnd()
    lobes.push([Math.cos(a) * 0.27, 0.5 + rnd() * 0.16, Math.sin(a) * 0.27, 0.23 + rnd() * 0.05])
    lobes.push([Math.cos(a + 0.8) * 0.33, 0.22 + rnd() * 0.06, Math.sin(a + 0.8) * 0.33, 0.25 + rnd() * 0.05])
  }
  for (const [k, [x, y, z, r]] of lobes.entries()) {
    await rest()
    const centre = new Vector3(x, y, z)
    for (let i = 0; i < count / lobes.length; i++) {
      const n = new Vector3(rnd() - 0.5, rnd() * 1.1 - 0.42, rnd() - 0.5).normalize()
      // Leaves at several depths; the deeper ones, and those under a swelling, stand in the shade of the others.
      const deep = rnd() ** 1.4
      const p = centre.clone().addScaledVector(n, r * (1.1 - deep * 0.32))
      if (p.y < 0.01 || lobes.some(([ox, oy, oz, or], j) => j !== k && p.distanceTo(new Vector3(ox, oy, oz)) < or * 0.88)) continue
      const from = leaves.colors.length
      scatterLeaf(leaves, p, n, 0.062, rnd, dark, light)
      const open = (1 - 0.62 * deep) * (0.62 + 0.38 * Math.min(1, Math.max(0, n.y + 0.55)))
      for (let j = from; j < leaves.colors.length; j++) leaves.colors[j] *= open
    }
    const ball = new SphereGeometry(r * 0.76, 12, 9).toNonIndexed().translate(x, y, z).attributes.position
    for (let i = 0; i < ball.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(ball, i + j))
      leaves.triangle(a, b, c, a.clone().sub(centre).normalize(), inner(), inner())
    }
  }
  return leaves.geometry()
}

// Belt of thickets along a line, in rows set back from each other. away points out of the open ground.
export function addBelt(kit, m, plants, [x0, z0], [x1, z1], { rows = 2, away = [0, 1], low = 5, high = 7.5, seed = 3 } = {}) {
  const rnd = random(seed)
  const length = Math.hypot(x1 - x0, z1 - z0)
  const spots = []
  for (let r = 0; r < rows; r++) {
    const step = 2.9 + r * 0.7
    for (let d = (r % 2) * 1.4; d <= length; d += step * (0.85 + rnd() * 0.3)) {
      const t = d / length
      const out = r * 3 + rnd() * 1.1
      const height = (low + (high - low) * rnd()) * (1 + r * 0.22)
      const wide = Math.min(height, 5.4) * (0.95 + rnd() * 0.25)
      spots.push(place(x0 + (x1 - x0) * t + away[0] * out, -0.1, z0 + (z1 - z0) * t + away[1] * out, rnd() * 6, [wide, height, wide]))
    }
  }
  addPlants(kit, m.leafDense, plants.thicket, spots)
}

// A banyan: bundled trunk, long limbs, curtains of hanging roots and a broad crown.
export async function banyanGeometry(rest, seed = 31) {
  const rnd = random(seed)
  const wood = []
  const tube = (points, radius, segments, taper) => {
    const curve = new CatmullRomCurve3(points)
    const g = new TubeGeometry(curve, segments, radius, 7)
    const pos = g.attributes.position
    const uv = g.attributes.uv
    for (let i = 0; i < pos.count; i++) {
      const t = uv.getX(i)
      const c = curve.getPointAt(t)
      const k = 1 - t * taper
      pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * k, c.y + (pos.getY(i) - c.y) * k, c.z + (pos.getZ(i) - c.z) * k)
      uv.setXY(i, uv.getY(i) * radius * 6, t * curve.getLength())
    }
    g.computeVertexNormals()
    wood.push(g)
  }
  for (let i = 0; i < 15; i++) {
    await rest()
    const a = (i / 15) * Math.PI * 2
    const r = 0.95 + rnd() * 0.35
    const twist = a + 0.7
    tube([
      new Vector3(Math.cos(a) * r * 1.5, -0.1, Math.sin(a) * r * 1.5),
      new Vector3(Math.cos(a + 0.25) * r * 0.75, 1.1, Math.sin(a + 0.25) * r * 0.75),
      new Vector3(Math.cos(twist) * 0.55, 2.9, Math.sin(twist) * 0.55),
      new Vector3(Math.cos(twist) * 0.7, 4.2, Math.sin(twist) * 0.7),
    ], 0.3 + rnd() * 0.12, 12, 0.25)
  }
  const limbs = []
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rnd() * 0.3
    const reach = 5 + rnd() * 2.6
    const lift = 5.6 + rnd() * 2.4
    const points = [
      new Vector3(Math.cos(a) * 0.4, 3.2, Math.sin(a) * 0.4),
      new Vector3(Math.cos(a) * reach * 0.4, 4.7, Math.sin(a) * reach * 0.4),
      new Vector3(Math.cos(a + 0.12) * reach, lift, Math.sin(a + 0.12) * reach),
    ]
    limbs.push(new CatmullRomCurve3(points))
    tube(points, 0.27, 12, 0.7)
  }
  for (let i = 0; i < 150; i++) {
    await rest()
    const p = limbs[i % limbs.length].getPoint(0.2 + rnd() * 0.7)
    p.x += (rnd() - 0.5) * 0.9
    p.z += (rnd() - 0.5) * 0.9
    // Only what hangs over the platform has taken root there
    const rooted = i % 9 === 0 && Math.hypot(p.x, p.z) < 4.4
    const low = i % 9 === 0 ? (rooted ? 0 : p.y * 0.6) : p.y * (0.35 + rnd() * 0.45)
    tube([p, new Vector3(p.x + (rnd() - 0.5) * 0.2, (p.y + low) / 2, p.z), new Vector3(p.x + (rnd() - 0.5) * 0.35, low, p.z)], rooted ? 0.06 : 0.018, 4, 0.3)
  }

  const leaves = new Leaves()
  const blobs = Array.from({ length: 26 }, (_, i) => {
    const a = i * 2.39996
    const r = Math.sqrt(i / 26) * 6.9
    return { c: new Vector3(Math.cos(a) * r, 8.6 - r * r * 0.05 + rnd() * 0.9, Math.sin(a) * r), s: 2 + rnd() * 0.9 }
  })
  // Every limb ends inside the leaves.
  for (const limb of limbs) blobs.push({ c: limb.getPoint(0.97).add(new Vector3(0, 0.35, 0)), s: 1.55, few: true })
  for (const { c, s, few } of blobs) {
    await rest()
    for (let i = 0; i < (few ? 420 : 900); i++) {
      const n = new Vector3(rnd() - 0.5, rnd() - 0.38, rnd() - 0.5).normalize()
      const p = c.clone().addScaledVector(n, s * (0.72 + rnd() * 0.36))
      scatterLeaf(leaves, p, n, 0.29, rnd, n.y < -0.1 ? '#26451a' : '#35611f', '#7fa53c')
    }
  }
  return { wood, crown: leaves.geometry() }
}

// Clothes any set of shapes in small leaves, over a solid core of the darker colour.
export async function leafCover(shapes, { count, size, dark, light, seed, gain = 1 }, rest) {
  const rnd = random(seed)
  const leaves = new Leaves()
  const core = new Color(dark).multiplyScalar(0.7)
  const faces = []
  let total = 0
  for (const g of shapes) {
    await rest()
    const flat = g.index ? g.toNonIndexed() : g
    const p = flat.attributes.position
    for (let i = 0; i < p.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, i + k))
      const normal = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a))
      const area = normal.length() / 2
      if (area < 1e-6) continue
      normal.normalize()
      total += area
      faces.push({ a, b, c, normal, until: total })
      leaves.triangle(a, b, c, normal, core)
    }
  }
  let k = 0
  for (let i = 0; i < count; i++) {
    if (i % 500 === 0) await rest()
    const at = ((i + rnd()) / count) * total
    while (k < faces.length - 1 && faces[k].until < at) k++
    const { a, b, c, normal } = faces[k]
    let [u, v] = [rnd(), rnd()]
    if (u + v > 1) [u, v] = [1 - u, 1 - v]
    const point = a.clone().addScaledVector(b.clone().sub(a), u).addScaledVector(c.clone().sub(a), v)
    scatterLeaf(leaves, point, normal, size, rnd, dark, light)
  }
  // The letters stand with their back to the sun, so their colour is lifted to stay readable.
  leaves.colors = leaves.colors.map((c) => c * gain)
  return leaves.geometry()
}

// Ashoka: a slim column of long drooping leaves on a short trunk.
export function ashokaGeometry(seed = 51) {
  const rnd = random(seed)
  const leaves = new Leaves()
  for (let i = 0; i < 2600; i++) {
    const t = rnd() ** 0.85
    const r = (1.45 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)) ** 0.7 + 0.12) * (0.55 + rnd() * 0.5)
    const a = rnd() * Math.PI * 2
    const out = new Vector3(Math.cos(a), 0, Math.sin(a))
    const p = out.clone().multiplyScalar(r).setY(1.9 + t * 5.6)
    const side = new Vector3(-out.z, 0, out.x).multiplyScalar(0.055)
    const length = 0.42 + rnd() * 0.35
    const mid = p.clone().addScaledVector(out, 0.1).add(new Vector3(0, -length * 0.45, 0))
    const tip = p.clone().addScaledVector(out, 0.13 + rnd() * 0.08).add(new Vector3(0, -length, 0))
    const normal = out.clone().setY(0.45).normalize()
    const base = vary(rnd() < 0.16 ? '#c4bd2c' : '#447f27', rnd)
    const end = vary(rnd() < 0.2 ? '#f0e040' : '#aad348', rnd)
    leaves.triangle(p, mid.clone().add(side), mid.clone().sub(side), normal, base)
    leaves.triangle(mid.clone().add(side), mid.clone().sub(side), tip, normal, base, end)
  }
  const trunk = new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0.05, 2, 0), new Vector3(0, 6, 0)]), 6, 0.13, 7)
  return { trunk, crown: leaves.geometry() }
}

// Shared plant shapes, built once. Between some of them it rests, so that nothing else has to wait for all.
// The trees come from files, which may still be on their way, so they are last.
export async function createPlants(gltfs, rest) {
  // Each species: its shapes, how far height and width may differ, how far it leans (radians), and how much its
  // tone varies. Clipped plants keep the size the shears gave them, and hedges the direction they run in.
  const cut = { height: 0.03, tone: 0.7, turn: false }
  const [dark, light] = ['#3c6420', '#9db840']
  await rest()
  const plants = {
    lowHedge: { ...cut, tuft: { size: [0.75, 0.55], shape: bushGeometry({ count: 300, dark: '#5f7d1c', light: '#c3cf3f', size: 0.22, seed: 91 }) }, shapes: [hedgeGeometry(1.5, 0.55, 0.75, { count: 560, dark: '#5f7d1c', light: '#c3cf3f', size: 0.105 })] },
    tallHedge: { ...cut, tuft: { size: [1.1, 1.15], shape: bushGeometry({ count: 300, dark: '#2f5a20', light: '#7da43a', size: 0.2, seed: 92 }) }, shapes: [hedgeGeometry(1.5, 1.15, 1.1, { count: 640, dark: '#2f5a20', light: '#7da43a', size: 0.15, seed: 4 })] },
    medianHedge: { ...cut, tuft: { size: [0.8, 0.6], shape: bushGeometry({ count: 300, dark: '#3f7a1e', light: '#8fc443', size: 0.19, seed: 93 }) }, shapes: [hedgeGeometry(1.5, 0.6, 0.8, { count: 780, dark: '#3f7a1e', light: '#8fc443', size: 0.09, seed: 12 })] },
  }
  await rest()
  Object.assign(plants, {
    flowerClump: { shapes: [bushGeometry({ count: 70, dark: '#3c6b22', light: '#7ba644', size: 0.42, seed: 14 })], height: 0.12, width: 0.12 },
    climber: { ...cut, height: 0, shapes: [climberGeometry({ count: 1500, dark: '#3f661f', light: '#8fb03a', size: 0.115, seed: 19 })] },
    clipped: { shapes: [bushGeometry({ dark, light })], height: 0.03, width: 0.03, tone: 0.7 },
    bush: {
      shapes: [shrubGeometry({ dark: '#41691f', light: '#a3bc42', seed: 23 }), shrubGeometry({ dark: '#355c22', light: '#8cae3e', size: 0.2, count: 660, seed: 37 })],
      height: 0.16, width: 0.13, lean: 0.07,
    },
    seedling: { shapes: [shrubGeometry({ dark, light, count: 210, size: 0.27, seed: 5 })], height: 0.2, width: 0.16, lean: 0.1 },
  })
  await rest()
  Object.assign(plants, {
    palms: [palmGeometry(3), palmGeometry(11, 6.1)],
    fanPalm: { shapes: [fanPalmGeometry()], height: 0.1, width: 0.08, lean: 0.06, tone: 0.6 },
    spiky: { shapes: [spikyGeometry(), spikyGeometry(16)], height: 0.16, width: 0.14, lean: 0.08, tone: 0.8 },
    croton: { shapes: [spikyGeometry(9, '#7a2f2a', '#d6c93f')], height: 0.16, width: 0.14, lean: 0.08, tone: 0.8 },
    purpleHeart: { shapes: [spikyGeometry(41, '#3a2145', '#8a6796'), spikyGeometry(44, '#2f1c3a', '#76567f')], height: 0.2, width: 0.2, lean: 0.12, tone: 0.6 },
  })
  await rest()
  Object.assign(plants, {
    thicket: { shapes: [await thicketGeometry(71, '#4a8430', '#a2d052', rest), await thicketGeometry(72, '#3c742c', '#84bf48', rest), await thicketGeometry(73, '#5d9632', '#bfe25e', rest)], tone: 0.7 },
    cover: {
      rough: tuftGeometry(8, '#5f7a2e', '#b4c264', { blades: 11, width: 0.009, root: 0.17 }),
      tall: tuftGeometry(27, '#6f8536', '#cfca78', { blades: 11, low: 0.16, high: 0.4, root: 0.09, width: 0.008, bend: 0.75 }),
      weed: rosetteGeometry(9, '#648a30', '#a3bd58'),
      lush: tuftGeometry(19, '#3f8a12', '#79bd2a'),
      lushTall: tuftGeometry(29, '#4c9a18', '#a4d646', { blades: 10, low: 0.12, high: 0.3, root: 0.09, width: 0.008, bend: 0.7 }),
    },
  })
  plants.trees = (await gltfs).map((gltf) => {
    const parts = []
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return
      const material = o.material.clone()
      const leaf = material.alphaTest > 0
      if (leaf) {
        material.color.setRGB(1.25, 1.35, 0.62)
        material.roughness = 0.75
      }
      weather(material, leaf ? 'foliage' : 'bark')
      parts.push({ geometry: o.geometry, matrix: o.matrixWorld.clone(), material, leaf })
    })
    return parts
  })
  return plants
}

// Kinds follow each other irregularly, never twice the same in a row.
function mixed(spots, kinds) {
  let kind = 0
  return spots.map(({ x, z }) => (kind = (kind + 1 + Math.floor(hash(x, z, 1) * (kinds - 1))) % kinds))
}

export function addTrees(kit, plants, spots) {
  const kinds = mixed(spots, plants.trees.length)
  plants.trees.forEach((parts, kind) => {
    const own = spots.filter((_, i) => kinds[i] === kind)
    if (!own.length) return
    const vary = ({ x, z }, k, amount) => (hash(x, z, k) - 0.5) * 2 * amount
    for (const part of parts) {
      const matrices = own.map((spot) => {
        const { x, z, height = 11, turn = x * 7 + z } = spot
        // Baked trees are about 74 units tall.
        const size = height / 74
        const wide = size * (1 + vary(spot, 2, 0.1))
        return place(x, -0.05, z, turn, [wide * (1 + vary(spot, 3, 0.05)), size * (1 + vary(spot, 4, 0.07)), wide], vary(spot, 5, 0.035), vary(spot, 6, 0.035)).multiply(part.matrix)
      })
      kit.instances(part.geometry, part.material, matrices, part.leaf ? { colors: (i) => tint(own[i].x, own[i].z, 0.9) } : undefined)
    }
  })
}

export function addPalms(kit, m, plants, spots) {
  plants.palms.forEach((palm, kind) => {
    const own = spots.filter(([x, z]) => Math.floor(hash(x, z, 1) * plants.palms.length) === kind)
    if (!own.length) return
    const matrices = own.map(([x, z]) => {
      const size = 0.94 + hash(x, z, 2) * 0.16
      return place(x, 0, z, x + z * 3, [size, size * (0.92 + hash(x, z, 3) * 0.18), size], (hash(x, z, 4) - 0.5) * 0.07, (hash(x, z, 5) - 0.5) * 0.07)
    })
    kit.instances(palm.trunk, m.bark, matrices)
    kit.instances(palm.crown, m.leaf, matrices, { colors: (i) => tint(...own[i], 0.7) })
  })
}

export function addHedge(kit, m, species, x0, z0, x1, z1) {
  const length = Math.hypot(x1 - x0, z1 - z0)
  const n = Math.max(1, Math.round(length / 1.5))
  const ry = Math.atan2(x1 - x0, z1 - z0)
  const matrices = Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n
    const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]
    const flip = hash(x, z, 1) < 0.5 ? 0 : Math.PI
    // Cut by hand: the top rises and falls a little along its length, and the sides are never quite straight
    const top = 0.95 + patches(x, z, 6, 2) * 0.12
    return place(x, 0, z, ry + flip + (hash(x, z, 3) - 0.5) * 0.03, [0.95 + patches(x, z, 4, 4) * 0.12, top, (length / n / 1.5) * 1.01])
  })
  addPlants(kit, m.leafDense, species, matrices)
  if (!species.tuft) return
  // Both ends are clipped round.
  const { shape, size: [wide, high] } = species.tuft
  addPlants(kit, m.leafDense, { ...species, shapes: [shape] }, [[x0, z0], [x1, z1]].map(([x, z]) => place(x, 0, z, ry, [wide * 0.51, high / 1.06, 0.2])))
}

// Leaves that climb a wall: one unit wide and high, thinning out towards the sides and in ragged shoots at the top.
// Faces +z; what shows between them is the wall.
function climberGeometry({ count, dark, light, size, seed }) {
  const rnd = random(seed)
  const leaves = new Leaves()
  const shoots = Array.from({ length: 5 }, () => 0.62 + rnd() * 0.38)
  const n = new Vector3(0, 0, 1)
  for (let i = 0; i < count; i++) {
    const across = rnd() * 2 - 1
    const x = Math.sign(across) * Math.abs(across) ** 1.25 * 0.5
    const top = shoots[Math.min(4, Math.floor((x + 0.5) * 5))]
    const y = rnd() ** 1.15 * top
    // Written in the units of the unit square; the leaves themselves keep their shape in addClimber
    const from = leaves.positions.length
    scatterLeaf(leaves, new Vector3(0, 0, 0.02 + rnd() * 0.1), n, size, rnd, dark, light, i % 3 > 0)
    for (let j = from; j < leaves.positions.length; j += 3) {
      leaves.positions[j] += x
      leaves.positions[j + 1] = y + leaves.positions[j + 1] / CLIMB
    }
  }
  return leaves.geometry()
}
const CLIMB = 3.9 // the height it is drawn for

export function addClimber(kit, m, plants, matrix) {
  addPlants(kit, m.leafDense, plants.climber, [matrix])
}

export function addFallenLeaves(kit, m, x0, z0, x1, z1, count) {
  const rnd = random(33)
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, -0.06, 0.028, 0.008, 0, 0, 0.016, 0.06, 0, 0, -0.06, 0, 0.016, 0.06, -0.028, 0.008, 0]), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(Array.from({ length: 6 }, () => [0, 1, 0]).flat()), 3))
  const tones = ['#a8783a', '#c49a45', '#8a5a2c', '#b8a24a'].map((c) => new Color(c))
  const matrices = Array.from({ length: count }, () => {
    // Leaves gather along the kerbs.
    const edge = rnd() < 0.7
    const t = edge ? (rnd() < 0.5 ? rnd() ** 2 * 0.3 : 1 - rnd() ** 2 * 0.3) : rnd()
    return place(x0 + (x1 - x0) * t, 0.045, z0 + rnd() * (z1 - z0), rnd() * 6, 0.8 + rnd() * 0.9)
  })
  kit.instances(g, m.fallen, matrices, { cast: false, colors: () => tones[Math.floor(rnd() * tones.length)] })
}

