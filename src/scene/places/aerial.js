import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, Group, InstancedMesh, Mesh, Points,
  RepeatWrapping, RingGeometry, Shape, ShapeGeometry, ShaderMaterial, SRGBColorSpace, Vector3,
} from 'three'
import { useWalk } from '../../store/useWalk'
import { breaks } from '../breaks'
import { Kit, place, random } from '../kit'
import { lifeTime } from '../life'
import { hash, patches } from '../scatter'
import { driveCars } from './cars'
import { coolers, pavilion, roof, solar, terraced } from './roofs'
import { ROADS } from './woods'

// Everything that only shows once the walk has left the ground: roofs, the buildings behind those one walks past, roads
// around the campus, the land with its woods and water, and the city out to the horizon.
const LAND = -2.7 // height of the land beyond the campus; the sports ground lies above it

// Tree tops from straight above, lit from where the sun stands in the walk. One picture covers TILE metres and repeats.
const TILE = 260
function canopyTexture() {
  const size = 1024
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#1a2712'
  ctx.fillRect(0, 0, size, size)
  const rnd = random(515)
  const tones = [['#8b9c55', '#4a5f2b', '#1c2a13'], ['#7b8d4a', '#3f5526', '#182511'], ['#96a25f', '#586a33', '#202e15'], ['#6f8447', '#374d23', '#152110']]
  for (let i = 0; i < 2300; i++) {
    const [x, y, r] = [rnd() * size, rnd() * size, 11 + rnd() ** 1.6 * 17]
    const tone = tones[Math.floor(rnd() * tones.length)]
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const [px, py] = [x + dx, y + dy]
        if (px < -r || px > size + r || py < -r || py > size + r) continue
        const g = ctx.createRadialGradient(px + r * 0.24, py - r * 0.4, r * 0.05, px, py, r)
        g.addColorStop(0, tone[0])
        g.addColorStop(0.45, tone[1])
        g.addColorStop(0.92, tone[2])
        g.addColorStop(1, 'rgb(20 30 14 / 0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(px, py, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(1 / TILE, 1 / TILE)
  t.anisotropy = 8
  t.colorSpace = SRGBColorSpace
  return t
}

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// How built-up the land is at a spot, from 0 to 1. The city begins behind the woods.
const CENTRE = [0, -260]
const built = (x, z) => {
  const d = Math.hypot(x - CENTRE[0], z - CENTRE[1])
  return smooth(760, 1150, d + (patches(x, z, 260, 31) - 0.5) * 520) * smooth(0.2, 0.42, patches(x, z, 330, 32) * 0.7 + patches(x, z, 120, 33) * 0.3 + smooth(1300, 2100, d) * 0.3)
}

function land(m) {
  const rings = [0, 120, 240, 330, 420, 520, 640, 780, 940, 1120, 1320, 1560, 1840, 2160, 2540, 3000, 3700, 4700]
  const around = 120
  const [positions, uvs, colors, index] = [[], [], [], []]
  const [wood, meadow, town] = [new Color(0.8, 0.86, 0.72), new Color(2.1, 1.9, 1.3), new Color(3.6, 3.5, 4.2)]
  for (const r of rings) {
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2
      const [x, z] = [CENTRE[0] + Math.sin(a) * r, CENTRE[1] + Math.cos(a) * r]
      positions.push(x, 0, z)
      uvs.push(x, -z)
      const open = smooth(0.62, 0.74, patches(x, z, 170, 41) * 0.75 + patches(x, z, 60, 42) * 0.25)
      const c = wood.clone().lerp(meadow, open * 0.8).lerp(town, built(x, z) * 0.75)
      const light = 0.82 + patches(x, z, 90, 43) * 0.36
      colors.push(c.r * light, c.g * light, c.b * light)
    }
  }
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < around; i++) {
      const [a, b] = [k * (around + 1) + i, (k + 1) * (around + 1) + i]
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const mesh = new Mesh(g, m.canopyLand)
  mesh.position.y = LAND
  mesh.receiveShadow = true
  return mesh
}

// A strip along a smooth line
function ribbon(points, half, y, reachOut = () => 1) {
  const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal')
  const length = curve.getLength()
  const n = Math.max(2, Math.round(length / 6))
  const line = curve.getSpacedPoints(n)
  const [positions, uvs, index] = [[], [], []]
  line.forEach((p, i) => {
    const t = curve.getTangentAt(i / n)
    const w = half * reachOut(i / n)
    for (const s of [-1, 1]) {
      positions.push(p.x - t.z * s * w, y, p.z + t.x * s * w)
      uvs.push(s * w, (i / n) * length)
    }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  if (g.attributes.normal.getY(0) < 0) {
    g.setIndex(index.map((_, i) => index[i - (i % 3) + [0, 2, 1][i % 3]]))
    g.computeVertexNormals()
  }
  return g
}

function roads(kit, m) {
  for (const { points, half, paved } of ROADS) {
    if (!paved) continue
    kit.add(m.asphalt, ribbon(points, half, 0.02))
    const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal')
    const n = Math.round(curve.getLength() / 6)
    for (let i = 1; i < n; i += 1) {
      const [p, t] = [curve.getPointAt(i / n), curve.getTangentAt(i / n)]
      const ry = Math.atan2(t.x, t.z)
      if (i % 2) kit.box(m.line, 0.16, 0.03, 2.8, p.x, 0.02, p.z, ry)
      for (const s of [-1, 1]) {
        kit.box(i % 2 ? m.kerbDark : m.kerbLight, 0.24, 0.16, 3, p.x - t.z * s * half + t.x * 1.5, 0, p.z + t.x * s * half + t.z * 1.5, ry)
        kit.box(i % 2 ? m.kerbLight : m.kerbDark, 0.24, 0.16, 3, p.x - t.z * s * half - t.x * 1.5, 0, p.z + t.x * s * half - t.z * 1.5, ry)
      }
    }
  }
  // The public road in front of the gate: two carriageways with a green strip between them
  const front = ROADS.at(-1).points
  kit.add(m.asphalt, ribbon(front, 12.4, 0.03))
  for (const part of [[[-900, 74], [-420, 52], [-140, 40.6], [-20, 40]], [[20, 40], [140, 40], [420, 34], [900, 6]]]) kit.add(m.turf, ribbon(part, 1.3, 0.1))
  const curve = new CatmullRomCurve3(front.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal')
  const n = Math.round(curve.getLength() / 7)
  for (let i = 1; i < n; i++) {
    const [p, t] = [curve.getPointAt(i / n), curve.getTangentAt(i / n)]
    const ry = Math.atan2(t.x, t.z)
    for (const off of [-6.6, 6.6]) kit.box(m.line, 0.18, 0.03, 3, p.x - t.z * off, 0.03, p.z + t.x * off, ry)
    for (const off of [-12.3, 12.3]) {
      // Open where the road to the gate leaves it
      if (off < 0 === t.x > 0 && Math.abs(p.x) < 21) continue
      kit.box(i % 2 ? m.kerbDark : m.kerbLight, 0.3, 0.2, 7, p.x - t.z * off, 0, p.z + t.x * off, ry)
    }
  }
  // Verges beside the mouth of that road, and the campus wall carried on to both sides
  for (const s of [-1, 1]) {
    const verge = new Shape()
    verge.moveTo(s * 40.4, -8.4)
    verge.lineTo(s * 30, -8.4)
    verge.quadraticCurveTo(s * 20, -9.4, s * 18.5, -18)
    verge.quadraticCurveTo(s * 18, -26, s * 24, -27.4)
    verge.lineTo(s * 40.4, -27.6)
    kit.add(m.turf, new ShapeGeometry(verge, 10), place(0, 0.045, 0, 0, 1, -Math.PI / 2))
    kit.box(m.brick, 129.5, 2.2, 0.4, s * 164.75, 0, 0).box(m.white, 129.5, 0.16, 0.6, s * 164.75, 2.2, 0)
  }
  for (let i = 0; i < 9; i++) kit.box(m.line, 0.55, 0.03, 4, -6.4 + i * 1.6, 0.03, 23)
}

// The roofs of what the walk goes past, and the parts of those buildings that lie behind their fronts
function roofs(kit, m) {
  const quarter = Math.PI / 2
  // Secretariat: a chain of pavilions behind the long front
  roof(kit, m, { x: -27, z: -46, w: 40, d: 14, y: 9.68, turn: quarter, seed: 1, head: m.brick })
  roof(kit, m, { x: -31, z: -92, w: 52, d: 14, y: 9.68, turn: quarter, seed: 2, head: m.brick })
  roof(kit, m, { x: -28.5, z: -124, w: 19, d: 12, y: 9.68, seed: 3, head: m.brick })
  for (const [x, z] of [[-39, -42], [-42.5, -68], [-45, -95], [-41, -121]]) pavilion(kit, m, x, z, 11.4, 9.7, 0)

  // Block with the bowed glass: cooling units, tent roofs over its middle, solar panels
  roof(kit, m, { x: -21.5, z: -166, w: 28, d: 12, y: 9.85, turn: quarter, seed: 4, head: m.brick })
  roof(kit, m, { x: -24.9, z: -145, w: 14, d: 5.2, y: 9.85, turn: quarter, seed: 5, plain: true })
  kit.box(m.brick, 26, 9.6, 40, -40.5, 0, -160)
  for (const y of [3.6, 7.4]) kit.box(m.white, 26.3, 0.75, 40.3, -40.5, y, -160)
  roof(kit, m, { x: -40.5, z: -160, w: 40, d: 26, y: 9.6, turn: quarter, seed: 6, plain: true })
  coolers(kit, m, -50, -176, 9.75, 7, -quarter)
  coolers(kit, m, -46.6, -176, 9.75, 7, -quarter)
  for (const [x, z, r] of [[-38, -160, 5.4], [-34, -150.5, 3.4], [-34, -169.5, 3.4]]) {
    kit.box(m.warmBrick, r * 1.5, 1.7, r * 1.5, x, 9.7, z).box(m.white, r * 1.62, 0.22, r * 1.62, x, 11.4, z)
    kit.add(m.slate, new CylinderGeometry(0.06, r * 1.12, r * 0.52, 4).rotateY(Math.PI / 4), place(x, 11.6 + r * 0.26, z))
  }
  solar(kit, m, -45, -146.5, 9.75, 8, 2)

  // Teaching blocks along the path
  roof(kit, m, { x: 27, z: -186, w: 40, d: 16, y: 15.55, turn: quarter, seed: 7 })
  roof(kit, m, { x: 12.4, z: -186, w: 12.6, d: 13, y: 5.62, turn: quarter, seed: 8, plain: true, high: 0.3 })
  roof(kit, m, { x: 84, z: -178, w: 24, d: 16, y: 19.15, seed: 9 })
  roof(kit, m, { x: -32, z: -281, w: 34, d: 14, y: 19.15, turn: quarter, seed: 10 })

  roof(kit, m, { x: 112, z: -190, w: 16.3, d: 14.3, y: 15.68, seed: 24, wall: m.cream, high: 0.5, head: m.cream })
  roof(kit, m, { x: 134, z: -178, w: 14.3, d: 14.3, y: 11.98, seed: 25, wall: m.cream, high: 0.5, head: m.cream })

  // The library: the hall behind, the slab over the steps, both wings
  roof(kit, m, { x: -39, z: -223, w: 38, d: 30, y: 14.58, turn: quarter, seed: 11, plain: true, high: 1 })
  coolers(kit, m, -50.6, -236, 14.7, 5, -quarter)
  solar(kit, m, -34, -214, 14.7, 9, 3)
  solar(kit, m, -34, -232, 14.7, 9, 2)
  kit.box(m.warmBrick, 6, 2.4, 6, -47, 14.7, -213).box(m.white, 6.4, 0.24, 6.4, -47, 17.1, -213)
  kit.add(m.slate, new CylinderGeometry(0.06, 4.6, 2, 4).rotateY(Math.PI / 4), place(-47, 18.3, -213))
  kit.box(m.roofDeck, 14.9, 0.05, 40, -16.2, 9.14, -223)
  roof(kit, m, { x: -34.7, z: -198.4, w: 12, d: 38.6, y: 9.9, turn: 0, seed: 12, high: 0.5, plain: true })
  roof(kit, m, { x: -36.2, z: -246.6, w: 10, d: 35.5, y: 9.9, turn: 0, seed: 13, high: 0.5, plain: true })

  // The block by the lawn and its stepped wings
  for (const [w, d, dx] of [[31, 15, 0], [20, 26, 0]]) kit.box(m.roofDeck, w, 0.1, d, 42 + dx, 22.19, -141)
  solar(kit, m, 36, -150, 22.3, 8, 2)
  coolers(kit, m, 45, -148, 22.3, 3)
  solar(kit, m, 50, -140, 22.3, 5, 2)
  for (const [x, w, y] of [[21.8, 6, 14.8], [16.4, 4.4, 11.1]]) kit.box(m.roofDeck, w, 0.06, 17, x, y, -141)

  // Schools across from the library
  for (const [x, z, w, d, y] of [[23.4, -219.6, 11.4, 26, 15.3], [33.2, -262, 9, 6.4, 15.3], [34, -255.4, 7.4, 5.6, 11.7], [34.8, -249.7, 5.8, 4.8, 8.1], [45, -240, 7.2, 23.2, 11.7], [44.4, -242.3, 8.4, 4.8, 15.3]]) {
    kit.box(m.roofDeck, w, 0.08, d, x, y, z)
  }
  solar(kit, m, 22.4, -227, 15.38, 7, 2)
  solar(kit, m, 45, -233.6, 11.78, 5, 2)
  for (const s of [-1, 1]) roof(kit, m, { x: s * 18, z: -289, w: 9, d: 17, y: 6, seed: 14 + s, plain: true, high: 0.5 })
  // Bridge
  kit.box(m.paving, 96, 0.05, 6.4, 0, 4.7, -308)

  // Hostels
  for (const s of [-1, 1]) {
    roof(kit, m, { x: s * 17.5, z: -375.5, w: 15.6, d: 6.6, y: 32.1, seed: 17 + s, plain: true, wall: m.hostel })
    roof(kit, m, { x: s * 17.5, z: -361.6, w: 15.6, d: 5.2, y: 32.1, seed: 19 + s, plain: true, wall: m.hostel })
    solar(kit, m, s * 17.5, -361.3, 32.2, 9, 1)
    for (const dx of [-5.4, 5.4]) tankOn(kit, m, s * 17.5 + dx, -375.5, 32.2)
    roof(kit, m, { x: s * 19, z: -396, w: 15.4, d: 19.4, y: 29.2, seed: 21 + s, wall: m.hostel, head: m.hostel })
    for (let i = 0; i < 4; i++) kit.box(m.roofDeck, 3.4, 0.05, 13.4, s * (27.9 + i * 3.8), (9 - i * 2) * 3.05 + 1.2, -368)
  }

  // Staff quarters
  for (const [x, z] of [[34, -481], [70, -486], [52, -516], [104, -482]]) {
    for (const s of [-1, 1]) {
      kit.box(m.roofDeck, 8, 0.06, 14, x + s * 7, 29.75, z)
      tankOn(kit, m, x + s * 7, z - 4, 29.8)
      tankOn(kit, m, x + s * 7, z - 1.6, 29.8)
      solar(kit, m, x + s * 7, z + 3, 29.8, 6, 1)
    }
    kit.box(m.roofDeck, 6.4, 0.06, 5.4, x, 30.45, z - 2)
  }
}

function tankOn(kit, m, x, z, y) {
  kit.cylinder(m.black, 0.8, 1.4, x, y, z, { sides: 14 }).cylinder(m.black, 0.8, 0.3, x, y + 1.4, z, { top: 0.25, sides: 14 })
}

// Long low hut with a red sheet roof, seen from the air west of the Secretariat
function shed(kit, m, x, z, long, turn) {
  const b = new Kit()
  const wide = 9.5
  b.box(m.whitewash, long, 3.2, wide, 0, 0, 0)
  for (let i = 0; i < long / 4 - 1; i++) for (const s of [-1, 1]) b.box(m.glass, 1.7, 1.3, 0.1, -long / 2 + 3 + i * 4, 1.2, s * (wide / 2 + 0.02))
  const reach = Math.hypot(wide / 2 + 0.7, 1.9)
  for (const s of [-1, 1]) {
    const side = new Kit().box(m.shedRoof, long + 1.2, 0.08, reach, 0, 0, 0)
    b.absorb(side, place(0, 4.05, (s * (wide / 2 + 0.7)) / 2, 0, 1, s * Math.atan2(1.9, wide / 2 + 0.7)))
  }
  b.box(m.shedRoof, long + 1.2, 0.16, 0.5, 0, 4.95, 0)
  // The gables
  for (const s of [-1, 1]) b.add(m.whitewash, new CylinderGeometry(wide / 2 - 0.1, wide / 2 - 0.1, 0.1, 3).rotateX(Math.PI / 2).rotateZ(0).scale(1, 0.38, 1), place(s * (long / 2 - 0.05), 3.9, 0, Math.PI / 2))
  kit.absorb(b, place(x, 0, z, turn))
}

function beyond(kit, m) {
  // More teaching blocks, as they stand behind the ones along the path
  terraced(kit, m, -75, -308, { w: 32, d: 38, floors: 5, turn: Math.PI / 2, seed: 1 })
  terraced(kit, m, -92, -240, { w: 38, d: 34, floors: 6, turn: Math.PI / 2, seed: 2 })
  terraced(kit, m, 76, -299, { w: 28, d: 20, floors: 4, turn: 0, seed: 3 })
  terraced(kit, m, 80, -238, { w: 40, d: 30, floors: 5, turn: -Math.PI / 2, seed: 4 })
  for (const s of [-1, 1]) kit.box(m.white, 14, 0.9, 6.6, s * 54, 3.7, -308)

  // Barracks with red roofs round a yard
  shed(kit, m, -112, -76, 74, Math.PI / 2)
  shed(kit, m, -168, -76, 74, Math.PI / 2)
  shed(kit, m, -140, -44, 38, 0)
  shed(kit, m, -140, -108, 38, 0)
  shed(kit, m, -140, -70, 24, 0)
  shed(kit, m, -140, -86, 24, 0)
  for (const [w, d, x, z] of [[40, 3, -140, -57], [40, 3, -140, -97], [3, 44, -121, -77], [3, 44, -159, -77]]) kit.box(m.concrete, w, 0.05, d, x, 0, z)

  // Open-air stage with its half round of grass steps
  const [ax, az] = [-92, -146]
  for (let i = 0; i < 6; i++) kit.add(i % 2 ? m.turf : m.turfDark, new RingGeometry(9 + i * 2.6, 11.4 + i * 2.6, 40, 1, Math.PI * 0.06, Math.PI * 0.88), place(ax, 0.2 + i * 0.32, az, -0.5, 1, -Math.PI / 2))
  kit.add(m.concrete, new RingGeometry(24.6, 26, 48, 1, 0, Math.PI), place(ax, 0.25, az, -0.5, 1, -Math.PI / 2))
  kit.add(m.whitewash, new CylinderGeometry(6, 6.2, 0.7, 32, 1, false, 0, Math.PI), place(ax, 0.35, az, -0.5 + Math.PI / 2))
  kit.box(m.whitewash, 13, 2.8, 0.4, ax - 0.3, 0, az + 0.6, -0.5)

  // Swimming pool behind the plaza
  const [px, pz] = [97, -335]
  kit.box(m.pinkWall, 36, 0.12, 27, px, 0, pz).box(m.pool, 26, 0.06, 13, px, 0.1, pz + 2)
  for (let i = 1; i < 6; i++) kit.box(m.poolLine, 26, 0.03, 0.18, px, 0.145, pz + 2 - 6.5 + (i * 13) / 6)
  for (const s of [-1, 1]) kit.box(m.paint, 27, 0.12, 0.5, px, 0.12, pz + 2 + s * 6.8).box(m.paint, 0.5, 0.12, 14, px + s * 13.3, 0.12, pz + 2)
  kit.box(m.white, 26, 4, 5, px, 0, pz - 9.6).box(m.white, 26.6, 0.3, 5.6, px, 4, pz - 9.6)
  for (let i = 0; i < 8; i++) kit.box(m.glass, 1.8, 1.4, 0.1, px - 10.5 + i * 3, 1.6, pz - 7.06)
  for (const s of [-1, 1]) kit.box(m.whitewash, 36, 1.5, 0.2, px, 0, pz + s * 13.6).box(m.whitewash, 0.2, 1.5, 27, px + s * 18.1, 0, pz)

  // Houses across the public road: flat roofs with tanks, stair heads and washing yards
  const rnd = random(88)
  const paints = [m.cream, m.quarters, m.whitewash, m.pinkWall, m.yellow, m.concrete]
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 17; i++) {
      const w = 11 + rnd() * 3
      const x = -166 + i * 14.4 + rnd()
      const z = 74 + row * 19 + rnd() * 1.5
      const h = (3 + Math.floor(rnd() * 2)) * 3.1
      if (x > 44) continue
      const paint = paints[Math.floor(rnd() * paints.length)]
      kit.box(paint, w, h, 14, x, 0, z).box(m.roofDeck, w - 0.5, 0.08, 13.5, x, h, z)
      for (const s of [-1, 1]) kit.box(paint, w, 0.9, 0.22, x, h, z + s * 6.9).box(paint, 0.22, 0.9, 13.6, x + (s * w) / 2 - s * 0.11, h, z)
      kit.box(paints[(i + row) % 6], 3.2, 2.5, 3.4, x - w * 0.22, h, z - 3).box(m.concrete, 3.6, 0.18, 3.8, x - w * 0.22, h + 2.5, z - 3)
      for (let t = 0; t < 2 + (i % 2); t++) tankOn(kit, m, x + w * 0.1 + t * 1.8, z - 4.6, h + 0.1)
      if (i % 4 === 1) solar(kit, m, x + 1, z + 3, h + 0.1, 5, 2)
    }
  }
}

// A lake and the wide canal behind the campus
const CANAL = [[-1500, -1010], [-900, -930], [-420, -905], [-60, -960], [360, -930], [760, -800], [1300, -760]]
function water(m) {
  const group = new Group()
  const canal = new Mesh(ribbon(CANAL, 26, LAND + 0.5, (t) => 0.8 + 0.35 * Math.sin(t * 23) * Math.sin(t * 9)), m.farWater)
  const shape = new Shape()
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2
    const r = 78 * (1 + 0.3 * Math.sin(a * 2 + 1) + 0.16 * Math.sin(a * 5))
    if (i) shape.lineTo(Math.cos(a) * r * 1.5, Math.sin(a) * r)
    else shape.moveTo(Math.cos(a) * r * 1.5, Math.sin(a) * r)
  }
  const lake = new Mesh(new ShapeGeometry(shape).rotateX(-Math.PI / 2), m.farWater)
  lake.position.set(470, LAND + 0.5, -720)
  group.add(canal, lake)
  return group
}
const nearCanal = (x, z) => CANAL.some(([ax, az], i) => {
  if (!i) return false
  const [bx, bz] = CANAL[i - 1]
  const t = Math.min(1, Math.max(0, ((x - bx) * (ax - bx) + (z - bz) * (az - bz)) / ((ax - bx) ** 2 + (az - bz) ** 2)))
  return Math.hypot(bx + (ax - bx) * t - x, bz + (az - bz) * t - z) < 46
}) || Math.hypot((x - 470) / 1.5, z + 720) < 115

// Low, pale houses of the city, closer together the further one looks. Only the side the flight looks towards is there.
function city(m, count) {
  const at = []
  const tones = ['#e9e5db', '#d8d2c4', '#f3f1ec', '#cfc8bb', '#dfcfae', '#c9b9a6', '#e6d9c8', '#b9b4ac', '#c79f86', '#f7f6f3'].map((c) => new Color(c))
  const lights = []
  for (let i = 0; at.length < count && i < count * 14; i++) {
    const a = (hash(i, 1, 1) - 0.5) * 2.75
    const r = 700 + hash(i, 2, 2) ** 0.8 * 2500
    const [x, z] = [CENTRE[0] + Math.sin(a) * r, CENTRE[1] - Math.cos(a) * r]
    if (hash(i, 3, 3) > built(x, z) || nearCanal(x, z)) continue
    // Streets run in blocks, each block a little turned
    const turn = Math.floor(patches(x, z, 210, 51) * 6) * 0.26
    const tower = hash(i, 4, 4) < 0.025
    const [w, d] = [9 + hash(i, 5, 5) * 13, 9 + hash(i, 6, 6) * 12]
    const h = tower ? 24 + hash(i, 7, 7) * 24 : 6 + hash(i, 8, 8) ** 2 * 11
    at.push([place(x, LAND + h / 2, z, turn, [w, h, d]), tones[Math.floor(hash(i, 9, 9) * tones.length)].clone().multiplyScalar(0.8 + hash(i, 10, 10) * 0.35)])
    if (hash(i, 11, 11) < 0.62) lights.push([x, LAND + h * (0.4 + hash(i, 12, 12) * 0.7), z, hash(i, 13, 13)])
  }
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), m.cityWall, at.length)
  at.forEach(([matrix, color], i) => {
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, color)
  })
  mesh.frustumCulled = false
  return { mesh, lights }
}

