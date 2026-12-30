import { CylinderGeometry, ExtrudeGeometry, MeshStandardMaterial, PlaneGeometry, Shape } from 'three'
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js'
import { profile } from '../../data/profile'
import { MENU } from '../../data/route'
import { Kit, place, random } from '../kit'
import { NEUTRAL, SOFT } from '../lamps'
import { signTexture } from '../materials'
import { addTrees } from '../plants'
import { addPlants } from '../scatter'
import { weather } from '../surface'
import { pavedPath } from './path'
import { addSign } from './sign'

// The passage below the low bridge. Its side walls are painted brick: shops 3 and 4 open on the right one, a gate on
// the left one. The walls towards the path only have small windows.
// In front of the bridge the paving widens and slopes down to the passage, which one leaves by steps in the middle and a ramp on
// the left. The land is left open there, see PASSAGE.
const Z = -308
const FACE = 4.98 // from the middle of the path to a side wall
const DEEP = 0.6
const HEIGHT = 3.7 + DEEP
export const PASSAGE = { x0: -10, x1: 10, z0: -295, z1: -315 }
export const APRON = -290.5 // where the paving widens
const SLOPE = [-297, -303.6]
const STEPS = { from: -311.5, tread: 0.36, count: 4 }
export const STAIR_HEAD = STEPS.from - STEPS.tread * STEPS.count
const RAMP = { from: -310.5, to: -314.6, x0: -FACE, x1: -3.45 }

const ease = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
// How far the walker is below the path at a distance along it
export const dip = (z) => DEEP * ease(SLOPE[0] + 0.8, SLOPE[1] - 0.8, z) * (1 - ease(STEPS.from + 0.5, STEPS.from - STEPS.tread * 4 - 0.5, z))
const HALF = 3.1 // half the length of a side wall
const MID = Z - 0.2 // the middle of a side wall
const THICK = 0.24
const ROOM = 3.4 // how far a room reaches behind its wall

// A wall that faces +z, from x = -HALF to HALF, with openings [from, to, sill, head] given from left to right.
function wall(b, material, openings) {
  let x = -HALF
  const piece = (x0, x1, y0, y1) => x1 - x0 > 0.001 && y1 - y0 > 0.001 && b.box(material, x1 - x0, y1 - y0, THICK, (x0 + x1) / 2, y0, -THICK / 2)
  for (const [from, to, sill, head] of openings) {
    piece(x, from, 0, HEIGHT)
    piece(from, to, 0, sill)
    piece(from, to, head, HEIGHT)
    x = to
  }
  piece(x, HALF, 0, HEIGHT)
}

function doorFrame(b, material, from, to, head) {
  for (const x of [from + 0.035, to - 0.035]) b.box(material, 0.07, head, THICK + 0.05, x, 0, -THICK / 2)
  b.box(material, to - from, 0.07, THICK + 0.05, (from + to) / 2, head - 0.07, -THICK / 2)
}

// A ticket window behind a steel lattice
function lattice(b, m, from, to, sill, head) {
  const [w, h] = [to - from, head - sill]
  const step = 0.17
  for (const lean of [-1, 1]) {
    for (let d = -h; d < w; d += step) {
      // The line x = d + y, or its mirror image, cut to the opening
      const [y0, y1] = [Math.max(0, -d), Math.min(h, w - d)]
      if (y1 - y0 < 0.03) continue
      const at = (y) => [lean > 0 ? from + d + y : to - d - y, sill + y, -0.09]
      b.strut(m.shutter, at(y0), at(y1), 0.008, 4)
    }
  }
  for (const x of [from + 0.02, to - 0.02]) b.box(m.shutter, 0.04, h, 0.05, x, sill, -0.09)
  for (const y of [sill, head - 0.04]) b.box(m.shutter, w, 0.04, 0.05, (from + to) / 2, y, -0.09)
  b.box(m.capstone, w + 0.16, 0.06, 0.34, (from + to) / 2, sill - 0.06, 0)
}

