import { MeshStandardMaterial, PlaneGeometry } from 'three'
import { Kit, place } from '../kit'
import { signTexture } from '../materials'
import { weather } from '../surface'

const plates = new Map()

function plate(text) {
  if (!plates.has(text)) {
    const map = signTexture(1024, 180, '#f0a500', (ctx, w, h) => {
      ctx.fillStyle = '#7c1a12'
      ctx.font = '800 92px "Anek Latin Variable", sans-serif'
      ctx.fillText(text, w / 2, h / 2 + 8)
    })
    plates.set(text, weather(new MeshStandardMaterial({ map, roughness: 0.5 }), 'paint'))
  }
  return plates.get(text)
}

// Yellow police barricade, its plate facing +z before turning.
export function addBarricade(kit, m, x, z, turn = 0, text = 'PLEASE GO SLOW') {
  const b = new Kit()
  const rail = (from, to) => b.strut(m.barricade, from, to, 0.035, 6)
  for (const dz of [-0.35, 0.35]) {
    for (const y of [0.18, 0.9, 1.45]) rail([-1.5, y, dz], [1.5, y, dz])
    for (const dx of [-1.5, 1.5]) rail([dx, 0.12, dz], [dx, 1.45, dz])
    for (let i = 1; i < 16; i++) b.strut(m.barricade, [-1.5 + i * 0.1875, 0.9, dz], [-1.5 + i * 0.1875, 1.45, dz], 0.01, 4)
  }
  for (const dx of [-1.5, 1.5]) for (const y of [0.18, 1.45]) rail([dx, y, -0.35], [dx, y, 0.35])
  b.box(m.barricade, 3, 0.55, 0.04, 0, 0.3, 0.39)
  b.add(plate(text), new PlaneGeometry(2.8, 0.49), place(0, 0.575, 0.42))
  kit.absorb(b, place(x, 0, z, turn))
}
