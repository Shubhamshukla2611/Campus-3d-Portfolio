import { MeshStandardMaterial, PlaneGeometry } from 'three'
import { profile } from '../../data/profile'
import { BOARD, boards } from '../../data/route'
import { Kit, place } from '../kit'
import { signTexture } from '../materials'
import { weather } from '../surface'

// The boards beside the way that carry what there is to read: dark, with thin light letters and a little gold, like the
// page itself. What stands on them is `boards` in profile.js, where they stand is `boards` in route.js.
const W = 1440
const H = Math.round((W * BOARD.high) / BOARD.wide)
const EDGE = 84
const [CREAM, SOFT, GOLD, LINE] = ['#f7f1e6', '#cfc9bd', '#ecc78f', 'rgb(236 199 143 / 0.32)']

// Letters can only be drawn once their font is there.
export const boardFont = () => Promise.all(['40px "Campus Display"', ...[400, 500].map((weight) => `${weight} 40px "Outfit Variable"`)].map((font) => document.fonts.load(font)))

const type = (ctx, weight, px, spacing = 0) => {
  ctx.font = `${weight} ${px}px "Outfit Variable", sans-serif`
  ctx.letterSpacing = `${spacing}px`
}

function wrap(ctx, text, width) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word
    if (lines.at(-1) && ctx.measureText(longer).width > width) lines.push(word)
    else lines[lines.length - 1] = longer
  }
  return lines
}

function paragraph(ctx, text, x, y, width, step) {
  const lines = wrap(ctx, text, width)
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * step))
  return y + lines.length * step
}

function chips(ctx, items, y) {
  type(ctx, 400, 38)
  let x = EDGE
  for (const item of items) {
    const wide = ctx.measureText(item).width + 52
    if (x + wide > W - EDGE) break
    ctx.beginPath()
    ctx.roundRect(x, y, wide, 66, 33)
    ctx.fillStyle = 'rgb(247 241 230 / 0.07)'
    ctx.fill()
    ctx.strokeStyle = 'rgb(247 241 230 / 0.3)'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = CREAM
    ctx.fillText(item, x + 26, y + 35)
    x += wide + 16
  }
}

// Up to three facts side by side: a large word or number, and below it what it is about
function facts(ctx, list, y) {
  ctx.fillStyle = LINE
  ctx.fillRect(EDGE, y, W - EDGE * 2, 2)
  const wide = (W - EDGE * 2) / list.length
  for (const [i, [value, about]] of list.entries()) {
    const x = EDGE + i * wide
    type(ctx, 400, 70)
    ctx.fillStyle = GOLD
    ctx.fillText(value, x, y + 66, wide - 40)
    type(ctx, 400, 39)
    ctx.fillStyle = SOFT
    paragraph(ctx, about, x, y + 128, wide - 36, 47)
  }
}

// One below the other: what it is, more about it, and at the right edge when. Each gets as much room as its words need.
function rows(ctx, list, top, bottom) {
  type(ctx, 400, 44)
  const lines = list.map(({ more }) => wrap(ctx, more, W - EDGE * 2).length)
  const needed = lines.reduce((sum, n) => sum + 110 + n * 54, 0)
  const spare = (bottom - top - needed) / list.length
  let y = top
  for (const [i, { what, more, when }] of list.entries()) {
    ctx.fillStyle = LINE
    ctx.fillRect(EDGE, y, W - EDGE * 2, 2)
    let room = W - EDGE * 2
    if (when) {
      type(ctx, 400, 42)
      ctx.fillStyle = GOLD
      ctx.textAlign = 'right'
      ctx.fillText(when, W - EDGE, y + 58)
      ctx.textAlign = 'left'
      room -= ctx.measureText(when).width + 40
    }
    type(ctx, 400, 60)
    ctx.fillStyle = CREAM
    ctx.fillText(what, EDGE, y + 58, room)
    type(ctx, 400, 44)
    ctx.fillStyle = SOFT
    paragraph(ctx, more, EDGE, y + 120, W - EDGE * 2, 54)
    y += 110 + lines[i] * 54 + spare
  }
}

