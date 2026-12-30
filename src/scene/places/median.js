import { CircleGeometry, ExtrudeGeometry, MeshStandardMaterial, PlaneGeometry, Shape } from 'three'
import { Kit, place, random } from '../kit'
import { addPlants } from '../scatter'
import { signTexture } from '../materials'
import { arc, edge } from './kerbs'
import { addFlowers } from './pathside'
import { weather } from '../surface'

const HALF = 1.9

// The tall campus map at the head of the divider, facing the gate.
async function mapBoard(kit, m, z, rest) {
  const [w, h, rise] = [1.9, 4, 0.42]
  const outline = (grow) => {
    const shape = new Shape()
    const x = w / 2 + grow
    shape.moveTo(-x, -grow)
    shape.lineTo(x, -grow)
    shape.lineTo(x, h - rise)
    shape.quadraticCurveTo(x * 0.62, h + grow, 0, h + grow)
    shape.quadraticCurveTo(-x * 0.62, h + grow, -x, h - rise)
    return shape
  }
  const y = 1.25
  kit.add(m.orange, new ExtrudeGeometry(outline(0.05), { depth: 0.08, bevelEnabled: false }), place(0, y, z - 0.04))
  kit.add(m.black, new ExtrudeGeometry(outline(0), { depth: 0.02, bevelEnabled: false }), place(0, y, z + 0.04))
  for (const s of [-1, 1]) kit.box(m.silver, 0.15, h + 0.95, 0.15, s * (w / 2 + 0.13), 0, z)

  const map = signTexture(720, 1340, '#1f1713', (ctx, cw, ch) => {
    const [road, block, green] = ['#8d9aa3', '#ef8128', '#1f8a3c']
    ctx.strokeStyle = road
    ctx.lineWidth = 16
    ctx.strokeRect(24, 24, cw - 48, ch - 110)
    ctx.beginPath()
    for (const y of [250, 470, 690, 900]) { ctx.moveTo(24, y); ctx.lineTo(600, y) }
    ctx.moveTo(210, 250); ctx.lineTo(210, 1230)
    ctx.moveTo(430, 690); ctx.lineTo(430, 1230)
    ctx.moveTo(600, 24); ctx.lineTo(600, 1230)
    ctx.stroke()
    const box = (x, y, bw, bh, color, lines = [], size = 34) => {
      ctx.fillStyle = color
      ctx.fillRect(x, y, bw, bh)
      ctx.fillStyle = color === green ? '#f3f7ee' : '#2a130a'
      ctx.font = `800 ${size}px "Anek Latin Variable", sans-serif`
      lines.forEach((line, i) => ctx.fillText(line, x + bw / 2, y + bh / 2 + (i - (lines.length - 1) / 2) * size * 1.02))
    }
    box(48, 48, 130, 84, block, ['STAFF', 'QTRS'])
    box(300, 48, 200, 84, block, ['MAIN ROAD'])
    box(48, 150, 540, 78, green, ['PLAY GROUND'], 44)
    box(48, 275, 145, 170, block, ['BOYS', 'HOSTEL'])
    box(240, 275, 160, 170, green)
    box(425, 275, 150, 170, block, ['GIRLS', 'HOSTEL'])
    box(48, 500, 140, 165, green)
    box(425, 500, 150, 165, green)
    ctx.fillStyle = block
    ctx.beginPath()
    ctx.arc(318, 580, 78, 0, 7)
    ctx.fill()
    ctx.fillStyle = '#2a130a'
    ctx.font = '800 32px "Anek Latin Variable", sans-serif'
    ctx.fillText('CANTEEN', 318, 584)
    box(235, 720, 170, 150, block, ['BLOCK', 'C'], 40)
    box(455, 720, 125, 150, block, ['BLOCK', 'D'], 36)
    box(48, 720, 140, 150, block, ['BLOCK', 'B'], 40)
    box(235, 930, 170, 150, block, ['LIBRARY'], 40)
    box(48, 930, 140, 280, block, ['BLOCK', 'A'], 40)
    box(235, 1100, 170, 110, block, ['LOTUS'], 40)
    box(455, 930, 125, 280, green, ['LAWN'])
    ctx.save()
    ctx.translate(652, 640)
    ctx.rotate(-Math.PI / 2)
    ctx.fillStyle = block
    ctx.font = '700 40px "Anek Latin Variable", sans-serif'
    ctx.fillText('GOLF COURSE ROAD, SECTOR 16C', 0, 0)
    ctx.restore()
    ctx.fillStyle = '#fff'
    ctx.font = '700 42px "Anek Latin Variable", sans-serif'
    ctx.fillText('YOU ARE HERE  ▲', cw / 2, ch - 40)
  })
  await rest()
  kit.add(weather(new MeshStandardMaterial({ map, roughness: 0.45 }), 'paint'), new PlaneGeometry(1.74, 3.05), place(0, y + 1.6, z + 0.066))
  const title = signTexture(720, 190, '#191a1b', (ctx, cw) => {
    ctx.fillStyle = '#fff'
    ctx.font = '700 62px "Anek Latin Variable", sans-serif'
    ctx.fillText('Guru Gobind Singh', cw / 2, 58)
    ctx.fillText('Indraprastha University', cw / 2, 132)
  })
  kit.add(weather(new MeshStandardMaterial({ map: title, roughness: 0.45 }), 'paint'), new PlaneGeometry(1.5, 0.4), place(0, y + 3.36, z + 0.066))
  kit.add(m.emblem, new CircleGeometry(0.16, 32), place(0, y + 3.74, z + 0.067))
}

