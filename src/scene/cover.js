import { Vector3 } from 'three'
import { sampleCamera, totalLength } from '../data/route'
import { Kit, place } from './kit'
import { GROUND } from './places/ground'
import { PASSAGE } from './places/underpass'
import { addPlants, hash, patches, tint } from './scatter'
import { useWalk } from '../store/useWalk'

// Grass and low growth for the whole campus. It is set out last, over a map drawn from the finished models,
// so it can only stand on open soil: never on a road, a path or a step, nor inside a wall, a bench or a sign.

// Where grass is allowed to grow long enough to show. [x0, z0, x1, z1, tufts per square metre, size, how far
// the edge fades out in metres]. Outside these the turf itself is all there is, apart from what grows along edges.
const ROUGH = [
  [11.5, -21, 30, -26, 5], [-24, -21, -11, -26, 5],
  [8.4, -25, 12.5, -70, 8], [-16, -26, -9.8, -70, 4],
  [-23, -71, -16, -77.5, 8], [-23, -93, -19, -112, 8],
  [-10, -108, -5, -190, 6], [7, -176, 11, -203, 5],
  // Beside the library steps
  [-13, -188, -4.6, -202.5, 5, 0.8],
  [6, -241.5, 32, -250, 5],
  [-16, -245, -5, -278, 5], [5, -250, 17, -278, 5],
  [-14, -404, -4.3, -445.5, 5], [4.3, -404, 14, -445.5, 5],
  [14, -438, 34, -445.5, 4, 1, 3], [-40, -438, -14, -445.5, 4, 1, 3],
  [-4, -455, 10.6, -478, 5], [-60, -455, -26.4, -459.4, 6], [-17.6, -455, -5, -459.4, 6],
]
// Mown and watered: the main lawn, the grove and the school garden
const LUSH = [
  [19.5, -61, 71, -114, 3.4, 0.5, 2], [22, -74, 62, -96, 11, 0.5, 8],
  [24, -57.5, 72, -62, 6, 1.1], [26, -112, 78, -121, 6, 1.1], [18.6, -70, 26, -82, 6, 1.1],
  [6, -106, 24, -122, 5, 0.9], [7, -122, 11, -172, 6, 0.9],
  [5, -203.5, 16.4, -236.6, 7, 0.9],
]
const watered = (x, z) => (x > 15 && z < -50 && z > -125) || (x > 4.2 && z < -92 && z > -176) || (x > 4 && z < -203 && z > -237)

// The map: how far each spot is from the nearest hard or standing thing.
const FINE = 0.25
const [X0, X1, Z0, Z1] = [-72, 92, 2, -482]
const [W, H] = [(X1 - X0) / FINE, (Z0 - Z1) / FINE]
const LOW = -0.25
const HIGH = 0.7
const FAR = 2

// Comes back as soon as the page has seen to everything else. A timer would add a few ms each time.
const channel = new MessageChannel()
const queue = []
channel.port1.onmessage = () => queue.shift()()
const soon = (done) => {
  queue.push(done)
  channel.port2.postMessage(0)
}

// Lets the page draw and respond in between, whenever a stretch of work has taken long enough.
export function breaks() {
  let since = performance.now()
  return async () => {
    // While someone walks there is only a little time left in every picture, and the next one comes first.
    const { resting, canvasReady } = useWalk.getState()
    const walking = !resting
    // Before the campus is there, nothing moves unless someone scrolls.
    if (performance.now() - since < (walking ? 7 : canvasReady ? 14 : 45)) return
    await new Promise((done) => (walking ? requestAnimationFrame(() => soon(done)) : soon(done)))
    since = performance.now()
  }
}