// A word at the left, and beside it a sentence of up to two lines
const COLUMN = 270
function points(ctx, list, top, bottom) {
  const high = (bottom - top) / list.length
  for (const [i, [name, text]] of list.entries()) {
    const y = top + i * high
    ctx.fillStyle = LINE
    ctx.fillRect(EDGE, y, W - EDGE * 2, 2)
    type(ctx, 500, 40)
    ctx.fillStyle = GOLD
    ctx.fillText(name, EDGE, y + 45)
    const wide = W - EDGE * 2 - COLUMN
    let px = 46
    do type(ctx, 400, px--)
    while (wrap(ctx, text, wide).length > 2 && px > 34)
    ctx.fillStyle = CREAM
    paragraph(ctx, text, EDGE + COLUMN, y + 45, wide, 56)
  }
}

export function drawBoard(ctx, { over, title, kind, text, points: told, facts: about, rows: list, tools }) {
  const ground = ctx.createLinearGradient(0, 0, W, H)
  ground.addColorStop(0, '#1b2230')
  ground.addColorStop(1, '#0c1017')
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W, 0, 0, W, 0, 900)
  glow.addColorStop(0, 'rgb(236 199 143 / 0.2)')
  glow.addColorStop(1, 'rgb(236 199 143 / 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  ctx.textAlign = 'left'
  type(ctx, 500, 36, 8)
  ctx.fillStyle = GOLD
  ctx.fillText(over.toUpperCase(), EDGE, 96)

  // The lettering of the name at the gate
  const headline = (px) => {
    ctx.font = `${px}px "Campus Display", sans-serif`
    ctx.letterSpacing = '0px'
  }
  headline(118)
  headline(118 * Math.min(1, (W - EDGE * 2 - 40) / ctx.measureText(title).width))
  ctx.fillStyle = CREAM
  ctx.fillText(title, EDGE - 6, 214)
  const end = EDGE - 6 + ctx.measureText(title).width
  ctx.fillStyle = GOLD
  ctx.fillText('.', end, 214)

  if (list) return rows(ctx, list, 318, H - 40)
  if (told) {
    type(ctx, 400, 50)
    ctx.fillStyle = SOFT
    ctx.fillText(kind, EDGE, 314, W - EDGE * 2)
    points(ctx, told, 376, H - 160)
    return chips(ctx, tools, H - 126)
  }
  type(ctx, 400, 54)
  ctx.fillStyle = CREAM
  paragraph(ctx, text, EDGE, 350, W - EDGE * 2, 70)
  if (about) facts(ctx, about, tools ? H - 412 : H - 330)
  if (tools) chips(ctx, tools, H - 138)
}

// On two slim posts beside the way, turned to where the visitor stops to read it. It shines a little by itself, so that it
// can be read at any time of day without a lamp.
export function addBoard(kit, m, id) {
  const { at: [x, z], turn } = boards[id]
  const { wide, high, low } = BOARD
  const map = signTexture(W, H, '#10141b', (ctx) => drawBoard(ctx, profile.boards[id]))
  const face = weather(new MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.42, roughness: 0.62, envMapIntensity: 0.35 }), 'clean')
  const b = new Kit()
  b.box(m.black, wide + 0.12, high + 0.12, 0.09, 0, low - 0.06, -0.05)
  b.add(face, new PlaneGeometry(wide, high), place(0, low + high / 2, 0.002))
  for (const s of [-1, 1]) b.box(m.black, 0.11, low + high * 0.8, 0.11, s * wide * 0.36, 0, -0.14).box(m.concrete, 0.5, 0.12, 0.5, s * wide * 0.36, 0, -0.14)
  kit.absorb(b, place(x, 0, z, turn))
}
