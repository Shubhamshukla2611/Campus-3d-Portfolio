import { BufferAttribute, BufferGeometry, Color, Group, IcosahedronGeometry, InstancedMesh, Vector3 } from 'three'
import { AIR, sampleCamera } from '../../data/route'
import { breaks } from '../breaks'
import { place, random } from '../kit'
import { hash, patches, tint } from '../scatter'

// The woods around the campus and between its buildings, as they are seen from the air. A tree here is a rounded, uneven
// crown; close by it also carries leaves. Trees further from the walk than AWAY are there for the walker too, as the
// green horizon behind the campus. Those nearer would change views that are planted by hand, so they show from above only.
const AWAY = 46

// Roads and lanes, as points of a line that runs through their middle, with half their width
export const ROADS = [
  { half: 6.7, points: [[-105, -12.5], [105, -12.5]] },
  { half: 5, points: [[104, -12.5], [150, -15], [171, -34], [178, -80], [178, -190], [168, -268], [136, -322], [104, -343], [74, -346.6]], paved: true },
  { half: 5, points: [[-104, -12.5], [-178, -15], [-203, -36], [-209, -90], [-207, -200], [-196, -276], [-160, -326], [-112, -344], [-74, -346.6]], paved: true },
  { half: 3.7, points: [[-75, -346.6], [75, -346.6]] },
  { half: 3.8, points: [[129, -450.3], [160, -444], [176, -420], [179, -350], [172, -262]], paved: true },
  { half: 3.8, points: [[-129, -450.3], [-172, -444], [-190, -416], [-200, -350], [-198, -270]], paved: true },
  { half: 3.8, points: [[-130, -450.3], [130, -450.3]] },
  { half: 12.5, points: [[-900, 74], [-420, 52], [-140, 40], [140, 40], [420, 34], [900, 6]] },
]

// Ground that is built on, planted by hand or kept open: x from, x to, z near, z far
const TAKEN = [
  [-42, 42, 62, -8], [-102, 102, 8, -5], [-13, 13, -18, -74], [-20, 20, -68, -108], [-54, -13, -24, -134], [12, 93, -52, -127],
  [-13, 13, -104, -206], [-31, -11, -134, -184], [10, 62, -122, -160], [4, 38, -162, -210], [68, 100, -166, -190], [102, 143, -166, -200],
  [-58, -5, -188, -256], [4, 52, -200, -282], [-42, 27, -240, -302], [-50, 50, -300, -317], [-36, 28, -310, -345], [-50, 50, -350, -409],
  [-14, 14, -196, -245], [-9, 9, -400, -450], [-168, -2, -455, -564], [9, 128, -455, -532],
  // Seen from above only
  [76, 118, -314, -356], [-190, -92, -30, -122], [-124, -60, -122, -170], [-94, -56, -286, -330], [58, 96, -286, -312], [-112, -66, -206, -272], [60, 100, -214, -262],
  [-176, 62, 62, 128],
]

const toSegment = (x, z, [ax, az], [bx, bz]) => {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(ax + dx * t - x, az + dz * t - z)
}
const free = (x, z, r) =>
  !TAKEN.some(([x0, x1, z0, z1]) => x > x0 - r && x < x1 + r && z < z0 + r && z > z1 - r) &&
  !ROADS.some(({ half, points }) => points.some((p, i) => i && toSegment(x, z, points[i - 1], p) < half + r + 0.6))

// One crown, a unit wide to each side and about as tall, standing on y = 0. Swellings and the shade between them are
// part of its shape and colour. leaves: how many stand out from it.
export function crownGeometry(seed, detail, leaves = 0) {
  const rnd = random(seed)
  const swells = Array.from({ length: 17 }, (_, i) => {
    const y = 1 - ((i + 0.5) / 17) * 1.35
    const a = i * 2.39996 + rnd() * 1.3
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    return [new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 0.15 + rnd() * 0.24]
  })
  const [dark, light] = [new Color('#12210c'), new Color('#51702b')]
  const surface = (n) => {
    let swell = 0
    for (const [dir, much] of swells) swell = Math.max(swell, much * Math.exp((n.dot(dir) - 1) * 12))
    const reach = 0.68 + swell
    // Broad at the foot, so that neighbours close up
    return { at: new Vector3(n.x * reach, 0.62 + n.y * reach * (n.y < 0 ? 0.98 : 0.82), n.z * reach), swell }
  }
  // Rounded all over: the shape is smooth, whatever it is made of
  const facing = (n) => {
    const t = new Vector3(n.y, n.z, -n.x).cross(n).normalize()
    const b = new Vector3().crossVectors(n, t)
    const { at } = surface(n)
    const [p, q] = [t, b].map((d) => surface(n.clone().addScaledVector(d, 0.06).normalize()).at.sub(at))
    return p.cross(q).normalize()
  }
  const shade = (n, swell) => dark.clone().lerp(light, Math.min(1, Math.max(0, 0.12 + n.y * 0.38 + (swell - 0.1) * 2.1)))
  const [positions, normals, colors] = [[], [], []]
  const corner = (p, n, c) => {
    positions.push(p.x, p.y, p.z)
    normals.push(n.x, n.y, n.z)
    colors.push(c.r, c.g, c.b)
  }
  const ball = new IcosahedronGeometry(1, detail).attributes.position
  for (let i = 0; i < ball.count; i += 3) {
    const n = [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(ball, i + j).normalize())
    if (Math.max(n[0].y, n[1].y, n[2].y) < -0.72) continue
    for (const dir of n) {
      const { at, swell } = surface(dir)
      corner(at, facing(dir), shade(dir, swell))
    }
  }
  for (let i = 0; i < leaves; i++) {
    const n = new Vector3(rnd() - 0.5, rnd() * 1.2 - 0.35, rnd() - 0.5).normalize()
    const { at, swell } = surface(n)
    const out = new Vector3(rnd() - 0.5, rnd() - 0.3, rnd() - 0.5).addScaledVector(n, 0.7).normalize()
    const side = new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(out).normalize()
    const long = 0.13 + rnd() * 0.1
    const c = shade(n, swell).multiplyScalar(0.8 + rnd() * 0.5)
    const middle = at.clone().addScaledVector(out, long * 0.45)
    const [a, b, tip] = [middle.clone().addScaledVector(side, long * 0.33), middle.clone().addScaledVector(side, -long * 0.33), at.clone().addScaledVector(out, long)]
    for (const [p, q, r] of [[at, a, b], [a, tip, b]]) for (const v of [p, q, r]) corner(v, n, c)
  }
  const g = new BufferGeometry()
  for (const [name, values] of [['position', positions], ['normal', normals], ['color', colors]]) g.setAttribute(name, new BufferAttribute(new Float32Array(values), 3))
  return g
}