// Steel channels that slide together: gathered beside a door, or drawn across it.
function channels(b, m, from, to, head, gap, z = 0.05) {
  const n = Math.max(1, Math.round((to - from) / gap))
  const width = (to - from) / n
  for (let i = 0; i <= n; i++) b.box(m.shutter, 0.032, head - 0.08, 0.04, from + i * width, 0.03, z)
  for (const y of [0, head - 0.06]) b.box(m.shutter, to - from + 0.08, 0.05, 0.08, (from + to) / 2, y, z)
  if (gap < 0.09) return
  // The crossed flats that hold the channels apart
  for (const y of [0.45, 1.1, 1.75]) {
    for (let i = 0; i < n; i++) {
      const x = from + i * width
      b.strut(m.shutter, [x, y - 0.13, z + 0.026], [x + width, y + 0.13, z + 0.026], 0.008, 4)
      b.strut(m.shutter, [x, y + 0.13, z + 0.034], [x + width, y - 0.13, z + 0.034], 0.008, 4)
    }
  }
}

// What the shop does, in coloured bands, as on the board by its door
function serviceBoard(kit, matrix) {
  const rows = [
    ['STATIONERY', '#f3e21c', '#c81f2d', 1.25], ['PHOTOCOPY', '#6b2a83', '#ffffff', 1], ['PRINTOUTS', '#25317e', '#ffffff', 1],
    ['SPIRAL BINDING', '#1d7a45', '#ffffff', 1], ['MAP PLOTTING', '#d8303a', '#ffffff', 1],
  ]
  const total = rows.reduce((sum, row) => sum + row[3], 0)
  const texture = signTexture(512, 768, '#f3e21c', (ctx, w, h) => {
    let y = 0
    for (const [text, background, color, share] of rows) {
      const tall = (h * share) / total
      ctx.fillStyle = background
      ctx.fillRect(0, y, w, tall - 4)
      let font = tall * 0.6
      const set = () => (ctx.font = `800 ${font}px "Anek Latin Variable", sans-serif`)
      set()
      font *= Math.min(1, (w * 0.9) / ctx.measureText(text).width)
      set()
      ctx.fillStyle = color
      ctx.fillText(text, w / 2, y + tall / 2 + font * 0.07)
      y += tall
    }
  })
  kit.add(weather(new MeshStandardMaterial({ map: texture, roughness: 0.6 }), 'paint'), new PlaneGeometry(0.8, 1.2), matrix)
}

// Side walls, floor and ceiling of what lies behind an opening
function room(b, m, from, to) {
  const [mid, w] = [(from + to) / 2, to - from]
  b.box(m.white, w, HEIGHT - 0.1, 0.1, mid, 0, -THICK - ROOM)
  for (const x of [from, to]) b.box(m.white, 0.1, HEIGHT - 0.1, ROOM, x, 0, -THICK - ROOM / 2)
  b.box(m.porch, w, 0.04, ROOM + THICK, mid, 0, -(THICK + ROOM) / 2)
  b.box(m.ceiling, w, 0.06, ROOM, mid, 2.9, -THICK - ROOM / 2)
}

