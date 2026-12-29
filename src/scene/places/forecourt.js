import { CircleGeometry, MeshStandardMaterial, PlaneGeometry } from 'three'
import { Kit, place } from '../kit'
import { signTexture } from '../materials'
import { addHedge, addPalms, addTrees } from '../plants'
import { addPlants } from '../scatter'
import { lampPost } from './avenue'
import { addBarricade } from './barricade'
import { arc, edge } from './kerbs'
import { weather } from '../surface'

// The open crossing just inside the gate: one road goes left, one right, one straight on to the lotus.
const NEAR = -8.3
const FAR = -19
const REACH = 105

function boards(kit, m) {
  // Dark direction board with its orange arrow strip, and the red notice beside it
  const guide = signTexture(512, 1024, '#2a1f20', (ctx, w, h) => {
    ctx.fillStyle = '#d4572f'
    ctx.fillRect(w - 110, 190, 110, h - 190)
    ctx.fillStyle = '#f6efe2'
    ctx.font = '800 60px "Anek Latin Variable", sans-serif'
    ctx.fillText('CAMPUS GUIDE', w / 2, 96)
    ctx.textAlign = 'left'
    ctx.font = '700 46px "Anek Latin Variable", sans-serif'
    const rows = [['LOTUS', '↑'], ['LIBRARY', '↑'], ['SEMINAR HALL', '↑'], ['WISDOM TREE', '↑'], ['HOSTELS', '↑'], ['SPORTS GROUND', '↑'], ['PARKING', '→']]
    rows.forEach(([text, arrow], i) => {
      ctx.fillText(text, 34, 262 + i * 108)
      ctx.fillText(arrow, w - 74, 262 + i * 108)
    })
  })
  const g = new Kit()
  for (const s of [-1, 1]) g.box(m.dark, 0.12, 3.1, 0.12, s * 0.72, 0, 0)
  g.box(m.dark, 1.44, 2.6, 0.1, 0, 0.5, 0)
  g.add(weather(new MeshStandardMaterial({ map: guide, roughness: 0.5 }), 'paint'), new PlaneGeometry(1.3, 2.5), place(0, 1.8, 0.06))
  kit.absorb(g, place(-12.2, 0, -20.8, 0.32))

  const smoke = signTexture(512, 512, '#b3161d', (ctx, w) => {
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 14
    ctx.strokeRect(20, 20, w - 40, w - 40)
    ctx.fillStyle = '#fff'
    ctx.font = '800 92px "Anek Latin Variable", sans-serif'
    ctx.fillText('NO', w / 2, 170)
    ctx.fillText('SMOKING', w / 2, 280)
    ctx.font = '700 50px "Anek Latin Variable", sans-serif'
    ctx.fillText('ON CAMPUS', w / 2, 380)
  })
  const r = new Kit()
  r.box(m.silver, 0.07, 2.5, 0.07, 0, 0, 0).box(m.redPaint, 1.04, 1.04, 0.05, 0, 1.5, 0.05)
  r.add(weather(new MeshStandardMaterial({ map: smoke, roughness: 0.5 }), 'paint'), new PlaneGeometry(1, 1), place(0, 2.02, 0.09))
  kit.absorb(r, place(-10.4, 0, -21.6, 0.25))

  // Campus map on the right
  const map = signTexture(1024, 640, '#eef3f4', (ctx, w) => {
    ctx.fillStyle = '#2467b3'
    ctx.fillRect(0, 0, w, 104)
    ctx.fillStyle = '#fff'
    ctx.font = '800 60px "Anek Latin Variable", sans-serif'
    ctx.fillText('CAMPUS MAP', w / 2, 56)
    ctx.strokeStyle = '#9aa7ad'
    ctx.lineWidth = 16
    ctx.beginPath()
    ctx.moveTo(60, 380)
    ctx.lineTo(964, 380)
    ctx.moveTo(870, 170)
    ctx.lineTo(870, 590)
    ctx.moveTo(130, 170)
    ctx.lineTo(130, 590)
    ctx.stroke()
    for (const [x, y, bw, bh, c] of [[640, 180, 170, 140, '#a4333a'], [420, 440, 180, 130, '#a4333a'], [420, 190, 150, 120, '#a4333a'], [200, 190, 130, 120, '#d9b04c'], [200, 440, 130, 120, '#d9b04c'], [650, 440, 170, 130, '#7fb14a']]) {
      ctx.fillStyle = c
      ctx.fillRect(x, y, bw, bh)
    }
  })
  const c = new Kit()
  for (const s of [-1, 1]) c.box(m.blue, 0.12, 2.9, 0.12, s * 1.55, 0, 0)
  c.add(weather(new MeshStandardMaterial({ map, roughness: 0.4 }), 'paint'), new PlaneGeometry(3, 1.88), place(0, 1.85, 0.07))
  c.box(m.silver, 3.1, 1.98, 0.08, 0, 0.86, 0)
  kit.absorb(c, place(17, 0, -21, -0.35))
}

