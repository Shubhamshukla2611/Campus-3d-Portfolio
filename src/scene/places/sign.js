import { MeshStandardMaterial, PlaneGeometry } from 'three'
import { signTexture } from '../materials'
import { weather } from '../surface'

// A painted name board, w x h metres, on a flat panel placed by a matrix.
export function addSign(kit, text, w, h, matrix, { background = '#f3efe4', color = '#23282b', size = 0.6 } = {}) {
  const px = 1024
  const texture = signTexture(px, Math.round((px * h) / w), background, (ctx, cw, ch) => {
    let font = ch * size
    const set = () => (ctx.font = `800 ${font}px "Anek Latin Variable", sans-serif`)
    set()
    const width = ctx.measureText(text).width
    if (width > cw * 0.92) font *= (cw * 0.92) / width
    set()
    ctx.fillStyle = color
    ctx.fillText(text, cw / 2, ch / 2 + font * 0.07)
  })
  kit.add(weather(new MeshStandardMaterial({ map: texture, roughness: 0.6 }), 'paint'), new PlaneGeometry(w, h), matrix)
}