async function shops(m, rest) {
  const b = new Kit()
  // Left to right: shop 3 with its window and open door, then shop 4 with a shut door and its window
  const [ticket, door, shut, small] = [[-2.02, -1.17, 0.95, 1.9], [-1, 0.45, 0, 2.3], [1.45, 2.25, 0, 2.15], [2.45, 2.95, 1.1, 1.75]]
  wall(b, m.warmBrick, [ticket, door, shut, small])
  lattice(b, m, ...ticket)
  lattice(b, m, ...small)
  await rest()
  doorFrame(b, m.cream, door[0], door[1], door[3])
  doorFrame(b, m.cream, shut[0], shut[1], shut[3])
  b.box(m.cream, 0.68, 2.08, 0.05, 1.85, 0.02, -0.1).box(m.gate, 0.16, 0.03, 0.03, 2.05, 1.05, -0.06).box(m.silver, 0.06, 0.08, 0.04, 2.05, 0.97, -0.05)
  // The channel shutters stand gathered beside the doors, close to the wall
  channels(b, m, 0.5, 0.7, 2.35, 0.05, 0.02)
  await rest()
  channels(b, m, 1.18, 1.4, 2.25, 0.055, 0.02)
  // The cable run along the top
  b.box(m.black, HALF * 2, 0.09, 0.08, 0, HEIGHT - 0.3, 0.04)
  // Notices between the doors
  b.box(m.paint, 0.24, 0.16, 0.01, 0.94, 1.72, 0.006).box(m.blue, 0.2, 0.28, 0.01, 0.94, 1.4, 0.006)

  room(b, m, -HALF + 0.05, 1)
  await rest()
  b.box(m.dark, 1.85, HEIGHT - 0.1, 0.05, 1.98, 0, -0.45)
  // The door stands open into the shop
  b.box(m.cream, 0.05, 2.18, 1.2, 0.42, 0.03, -THICK - 0.62)
  // Counter, copier, and shelves of paper and folders
  b.box(m.wood, 2.1, 0.95, 0.5, -1.7, 0.04, -1.75).box(m.paint, 2.2, 0.05, 0.6, -1.7, 0.99, -1.75)
  b.box(m.paint, 0.7, 0.78, 0.6, 0, 0.04, -2.3).box(m.grey, 0.74, 0.2, 0.64, 0, 0.82, -2.3).box(m.dark, 0.6, 0.04, 0.5, 0, 1.02, -2.3)
  const stock = [m.blue, m.paint, m.orange, m.green, m.paint, m.redPaint, m.cream, m.blue, m.paint]
  await rest()
  for (let shelf = 0; shelf < 4; shelf++) {
    await rest()
    const y = 0.6 + shelf * 0.52
    b.box(m.wood, 3.7, 0.04, 0.36, -1.05, y, -THICK - ROOM + 0.24)
    for (let i = 0; i < 12; i++) b.box(stock[(i * 5 + shelf * 2) % stock.length], 0.24, 0.2 + ((i * 7 + shelf * 3) % 5) * 0.045, 0.24, -2.72 + i * 0.3, y + 0.04, -THICK - ROOM + 0.24)
  }
  b.box(m.lamp, 1.2, 0.05, 0.08, -0.9, 2.84, -1.8)
  b.light([-0.9, 2.75, -1.8], { color: NEUTRAL, power: 13, reach: 9, day: 0.8 })

  addSign(b, 'STATIONERY · PHOTOCOPY', 2.7, 0.36, place(-0.75, 2.85, 0.02), { background: '#f3efe4', color: '#a3202a', size: 0.66 })
  await rest()
  addSign(b, 'SHOP No. 3', 0.56, 0.24, place(-1.6, 2.2, 0.02), { background: '#b9bcbd', size: 0.62 })
  addSign(b, 'SHOP No. 4', 0.46, 0.2, place(2.7, 2.05, 0.02), { background: '#e8e8e2', size: 0.62 })
  serviceBoard(b, place(-2.55, 1.75, 0.02))
  return b
}

// The menu on the wall beside the gate of the canteen: the certificates, each with who gave it, and its date or its hours where
// a price would be. The rows share the height there is, so a further certificate only makes the writing smaller.
function menuTexture() {
  const { wide, high } = MENU
  const w = 1152
  return signTexture(w, Math.round((w * high) / wide), '#1b2521', (ctx, cw, ch) => {
    const { certificates, title } = profile.canteen
    const edge = 78
    const letters = (weight, px) => (ctx.font = `${weight} ${px}px "Anek Latin Variable", sans-serif`)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#f4cf72'
    letters(800, 158)
    ctx.fillText('MENU', cw / 2, 116)
    ctx.fillStyle = '#f5efdf'
    letters(700, 76)
    ctx.fillText(title, cw / 2, 226)
    ctx.fillStyle = '#f4cf72'
    ctx.fillRect(edge, 282, cw - edge * 2, 6)

    const top = 300
    const lines = certificates.reduce((sum, { dish, side }) => sum + dish.length + (side ? 0.7 : 0) + 1.25, 0)
    const row = Math.min((ch - top - 24) / lines, 104)
    let y = top + (ch - top - 24 - row * lines) / 2
    for (const { dish, side, maker, fact } of certificates) {
      ctx.textAlign = 'left'
      ctx.fillStyle = '#f5efdf'
      y += row * 0.22
      for (const line of dish) {
        letters(750, row * 0.94)
        ctx.fillText(line, edge, y + row * 0.5, cw - edge * 2)
        y += row
      }
      // Dots lead from the name to the fact at the edge
      const from = edge + ctx.measureText(dish.at(-1)).width + 22
      ctx.textAlign = 'right'
      ctx.fillStyle = '#f4cf72'
      letters(800, row * 0.86)
      ctx.fillText(fact, cw - edge, y - row * 0.5)
      const to = cw - edge - ctx.measureText(fact).width - 22
      ctx.fillStyle = 'rgb(245 239 223 / 0.6)'
      for (let x = from; x < to; x += 20) ctx.fillRect(x, y - row * 0.32, 6, 6)
      ctx.textAlign = 'left'
      letters(550, row * 0.66)
      ctx.fillStyle = '#e6e0cd'
      for (const line of [side, maker]) {
        if (!line) continue
        ctx.fillText(line, edge, y + row * 0.32, cw - edge * 2)
        y += row * 0.7
      }
      y += row * 0.33
    }
    // Chalk leaves small gaps where the board is rough.
    const rnd = random(31)
    ctx.fillStyle = 'rgb(27 37 33 / 0.5)'
    for (let i = 0; i < 5200; i++) ctx.fillRect(rnd() * cw, rnd() * ch, 1 + rnd() * 2.2, 1 + rnd() * 1.6)
  })
}