const STEP = 7 // metres between trees
const CHUNK = 110
const [X, NEAR, FAR] = [420, 300, -900]
// The town behind the lawn stands here for the walk only; from the air there are trees in its place.
const inTown = (x, z) => x > 146 && x < 196 && z < -32 && z > -204

export async function buildWoods({ m, plants }) {
  const rest = breaks()
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const walk = []
  const [eye, ahead] = [new Vector3(), new Vector3()]
  for (let s = 0; s <= 39.2; s += 0.2) {
    sampleCamera(s, eye, ahead)
    walk.push([eye.x, eye.z])
  }
  const chunks = new Map()
  const step = coarse ? STEP * 1.25 : STEP
  for (let i = -X; i < X; i += step) {
    await rest()
    for (let j = NEAR; j > FAR; j -= step) {
      const [x, z] = [i + (hash(i, j, 1) - 0.5) * step * 0.95, j + (hash(i, j, 2) - 0.5) * step * 0.95]
      // Glades, and an open, ragged edge where the land further out takes over
      const edge = Math.max(0, (Math.abs(x) - 270) / 150, (z - 170) / 130, (-z - 690) / 200)
      const open = patches(x, z, 46, 21) * 0.65 + patches(x, z, 17, 22) * 0.35
      if (open > 0.86 - edge * 0.5) continue
      const wide = (2.9 + hash(i, j, 3) ** 1.7 * 3.1) * (step / STEP)
      if (!free(x, z, wide * 0.75)) continue
      const near = inTown(x, z) || walk.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < AWAY * AWAY)
      const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)},${near},${hash(i, j, 4) < 0.5}`
      if (!chunks.has(key)) chunks.set(key, { near, kind: hash(i, j, 4) < 0.5 ? 0 : 1, trees: [] })
      const tall = wide * (1.05 + hash(i, j, 5) * 0.95)
      chunks.get(key).trees.push([x, z, wide, tall])
    }
  }
  // Close by with leaves, then plain, then coarser and coarser
  const looks = []
  for (const seed of [201, 202]) {
    const own = []
    for (const [detail, leaves] of [[coarse ? 2 : 3, coarse ? 0 : 420], [2], [1], [0]]) {
      await rest()
      own.push(crownGeometry(seed, detail, leaves))
    }
    looks.push(own)
  }
  plants.crowns = looks
  const group = new Group()
  group.userData.ownDetail = true
  const stands = []
  for (const { near, kind, trees } of chunks.values()) {
    await rest()
    const mesh = new InstancedMesh(looks[kind][2], m.crown, trees.length)
    trees.forEach(([x, z, wide, tall], i) => {
      mesh.setMatrixAt(i, place(x, -0.3, z, hash(x, z, 6) * 6.28, [wide, tall, wide * (0.9 + hash(x, z, 7) * 0.2)]))
      mesh.setColorAt(i, tint(x, z, 1.5))
    })
    mesh.castShadow = near || trees.some(([x, z]) => Math.abs(x) < 215 && z < 70 && z > -600)
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    group.add(mesh)
    stands.push({ mesh, near, look: looks[kind] })
  }
  group.userData.update = (s) => {
    sampleCamera(s, eye, ahead)
    const high = s > AIR
    for (const { mesh, near, look } of stands) {
      const { center, radius } = mesh.boundingSphere
      const away = eye.distanceTo(center) - radius
      mesh.visible = high || (!near && away < 330)
      mesh.geometry = look[away < 40 ? 0 : away < 105 ? 1 : away < 520 ? 2 : 3]
    }
    return false
  }
  return group
}
