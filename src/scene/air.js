import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three'
import { hash } from './scatter'
import { phone } from './shaders'

// Hundreds of plants that the walk passes one by one stand in the picture together: from the gate, where one looks along
// the whole campus, and from the air. Far off each is drawn with a fraction of its leaves, larger ones, so that it keeps
// its shape, its colour and its shade.
const SHARES = [3, 7, 26] // one leaf in so many stays
// From the air: metres from which the second and the third of them are used
const HIGH = [Infinity, 45, 130]
// On the walk it goes by what can be seen: an enlarged leaf stays below so many pixels, and a trunk that much out of shape
const LEAF = phone ? 4.5 : 2
const BARK = 0.45
const GRID = [90, 90, 34] // parts across a tree to which the points of its trunk are moved
const BACK = 0.93 // comes back a little nearer than it goes, so that nothing changes to and fro at the limit
const STEM = 90 // corners; a piece with more is no leaf
const SHADE = 1 // which of the versions throws the shadow
const PART = 6144 // points or triangles looked at in one go
const LEAST = 300 // triangles; anything smaller is left as it is

const woody = ({ geometry, material }) => material.userData?.surface === 'bark' && (geometry.index ?? geometry.attributes.position).count / 3 >= LEAST
const leafy = ({ geometry, material }) =>
  !Array.isArray(material) && (material.defines?.LEAF !== undefined || material.alphaTest > 0) && geometry.attributes.position && (geometry.index ?? geometry.attributes.position).count / 3 >= LEAST

const grown = (share) => Math.sqrt(share) * 0.86

// The leaves of a shape: triangles that hang together. Gives the corners sorted by leaf, where each leaf starts, and how
// long a leaf is. Large crowns take a while, so it stops in between.
function* leavesOf(geometry) {
  const { position } = geometry.attributes
  const n = position.count
  const corners = geometry.index ? geometry.index.array : Uint32Array.from({ length: n }, (_, i) => i)
  const at = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    if (i % PART === PART - 1) yield
    for (let axis = 0; axis < 3; axis++) at[i * 3 + axis] = position.getComponent(i, axis)
  }
  yield
  // Points in the same place count as one. Found by a number made from where they are.
  const slots = new Int32Array(2 ** Math.ceil(Math.log2(n * 2))).fill(-1)
  const parent = new Uint32Array(n)
  const spot = new Int32Array(n * 3)
  for (let i = 0; i < n * 3; i++) spot[i] = Math.round(at[i] * 1e4)
  yield
  for (let i = 0; i < n; i++) {
    if (i % PART === PART - 1) yield
    const [x, y, z] = [spot[i * 3], spot[i * 3 + 1], spot[i * 3 + 2]]
    let k = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0
    k = (k ^ (k >>> 15)) & (slots.length - 1)
    for (;;) {
      const j = slots[k]
      if (j < 0 || (spot[j * 3] === x && spot[j * 3 + 1] === y && spot[j * 3 + 2] === z)) break
      k = (k + 1) & (slots.length - 1)
    }
    if (slots[k] < 0) slots[k] = i
    parent[i] = slots[k]
  }
  yield
  const root = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  for (let i = 0; i < corners.length; i += 3) {
    if (i % (PART * 3) === 0) yield
    const a = root(corners[i])
    parent[root(corners[i + 1])] = a
    parent[root(corners[i + 2])] = a
  }
  yield
  const own = new Int32Array(n).fill(-1)
  const sizes = []
  for (let i = 0; i < corners.length; i += 3) {
    if (i % (PART * 3) === 0) yield
    const r = root(corners[i])
    if (own[r] < 0) own[r] = sizes.push(0) - 1
    sizes[own[r]] += 3
  }
  const starts = new Uint32Array(sizes.length + 1)
  sizes.forEach((size, k) => (starts[k + 1] = starts[k] + size))
  const next = starts.slice()
  const sorted = new Uint32Array(corners.length)
  for (let i = 0; i < corners.length; i += 3) {
    if (i % (PART * 3) === 0) yield
    const k = own[root(corners[i])]
    for (let j = 0; j < 3; j++) sorted[next[k]++] = corners[i + j]
  }
  yield
  let long = 0
  let many = 0
  for (let k = 0; k < sizes.length; k += 7) {
    if (sizes[k] > STEM) continue
    let most = 0
    for (let a = starts[k]; a < starts[k + 1]; a++) {
      const [p, q] = [sorted[starts[k]] * 3, sorted[a] * 3]
      most = Math.max(most, Math.hypot(at[p] - at[q], at[p + 1] - at[q + 1], at[p + 2] - at[q + 2]))
    }
    long += most
    many++
  }
  return { at, sorted, starts, long: long / (many || 1) }
}

