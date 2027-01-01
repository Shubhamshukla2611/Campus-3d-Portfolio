import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Euler, Group, InstancedMesh, Matrix3, Matrix4, Mesh, Quaternion, Vector3,
} from 'three'

const WHITE = new Color(1, 1, 1)

export function random(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const UP = new Vector3(0, 1, 0)
const quaternion = new Quaternion()
const euler = new Euler()

export const place = (x, y, z, ry = 0, scale = 1, rx = 0, rz = 0) =>
  new Matrix4().compose(
    new Vector3(x, y, z),
    quaternion.setFromEuler(euler.set(rx, ry, rz, 'YXZ')),
    Array.isArray(scale) ? new Vector3(...scale) : new Vector3(scale, scale, scale),
  )

// A shape on its way into a building: bare lists of numbers, three corners to a triangle. A campus takes tens of thousands
// of them while the visitor waits, and geometries of three.js cost several times as much to make.
const SIZES = { position: 3, normal: 3, uv: 2 }

// Their numbers are cut from a few large blocks. With memory of its own for every little list, the browser stops the page
// for up to a second to clear them all away again.
const BLOCK = 1 << 18
let block = new Float32Array(0)
let used = 0
function floats(length) {
  if (length > BLOCK / 8) return new Float32Array(length)
  if (used + length > block.length) [block, used] = [new Float32Array(BLOCK), 0]
  return block.subarray(used, (used += length))
}
const copy = (list) => {
  const own = floats(list.length)
  own.set(list)
  return own
}
const turning = new Matrix3()

function moved({ position, normal, uv }, matrix) {
  if (!matrix) return { position, normal, uv }
  const e = matrix.elements
  const to = floats(position.length)
  for (let i = 0; i < to.length; i += 3) {
    const [x, y, z] = [position[i], position[i + 1], position[i + 2]]
    to[i] = e[0] * x + e[4] * y + e[8] * z + e[12]
    to[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
    to[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
  }
  const n = turning.getNormalMatrix(matrix).elements
  const faces = floats(normal.length)
  for (let i = 0; i < faces.length; i += 3) {
    const [x, y, z] = [normal[i], normal[i + 1], normal[i + 2]]
    const a = n[0] * x + n[3] * y + n[6] * z
    const b = n[1] * x + n[4] * y + n[7] * z
    const c = n[2] * x + n[5] * y + n[8] * z
    const one = 1 / (Math.sqrt(a * a + b * b + c * c) || 1)
    faces[i] = a * one
    faces[i + 1] = b * one
    faces[i + 2] = c * one
  }
  return { position: to, normal: faces, uv }
}

function pieceOf({ index, attributes }) {
  const piece = {}
  for (const [name, size] of Object.entries(SIZES)) {
    const { array } = attributes[name]
    if (!index) {
      piece[name] = copy(array)
      continue
    }
    const corners = index.array
    const values = (piece[name] = floats(corners.length * size))
    for (let i = 0; i < corners.length; i++) for (let c = 0; c < size; c++) values[i * size + c] = array[corners[i] * size + c]
  }
  return piece
}

export function joined(pieces) {
  const g = new BufferGeometry()
  for (const [name, size] of Object.entries(SIZES)) {
    const all = new Float32Array(pieces.reduce((sum, piece) => sum + piece[name].length, 0))
    let at = 0
    for (const piece of pieces) {
      all.set(piece[name], at)
      at += piece[name].length
    }
    g.setAttribute(name, new BufferAttribute(all, size))
  }
  return g
}

// Texture coordinates in metres, so one material fits boxes of any size.
const unit = pieceOf(new BoxGeometry(1, 1, 1))
function boxPiece(w, h, d) {
  const position = copy(unit.position)
  const uv = copy(unit.uv)
  for (let i = 0; i < 36; i++) {
    position[i * 3] *= w
    position[i * 3 + 1] *= h
    position[i * 3 + 2] *= d
    // Two sides, top and bottom, front and back
    uv[i * 2] *= i < 12 ? d : w
    uv[i * 2 + 1] *= i >= 12 && i < 24 ? d : h
  }
  return { position, normal: unit.normal, uv }
}

// Tells one window from the next once they are joined: whole steps of 64 in the texture coordinates carry a number
// drawn from where the window is, and what is left over is still the place on the pane in metres.
function numberPane({ position, uv }) {
  const middle = [0, 1, 2].map((axis) => {
    let [least, most] = [Infinity, -Infinity]
    for (let i = axis; i < position.length; i += 3) {
      least = Math.min(least, position[i])
      most = Math.max(most, position[i])
    }
    return least + most
  })
  const mixed = Math.sin(middle[0] * 6.13 + middle[1] * 3.71 + middle[2] * 4.57) * 43758.5
  const n = Math.floor((mixed - Math.floor(mixed)) * 4096)
  for (let i = 0; i < uv.length; i += 2) {
    uv[i] += (n % 64) * 64
    uv[i + 1] += (n >> 6) * 64
  }
}

const AREA = 36
const SPLIT_ABOVE = 30000

// Collects shapes and joins those that share a material, so a whole building costs a few draw calls.
export class Kit {
  parts = new Map()
  lamps = []
  group = new Group()

  // shape: a geometry, or a piece of another kit
  add(material, shape, matrix) {
    const piece = shape.isBufferGeometry ? pieceOf(shape) : { ...shape, uv: copy(shape.uv) }
    return this.take(material, moved(piece, matrix))
  }

  take(material, piece) {
    if (!this.parts.has(material)) this.parts.set(material, [])
    this.parts.get(material).push(piece)
    return this
  }

  // The light a modelled lamp gives; the lamp itself is built from shapes like everything else. See lamps.js.
  // power     brightness straight ahead; reach: metres after which it no longer matters
  // towards   where it shines; cut, soft: the beam starts at this cosine and is full `soft` further (-2: all round)
  // day, dusk share that is on at those times; halo: size in metres of the glow in the air around it
  light(at, { color, power, reach, towards = [0, -1, 0], cut = -0.05, soft = 0.4, day = 0, dusk = 1, halo = 0 }) {
    this.lamps.push({ at: new Vector3(...at), towards: new Vector3(...towards).normalize(), color, power, reach, cut, soft, day, dusk, halo })
    return this
  }

  // Takes over the shapes of another kit, moved by a matrix.
  *taking(other, matrix) {
    for (const lamp of other.lamps) {
      const moved = { ...lamp, at: lamp.at.clone(), towards: lamp.towards.clone() }
      if (matrix) {
        moved.at.applyMatrix4(matrix)
        moved.towards.transformDirection(matrix)
      }
      this.lamps.push(moved)
    }
    for (const [material, list] of other.parts) {
      for (const g of list) {
        this.add(material, g, matrix)
        yield
      }
    }
  }

  absorb(other, matrix) {
    for (const _ of this.taking(other, matrix));
    return this
  }

  // The same for a whole building, with the page drawing in between
  async absorbSlowly(other, matrix, rest) {
    let n = 0
    for (const _ of this.taking(other, matrix)) if (++n % 50 === 0) await rest()
    return this
  }

  // y is the underside of the box.
  box(material, w, h, d, x, y, z, ry = 0) {
    return this.take(material, moved(boxPiece(w, h, d), place(x, y + h / 2, z, ry)))
  }

  cylinder(material, r, h, x, y, z, { top = r, sides = 16 } = {}) {
    return this.add(material, new CylinderGeometry(top, r, h, sides), place(x, y + h / 2, z))
  }

  strut(material, a, b, r, sides = 5) {
    const from = new Vector3(...a)
    const dir = new Vector3(...b).sub(from)
    const length = dir.length()
    const matrix = new Matrix4().compose(
      from.addScaledVector(dir, 0.5),
      new Quaternion().setFromUnitVectors(UP, dir.normalize()),
      new Vector3(1, 1, 1),
    )
    return this.add(material, new CylinderGeometry(r, r, length, sides, 1, true), matrix)
  }

  kerb(m, x0, z0, x1, z1) {
    const length = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.max(1, Math.round(length / 0.62))
    const ry = Math.atan2(x1 - x0, z1 - z0)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      this.box(i % 2 ? m.kerbDark : m.kerbLight, 0.22, 0.2, length / n - 0.015, x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, ry)
    }
    return this
  }

  kerbRing(m, cx, cz, r, skip = () => false) {
    const n = Math.round((Math.PI * 2 * r) / 1.24) * 2
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      if (skip(a)) continue
      this.box(i % 2 ? m.kerbDark : m.kerbLight, 0.22, 0.2, (Math.PI * 2 * r) / n - 0.015, cx + Math.sin(a) * r, 0, cz + Math.cos(a) * r, a + Math.PI / 2)
    }
    return this
  }

  // Large sets are split by area, so whatever is behind the walker can be skipped as a whole.
  instances(geometry, material, matrices, { cast = true, receive = true, colors, split = false } = {}) {
    // Leaves and flowers all take a colour of their own, so that they can share a shader.
    if (material.userData.surface === 'foliage') colors ??= () => WHITE
    const triangles = (geometry.index ?? geometry.attributes.position).count / 3
    const apart = split || matrices.length * triangles > SPLIT_ABOVE
    const areas = new Map()
    matrices.forEach((matrix, i) => {
      const key = apart ? `${Math.floor(matrix.elements[12] / AREA)},${Math.floor(matrix.elements[14] / AREA)}` : ''
      if (!areas.has(key)) areas.set(key, [])
      areas.get(key).push([matrix, colors?.(i)])
    })
    for (const list of areas.values()) {
      const mesh = new InstancedMesh(geometry, material, list.length)
      list.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix)
        if (color) mesh.setColorAt(i, color)
      })
      mesh.castShadow = cast
      mesh.receiveShadow = receive
      mesh.computeBoundingSphere()
      this.group.add(mesh)
    }
  }

  // One mesh for each material
  *meshes() {
    this.group.userData.lamps = this.lamps
    for (const [material, list] of this.parts) {
      if (material.userData.panes) list.forEach(numberPane)
      const geometry = joined(list)
      // The ground has colours of its own; plain grass shares its shader.
      if (material.userData.surface === 'turf') geometry.setAttribute('color', new BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(1), 3))
      const mesh = new Mesh(geometry, material)
      mesh.castShadow = !material.transparent && !material.userData.noShadow
      mesh.receiveShadow = true
      this.group.add(mesh)
      yield
    }
    this.parts.clear()
  }

  finish() {
    for (const _ of this.meshes());
    return this.group
  }

  // The same, with the page drawing in between
  async finishSlowly(rest) {
    for (const _ of this.meshes()) await rest()
    return this.group
  }
}