async function clearance(objects, rest) {
  const map = new Float32Array(W * H).fill(FAR)
  const mark = (i, j) => {
    if (i >= 0 && i < W && j >= 0 && j < H) map[j * W + i] = 0
  }

  function triangle(ax, az, bx, bz, cx, cz) {
    const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
    const [i0, i1] = [Math.max(0, Math.floor(Math.min(ax, bx, cx))), Math.min(W - 1, Math.floor(Math.max(ax, bx, cx)))]
    const [j0, j1] = [Math.max(0, Math.floor(Math.min(az, bz, cz))), Math.min(H - 1, Math.floor(Math.max(az, bz, cz)))]
    if (i1 < i0 || j1 < j0) return
    // Thin or upright ones cover hardly any ground, so their edges are followed instead.
    for (const [px, pz, qx, qz] of [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]]) {
      const n = Math.ceil(Math.max(Math.abs(qx - px), Math.abs(qz - pz)))
      for (let k = 0; k <= n; k++) mark(Math.floor(px + ((qx - px) * k) / (n || 1)), Math.floor(pz + ((qz - pz) * k) / (n || 1)))
    }
    if (Math.abs(d) < 1) return
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const [x, z] = [i + 0.5, j + 0.5]
        const u = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / d
        const v = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / d
        if (u >= 0 && v >= 0 && u + v <= 1) mark(i, j)
      }
    }
  }

  const trunks = []
  const toMap = (x, z) => [(x - X0) / FINE, (Z0 - z) / FINE]
  const meshes = []
  for (const object of objects) {
    object.updateMatrixWorld(true)
    object.traverse((o) => o.isMesh && !o.userData.outline && meshes.push(o))
  }
  for (const o of meshes) {
    await rest()
    // Falling water is placed by its shader, not by its shape.
    if (o.material.isShaderMaterial) continue
    const kind = o.material.userData.surface
    const e = o.matrixWorld.elements
    // Its full shape: from afar a plant is drawn with fewer leaves, see air.js
    const shape = o.userData.full ?? o.geometry
    if (o.isInstancedMesh) {
      shape.computeBoundingBox()
      const { min, max } = shape.boundingBox
      const a = o.instanceMatrix.array
      for (let i = 0; i < a.length; i += 16) {
        const [x, y, z] = [a[i + 12] + e[12], a[i + 13] + e[13], a[i + 14] + e[14]]
        if (y < LOW) continue
        if (kind === 'bark') {
          trunks.push([x, z])
          const [u, v] = toMap(x, z)
          mark(Math.floor(u), Math.floor(v))
        } else if (y + min.y * a[i + 5] < HIGH) {
          // Hedges, bushes and beds: the inner part of their outline
          const at = (lx, lz) => toMap(x + a[i] * lx + a[i + 8] * lz, z + a[i + 2] * lx + a[i + 10] * lz)
          const [l, r, n, f] = [min.x * 0.75, max.x * 0.75, min.z * 0.85, max.z * 0.85]
          const c = [at(l, n), at(r, n), at(r, f), at(l, f)]
          triangle(...c[0], ...c[1], ...c[2])
          triangle(...c[0], ...c[2], ...c[3])
        }
      }
      continue
    }
    if (kind === 'turf') continue
    const position = shape.attributes.position.array
    const index = shape.index?.array
    const count = index ? index.length : position.length / 3
    const height = (i) => e[1] * position[i] + e[5] * position[i + 1] + e[9] * position[i + 2] + e[13]
    const across = (i) => (e[0] * position[i] + e[4] * position[i + 1] + e[8] * position[i + 2] + e[12] - X0) / FINE
    const along = (i) => (Z0 - e[2] * position[i] - e[6] * position[i + 1] - e[10] * position[i + 2] - e[14]) / FINE
    for (let i = 0; i < count; i += 3) {
      if (i % 3000 === 0) await rest()
      const [a, b, c] = index ? [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3] : [i * 3, i * 3 + 3, i * 3 + 6]
      const [ha, hb, hc] = [height(a), height(b), height(c)]
      if (Math.min(ha, hb, hc) < HIGH && Math.max(ha, hb, hc) > LOW) triangle(across(a), along(a), across(b), along(b), across(c), along(c))
    }
  }

  // Two sweeps carry the distance outwards.
  const [side, cross] = [FINE, FINE * Math.SQRT2]
  for (let j = 1; j < H; j++) {
    if (j % 40 === 0) await rest()
    for (let i = 1; i < W - 1; i++) {
      const k = j * W + i
      map[k] = Math.min(map[k], map[k - 1] + side, map[k - W] + side, map[k - W - 1] + cross, map[k - W + 1] + cross)
    }
  }
  for (let j = H - 2; j >= 0; j--) {
    if (j % 40 === 0) await rest()
    for (let i = W - 2; i > 0; i--) {
      const k = j * W + i
      map[k] = Math.min(map[k], map[k + 1] + side, map[k + W] + side, map[k + W + 1] + cross, map[k + W - 1] + cross)
    }
  }
  const { x0, x1, z0, z1 } = GROUND
  const free = (x, z) => {
    if (x <= X0 || x >= X1 || z >= Z0 || z <= Z1) return 0
    if (x > x0 && x < x1 && z < z0 + 0.3 && z > z1) return 0
    if (Math.abs(x) < PASSAGE.x1 && z < PASSAGE.z0 && z > PASSAGE.z1) return 0
    return map[Math.floor((Z0 - z) / FINE) * W + Math.floor((x - X0) / FINE)]
  }
  return { free, trunks }
}

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Tufts wanted at a spot by the areas above, thinning out unevenly towards their edges.
function wanted(areas, x, z) {
  let [density, size] = [0, 1]
  for (const [x0, z0, x1, z1, most, scale = 1, fade = 1.2] of areas) {
    const inside = Math.min(x - x0, x1 - x, z0 - z, z - z1)
    if (inside < -fade) continue
    const here = most * smooth(-fade, fade, inside + (patches(x, z, 1.7, 11) - 0.5) * fade * 1.6)
    if (here > density) [density, size] = [here, scale]
  }
  return [density, size]
}