function thinned(geometry, { at, sorted, starts }, share) {
  const { attributes } = geometry
  const grow = grown(share)
  const kept = [] // points taken over
  const moved = []
  const index = []
  for (let n = 0; n + 1 < starts.length; n++) {
    const [from, to] = [starts[n], starts[n + 1]]
    // Stems and trunks are one large piece and stay
    const stem = to - from > STEM
    if (!stem && hash(n, share, 3) > 1 / share) continue
    const middle = [0, 0, 0]
    for (let k = from; k < to; k++) for (let axis = 0; axis < 3; axis++) middle[axis] += at[sorted[k] * 3 + axis] / (to - from)
    const first = kept.length
    for (let k = from; k < to; k++) {
      const i = sorted[k]
      // The points of a small leaf are few, so looking through them is the quickest way to find one again.
      let here = stem ? -1 : kept.indexOf(i, first)
      if (here < 0) {
        here = kept.push(i) - 1
        for (let axis = 0; axis < 3; axis++) moved.push(stem ? at[i * 3 + axis] : middle[axis] + (at[i * 3 + axis] - middle[axis]) * grow)
      }
      index.push(here)
    }
  }
  const lite = new BufferGeometry()
  for (const [name, source] of Object.entries(attributes)) {
    if (name === 'position') continue
    const { itemSize } = source
    const values = new Float32Array(kept.length * itemSize)
    for (let k = 0; k < kept.length; k++) for (let c = 0; c < itemSize; c++) values[k * itemSize + c] = source.getComponent(kept[k], c)
    lite.setAttribute(name, new BufferAttribute(values, itemSize))
  }
  lite.setAttribute('position', new BufferAttribute(new Float32Array(moved), 3))
  lite.setIndex(index)
  return lite
}

const extent = ({ boundingBox: { min, max } }) => Math.max(max.x - min.x, max.y - min.y, max.z - min.z)

// Trunk and boughs with every point moved to the nearest one of a grid; what shrinks to nothing on the way is left out.
function coarser(geometry, across) {
  geometry.computeBoundingBox()
  const { attributes, boundingBox: { min, max } } = geometry
  const { position } = attributes
  const cell = extent(geometry) / across
  const first = new Map()
  const [w, h] = [max.x - min.x, max.y - min.y].map((v) => Math.round(v / cell) + 3)
  const to = Uint32Array.from({ length: position.count }, (_, i) => {
    const [x, y, z] = [position.getX(i) - min.x, position.getY(i) - min.y, position.getZ(i) - min.z].map((v) => Math.round(v / cell))
    const key = x + w * (y + h * z)
    if (!first.has(key)) first.set(key, i)
    return first.get(key)
  })
  const corners = geometry.index ? geometry.index.array : Uint32Array.from({ length: position.count }, (_, i) => i)
  const kept = []
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [to[corners[i]], to[corners[i + 1]], to[corners[i + 2]]]
    if (a !== b && b !== c && c !== a) kept.push(a, b, c)
  }
  const lite = new BufferGeometry()
  for (const [name, source] of Object.entries(attributes)) lite.setAttribute(name, source)
  lite.setIndex(kept)
  return lite
}

// Where a plant or a group of them stands, and how much larger than their shape the largest of them is
function placeOf(mesh, full) {
  const several = mesh.isInstancedMesh
  const own = several ? mesh : full
  if (!own.boundingSphere) own.computeBoundingSphere()
  mesh.updateWorldMatrix(true, false)
  const e = mesh.instanceMatrix?.array
  let largest = several ? 0 : 1
  for (let i = 0; several && i < mesh.count * 16; i += 16) {
    for (let k = i; k < i + 12; k += 4) largest = Math.max(largest, Math.hypot(e[k], e[k + 1], e[k + 2]))
  }
  return { sphere: new Sphere().copy(own.boundingSphere).applyMatrix4(mesh.matrixWorld), scale: largest * mesh.matrixWorld.getMaxScaleOnAxis() }
}

