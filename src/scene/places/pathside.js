import { CatmullRomCurve3, Color, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { Kit, place, random } from '../kit'
import { addPlants } from '../scatter'
import { signTexture } from '../materials'
import { weather } from '../surface'
import { WARM } from '../lamps'

// Bench with red slats between cream cast sides. It faces +z before turning.
export function addBench(kit, m, x, z, turn = 0) {
  const b = new Kit()
  for (let i = 0; i < 4; i++) b.box(m.slat, 1.72, 0.045, 0.115, 0, 0.43 + (i === 3 ? 0.01 : 0), -0.17 + i * 0.13)
  for (let i = 0; i < 4; i++) {
    const t = i / 3
    b.add(m.slat, slatGeometry(), place(0, 0.58 + t * 0.36, -0.27 - t * 0.12, 0, 1, -0.3))
  }
  for (const s of [-1, 1]) {
    const px = s * 0.9
    const tube = (points, r) => b.add(m.cast, new TubeGeometry(new CatmullRomCurve3(points.map(([y, pz]) => new Vector3(px, y, pz))), 18, r, 8))
    // Back leg running up into the back, front leg curling over into the arm
    tube([[0, -0.36], [0.22, -0.24], [0.42, -0.24], [0.72, -0.33], [1.02, -0.45]], 0.045)
    tube([[0, 0.36], [0.2, 0.24], [0.42, 0.25], [0.6, 0.34], [0.7, 0.26], [0.69, 0], [0.72, -0.3]], 0.045)
    b.box(m.cast, 0.07, 0.07, 0.56, px, 0.36, 0)
    b.box(m.cast, 0.1, 0.05, 0.16, px, 0, 0.36).box(m.cast, 0.1, 0.05, 0.16, px, 0, -0.36)
  }
  kit.absorb(b, place(x, 0.03, z, turn))
}

// Heavier seat: red slats between broad sides of pale cast stone, whose arms are open loops. It faces +z before turning.
export function addLoopBench(kit, m, x, z, turn = 0) {
  const b = new Kit()
  for (let i = 0; i < 5; i++) b.box(m.seatRed, 1.66, 0.04, 0.094, 0, 0.42, -0.19 + i * 0.1)
  for (let i = 0; i < 5; i++) b.box(m.seatRed, 1.66, 0.094, 0.035, 0, 0.52 + i * 0.1, -0.275 - i * 0.032)
  for (const s of [-1, 1]) {
    const px = s * 0.88
    // Flat bars: a round tube pressed wide. The first runs from the foot up the back, the second is the front leg.
    const bar = (points, r, closed = false) => {
      const g = new TubeGeometry(new CatmullRomCurve3(points.map(([y, pz]) => new Vector3(0, y, pz)), closed), closed ? 28 : 16, r, 8, closed)
      b.add(m.castStone, g, place(px, 0, 0, 0, [1.25, 1, 1]))
    }
    bar([[0, -0.33], [0.22, -0.25], [0.44, -0.26], [0.74, -0.35], [1.03, -0.44]], 0.047)
    bar([[0, 0.31], [0.2, 0.25], [0.44, 0.25]], 0.05)
    b.box(m.castStone, 0.115, 0.085, 0.56, px, 0.35, 0)
    bar([[0.7, -0.27], [0.745, -0.05], [0.73, 0.2], [0.63, 0.34], [0.52, 0.27], [0.5, 0.02], [0.53, -0.22]], 0.038, true)
  }
  kit.absorb(b, place(x, 0.03, z, turn))
}

let slat
const slatGeometry = () => (slat ??= new Kit().box(null, 1.72, 0.1, 0.04, 0, -0.05, 0).parts.get(null)[0])

// Green post with a pale open bowl on top
export function bowlLamp(kit, m, x, z, height = 4.4) {
  kit.cylinder(m.green, 0.09, 0.5, x, 0, z, { sides: 12 })
  kit.cylinder(m.green, 0.055, height - 0.5, x, 0, z, { sides: 10 })
  kit.cylinder(m.green, 0.05, 0.45, x, height - 0.6, z, { top: 0.24, sides: 14 })
  kit.cylinder(m.lampShade, 0.24, 0.42, x, height - 0.15, z, { top: 0.4, sides: 20 })
  // The bowl is translucent and shines all round
  kit.light([x, height + 0.05, z], { color: WARM, power: 42, reach: 14, cut: -2, soft: 0.1, halo: 1.5 })
}

const pennants = {}
// name: the lines that run down the banner instead of the emblem
function pennantMaterial(m, name) {
  const key = name?.join(' ') ?? ''
  if (pennants[key]) return pennants[key]
  const pennant = weather(Object.assign(new MeshStandardMaterial({
    roughness: 0.8,
    map: signTexture(256, 700, '#c4191d', (ctx, w, h) => {
      ctx.fillStyle = '#f7c21a'
      ctx.fillRect(38, 0, w - 76, h)
      ctx.fillStyle = '#c4191d'
      ctx.fillRect(38, 90, w - 76, 16)
      ctx.fillRect(38, h - 106, w - 76, 16)
      if (name) {
        const line = name.length > 1 ? 82 : 0
        ctx.fillStyle = '#7d1119'
        ctx.font = `800 ${name.length > 1 ? 88 : 116}px "Anek Latin Variable", sans-serif`
        ctx.translate(w / 2, h / 2)
        ctx.rotate(-Math.PI / 2)
        name.forEach((text, i) => ctx.fillText(text, 0, 7 + (i - (name.length - 1) / 2) * line, h - 236))
        return
      }
      ctx.font = '800 54px "Anek Latin Variable", sans-serif'
      ctx.fillText('GGSIPU', w / 2, h - 190, w - 90)
      // The emblem's picture is stored upside down.
      ctx.translate(w / 2, 278)
      ctx.scale(1, -1)
      ctx.beginPath()
      ctx.arc(0, 0, 74, 0, Math.PI * 2)
      ctx.clip()
      ctx.drawImage(m.emblem.map.image, -74, -74, 148, 148)
    }),
  }), { userData: { pennant: true } }), 'cloth')
  return (pennants[key] = pennant)
}

// Post with a pair of red and yellow pennants, seen from both ends of the path. The one nearer to the path can carry a name.
export function bannerPole(kit, m, x, z, name) {
  kit.cylinder(m.green, 0.08, 0.5, x, 0, z, { sides: 12 }).cylinder(m.green, 0.05, 4.5, x, 0, z, { sides: 10 })
  kit.add(m.green, new SphereGeometry(0.09, 10, 8), place(x, 4.54, z))
  for (const y of [2.62, 4.28]) kit.strut(m.green, [x - 0.82, y, z], [x + 0.82, y, z], 0.018, 6)
  for (const s of [-1, 1]) {
    for (const back of [0, Math.PI]) {
      const d = back ? -1 : 1
      kit.add(pennantMaterial(m, s * x < 0 ? name : undefined), new PlaneGeometry(0.66, 1.64, 3, 12), place(x + s * 0.43, 3.45, z + d * 0.012, back + s * 0.05))
    }
  }
}

// Low flowering plants. Each spot: [x, z, size, colour].
export function addFlowers(kit, m, plants, spots, { y = 0, heads = 7, bloom = 0.058 } = {}) {
  const rnd = random(61)
  addPlants(kit, m.leafDense, plants.flowerClump, spots.map(([x, z, s], i) => place(x, y, z, i, 0.24 * s)), { cast: false })
  const all = spots.flatMap(([x, z, s, color], c) => Array.from({ length: heads }, (_, i) => {
    const a = i * 2.4 + c
    const d = 0.24 * Math.sqrt(i / heads) * s
    return { at: place(x + Math.cos(a) * d, y + 0.32 * s + (0.1 - d * 0.35) + rnd() * 0.05, z + Math.sin(a) * d, a, [1, 0.65, 1]), color: new Color(color) }
  }))
  kit.instances(new SphereGeometry(bloom, 6, 4), m.flower, all.map((head) => head.at), { cast: false, colors: (i) => all[i].color })
}