// Pasted up in a thin frame, with two lamps on arms above it for the evening
function menuPoster(b, m, x, y) {
  const { wide, high } = MENU
  const [halfW, halfH] = [wide / 2, high / 2]
  const p = new Kit()
  p.box(m.brown, wide + 0.02, high + 0.02, 0.03, 0, -halfH - 0.01, 0.015)
  for (const s of [-1, 1]) p.box(m.teak, 0.06, high + 0.12, 0.05, s * (halfW + 0.03), -halfH - 0.06, 0.025).box(m.teak, wide, 0.06, 0.05, 0, s * (halfH + 0.03) - 0.03, 0.025)
  p.add(weather(new MeshStandardMaterial({ map: menuTexture(), roughness: 0.75 }), 'paint'), new PlaneGeometry(wide, high), place(0, 0, 0.034))
  const top = halfH + 0.2
  for (const s of [-0.65, 0.65]) {
    p.strut(m.black, [s, top, 0], [s, top + 0.16, 0.42], 0.016, 8)
    p.add(m.black, new CylinderGeometry(0.045, 0.11, 0.15, 16, 1, true), place(s, top + 0.1, 0.45, 0, 1, 0.45))
    p.add(m.lampShade, new CylinderGeometry(0.09, 0.09, 0.015, 16), place(s, top + 0.045, 0.425, 0, 1, 0.45))
  }
  b.absorb(p, place(x, y, 0))
  b.light([x, y + top + 0.1, 1.3], { color: SOFT, power: 13, reach: 5, towards: [0, -0.68, -0.73], cut: 0.1, soft: 0.5, day: 0.7 })
}

async function gateway(m, rest) {
  const b = new Kit()
  // The gate on the near side, the menu beside it
  const [from, to, head] = [-2.85, -0.35, 2.6]
  const mid = (from + to) / 2
  wall(b, m.warmBrick, [[from, to, 0, head]])
  doorFrame(b, m.cream, from, to, head)
  channels(b, m, from + 0.12, mid - 0.03, head - 0.08, 0.16, -0.06)
  await rest()
  channels(b, m, mid + 0.03, to - 0.12, head - 0.08, 0.16, -0.06)
  b.box(m.silver, 0.09, 0.11, 0.05, mid, 1.08, 0)
  b.box(m.black, HALF * 2, 0.09, 0.08, 0, HEIGHT - 0.3, 0.04)
  room(b, m, -HALF + 0.05, to + 0.3)
  await rest()
  menuPoster(b, m, MID - MENU.at[2], MENU.at[1] - 0.03 + DEEP)
  addSign(b, 'CANTEEN', 2.1, 0.4, place(mid, 3.05, 0.02), { background: '#3a2430', color: '#f6efe2', size: 0.68 })
  return b
}