export function createAirView() {
  const lites = new Map()
  const meshes = []
  const seen = new Set()
  const wood = new Set()
  let step = null
  // Where the camera was when it was last looked who needs how many leaves
  const last = new Vector3()
  let kept = null
  return {
    // Prepares one shape and says whether there are more to do
    prepare(objects) {
      kept = null
      for (const object of objects) {
        if (seen.has(object)) continue
        seen.add(object)
        object.traverse((mesh) => {
          if (!mesh.isMesh || mesh.userData.outline || mesh.geometry.isInstancedBufferGeometry || object.userData.ownDetail || !(leafy(mesh) || woody(mesh))) return
          if (woody(mesh)) wood.add(mesh.geometry)
          if (!lites.has(mesh.geometry)) lites.set(mesh.geometry, null)
          mesh.userData.full = mesh.geometry
          meshes.push({ mesh, full: mesh.geometry, ...placeOf(mesh, mesh.geometry), level: -1 })
        })
        return true
      }
      // One version of one shape at a time, so that no step takes long
      if (step) {
        step()
        return true
      }
      for (const [geometry, done] of lites) {
        if (done) continue
        if (wood.has(geometry)) {
          const cell = (geometry.computeBoundingBox(), extent(geometry)) / 2
          const shapes = new Map([...new Set(GRID)].map((across) => [across, null]))
          step = () => {
            const [across] = [...shapes].find(([, shape]) => !shape)
            shapes.set(across, coarser(geometry, across))
            if ([...shapes.values()].includes(null)) return
            lites.set(geometry, { shapes: GRID.map((n) => shapes.get(n)), sizes: GRID.map((n) => cell / n / BARK) })
            step = null
          }
          return true
        }
        const search = leavesOf(geometry)
        const shapes = []
        let leaves
        step = () => {
          if (!leaves) {
            leaves = search.next().value
            // Something made in one piece cannot be thinned
            if (leaves?.starts.length <= 60) {
              lites.set(geometry, { shapes: SHARES.map(() => geometry), sizes: SHARES.map(() => Infinity) })
              step = null
            }
            return
          }
          shapes.push(thinned(geometry, leaves, SHARES[shapes.length]))
          if (shapes.length < SHARES.length) return
          lites.set(geometry, { shapes, sizes: SHARES.map((share) => (leaves.long * grown(share)) / LEAF) })
          step = null
        }
        return true
      }
      return false
    },
    // pixel: how wide a pixel is one metre away
    update(camera, high, pixel) {
      const now = `${high} ${pixel} ${meshes.reduce((sum, { mesh }) => sum + mesh.visible, 0)}`
      if (now === kept && last.distanceTo(camera.position) < (high ? 2 : 0.25)) return
      kept = now
      last.copy(camera.position)
      for (const own of meshes) {
        const { mesh, full, scale, sphere } = own
        const lite = lites.get(full)
        if (!lite || !mesh.visible) continue
        const away = camera.position.distanceTo(sphere.center) - sphere.radius
        const from = (k) => (high ? HIGH[k] : (lite.sizes[k] * scale) / pixel)
        let level = -1
        for (let k = 0; k < SHARES.length; k++) if (away > from(k) * (k <= own.level ? BACK : 1)) level = k
        own.level = level
        mesh.geometry = level < 0 ? full : lite.shapes[level]
      }
    },
    // While the shadows are drawn. Whoever is far off anyway keeps the version it has.
    shade(on) {
      for (const { mesh, full, level } of meshes) {
        const lite = lites.get(full)
        if (lite && level < SHADE) mesh.geometry = on ? lite.shapes[SHADE] : level < 0 ? full : lite.shapes[level]
      }
    },
    dispose() {
      for (const list of lites.values()) for (const lite of list?.shapes ?? []) lite.dispose()
    },
  }
}