// Planted divider that splits the road in two, from z = from (towards the gate) to z = to.
export async function addMedian(kit, m, plants, from, to, rest) {
  const [near, far] = [from - HALF, to + HALF]
  const side = arc(0, near, HALF, Math.PI, 0, 9)
  const end = arc(0, far, HALF, 0, -Math.PI, 9)
  edge(kit, m, side, -0.42)
  edge(kit, m, end, -0.42)
  edge(kit, m, [[HALF, near], [HALF, far]], -0.42)
  await rest()
  edge(kit, m, [[-HALF, far], [-HALF, near]], -0.42)
  kit.box(m.soil, HALF * 2 - 0.1, 0.14, near - far, 0, 0, (near + far) / 2)
  for (const z of [near, far]) kit.add(m.soil, new CircleGeometry(HALF - 0.05, 32), place(0, 0.14, z, 0, 1, -Math.PI / 2))

  // Clipped hedge all the way round
  const r = HALF - 0.52
  const matrices = []
  const run = Math.round((near - far) / 1.5)
  for (let i = 0; i < run; i++) {
    await rest()
    const z = near - ((i + 0.5) * (near - far)) / run
    for (const s of [-1, 1]) matrices.push(place(s * r, 0.05, z, i % 2 ? Math.PI : 0, [1, 1, (near - far) / run / 1.5]))
  }
  await rest()
  for (const [cz, sign] of [[near, 1], [far, -1]]) {
    await rest()
    for (let i = 0; i < 5; i++) {
      const a = ((i + 0.5) / 5) * Math.PI
      matrices.push(place(Math.cos(a) * r, 0.05, cz + sign * Math.sin(a) * r, Math.atan2(-Math.sin(a), sign * Math.cos(a)), [1, 1, 0.68]))
    }
  }
  addPlants(kit, m.leafDense, plants.medianHedge, matrices)

  // Rows of marigolds inside
  const rnd = random(61)
  const clumps = []
  for (let z = near + 0.5; z > far - 0.5; z -= 0.62) {
    await rest()
    for (const x of [-0.62, 0, 0.62]) {
      const color = x === 0 ? '#f6c81c' : Math.floor(clumps.length / 9) % 3 === 1 ? '#f3a01a' : '#f07a12'
      clumps.push([x + (rnd() - 0.5) * 0.2, z + (rnd() - 0.5) * 0.25, 0.8 + rnd() * 0.4, color])
    }
  }
  addFlowers(kit, m, plants, clumps, { y: 0.1 })

  const sign = new Kit()
  await await rest()
  mapBoard(sign, m, near - 0.35, rest)
  kit.absorb(sign)
}