const BLOCK = 2
const PER_BLOCK = 7 // spots tried along each side of a block
const STEP = BLOCK / PER_BLOCK
const MOST = 1 / STEP ** 2
const NEAR_PATH = 15

export async function buildCover({ m, plants }, built) {
  const kit = new Kit()
  const rest = breaks()
  const { free, trunks } = await clearance(built.map(({ object }) => object), rest)
  const walk = []
  const [eye, target] = [new Vector3(), new Vector3()]
  for (let s = 0; s <= totalLength; s += 0.12) {
    sampleCamera(s, eye, target)
    walk.push([eye.x, eye.z])
  }
  const toWalk = (x, z) => {
    let least = Infinity
    for (const [a, b] of walk) least = Math.min(least, (a - x) ** 2 + (b - z) ** 2)
    return Math.sqrt(least)
  }

  const sets = { rough: [], tall: [], weed: [], lush: [], lushTall: [] }
  const grow = (set, x, z, size) => sets[set].push([x, z, size])

  for (let bx = X0; bx < X1; bx += BLOCK) {
    for (let bz = Z0; bz > Z1; bz -= BLOCK) {
      await rest()
      const [cx, cz] = [bx + BLOCK / 2, bz - BLOCK / 2]
      const near = toWalk(cx, cz) < NEAR_PATH
      const reached = ([x0, z0, x1, z1, , , fade = 1.2]) => cx > x0 - fade - 1 && cx < x1 + fade + 1 && cz < z0 + fade + 1 && cz > z1 - fade - 1
      const [rough, lushest] = [ROUGH.filter(reached), LUSH.filter(reached)]
      if (!near && !rough.length && !lushest.length) continue
      for (let i = 0; i < PER_BLOCK; i++) {
        for (let j = 0; j < PER_BLOCK; j++) {
          const [gx, gz] = [bx + i * STEP, bz - j * STEP]
          const x = gx + hash(gx, gz, 1) * STEP
          const z = gz - hash(gx, gz, 2) * STEP
          const clear = free(x, z)
          if (clear < 0.1) continue
          const lush = watered(x, z)
          const [density, size] = wanted(lush ? lushest : rough, x, z)
          const footed = near && clear < 0.5
          if (!density && !footed) continue
          // Grass comes up in patches, thick in one place and thin in the next
          const patch = patches(x, z, 2.6, 3) * 0.65 + patches(x, z, 0.9, 4) * 0.35
          const chance = hash(gx, gz, 3)
          const scale = 0.8 + hash(gx, gz, 4) * 0.5 + patch * 0.4
          // The mower does not reach the foot of kerbs, walls and posts
          const edge = footed ? smooth(0.5, 0.78, patches(x, z, 1.9, 8)) * (1 - clear) : 0
          if (chance < edge * (lush ? 0.4 : 0.75)) {
            const long = hash(gx, gz, 5)
            grow(lush ? 'lushTall' : long < 0.12 ? 'weed' : 'tall', x, z, (0.45 + long * 0.5) * (1.25 - clear))
          } else if (chance < (density * (0.35 + smooth(0.25, 0.75, patch) * 1.3)) / MOST) {
            const odd = hash(gx, gz, 6)
            if (lush) grow('lush', x, z, scale * size)
            else grow(odd < 0.05 ? 'weed' : odd < 0.16 && patch > 0.5 ? 'tall' : 'rough', x, z, scale * size * (odd < 0.16 ? 0.8 : 1))
          }
        }
      }
    }
  }

  // Long grass round the foot of the trees
  for (const [tx, tz] of trunks) {
    if (toWalk(tx, tz) > 24) continue
    const lush = watered(tx, tz)
    const n = 5 + Math.floor(hash(tx, tz, 1) * 9)
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + hash(tx, tz, 2) * 6
      const r = 0.22 + hash(tx, tz, 20 + i) ** 1.6 * 0.75
      const [x, z] = [tx + Math.cos(a) * r, tz + Math.sin(a) * r]
      if (free(x, z) > 0.05) grow(lush ? 'lushTall' : 'tall', x, z, 1 - r * 0.45)
    }
  }

  // Shown in random order, so a distant patch can be thinned by simply drawing fewer
  const grass = []
  for (const [name, list] of Object.entries(sets)) {
    if (!list.length) continue
    await rest()
    const before = kit.group.children.length
    const order = list.map((spot) => [hash(spot[0], spot[1], 12), spot]).sort((a, b) => a[0] - b[0]).map(([, spot]) => spot)
    const lean = 0.14
    kit.instances(
      plants.cover[name],
      m.blade,
      order.map(([x, z, size]) => place(x, -0.045, z, hash(x, z, 13) * 6.28, [size, size * (0.8 + hash(x, z, 14) * 0.45), size], (hash(x, z, 15) - 0.5) * lean, (hash(x, z, 16) - 0.5) * lean)),
      { cast: false, split: true, colors: (i) => tint(order[i][0], order[i][1], 0.9) },
    )
    // The few long and broad-leaved ones are told apart only from nearby
    const reach = { rough: 80, lush: 60 }[name] ?? 45
    for (const mesh of kit.group.children.slice(before)) grass.push({ mesh, all: mesh.count, reach })
  }

  // Shrubs seed themselves: smaller ones come up beside those already planted, where there is room
  const young = []
  for (const { object } of built) {
    object.traverse((o) => {
      if (!o.isInstancedMesh || !plants.bush.shapes.includes(o.userData.full ?? o.geometry)) return
      const a = o.instanceMatrix.array
      for (let i = 0; i < a.length; i += 16) {
        const [x, y, z] = [a[i + 12], a[i + 13], a[i + 14]]
        const size = Math.hypot(a[i], a[i + 1], a[i + 2])
        if (Math.abs(y) > 0.1 || toWalk(x, z) > 22) continue
        const n = [0, 1, 1, 2][Math.floor(hash(x, z, 17) * 4)]
        for (let k = 0; k < n; k++) {
          const own = size * (0.32 + hash(x, z, 30 + k) * 0.3)
          const turn = hash(x, z, 40 + k) * 6.28
          const r = size * 0.85 + own * (0.5 + hash(x, z, 50 + k) * 0.5)
          const [px, pz] = [x + Math.cos(turn) * r, z + Math.sin(turn) * r]
          if (free(px, pz) > own * 0.4 && toWalk(px, pz) > 2.4) young.push(place(px, -0.04, pz, 0, own))
        }
      }
    })
  }
  addPlants(kit, m.leafDense, plants.seedling, young)

  // Nearby grass in full, less of it further off, none where a tuft would be finer than a pixel
  kit.group.userData.update = (s) => {
    sampleCamera(s, eye, target)
    for (const { mesh, all, reach } of grass) {
      const { center, radius } = mesh.boundingSphere
      const away = Math.max(0, eye.distanceTo(center) - radius)
      mesh.visible = away < reach
      mesh.count = Math.ceil(all * (1 - 0.75 * smooth(reach * 0.2, reach * 0.85, away)))
    }
    return false
  }
  return kit.finish()
}
