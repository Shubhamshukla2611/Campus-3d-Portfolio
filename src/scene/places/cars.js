import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, Vector3 } from 'three'
import { useWalk } from '../../store/useWalk'
import { joined, Kit, place, random } from '../kit'

// Cars, parked and driving: a small saloon and a hatchback, without any maker's marks or number. The nose points towards +x.

// Smooth shell through cross-sections [x, underside, top, half width], rounded like pressed steel.
function shell(sections, { rings = 22, sides = 20, round = [0.34, 0.5] } = {}) {
  const spine = new CatmullRomCurve3(sections.map(([x, low, high]) => new Vector3(x, low, high)))
  const widths = new CatmullRomCurve3(sections.map(([x, , , w]) => new Vector3(x, w, 0)))
  const points = []
  const index = []
  const bend = (v, power) => Math.sign(v) * Math.abs(v) ** power
  for (let i = 0; i <= rings; i++) {
    const { x, y: low, z: high } = spine.getPoint(i / rings)
    const w = widths.getPoint(i / rings).y
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2
      points.push(x, (low + high) / 2 + bend(Math.sin(a), round[1]) * (high - low) / 2, bend(Math.cos(a), round[0]) * w)
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < sides; j++) {
      const [a, b] = [i * sides + j, i * sides + ((j + 1) % sides)]
      index.push(a, a + sides, b, b, a + sides, b + sides)
    }
  }
  for (const [ring, flip] of [[0, false], [rings, true]]) {
    const start = ring * sides
    const middle = points.length / 3
    const [x, low, high] = ring ? sections.at(-1) : sections[0]
    points.push(x, (low + high) / 2, 0)
    for (let j = 0; j < sides; j++) {
      const [a, b] = [start + j, start + ((j + 1) % sides)]
      index.push(...(flip ? [middle, b, a] : [middle, a, b]))
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array((points.length / 3) * 2), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const KINDS = [
  {
    body: [[-2.05, 0.42, 0.82, 0.64], [-2, 0.3, 0.94, 0.77], [-1.7, 0.24, 1, 0.835], [-1, 0.2, 0.98, 0.85], [0, 0.2, 0.96, 0.855], [0.8, 0.2, 0.95, 0.85], [1.25, 0.2, 0.9, 0.84], [1.7, 0.24, 0.81, 0.81], [1.96, 0.3, 0.71, 0.73], [2.05, 0.4, 0.62, 0.6]],
    foot: [-1.5, 1.12], roof: [-0.82, 0.22], height: 1.46, tail: [-1.97, 0.81], nose: [1.86, 0.69], axles: [-1.27, 1.26],
  },
  {
    body: [[-1.86, 0.42, 0.88, 0.66], [-1.81, 0.3, 1, 0.78], [-1.5, 0.24, 1.02, 0.83], [-0.9, 0.2, 1, 0.845], [0, 0.2, 0.98, 0.85], [0.7, 0.2, 0.97, 0.845], [1.15, 0.2, 0.92, 0.83], [1.55, 0.24, 0.84, 0.8], [1.8, 0.3, 0.74, 0.72], [1.88, 0.4, 0.64, 0.6]],
    foot: [-1.72, 0.98], roof: [-1.36, 0.12], height: 1.52, tail: [-1.8, 0.9], nose: [1.68, 0.72], axles: [-1.18, 1.16],
  },
]

function car(m, { body, foot, roof, height, tail, nose, axles }) {
  const b = new Kit()
  const paint = m.carPaint
  const egg = (material, x, y, z, sx, sy, sz) => b.add(material, new SphereGeometry(1, 10, 7), place(x, y, z, 0, [sx, sy, sz]))
  b.add(paint, shell(body))

  // Windows all round between the shoulder of the body and the roof, with painted pillars at the corners
  const [low, high, wide, narrow] = [0.93, height - 0.035, 0.755, 0.575]
  const corner = (end, up, s) => new Vector3(up ? roof[end] : foot[end], up ? high : low, s * (up ? narrow : wide))
  const glass = []
  const pane = (p, q, r, t) => glass.push(p, q, r, p, r, t)
  pane(corner(1, 0, 1), corner(1, 0, -1), corner(1, 1, -1), corner(1, 1, 1))
  pane(corner(0, 0, -1), corner(0, 0, 1), corner(0, 1, 1), corner(0, 1, -1))
  pane(corner(0, 0, 1), corner(1, 0, 1), corner(1, 1, 1), corner(0, 1, 1))
  pane(corner(1, 0, -1), corner(0, 0, -1), corner(0, 1, -1), corner(1, 1, -1))
  const g = new BufferGeometry().setFromPoints(glass)
  g.setAttribute('uv', new BufferAttribute(new Float32Array(glass.length * 2), 2))
  g.computeVertexNormals()
  b.add(m.carGlass, g)
  const [r0, r1] = roof
  b.add(paint, shell([[r0 - 0.09, height - 0.07, height - 0.035, 0.5], [r0, height - 0.075, height, 0.585], [(r0 + r1) / 2, height - 0.07, height + 0.035, 0.6], [r1, height - 0.075, height, 0.585], [r1 + 0.09, height - 0.07, height - 0.035, 0.5]], { rings: 8, sides: 14 }))
  for (const s of [-1, 1]) {
    for (const end of [0, 1]) b.strut(paint, corner(end, 0, s).toArray(), corner(end, 1, s).toArray(), end ? 0.042 : 0.07, 8)
    const middle = (r0 + r1) / 2 + 0.05
    b.strut(m.gate, [middle, low, s * (wide + 0.002)], [middle, high, s * (narrow + 0.002)], 0.026, 6)
    b.strut(m.gate, [foot[0], 0.97, s * 0.762], [foot[1], 0.95, s * 0.762], 0.013, 5)

    // Wheels in dark arches
    for (const x of axles) {
      const disc = (material, r, from, to, sides = 18) => b.add(material, new CylinderGeometry(r, r, to - from, sides), place(x, 0.31, (s * (from + to)) / 2, 0, 1, Math.PI / 2))
      disc(m.black, 0.365, 0.7, 0.858)
      disc(m.gate, 0.31, 0.66, 0.872)
      disc(m.dark, 0.205, 0.8, 0.875)
      disc(m.silver, 0.05, 0.8, 0.885, 12)
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2
        b.strut(m.silver, [x + Math.cos(a) * 0.03, 0.31 + Math.sin(a) * 0.03, s * 0.874], [x + Math.cos(a) * 0.2, 0.31 + Math.sin(a) * 0.2, s * 0.874], 0.021, 5)
      }
    }
    // Seams of the doors, lamps, mirrors
    for (const x of [-0.62, 0.24, 0.98]) b.box(m.gate, 0.008, 0.4, 0.006, x, 0.38, s * 0.848)
    for (const x of [-0.5, 0.36]) b.box(m.silver, 0.14, 0.022, 0.02, x - 0.03, 0.78, s * 0.848)
    egg(m.tailLamp, tail[0] + 0.05, tail[1] - 0.02, s * 0.62, 0.15, 0.12, 0.2)
    egg(m.paint, tail[0] + 0.02, tail[1] - 0.07, s * 0.54, 0.13, 0.035, 0.09)
    egg(m.headLamp, nose[0], nose[1], s * 0.58, 0.2, 0.085, 0.19)
    // Painted panel behind the last side window
    const [p, q] = [corner(0, 0, s), corner(0, 1, s)]
    const side = [p, new Vector3(p.x + 0.42, p.y, p.z), new Vector3(q.x + 0.2, q.y, q.z), p, new Vector3(q.x + 0.2, q.y, q.z), q].map((v) => new Vector3(v.x, v.y, v.z + s * 0.006))
    if (s < 0) for (const i of [0, 3]) [side[i + 1], side[i + 2]] = [side[i + 2], side[i + 1]]
    const panel = new BufferGeometry().setFromPoints(side)
    panel.setAttribute('uv', new BufferAttribute(new Float32Array(12), 2))
    panel.computeVertexNormals()
    b.add(paint, panel)
    egg(paint, foot[1] - 0.24, 1.02, s * 0.89, 0.07, 0.06, 0.1)
  }
  const [back, front] = [body[0][0], body.at(-1)[0]]
  // Lid of the boot, bumper and number plates; the plates are left blank
  for (const [y, w] of [[0.5, 1.28], [0.86, 0.86]]) b.box(m.gate, 0.02, 0.009, w, back + (y > 0.8 ? 0.004 : -0.006), y, 0)
  b.box(m.silver, 0.03, 0.03, 0.62, back - 0.008, 0.71, 0)
  b.box(m.paint, 0.02, 0.11, 0.46, back - 0.008, 0.56, 0).box(m.gate, 0.03, 0.09, 1.1, back + 0.01, 0.4, 0)
  b.box(m.gate, 0.03, 0.15, 0.8, front - 0.008, 0.45, 0).box(m.paint, 0.02, 0.1, 0.44, front + 0.012, 0.42, 0)
  return b
}

// spots: [x, z, direction of the nose, kind, colour]
export function addCars(kit, m, spots) {
  KINDS.forEach((kind, k) => {
    const own = spots.filter((spot) => spot[3] === k)
    if (!own.length) return
    const matrices = own.map(([x, z, turn]) => place(x, 0.04, z, turn))
    const colors = own.map((spot) => new Color(spot[4]))
    for (const [material, list] of car(m, kind).parts) {
      kit.instances(joined(list), material, matrices, {
        // Only the body, the windows and the tyres are large enough for their shadow to be seen.
        cast: [m.carPaint, m.carGlass, m.gate].includes(material),
        colors: material === m.carPaint ? (i) => colors[i] : undefined,
      })
    }
  })
}

// A soft spot, for the shade under a car and the light in front of it
function softSpot(draw) {
  const el = document.createElement('canvas')
  el.width = el.height = 64
  draw(el.getContext('2d'))
  return new CanvasTexture(el)
}

// Cars that drive along a road and start again at its beginning. points: the middle of the road; lanes: how far to the
// side each lies, which way it runs, and how fast in metres a second. They follow the time given to `userData.live`.
export function driveCars(m, points, lanes, { reach, each }) {
  const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal')
  const step = 4
  const line = curve.getSpacedPoints(Math.round(curve.getLength() / step)).filter(({ x }) => Math.abs(x) < reach)
  const long = (line.length - 2) * step
  const rnd = random(2024)
  const paints = ['#e9eaea', '#8b1d22', '#b9bdc0', '#24405f', '#f2f2ef', '#3a3d40', '#c9a227', '#e9eaea', '#6d7276', '#9c2b22']
  const cars = lanes.flatMap(({ side, way, speed }) => Array.from({ length: each }, (_, i) => (
    { side, way, speed, start: ((i + rnd() * 0.72) * long) / each, kind: Math.floor(rnd() * KINDS.length), paint: paints[Math.floor(rnd() * paints.length)] }
  )))
  const shade = new MeshBasicMaterial({
    transparent: true, depthWrite: false, fog: false, color: '#000000', opacity: 0.62,
    alphaMap: softSpot((ctx) => {
      ctx.fillRect(0, 0, 64, 64)
      ctx.filter = 'blur(6px)'
      ctx.fillStyle = '#fff'
      ctx.fillRect(12, 14, 40, 36)
    }),
  })
  const beam = new MeshBasicMaterial({
    transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending, color: new Color(0.2, 0.17, 0.115),
    map: softSpot((ctx) => {
      ctx.fillRect(0, 0, 64, 64)
      const g = ctx.createRadialGradient(8, 32, 2, 20, 32, 40)
      g.addColorStop(0, '#fff')
      g.addColorStop(1, '#000')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 64, 64)
    }),
  })
  const flat = (w, d, x) => new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0.06, 0)
  const lit = { ...m, headLamp: m.headOn, tailLamp: m.tailOn }
  const group = new Group()
  const beams = []
  const sets = KINDS.map((kind, k) => {
    const own = cars.filter((car) => car.kind === k)
    // All parts of a car share one list of places.
    const places = new InstancedBufferAttribute(new Float32Array(own.length * 16), 16).setUsage(DynamicDrawUsage)
    const add = (geometry, material) => {
      const mesh = new InstancedMesh(geometry, material, own.length)
      mesh.instanceMatrix = places
      mesh.frustumCulled = false
      group.add(mesh)
      return mesh
    }
    for (const [material, list] of car(lit, kind).parts) {
      const mesh = add(joined(list), material)
      if (material === m.carPaint) own.forEach(({ paint }, i) => mesh.setColorAt(i, new Color(paint)))
    }
    add(flat(5.4, 2.9, 0), shade)
    beams.push(add(flat(13, 5.2, 8.2), beam))
    return { own, places }
  })
  group.userData.lights = () => {
    for (const mesh of beams) mesh.visible = useWalk.getState().time !== 'day'
  }
  group.userData.live = (t) => {
    for (const { own, places } of sets) {
      own.forEach(({ side, way, speed, start }, i) => {
        let at = (start + way * speed * t) % long
        if (at < 0) at += long
        const n = Math.floor(at / step)
        const [a, b] = [line[n], line[n + 1]]
        const f = at / step - n
        const [dx, dz] = [(b.x - a.x) / step, (b.z - a.z) / step]
        place(a.x + (b.x - a.x) * f - dz * side, 0.05, a.z + (b.z - a.z) * f + dx * side, Math.atan2(-dz * way, dx * way)).toArray(places.array, i * 16)
      })
      places.needsUpdate = true
    }
    group.userData.lights()
  }
  return group
}