export async function buildForecourt({ m, plants, rest }) {
  const kit = new Kit()
  kit.box(m.road, REACH * 2, 0.1, 13.4, 0, -0.075, -12.5)
  kit.box(m.road, 22, 0.1, 4.4, 0, -0.079, -21.1)

  for (const s of [-1, 1]) {
    await rest()
    // Rounded corners: by the gate, then into the road to the lotus
    const flip = (points) => points.map(([x, z]) => [s * x, z])
    kit.box(m.pinkPaving, REACH - 11.1, 0.1, 3.4, s * (11.1 + REACH) / 2, -0.05, NEAR + 1.7)
    kit.add(m.pinkPaving, new CircleGeometry(3.5, 40), place(s * 11.1, 0.05, NEAR + 3.5, 0, 1, -Math.PI / 2))
    edge(kit, m, flip([[7.6, 2.9], [7.6, NEAR + 3.5], ...arc(11.1, NEAR + 3.5, 3.5, Math.PI, Math.PI * 1.5).slice(1), [REACH, NEAR]]), -s * 0.5)
    kit.add(m.turf, new CircleGeometry(4, 40), place(s * 11, 0.03, FAR - 4, 0, 1, -Math.PI / 2))
    edge(kit, m, flip([[7, FAR - 4.6], [7, FAR - 4], ...arc(11, FAR - 4, 4, Math.PI, Math.PI / 2).slice(1), [REACH, FAR]]), s * 0.5)

    await rest()
    // Rumble strips at the mouth of each side road
    for (const x of [13.4, 14.3]) {
      kit.box(m.pinkPaving, 0.55, 0.02, 9.6, s * x, 0.025, (NEAR + FAR) / 2)
      for (let i = 0; i < 9; i++) kit.box(m.kerbDark, 0.4, 0.02, 0.16, s * x, 0.035, FAR + 1.2 + i * 1.04)
    }
    for (let x = 20; x < REACH; x += 6) kit.box(m.line, 2.6, 0.02, 0.14, s * x, 0.025, (NEAR + FAR) / 2)

    addHedge(kit, m, plants.lowHedge, s * 11.6, NEAR + 1.1, s * 46, NEAR + 1.1)
    addHedge(kit, m, plants.lowHedge, s * 12.5, FAR - 0.9, s * 60, FAR - 0.9)
    addHedge(kit, m, plants.lowHedge, s * 7.9, FAR - 5, s * 10.6, FAR - 1.4)
    lampPost(kit, m, s * 24, FAR - 0.5, -s)
    lampPost(kit, m, s * 42, FAR - 0.5, -s)
  }

  await rest()
  boards(kit, m)
  await rest()
  addBarricade(kit, m, 9.6, -10.6, -0.35)
  await rest()
  addBarricade(kit, m, 11.6, -17.2, 0.1, 'NO PARKING')
  addBarricade(kit, m, -17.6, -12, 0.5, 'EXIT ONLY')
  await rest()
  // Notice boards by the gate, seen from behind the pots
  for (const x of [11.4, 13.4]) kit.box(m.silver, 0.07, 3.1, 0.07, x, 0, NEAR + 2).box(m.brown, 1.1, 1.4, 0.05, x, 1.7, NEAR + 2.06).box(m.marble, 0.98, 1.28, 0.02, x, 1.76, NEAR + 2.1)
  // Green shade net along the left
  for (let i = 0; i < 9; i++) kit.box(m.green, 0.07, 2.1, 0.07, -13 - i * 3, 0, -22.4)
  kit.box(m.net, 24, 1.95, 0.04, -25, 0.05, -22.4)

  const pots = [[8.7, -5.4], [9.6, -7], [-8.7, -5.4], [-9.6, -7]]
  for (const [x, z] of pots) kit.cylinder(m.terracotta, 0.36, 0.62, x, 0.05, z, { top: 0.5, sides: 18 })
  await rest()
  addPlants(kit, m.leaf, plants.spiky, pots.map(([x, z]) => place(x, 0.6, z, x * 5, 1.5)))

  await rest()
  const bushes = [[13, -21.2, 1.3], [20.5, -21.4, 1.2], [24, -21.6, 1.35], [11, -23.4, 1.1], [-14.4, -21, 1.1], [-16, -21.1, 1.2], [-20, -21, 1.1], [-9.6, -24, 1], [15.4, -5.9, 1.1], [18, -5.9, 1.2], [-15.4, -5.9, 1.1], [30, -21.5, 1.3], [-27, -21, 1.2]]
  addPlants(kit, m.leafDense, plants.bush, bushes.map(([x, z, s]) => place(x, 0, z, x, [s, s * 0.9, s])))
  await rest()
  addPalms(kit, m, plants, [[16.4, -4.9], [10.6, -26.4], [-16.4, -4.9], [13, -29.5]])
  addPlants(kit, m.leaf, plants.fanPalm, [place(-12.4, 0, -5.4, 1, 1.75), place(12.6, 0, -5.6, 4, 1.4), place(-11.6, 0, -24.4, 2, 1.7)])
  await rest()
  addTrees(kit, plants, [
    { x: -17, z: -30.4, height: 14 }, { x: 13.4, z: -25.5, height: 12.5 }, { x: -17.6, z: -24.6, height: 13 }, { x: 19, z: -26.5, height: 13.5 }, { x: 26, z: -24.4, height: 12 },
    { x: -26, z: -4.6, height: 12 }, { x: 24.5, z: -4.6, height: 12 }, { x: -36, z: -24.5, height: 13 }, { x: 35, z: -25, height: 13 }, { x: -36, z: -4.6, height: 12 },
    { x: 35, z: -4.6, height: 12 }, { x: 47, z: -24.6, height: 13 }, { x: -47, z: -24.6, height: 13 }, { x: 47, z: -4.6, height: 13 }, { x: -48, z: -4.6, height: 12 },
    { x: 60, z: -25, height: 13 }, { x: -60, z: -25, height: 13 }, { x: 62, z: -4.6, height: 12 }, { x: -62, z: -4.6, height: 12 }, { x: 76, z: -24, height: 14 }, { x: -76, z: -24, height: 14 },
    { x: 88, z: -5, height: 13 }, { x: -88, z: -5, height: 13 },
  ])
  return kit.finishSlowly(rest)
}