// The lights of the city at night: points that never get smaller than a pixel and grow fainter with distance
function cityLights(list) {
  const [positions, colors] = [[], []]
  const kinds = [new Color(1, 0.62, 0.28), new Color(1, 0.8, 0.52), new Color(0.86, 0.93, 1)]
  for (const [x, y, z, kind] of list) {
    positions.push(x, y, z)
    const c = kinds[kind > 1 || kind < 0.55 ? 0 : kind < 0.85 ? 1 : 2]
    const strong = kind > 1 ? 2.6 : 0.6 + ((kind * 97) % 1) ** 3 * 3
    colors.push(c.r * strong, c.g * strong, c.b * strong)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('tone', new BufferAttribute(new Float32Array(colors), 3))
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    fog: false,
    vertexShader: /* glsl */ `
      attribute vec3 tone;
      varying vec3 vTone;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * at;
        float away = -at.z;
        gl_PointSize = clamp(2600.0 / away, 1.6, 4.0);
        vTone = tone * exp(-away / 2100.0) * 1.7;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vTone;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        gl_FragColor = vec4(vTone * max(1.0 - dot(p, p), 0.0), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const points = new Points(g, material)
  points.frustumCulled = false
  return points
}

export async function buildAerial({ m }) {
  const rest = breaks()
  const coarse = window.matchMedia('(pointer: coarse)').matches
  m.canopyLand.map ??= canopyTexture()
  const kit = new Kit()
  for (const part of [roads, roofs, beyond]) {
    part(kit, m)
    await rest()
  }
  const { mesh, lights } = city(m, coarse ? 3200 : 7600)
  // Street lamps in the middle of the public road
  for (let x = -350; x <= 350; x += 28) {
    if (Math.abs(x) < 24) continue
    const z = x < -140 ? 40 + ((-140 - x) / 280) * 12 : 40 - (Math.max(0, x - 140) / 280) * 6
    kit.box(m.pole, 0.16, 8.4, 0.16, x, 0, z).box(m.pole, 0.1, 0.1, 4.6, x, 8.3, z)
    for (const s of [-1, 1]) lights.push([x, 8.2, z + s * 2.2, 2])
  }
  await rest()
  const group = kit.finish()
  await rest()
  const glow = cityLights(lights)
  // Traffic on the public road, which keeps to the left
  const traffic = driveCars(m, ROADS.at(-1).points, [
    { side: -3.7, way: 1, speed: 12.5 }, { side: -9.4, way: 1, speed: 8.5 }, { side: 3.7, way: -1, speed: 11.8 }, { side: 9.4, way: -1, speed: 8 },
  ], { reach: 430, each: coarse ? 7 : 11 })
  traffic.userData.live(lifeTime.value)
  group.userData.live = traffic.userData.live
  group.add(land(m), water(m), mesh, glow, traffic)
  group.userData.update = () => {
    traffic.userData.lights()
    glow.visible = useWalk.getState().time !== 'day'
    // Without the sun its walls are dark, and its windows tell where it is.
    m.cityWall.color.setScalar(glow.visible ? 0.34 : 1)
    return false
  }
  return group
}
