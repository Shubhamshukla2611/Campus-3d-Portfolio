import { Color, Matrix4 } from 'three'
import { place } from './kit'

// Natural variation for planting. Everything here follows from where a plant stands, never from its place in
// a list, so moving or adding one plant leaves all the others as they are.

export function hash(x, z, k = 0) {
  const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453
  return s - Math.floor(s)
}

// Soft patches between 0 and 1, about `size` metres across.
export function patches(x, z, size, k = 0) {
  const [u, v] = [x / size, z / size]
  const [i, j] = [Math.floor(u), Math.floor(v)]
  const [a, b] = [u - i, v - j].map((t) => t * t * (3 - 2 * t))
  const near = hash(i, j, k) * (1 - a) + hash(i + 1, j, k) * a
  const far = hash(i, j + 1, k) * (1 - a) + hash(i + 1, j + 1, k) * a
  return near * (1 - b) + far * b
}

// Neighbours share a tone, as they share soil and water; each plant then differs a little from the next.
// warm moves towards yellow, light changes the brightness.
export function tint(x, z, amount = 1) {
  const shared = patches(x, z, 9, 5) - 0.5
  const own = hash(x, z, 6) - 0.5
  const light = 1 + amount * (shared * 0.2 + own * 0.2)
  const warm = amount * (shared * 0.16 + (hash(x, z, 7) - 0.5) * 0.22)
  return new Color(light * (1 + warm), light * (1 + warm * 0.25), light * (1 - warm * 0.8))
}

// Sets out one species at the given places. Its shapes take turns at random, and each plant gets its own
// height, width, lean and tone within the limits of the species.
export function addPlants(kit, material, species, matrices, options) {
  const { shapes, height = 0, width = 0, lean = 0, tone = 1, turn = true } = species
  const own = shapes.map(() => ({ at: [], tones: [] }))
  for (const matrix of matrices) {
    const [x, y, z] = [matrix.elements[12], matrix.elements[13], matrix.elements[14]]
    const vary = (k, amount) => (hash(x, z, k) - 0.5) * 2 * amount
    const wide = 1 + vary(1, width)
    const change = new Matrix4().copy(place(0, 0, 0, turn ? hash(x, z, 2) * 6.28 : 0, [wide * (1 + vary(3, width / 2)), 1 + vary(4, height), wide], vary(8, lean), vary(9, lean)))
    const set = own[Math.floor(hash(x + y, z, 10) * shapes.length)]
    set.at.push(matrix.clone().multiply(change))
    set.tones.push(tint(x, z, tone))
  }
  own.forEach(({ at, tones }, i) => {
    if (at.length) kit.instances(shapes[i], material, at, { ...options, colors: (k) => tones[k] })
  })
}
