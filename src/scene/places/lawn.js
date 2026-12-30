import {
  BoxGeometry, BufferAttribute, CatmullRomCurve3, CircleGeometry, Color, DoubleSide, ExtrudeGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TubeGeometry, Vector3,
} from 'three'
import { Kit, place, random } from '../kit'
import { AIR } from '../../data/route'
import { signTexture } from '../materials'
import { weather } from '../surface'
import { addBelt, addHedge, addPalms, addTrees, ashokaGeometry, leafCover } from '../plants'
import { addPlants } from '../scatter'
import { brickTower } from './block'
import { addGrove } from './grove'
import { apartments } from './quarters'

const FLAG = [27.5, -92.5]
const FLAG_HEIGHT = 25
// The hedge letters stand at the far end and face back towards the flag.
const BED = [74, -86]

function flagTexture() {
  return signTexture(768, 512, '#f7f5ee', (ctx, w, h) => {
    ctx.fillStyle = '#f58a1f'
    ctx.fillRect(0, 0, w, h / 3)
    ctx.fillStyle = '#12803a'
    ctx.fillRect(0, (h * 2) / 3, w, h / 3)
    ctx.strokeStyle = '#1b2f7d'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, 68, 0, Math.PI * 2)
    ctx.stroke()
    ctx.lineWidth = 2.5
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(w / 2, h / 2)
      ctx.lineTo(w / 2 + Math.cos(a) * 66, h / 2 + Math.sin(a) * 66)
      ctx.stroke()
    }
  })
}

// The flag in a light wind. Folds run from the pole to the free edge and grow on the way, faster and slower as the wind
// comes and goes; the free edge hangs a little. Returns what sets the cloth as it is at a moment, in seconds.
function waveFlag(geometry) {
  const { position, normal } = geometry.attributes
  const rest = position.array.slice()
  // Each fold: ripples per metre along and down the cloth, speed, share of the height
  const folds = [[1.55, 0.3, 4.1, 0.62], [2.7, -0.55, 6.3, 0.26], [4.6, 0.9, 9.7, 0.09]]
  const wave = (time) => {
    const wind = 0.82 + 0.18 * Math.sin(time * 0.53) + 0.1 * Math.sin(time * 1.37 + 2)
    for (let i = 0; i < position.count; i++) {
      const [x, y] = [rest[i * 3], rest[i * 3 + 1]]
      const along = x + 3.3 // metres from the pole
      const height = 0.13 * wind * along ** 0.85
      const rise = along > 0.01 ? (0.85 * height) / along : 0
      let [z, dx, dy] = [0, 0, 0]
      for (const [a, b, speed, share] of folds) {
        const phase = along * a + y * b - time * speed
        z += Math.sin(phase) * share * height
        dx += Math.cos(phase) * a * share * height + Math.sin(phase) * share * rise
        dy += Math.cos(phase) * b * share * height
      }
      // Cloth that is thrown into folds reaches less far.
      position.setXYZ(i, x - along * 0.035 * wind, y - 0.012 * along * along * (1.25 - wind * 0.6), z)
      const size = Math.hypot(dx, dy, 1)
      normal.setXYZ(i, -dx / size, -dy / size, 1 / size)
    }
    position.needsUpdate = normal.needsUpdate = true
  }
  wave(0)
  return wave
}