// The way down, the floor of the passage, and the way up to the plaza
function ground(kit, m) {
  const [a, b] = SLOPE
  const run = Math.hypot(a - b, DEEP)
  const slope = new Kit()
  pavedPath(slope, m, 0, -run, { left: false, right: false })
  const [near, far] = [MID + HALF, MID - HALF]
  // The slabs reach out to both sides, up to the planters
  const [inner, outer] = [3.8, PASSAGE.x1]
  for (const s of [-1, 1]) {
    const [x, w] = [(s * (inner + outer)) / 2, outer - inner]
    slope.box(m.paving, w, 0.1, run, x, -0.07, -run / 2)
    kit.box(m.paving, w, 0.1, APRON - a, x, -0.07, (APRON + a) / 2)
    kit.box(m.paving, outer - FACE, 0.1, b - near + 0.1, (s * (outer + FACE)) / 2, 0.03 - DEEP - 0.1, (b + near - 0.1) / 2)
    kit.box(m.concrete, 0.24, 1, PASSAGE.z0 - near, s * (outer + 0.1), -0.92, (PASSAGE.z0 + near) / 2)
  }
  kit.absorb(slope, place(0, 0, a, 0, 1, -Math.atan2(DEEP, a - b)))
  const top = 0.03 // of the slabs, as on the path
  kit.box(m.paving, FACE * 2, 0.1, b - STEPS.from + 0.1, 0, top - DEEP - 0.1, (b + STEPS.from) / 2)
  kit.box(m.rosePaving, FACE * 2, 0.1, 1.15, 0, top - DEEP - 0.092, near + 0.1)
  kit.box(m.tactile, 0.45, 0.1, b - STEPS.from, -1.35, top - DEEP - 0.082, (b + STEPS.from) / 2)

  // Steps
  const { from, tread, count } = STEPS
  const rise = DEEP / count
  const [x0, x1] = [RAMP.x1 + 0.16, FACE]
  const [w, mid] = [x1 - x0, (x0 + x1) / 2]
  for (let i = 1; i <= count; i++) {
    const z = from - (i - 1) * tread
    const deep = i === count ? z - PASSAGE.z1 : tread
    kit.box(m.riser, w, rise * i - 0.05 + 0.1, deep, mid, top - DEEP - 0.1, z - deep / 2)
    if (i < count) kit.box(m.step, w, 0.05, tread + 0.03, mid, top - DEEP + rise * i - 0.05, z - tread / 2 + 0.015)
  }
  const edge = from - tread * (count - 1)
  kit.box(m.paving, w, 0.06, edge - PASSAGE.z1, mid, top - 0.06, (edge + PASSAGE.z1) / 2)
  kit.box(m.step, w, 0.055, 0.34, mid, top - 0.05, edge - 0.155)

  // Ramp, and the low wall between it and the steps
  const climb = RAMP.from - RAMP.to
  const [rw, rx] = [RAMP.x1 - RAMP.x0, (RAMP.x0 + RAMP.x1) / 2]
  const ramp = new Kit().box(m.concrete, rw, 0.12, Math.hypot(climb, DEEP), 0, -0.12, -Math.hypot(climb, DEEP) / 2)
  kit.absorb(ramp, place(rx, top - DEEP, RAMP.from, 0, 1, Math.atan2(DEEP, climb)))
  kit.box(m.paving, rw + 0.2, 0.1, RAMP.to - PASSAGE.z1, rx, top - 0.1, (RAMP.to + PASSAGE.z1) / 2)
  kit.box(m.concrete, 0.16, DEEP + 0.32, RAMP.from - RAMP.to, RAMP.x1 + 0.08, top - DEEP - 0.1, (RAMP.from + RAMP.to) / 2)
  // The land on both sides of the steps
  for (const s of [-1, 1]) kit.box(m.concrete, 0.2, DEEP + 0.24, far - PASSAGE.z1, s * (FACE + 0.1), top - DEEP - 0.2, (far + PASSAGE.z1) / 2)
}

// The side of the bridge towards the path: one plain white wall, its lower edge slightly arched over the passage.
function bridgeFace(kit, m) {
  const [half, low, high, top] = [30, 3.4, 3.7, 5.66]
  const outline = new Shape()
  outline.moveTo(-half, top)
  outline.lineTo(-half, low)
  for (let i = 0; i <= 24; i++) {
    const t = i / 12 - 1
    outline.lineTo(t * 6.4, low + (high - low) * (1 - t * t))
  }
  outline.lineTo(half, low)
  outline.lineTo(half, top)
  kit.add(m.whitewash, new ExtrudeGeometry(outline, { depth: 0.3, bevelEnabled: false }), place(0, 0, Z + 3.54))
  kit.box(m.whitewash, half * 2, 0.07, 0.44, 0, top, Z + 3.68)
}