function flagpole(kit, m, plants) {
  const [x, z] = FLAG
  // Polished red steps
  kit.cylinder(m.granite, 4, 0.2, x, 0, z, { sides: 8 })
  kit.cylinder(m.granite, 3.5, 0.2, x, 0.2, z, { sides: 8 })
  kit.cylinder(m.granite, 3, 0.22, x, 0.4, z, { sides: 8 })
  const top = 0.62
  kit.cylinder(m.paint, 0.58, 0.25, x, top, z, { sides: 24 })
  kit.cylinder(m.paint, 0.44, FLAG_HEIGHT, x, top, z, { top: 0.16, sides: 24 })
  kit.box(m.paint, 0.3, 1.5, 0.3, x + 0.42, top + 0.5, z)
  kit.add(m.gold, new SphereGeometry(0.24, 14, 10), place(x, top + FLAG_HEIGHT + 0.15, z))

  const flag = new Mesh(new PlaneGeometry(6.6, 4.4, 44, 12), weather(new MeshStandardMaterial({ map: flagTexture(), roughness: 0.8, side: DoubleSide }), 'cloth'))
  flag.position.set(x + 3.5, top + FLAG_HEIGHT - 2.4, z)
  flag.castShadow = flag.receiveShadow = true
  kit.group.add(flag)
  kit.group.userData.flag = { centre: flag.position, radius: 4.5, sight: 100, wave: waveFlag(flag.geometry) }

  const ring = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2
    return [x + Math.sin(a) * r, z + Math.cos(a) * r, a]
  })
  // Steel posts joined by sagging chains
  const posts = ring(8, 2.7, Math.PI / 8)
  posts.forEach(([px, pz], i) => {
    kit.cylinder(m.silver, 0.13, 0.05, px, top, pz, { sides: 16 })
    kit.cylinder(m.silver, 0.065, 1, px, top, pz, { sides: 12 })
    kit.add(m.silver, new SphereGeometry(0.105, 14, 10), place(px, top + 1.08, pz))
    const [nx, nz] = posts[(i + 1) % posts.length]
    const chain = new CatmullRomCurve3([[0, 0.9], [0.25, 0.68], [0.5, 0.6], [0.75, 0.68], [1, 0.9]].map(([t, y]) => new Vector3(px + (nx - px) * t, top + y, pz + (nz - pz) * t)))
    kit.add(m.silver, new TubeGeometry(chain, 14, 0.018, 5))
  })
  // Marigolds in clay pots
  const pots = ring(15, 2.05)
  for (const [px, pz] of pots) kit.cylinder(m.terracotta, 0.17, 0.34, px, top, pz, { top: 0.25, sides: 14 })
  addPlants(kit, m.leafDense, plants.clipped, pots.map(([px, pz, a], i) => place(px, top + 0.3, pz, a * 3, [0.32, 0.42 + (i % 3) * 0.05, 0.32])))
  const blooms = pots.flatMap(([px, pz], p) => Array.from({ length: 7 }, (_, i) => {
    const a = i * 2.4 + p
    return place(px + Math.sin(a) * 0.2, top + 0.72 + ((i * 3) % 4) * 0.06, pz + Math.cos(a) * 0.2, 0, 1, -0.6)
  }))
  const yellow = ['#f5b800', '#ffcf1f', '#ee9a00'].map((c) => new Color(c))
  kit.instances(new SphereGeometry(0.055, 7, 5), m.flower, blooms, { cast: false, colors: (i) => yellow[i % 3] })
  // Black nursery pots around the foot, open where the walk goes by
  const crotons = ring(30, 4.4).filter(([, , a]) => Math.cos(a) < 0.55)
  for (const [px, pz] of crotons) kit.cylinder(m.black, 0.16, 0.3, px, 0, pz, { top: 0.22, sides: 12 })
  addPlants(kit, m.leaf, plants.croton, crotons.map(([px, pz, a]) => place(px, 0.24, pz, a * 7, 0.72)))
}

// GGSIPU clipped from hedge on a sloping bed of purple leaves.
async function hedgeLetters(kit, m, font, rest) {
  const [width, slope, tall, deep] = [17, 4, 2.7, 0.5]
  const shapes = []
  const letter = (char) => {
    if (char === 'I') {
      const bar = (w, h, y) => new BoxGeometry(w, h, deep, Math.round(w * 4), Math.round(h * 4), 2).toNonIndexed().translate(0, y, deep / 2)
      return [bar(0.72, tall - 1.1, 0), bar(2, 0.58, tall / 2 - 0.29), bar(2, 0.58, 0.29 - tall / 2)]
    }
    const g = new ExtrudeGeometry(font.generateShapes(char, 2), { depth: deep, bevelEnabled: false, curveSegments: 8 })
    g.computeBoundingBox()
    const { min, max } = g.boundingBox
    g.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, 0)
    return [g.scale(2.15 / (max.x - min.x), tall / (max.y - min.y), 1)]
  }
  ;[...'GGSIPU'].forEach((char, i) => {
    for (const g of letter(char)) shapes.push(g.translate((i - 2.5) * 2.62, 0, 0.12))
  })

  await rest()
  const lean = place(BED[0], 0, BED[1], -Math.PI / 2).multiply(place(0, 1.42, -1.6, 0, 1, -0.86))
  const plain = { colors: () => new Color(1, 1, 1) }
  kit.instances(await leafCover(shapes, { count: 15000, size: 0.12, dark: '#5f9a14', light: '#c6ee3c', seed: 41, gain: 2.1 }, rest), m.leafDense, [lean], plain)
  await rest()
  const soil = new PlaneGeometry(width, slope).toNonIndexed()
  kit.instances(await leafCover([soil], { count: 9000, size: 0.17, dark: '#33102a', light: '#8c3a78', seed: 42, gain: 1.7 }, rest), m.leafDense, [lean], plain)

  await rest()
  const border = new Kit()
  border.box(m.white, width + 0.9, 0.42, 0.4, 0, slope / 2, 0)
  for (const s of [-1, 1]) border.box(m.white, 0.42, slope + 0.4, 0.4, s * (width / 2 + 0.22), -slope / 2 - 0.2, 0)
  kit.absorb(border, lean)
  // Earth behind the slope
  kit.box(m.turfDark, 1.2, 2.6, width + 1, BED[0] + 3.4, 0, BED[1])
}

// Mown grass in patches: deeper green where it grows thick, a little dry in places, faint mowing lines.
function turf(m, x0, x1, z0, z1) {
  const g = new PlaneGeometry(x1 - x0, z0 - z1, Math.round(x1 - x0), Math.round(z0 - z1)).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, -0.035, (z0 + z1) / 2)
  const { position, uv } = g.attributes
  const rnd = random(83)
  const waves = Array.from({ length: 9 }, (_, i) => [(rnd() - 0.5) * (0.25 + i * 0.13), (rnd() - 0.5) * (0.25 + i * 0.13), rnd() * 6])
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)]
    uv.setXY(i, x, z)
    const n = waves.reduce((sum, [a, b, c]) => sum + Math.sin(x * a + z * b + c), 0) / 4
    const line = Math.sin(z * 1.05) * 0.035
    const dry = Math.max(0, n - 0.35)
    colors.set([0.92 + n * 0.3 + dry * 0.8, 0.94 + n * 0.2 + line, 0.9 + dry], i * 3)
  }
  g.setAttribute('color', new BufferAttribute(colors, 3))
  const mesh = new Mesh(g, m.lawn)
  mesh.receiveShadow = true
  return mesh
}

export async function buildLawn({ m, plants, font, rest }) {
  const kit = new Kit()
  const [x0, x1, z0, z1] = [15, 92, -50, -125]
  // A second piece carries the same green up to the edge of the main path
  kit.group.add(turf(m, x0, x1, z0, z1))
  await rest()
  kit.group.add(turf(m, 4.2, x0, -92, -176))
  await rest()
  await addGrove(kit, m, plants, rest)
  await rest()
  flagpole(kit, m, plants)
  await rest()
  await hedgeLetters(kit, m, font, rest)

  await rest()
  // Clipped hedges and ashoka trees behind the letters, a red wall beyond
  addHedge(kit, m, plants.tallHedge, 79, -60, 79, -114)
  addHedge(kit, m, plants.lowHedge, 73.5, -61, 73.5, -75.5)
  addHedge(kit, m, plants.lowHedge, 73.5, -96.5, 73.5, -113)
  kit.box(m.maroon, 0.35, 1.7, 62, 86, 0, -86).box(m.concrete, 0.55, 0.14, 62, 86, 1.7, -86)
  await rest()
  const ashoka = ashokaGeometry()
  const row = [-65, -70, -75.5, -80, -84.5, -89.5, -94, -99, -104.5, -110].map((z, i) => place(81.5 + (i % 2) * 0.9, 0, z, i * 2, 0.92 + ((i * 3) % 4) * 0.09))
  kit.instances(ashoka.trunk, m.bark, row)
  addPlants(kit, m.leafDense, { shapes: [ashoka.crown], height: 0.04, tone: 0.7 }, row)

  await rest()
  const rnd = random(61)
  const edge = (n, x, z, dx, dz) => Array.from({ length: n }, (_, i) => ({ x: x + dx * i + rnd() * 1.6, z: z + dz * i + rnd() * 1.6, height: 10 + rnd() * 4.5 }))
  const flame = { x: 83, z: -105.5, height: 10 }
  addTrees(kit, plants, [
    // Tall trees rise out of the belt on the right
    ...edge(6, 44, -50, 8, 0),
    // Smaller trees in front of the red block
    { x: 27.5, z: -118, height: 9 }, { x: 31.5, z: -116, height: 9.6 }, { x: 40, z: -120.5, height: 6.4 }, { x: 46, z: -120, height: 5.6 },
    { x: 53, z: -120.5, height: 6 }, { x: 60, z: -119, height: 8 }, { x: 65.5, z: -121, height: 9.5 }, { x: 72, z: -118.5, height: 10 }, { x: 78, z: -121, height: 11 }, flame,
  ])
  await rest()
  // A thick belt of trees closes the lawn on every side, lower towards the red block
  addBelt(kit, m, plants, [27, -54.5], [90, -54.5], { low: 5, high: 8, rows: 3, seed: 5 })
  await rest()
  addBelt(kit, m, plants, [88, -57], [88, -124], { away: [1, 0], low: 4.6, high: 6.8, seed: 6 })
  await rest()
  addBelt(kit, m, plants, [64, -122], [90, -122], { away: [0, -1], low: 5, high: 7.6, seed: 7 })
  await rest()
  addBelt(kit, m, plants, [17, -124], [62, -124], { away: [0, -1], low: 1.5, high: 2.3, rows: 1, seed: 8 })
  await rest()
  addHedge(kit, m, plants.tallHedge, 30, -56, 79, -56)
  addHedge(kit, m, plants.lowHedge, 26, -57.4, 78, -57.4)
  addHedge(kit, m, plants.lowHedge, 20, -122, 80, -122)
  addPlants(kit, m.leafDense, plants.bush, Array.from({ length: 88 }, (_, i) => {
    const size = 0.75 + ((i * 7) % 5) * 0.13
    if (i < 32) return place(26 + i * 1.7, 0, -58.8 - (i % 3) * 0.55, i, size)
    if (i < 64) return place(26 + (i - 32) * 1.7, 0, -119.4 - (i % 3) * 0.6, i, size)
    // Beside the letters
    const k = i - 64
    return place(75.6 + (k % 2) * 1.1, 0, k < 12 ? -60 - k * 1.35 : -97 - (k - 12) * 1.5, i, size)
  }))
  await rest()
  // White tusks on the block side: each pair stands on stone feet and closes to an arch
  for (const mid of [32, 52]) {
    await rest()
    for (const s of [-1, 1]) {
      const curve = new CatmullRomCurve3([[1.15, 0.2], [1.62, 1.1], [1.5, 2.1], [0.85, 2.95], [0.2, 3.3]].map(([a, y]) => new Vector3(mid + a * s, y, -114.6)))
      const tusk = new TubeGeometry(curve, 26, 0.19, 12)
      const { position, uv } = tusk.attributes
      // It tapers to a point.
      for (let i = 0; i < position.count; i++) {
        const c = curve.getPointAt(uv.getX(i))
        const k = 1 - uv.getX(i) ** 1.6 * 0.86
        position.setXYZ(i, c.x + (position.getX(i) - c.x) * k, c.y + (position.getY(i) - c.y) * k, c.z + (position.getZ(i) - c.z) * k)
      }
      tusk.computeVertexNormals()
      kit.add(m.paint, tusk)
      kit.cylinder(m.granite, 0.42, 0.26, mid + 1.15 * s, 0, -114.6, { top: 0.34, sides: 20 })
    }
  }

  await rest()
  // Orange blossom over one tree
  const red = ['#e8431c', '#f0641e', '#d92f1a'].map((c) => new Color(c))
  const petals = Array.from({ length: 260 }, () => {
    const a = rnd() * Math.PI * 2
    const up = rnd()
    const r = 3.1 * Math.sqrt(1 - up * up * 0.8)
    return place(flame.x + Math.cos(a) * r, 5.6 + up * 3.6, flame.z + Math.sin(a) * r, rnd() * 6, 1, rnd() * 3)
  })
  kit.instances(new CircleGeometry(0.17, 6), m.flower, petals, { cast: false, colors: (i) => red[i % 3] })

  await rest()
  // Planting where the lawn meets the lotus plaza
  addPalms(kit, m, plants, [[21.5, -76.5], [34, -104.5]])
  addPlants(kit, m.leaf, plants.spiky, [[20.4, -77.5], [21.8, -78.2], [22.8, -77], [20.6, -75.4], [37, -102.4], [39, -102.6], [38.4, -100.4]].map(([x, z]) => place(x, 0, z, x * 3, 1.9)))
  addPlants(kit, m.leaf, plants.fanPalm, [place(24.5, 0, -73, 1, 1.5)])
  addPlants(kit, m.leafDense, plants.bush, [[19.4, -79.4, 0.9], [18.6, -76, 1.1], [23.5, -75, 1.1], [21, -94.6, 0.8], [20.4, -96.4, 0.7], [26, -112, 1.2], [36, -104, 1], [40.5, -104, 1.1]].map(([x, z, s]) => place(x, 0, z, x, s)))

  await rest()
  // More of the campus behind the red block
  brickTower(kit, m, { x: 84, z: -178, length: 24, depth: 16, floors: 5 })
  for (const [x, z, w, floors] of [[112, -190, 16, 4], [134, -178, 14, 3]]) {
    await rest()
    kit.box(m.cream, w, floors * 3.7, 14, x, 0, z).box(m.white, w + 0.5, 0.9, 14.5, x, floors * 3.7, z)
    for (let f = 0; f < floors; f++) {
      kit.box(m.white, w + 0.3, 0.22, 14.3, x, f * 3.7 + 3.3, z)
      for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) {
        kit.box(m.glass, 1.7, 1.5, 0.1, x + (i * w) / 5.4, f * 3.7 + 1.1, z + s * 7.03).box(m.glass, 0.1, 1.5, 1.7, x + s * (w / 2 + 0.03), f * 3.7 + 1.1, z + i * 2.7)
      }
    }
  }
  await rest()
  addTrees(kit, plants, Array.from({ length: 7 }, (_, i) => ({ x: 82 + i * 7, z: -134 - rnd() * 6, height: 12 + rnd() * 3 })))

  await rest()
  // The town over the tree line, kept clear of the haze so that it still reads as buildings
  const outskirts = new Kit()
  const town = { ...m }
  for (const name of ['quarters', 'balcony', 'white', 'glass', 'cream', 'warmBrick', 'curtain', 'brown', 'concrete', 'maroon', 'dark']) {
    await rest()
    const own = m[name].clone()
    own.userData.clearAir = true
    town[name] = weather(own, m[name].userData.surface)
    town[name].color.multiplyScalar(name === 'glass' ? 1.8 : name === 'warmBrick' ? 1.5 : 2.1)
  }
  await rest()
  apartments(outskirts, town, 178, -152, -Math.PI / 2)
  await rest()
  apartments(outskirts, town, 172, -112, -Math.PI / 2)
  await rest()
  // Long pale block with a red tower and a strip of blue glass at each end
  const far = -66
  outskirts.box(town.cream, 14, 19, 40, 180, 0, far)
  for (let f = 0; f < 5; f++) for (let i = 0; i < 9; i++) outskirts.box(town.glass, 0.12, 1.6, 2.4, 172.95, 2 + f * 3.5, far - 16 + i * 4)
  for (const s of [-1, 1]) outskirts.box(town.warmBrick, 14.6, 23.5, 7, 180, 0, far + s * 20).box(town.curtain, 0.2, 20, 2.2, 172.6, 2, far + s * 22)
  outskirts.strut(m.silver, [180, 19, far - 14], [180, 42, far - 14], 0.1, 5)
  // Phone mast on the left
  const mast = (y) => 1.5 - y * 0.036
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) kit.strut(m.grey, [168 + a * mast(0), 0, -186 + b * mast(0)], [168 + a * mast(32), 32, -186 + b * mast(32)], 0.09, 4)
  for (let y = 0; y < 32; y += 3) for (const s of [-1, 1]) kit.strut(m.grey, [167, y, -186 - s * mast(y)], [167, y + 3, -186 + s * mast(y + 3)], 0.06, 4)
  for (const y of [24, 28, 31]) kit.box(m.white, 1.4, 1.8, 2.6, 168, y, -186)
  const group = await kit.finishSlowly(rest)
  // Only its sides towards the lawn are there, so it is left out once the walk has taken off.
  const behind = await outskirts.finishSlowly(rest)
  group.add(behind)
  group.userData.update = (s) => {
    behind.visible = s <= AIR
    return false
  }
  return group
}