// ANUGOONJ, the name of the festival: puffy white letters on a mosaic of small red, black, pink and white tiles.
function festivalSign(kit, m, font) {
  const [w, h] = [5.4, 1.34]
  const rnd = random(29)
  const tones = ['#a3202c', '#7c1622', '#c23a44', '#1f1a1d', '#3a2a30', '#d98a93', '#e9dcd8', '#8b8285', '#5a1a24', '#b9a9a6']
  const texture = signTexture(1376, 344, '#2a2023', (ctx, cw, ch) => {
    const tile = 16
    for (let y = 0; y < ch; y += tile) {
      for (let x = 0; x < cw; x += tile) {
        ctx.fillStyle = tones[Math.floor(rnd() ** 1.35 * tones.length)]
        ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2)
      }
    }
  })
  texture.anisotropy = 8
  const b = new Kit()
  b.box(m.dark, w + 0.06, h + 0.06, 0.05, 0, -h / 2 - 0.03, 0.02)
  b.add(weather(new MeshStandardMaterial({ map: texture, roughness: 0.55 }), 'paint'), new PlaneGeometry(w, h), place(0, 0, 0.05))
  const letters = [...'ANUGOONJ'].map((letter) => {
    const g = new TextGeometry(letter, { font, size: 0.5, depth: 0.05, curveSegments: 6, bevelEnabled: true, bevelThickness: 0.075, bevelSize: 0.05, bevelOffset: 0, bevelSegments: 5 })
    g.computeBoundingBox()
    return { g, box: g.boundingBox }
  })
  const gap = 0.07
  const total = letters.reduce((sum, { box }) => sum + box.max.x - box.min.x + gap, -gap)
  let x = -total / 2
  letters.forEach(({ g, box }, i) => {
    const wide = box.max.x - box.min.x
    g.translate(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, 0)
    b.add(m.plasterWhite, g, place(x + wide / 2, [0, -0.02, 0.02, -0.01, 0.015, 0, -0.015, 0.02][i], 0.12, 0, 1.05, 0, [0.05, -0.03, 0.02, 0.04, -0.03, 0.02, -0.04, 0.03][i]))
    x += wide + gap
  })
  kit.absorb(b, place(0.7, 4.74, Z + 3.84))
}

// Brick planters with trees on both sides of the wide paving
function planters(kit, m, plants) {
  const [z0, z1] = [-297.2, -304]
  const mid = (z0 + z1) / 2
  for (const s of [-1, 1]) {
    const x = s * 11.9
    kit.box(m.warmBrick, 3.2, 0.8, z0 - z1, x, 0, mid).box(m.riser, 3.4, 0.1, z0 - z1 + 0.2, x, 0.8, mid).box(m.soil, 2.7, 0.04, z0 - z1 - 0.5, x, 0.88, mid)
    addPlants(kit, m.leafDense, plants.bush, [[-0.8, -298.3, 0.7], [0.5, -299.4, 0.8], [-0.7, -300.8, 0.75], [0.6, -302, 0.85], [-0.6, -303, 0.7]].map(([dx, z, size]) => place(x + s * dx, 0.85, z, z, size)))
  }
  addTrees(kit, plants, [{ x: 11.6, z: -301.4, height: 8.4 }, { x: -12, z: -300.4, height: 6.8 }])
}

export async function buildUnderpass(kit, m, plants, font, rest) {
  ground(kit, m)
  bridgeFace(kit, m)
  festivalSign(kit, m, font)
  await rest()
  planters(kit, m, plants)
  kit.absorb(await shops(m, rest), place(FACE, 0.03 - DEEP, MID, -Math.PI / 2))
  kit.absorb(await gateway(m, rest), place(-FACE, 0.03 - DEEP, MID, Math.PI / 2))

  const [near, far] = [MID + HALF, MID - HALF]
  const width = 20 - FACE - THICK
  for (const s of [-1, 1]) {
    await rest()
    const x = s * (FACE + THICK + width / 2)
    for (const z of [near - 0.1, far + 0.1]) kit.box(m.white, width, HEIGHT, 0.2, x, -DEEP, z)
    kit.box(m.concrete, 1, HEIGHT - DEEP, 6.6, s * 20, 0, Z)
    for (const at of [9.4, 13.8]) {
      kit.box(m.brown, 0.98, 0.98, 0.06, s * at, 1.55, near + 0.02).box(m.dark, 0.8, 0.8, 0.04, s * at, 1.64, near + 0.045)
      for (let i = -1; i <= 1; i++) kit.box(m.brown, 0.03, 0.8, 0.03, s * at + i * 0.2, 1.64, near + 0.075)
    }
  }
}
