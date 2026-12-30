import {
  CanvasTexture, Color, DoubleSide, FrontSide, MeshStandardMaterial, MirroredRepeatWrapping, RepeatWrapping, SRGBColorSpace, Vector2,
} from 'three'
import { random } from './kit'
import { patches } from './scatter'
import { phone } from './shaders'
import { readyWeather, weather } from './surface'

// Scanned surfaces and how rough each one is on average; surface.js varies the roughness from place to place.
// Only bare metal and coated window glass are metallic. Paint covers the metal under it, so painted steel is not.
const ROUGHNESS = { asphalt: 0.9, concrete: 0.82, plaster: 0.9, grass: 0.9, bark: 0.95, wood: 0.44 }
const KINDS = ['color', 'normal']

// On a small screen half as many points will do for the relief, which is most of what has to be fetched.
export const textureUrls = Object.fromEntries(
  [...Object.keys(ROUGHNESS).flatMap((n) => KINDS.map((k) => `${n}-${k}`)), 'emblem'].map((name) => [name, `${import.meta.env.BASE_URL}textures${phone && name.endsWith('normal') ? '-phone' : ''}/${name}.webp`]),
)

function canvas(w, h, draw) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d', { willReadFrequently: true }))
  const texture = new CanvasTexture(el)
  texture.anisotropy = 8
  return texture
}

// The campus walls are faced with maroon tiles in running bond, 1.15 m to the repeat. The tiles differ only
// a little here, or the repeat would show; surface.js shades each one on its own and adds the joints' depth.
function brickTexture() {
  const [cols, rows, size] = [4, 16, 1024]
  const [w, h] = [size / cols, size / rows]
  const texture = canvas(size, size, (ctx) => {
    ctx.fillStyle = '#7d524c'
    ctx.fillRect(0, 0, size, size)
    const rnd = random(7)
    for (let r = 0; r < rows; r++) {
      for (let c = -1; c < cols; c++) {
        const shade = rnd()
        const v = c === -1 ? 0.5 : shade
        ctx.fillStyle = `hsl(${357.5 + v * 2} ${41 + v * 2}% ${29.2 + v * 1.6}%)`
        ctx.fillRect(c * w + (r % 2 ? w / 2 : 0) + 2, r * h + 2, w - 4, h - 4)
      }
    }
  })
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(1 / 1.15, 1 / 1.15)
  return texture
}

// Grey stone slabs of mixed sizes, as laid along the main path.
// Square slabs in slightly different shades, 4.8 m to the tile.
// Pink marble with grey veins that run along the stone in swarms. Mirrored at its edges, so it has no seam.
// Working it out takes a while and it is only seen far into the walk, so whoever builds with it calls draw first.
function veinedTexture() {
  const size = 384
  const texture = canvas(size, size, () => {})
  texture.userData.draw = async (rest) => {
    delete texture.userData.draw
    const ctx = texture.image.getContext('2d')
    const image = ctx.createImageData(size, size)
    const [pink, cream, grey] = [[228, 180, 174], [247, 241, 238], [80, 82, 90]]
    for (let j = 0; j < size; j++) {
      await rest()
      for (let i = 0; i < size; i++) {
        const [x, y] = [i / size, j / size]
        const bend = patches(x, y * 0.4, 0.31, 61) * 0.7 + patches(x, y * 0.4, 0.12, 62) * 0.3
        const pale = smoothstep(patches(x + bend * 0.2, y * 0.6, 0.16, 63), 0.35, 0.75)
        const swarm = smoothstep(patches(x + bend * 0.25, y * 0.5, 0.17, 64), 0.34, 0.66)
        const line = Math.abs(Math.sin(x * 130 + bend * 34 + patches(x, y * 0.3, 0.04, 65) * 5 + patches(x, y * 0.6, 0.013, 67) * 2))
        const fine = patches(x * 3, y * 0.7, 0.022, 66)
        const vein = Math.min(0.9, swarm * ((1 - line) ** 1.2 * 0.6 + fine * 0.45 + 0.08) + (1 - line) ** 5 * 0.3)
        for (let c = 0; c < 3; c++) {
          const base = pink[c] + (cream[c] - pink[c]) * pale
          image.data[(j * size + i) * 4 + c] = base + (grey[c] - base) * vein
        }
        image.data[(j * size + i) * 4 + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
    texture.needsUpdate = true
  }
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = MirroredRepeatWrapping
  texture.repeat.set(1.7, 1.7)
  texture.anisotropy = 8
  return texture
}
const smoothstep = (v, a, b) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// The mark of the university's 25th year: blue figures with a sprout, in an open ring
const sameMap = (map) => ({ map, emissiveMap: map })
function jubileeTexture() {
  const texture = canvas(512, 640, (ctx) => {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.font = '800 350px "Anek Latin Variable", sans-serif'
    // First a white edge, which sets the blue off from the trees behind, then the mark itself
    for (const [color, edge] of [['#ffffff', 30], ['#2438c4', 0]]) {
      ctx.strokeStyle = ctx.fillStyle = color
      const line = (width, draw) => {
        ctx.lineWidth = width + edge
        ctx.beginPath()
        draw()
        ctx.stroke()
      }
      line(18, () => ctx.arc(250, 400, 208, -0.95, Math.PI * 1.42))
      for (const [figure, x, y] of [['2', 172, 420], ['5', 338, 396]]) {
        ctx.fillText(figure, x, y)
        ctx.lineWidth = edge
        if (edge) ctx.strokeText(figure, x, y)
      }
      // Sprout out of the top of the 5
      line(20, () => {
        ctx.moveTo(330, 270)
        ctx.quadraticCurveTo(322, 200, 350, 150)
      })
      for (const [x, y, dx, dy, bulge] of [[348, 155, 84, -122, 0.42], [330, 205, -140, -78, -0.42]]) {
        line(1, () => {
          ctx.moveTo(x, y)
          ctx.quadraticCurveTo(x + dx * 0.5 - dy * bulge, y + dy * 0.5 + dx * bulge, x + dx, y + dy)
          ctx.quadraticCurveTo(x + dx * 0.5 + dy * bulge, y + dy * 0.5 - dx * bulge, x, y)
        })
        ctx.fill()
      }
    }
  })
  texture.colorSpace = SRGBColorSpace
  return texture
}

async function pavingTexture(hue, saturation, lightness, rest) {
  const size = 1024
  const texture = canvas(size, size, (ctx) => {
    ctx.fillStyle = '#7d8486'
    ctx.fillRect(0, 0, size, size)
    const slab = size / 6
    for (let r = 0; r < 6; r++) {
      for (let c = -1; c < 6; c++) {
        // The slab cut by the left edge comes back at the right, so the tile repeats without a seam.
        const shade = c === -1 ? 0 : (r * 7 + c * 5) % 6
        ctx.fillStyle = `hsl(${hue + shade * 2} ${saturation + shade}% ${lightness - 5 + ((shade * 5) % 6) * 2}%)`
        ctx.fillRect((c + (r % 2) / 2) * slab + 1.5, r * slab + 1.5, slab - 3, slab - 3)
        if (c === 5 && r % 2) {
          ctx.fillStyle = `hsl(${hue} ${saturation}% ${lightness - 5}%)`
          ctx.fillRect(5.5 * slab + 1.5, r * slab + 1.5, slab / 2, slab - 3)
        }
      }
    }
  })
  const ctx = texture.image.getContext('2d')
  const rnd = random(12)
  for (let i = 0; i < 9000; i++) {
    if (i % 500 === 0) await rest()
    ctx.fillStyle = `rgb(0 0 0 / ${rnd() * 0.05})`
    ctx.fillRect(rnd() * size, rnd() * size, 3 + rnd() * 9, 2 + rnd() * 4)
  }
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(1 / 4.8, 1 / 4.8)
  texture.anisotropy = 8
  return texture
}

// Ribs that guide a cane, on 45 cm tiles.
// Red paint coming off an old plastered wall: grey patches and a few cracks. 4 m long, and repeats without a seam.
function peelingTexture() {
  const [w, h] = [2048, 420]
  const texture = canvas(w, h, (ctx) => {
    const rnd = random(77)
    ctx.fillStyle = '#bb5048'
    ctx.fillRect(0, 0, w, h)
    const blot = (x, y, r, color) => {
      ctx.fillStyle = color
      for (const shift of [-w, 0, w]) {
        ctx.beginPath()
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * Math.PI * 2
          const k = r * (0.7 + 0.17 * Math.sin(a * 2 + x) + 0.13 * Math.sin(a * 5 + y) + 0.07 * Math.sin(a * 9 + x * 3))
          ctx.lineTo(x + shift + Math.cos(a) * k * 1.5, y + Math.sin(a) * k)
        }
        ctx.fill()
      }
    }
    for (let i = 0; i < 70; i++) blot(rnd() * w, rnd() * h, 30 + rnd() * 80, `rgba(${rnd() < 0.5 ? '214,98,84' : '160,54,48'},0.16)`)
    // Most of the paint is gone near the ground.
    for (let i = 0; i < 85; i++) {
      const [x, y, r] = [rnd() * w, h - rnd() ** 1.7 * h * 0.95, 6 + rnd() ** 2 * 30]
      blot(x, y, r * 1.18, '#d9857a')
      blot(x, y, r, rnd() < 0.7 ? '#a39a8c' : '#8c8478')
    }
    ctx.strokeStyle = 'rgba(58,34,30,0.75)'
    for (const start of [190, 640, 1130, 1420, 1830]) {
      let x = start
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(x, 0)
      for (let y = 0; y <= h; y += 22) ctx.lineTo((x += (rnd() - 0.5) * 22), y)
      ctx.stroke()
    }
  })
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function tactileTexture() {
  const texture = canvas(256, 256, (ctx) => {
    ctx.fillStyle = '#c1935c'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#d9b07a'
      ctx.fillRect(12 + i * 41, 8, 24, 240)
      ctx.fillStyle = '#8f6a3f'
      ctx.fillRect(36 + i * 41, 8, 5, 240)
    }
    ctx.fillStyle = '#80603b'
    ctx.fillRect(0, 0, 256, 3)
  })
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(1 / 0.45, 1 / 0.45)
  texture.anisotropy = 8
  return texture
}

// The flowing painted bands on the end wall of the boys' hostel, on a white strip at the left.
export function muralTexture() {
  const [w, h] = [768, 3840]
  const [orange, blue, navy, magenta, crimson] = ['#f09a00', '#0f8fd4', '#14236e', '#ab1f80', '#86102f']
  const texture = canvas(w, h, (ctx) => {
    ctx.scale(w / 512, h / 2560)
    ctx.fillStyle = '#f4f2ea'
    ctx.fillRect(0, 0, 512, 2560)
    // Smooth line through the points
    const through = (points) => {
      for (let k = 0; k < points.length - 1; k++) {
        const [a, b, c, d] = [points[Math.max(0, k - 1)], points[k], points[k + 1], points[Math.min(points.length - 1, k + 2)]]
        ctx.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1])
      }
    }
    const edge = [[500, 0], [250, 110], [165, 260], [190, 420], [110, 600], [45, 760], [150, 900], [235, 1060], [190, 1260], [85, 1440], [40, 1580], [120, 1740], [240, 1900], [265, 2040], [185, 2200], [165, 2360], [230, 2560]]
    const region = (points, inset) => {
      ctx.beginPath()
      const moved = points.map(([x, y]) => [x + inset, y])
      ctx.moveTo(...moved[0])
      through(moved)
      ctx.lineTo(560, moved.at(-1)[1])
      ctx.lineTo(560, moved[0][1])
      ctx.closePath()
    }
    // A band that fills the space between an upper and a lower curve
    const band = (color, upper, lower) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(...upper[0])
      through(upper)
      const back = [...lower].reverse()
      ctx.lineTo(...back[0])
      through(back)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = crimson
    region(edge, 0)
    ctx.fill()
    ctx.save()
    region(edge, 50)
    ctx.clip()
    ctx.fillStyle = orange
    ctx.fillRect(0, 0, 512, 2560)
    // Blue runs down the inside of the edge
    ctx.fillStyle = blue
    ctx.fillRect(0, 0, 512, 520)
    band(blue, [[60, 820], [260, 900], [330, 1010], [300, 1200], [190, 1420]], [[0, 820], [40, 1000], [60, 1200], [60, 1420]])
    band(blue, [[90, 1700], [330, 1880], [350, 2010], [300, 2130], [225, 2230]], [[0, 1700], [60, 1900], [100, 2050], [120, 2230]])
    band(orange, [[150, 330], [330, 170], [512, 20]], [[150, 400], [350, 260], [512, 130]])
    band(navy, [[130, 430], [340, 290], [512, 210]], [[130, 500], [350, 380], [512, 330]])
    band(magenta, [[60, 660], [250, 440], [512, 320]], [[60, 780], [280, 780], [512, 800]])
    band(navy, [[60, 720], [280, 610], [512, 560]], [[60, 770], [290, 670], [512, 650]])
    band(navy, [[40, 740], [270, 780], [400, 850], [512, 870]], [[40, 850], [240, 890], [390, 1000], [512, 1010]])
    band(crimson, [[80, 780], [260, 820], [400, 900]], [[80, 800], [250, 850], [400, 900]])
    band(navy, [[50, 1500], [210, 1440], [370, 1530], [512, 1560]], [[50, 1610], [220, 1570], [370, 1660], [512, 1680]])
    band(magenta, [[50, 1600], [220, 1560], [370, 1655], [512, 1675]], [[50, 1690], [220, 1760], [370, 1960], [512, 2040]])
    band(navy, [[50, 1670], [210, 1730], [360, 1920], [512, 2000]], [[50, 1720], [190, 1800], [340, 2030], [512, 2120]])
    ctx.restore()
  })
  texture.colorSpace = SRGBColorSpace
  return texture
}

export function signTexture(w, h, background, draw) {
  const texture = canvas(w, h, (ctx) => {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, w, h)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    draw(ctx, w, h)
  })
  texture.colorSpace = SRGBColorSpace
  return texture
}

// Which kind of wear each material gets; see surface.js. Lamps, lettering and clear glass stay clean; water has its own, see water.js.
const SURFACES = {
  brick: ['brick', 'warmBrick'],
  plaster: ['white', 'band', 'pinkWall', 'maroon', 'grey', 'whitewash', 'balcony', 'basin', 'peeling'],
  paintedWall: ['yellow', 'hostel', 'quarters', 'cream'],
  concrete: ['concrete', 'capstone', 'cast', 'castStone', 'roofDeck'],
  ceiling: ['ceiling'],
  asphalt: ['asphalt'],
  road: ['road', 'yardSlab'],
  slabs: ['paving', 'rosePaving', 'porch'],
  tiles: ['pinkPaving', 'step', 'riser'],
  tactile: ['tactile'],
  statue: ['plasterWhite'],
  polished: ['veined', 'marble', 'statue', 'plinth', 'granite', 'stone'],
  roughStone: ['creamStone', 'pebble', 'slate'],
  clay: ['terracotta', 'tileRoof'],
  paint: ['carPaint', 'tailLamp', 'headLamp', 'paint', 'redPaint', 'blue', 'orange', 'barricade', 'dark', 'bookCover', 'hall', 'lampShade', 'lettering', 'emblem', 'gateEmblem', 'books'],
  roadPaint: ['line', 'kerbLight', 'kerbDark'],
  paintedMetal: ['gate', 'frame', 'green', 'brown', 'rust', 'shutter', 'pole', 'beam', 'black', 'slat', 'seatRed', 'canopy', 'redRoof', 'shedRoof'],
  bareMetal: ['steel', 'silver', 'gold', 'bronze'],
  glazing: ['carGlass', 'clearGlass', 'glass', 'staffed', 'teal', 'curtain', 'pane'],
  wood: ['wood', 'teak'],
  bark: ['bark', 'paleBark'],
  cloth: ['net', 'chair'],
  soil: ['soil'],
  turf: ['grass', 'lawn', 'turf', 'turfDark'],
  // Lamps and glass that stay clean
  clean: ['garland', 'caseBack', 'tailOn', 'headOn', 'lamp', 'flood', 'solar', 'pool', 'poolLine'],
  foliage: ['leaf', 'leafDense', 'blade', 'flower', 'marigold', 'fallen', 'crown'],
}

// Windows seen from outside in the evening. Rooms are told apart by their number (see kit.js) and by storey.
// share: how many are lit; bright: how bright a lit room looks; room: its width and height in metres, for wide glass
const PANES = {
  glass: { share: 0.42, bright: 0.5, room: [5, 4.2] },
  pane: { share: 0.3, bright: 0.48, room: [5, 4.2] },
  teal: { share: 0.4, bright: 0.45, room: [6, 4.2] },
  curtain: { share: 0.45, bright: 0.38, room: [3.4, 3.7] },
  staffed: { share: 1, bright: 0.6, room: [5, 4.2] },
  hall: { share: 0.9, bright: 0.24, room: [8, 3.05], hall: true },
}

// Breaks the smooth surface of a tree crown into clumps of leaves, which catch the light one by one.
function foliated(material) {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader) => {
    before(shader)
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', /* glsl */ `
        float crownHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        // Soft noise with its slope: value in x, slope in yzw
        vec4 crownNoise(vec3 p) {
          vec3 i = floor(p), w = fract(p);
          vec3 u = w * w * (3.0 - 2.0 * w), du = 6.0 * w * (1.0 - w);
          float a = crownHash(i), b = crownHash(i + vec3(1, 0, 0)), c = crownHash(i + vec3(0, 1, 0)), d = crownHash(i + vec3(1, 1, 0));
          float e = crownHash(i + vec3(0, 0, 1)), f = crownHash(i + vec3(1, 0, 1)), g = crownHash(i + vec3(0, 1, 1)), h = crownHash(i + vec3(1, 1, 1));
          float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + g, k6 = a - b - e + f, k7 = -a + b + c - d + e - f - g + h;
          return vec4(a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
            du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
        }
        void main() {`)
      .replace('#include <normal_fragment_begin>', /* glsl */ `#include <normal_fragment_begin>
        {
          float far = length(vViewPosition);
          vec4 clump = crownNoise(vSurfacePosition * vec3(0.95, 1.2, 0.95));
          vec4 twig = crownNoise(vSurfacePosition * 2.7);
          float fine = 1.0 - smoothstep(60.0, 260.0, far);
          vec3 slope = clump.yzw * 0.62 + twig.yzw * 0.55 * fine;
          normal = normalize(normal - (viewMatrix * vec4(slope, 0.0)).xyz);
          float deep = clump.x * 0.65 + mix(0.5, twig.x, fine) * 0.35;
          diffuseColor.rgb *= mix(0.3, 1.62, smoothstep(0.15, 0.85, deep));
        }`)
  }
  material.customProgramCacheKey = () => 'crown'
}

export async function createMaterials(textures, rest) {
  const scanned = (name, metres, options = {}) => {
    const set = {}
    for (const [slot, kind] of [['map', 'color'], ['normalMap', 'normal']]) {
      const t = textures[`${name}-${kind}`].clone()
      t.wrapS = t.wrapT = RepeatWrapping
      t.repeat.set(1 / metres, 1 / metres)
      t.anisotropy = 8
      if (kind === 'color') t.colorSpace = SRGBColorSpace
      set[slot] = t
    }
    return new MeshStandardMaterial({ ...set, roughness: ROUGHNESS[name], ...options })
  }
  const plain = (color, roughness = 0.7, metalness = 0, extra = {}) =>
    new MeshStandardMaterial({ color, roughness, metalness, ...extra })
  textures.emblem.colorSpace = SRGBColorSpace
  textures.emblem.anisotropy = 8
  // Drawing these takes a while, so the page goes on in between.
  const drawn = {}
  const draw = { brick: brickTexture, paving: () => pavingTexture(200, 9, 66, rest), rosePaving: () => pavingTexture(8, 9, 58, rest), tactile: tactileTexture, veined: veinedTexture, peeling: peelingTexture, jubilee: jubileeTexture }
  for (const [name, make] of Object.entries(draw)) {
    await rest()
    drawn[name] = await make()
  }
  await rest()
  await readyWeather(rest)
  await rest()
  const { brick } = drawn
  const foliage = (extra = {}) => Object.assign(new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.62, ...extra }), { defines: { STANDARD: '', LEAF: '' } }) // LEAF: see lighting.js

  const m = {
    asphalt: scanned('asphalt', 5, { color: '#c4c4c2' }),
    road: scanned('concrete', 6, { color: new Color(1.75, 1.85, 2.05), normalScale: new Vector2(0.5, 0.5) }),
    yardSlab: scanned('plaster', 3.5, { color: '#c8bba3', roughness: 0.9 }),
    paving: new MeshStandardMaterial({ map: drawn.paving, roughness: 0.76 }),
    rosePaving: new MeshStandardMaterial({ map: drawn.rosePaving, roughness: 0.76 }),
    pinkPaving: scanned('plaster', 3, { color: '#c98a7d', roughness: 0.78 }),
    tactile: new MeshStandardMaterial({ map: drawn.tactile, roughness: 0.72 }),
    step: scanned('plaster', 2.4, { color: '#d9c3b0', roughness: 0.74 }),
    riser: scanned('plaster', 2.4, { color: '#96463a', roughness: 0.8 }),
    marble: plain('#dcd3cc', 0.42),
    veined: new MeshStandardMaterial({ map: drawn.veined, roughness: 0.5, envMapIntensity: 0.7 }),
    creamStone: scanned('plaster', 1.1, { color: '#fff0e0', roughness: 0.88 }),
    pinkWall: scanned('plaster', 3, { color: '#d9b1a3' }),
    maroon: scanned('plaster', 3, { color: '#7d2a33' }),
    grey: scanned('plaster', 3, { color: '#9a9ea2' }),
    curtain: plain('#5fb3cf', 0.07, 0.6, { envMapIntensity: 1.3 }),
    slat: plain('#d4492f', 0.5),
    cast: plain('#e9e0cb', 0.55),
    // Pale cast stone of the seats by the Wisdom Tree
    seatRed: plain('#b32a26', 0.55),
    castStone: plain('#cfcbc0', 0.74),
    peeling: new MeshStandardMaterial({ map: drawn.peeling, roughness: 0.86 }),
    teal: plain('#4fa3ae', 0.1, 0.45, { envMapIntensity: 1.3 }),
    basin: plain('#4c6a5f', 0.6),
    blue: plain('#2467b3', 0.6),
    gold: plain('#b98a3a', 0.34, 1),
    bronze: plain('#6b513a', 0.42, 1),
    concrete: scanned('plaster', 2.4, { color: '#cfccc3', roughness: 0.86 }),
    white: scanned('plaster', 3, { color: '#f0efe9' }),
    band: scanned('plaster', 3, { color: '#cfd8d3' }),
    yellow: scanned('plaster', 4, { color: '#f0cb78' }),
    hostel: scanned('plaster', 4, { color: '#f6e6bb' }),
    quarters: scanned('plaster', 4, { color: '#fbe9b2' }),
    balcony: plain('#8f9bad', 0.75),
    cream: scanned('plaster', 4, { color: '#ecd3a0' }),
    grass: scanned('grass', 4, { normalScale: new Vector2(1.25, 1.25), color: new Color(0.6, 0.86, 0.3), vertexColors: true }),
    // Mown and watered; fully rough, or the low view across it washes out against the sky.
    lawn: scanned('grass', 5, { normalScale: new Vector2(1.25, 1.25), color: new Color(0.44, 1.62, 0.05), roughness: 1, envMapIntensity: 0.5, vertexColors: true }),
    paint: plain('#f4f3ee', 0.48),
    net: plain('#1f7a4c', 0.95),
    turf: scanned('grass', 4, { normalScale: new Vector2(1.25, 1.25), color: new Color(0.52, 0.86, 0.26) }),
    turfDark: scanned('grass', 4, { normalScale: new Vector2(1.25, 1.25), color: new Color(0.4, 0.72, 0.2) }),
    bark: scanned('bark', 1.2, { color: '#b5a48d' }),
    paleBark: scanned('bark', 1.7, { color: new Color(2.3, 2.1, 1.8), normalScale: new Vector2(0.45, 0.45) }),
    teak: scanned('wood', 1.5, { color: new Color(1.35, 0.62, 0.26), roughness: 0.46 }),
    wood: scanned('wood', 1.5, { color: '#e8bd86' }),
    brick: new MeshStandardMaterial({ map: brick, roughness: 0.84 }),
    // The same tiles in the brighter red of the school blocks
    warmBrick: new MeshStandardMaterial({ map: brick, color: new Color(1.8, 1.95, 1.5), roughness: 0.86 }),
    whitewash: scanned('plaster', 3, { color: new Color(1.5, 1.55, 1.62), roughness: 0.9 }),
    pane: plain('#6fa9b5', 0.07, 0.5, { envMapIntensity: 1.2 }),
    statue: plain('#efebe4', 0.4),
    garland: plain('#c4262c', 0.75),
    plinth: plain('#8a4f43', 0.3),
    granite: plain('#b0523f', 0.34),
    emblem: new MeshStandardMaterial({ map: textures.emblem, color: '#cfcfcf', roughness: 0.5, envMapIntensity: 0.6 }),
    // The emblem over the main gate shines a little in the evening. See TIMES in lighting.js.
    gateEmblem: new MeshStandardMaterial({ map: textures.emblem, emissiveMap: textures.emblem, emissive: '#ffffff', emissiveIntensity: 0, color: '#bcbcbc', roughness: 0.6, envMapIntensity: 0.45 }),
    // Painted sheet and clay tiles on the canteen
    redRoof: plain('#a33a2c', 0.5, 0, { side: DoubleSide }),
    tileRoof: scanned('plaster', 1.6, { color: '#b7664a', roughness: 0.86 }),
    terracotta: plain('#b4573a', 0.88),
    redPaint: plain('#8f2023', 0.52),
    kerbLight: plain('#e9e8e2', 0.74),
    kerbDark: plain('#1d1e1f', 0.7),
    jubilee: new MeshStandardMaterial({ ...sameMap(drawn.jubilee), alphaTest: 0.5, roughness: 0.45, emissive: '#ffffff', emissiveIntensity: 0, side: DoubleSide }),
    lettering: plain('#ffffff', 0.45, 0, { emissive: '#ffffff', emissiveIntensity: 0.25 }),
    line: plain('#eceae2', 0.66),
    steel: plain('#dadee2', 0.2, 1, { side: DoubleSide, envMapIntensity: 1.35 }),
    silver: plain('#c3c7c8', 0.4, 1),
    frame: plain('#45b08c', 0.42),
    green: plain('#1c6b46', 0.44),
    brown: plain('#4b3429', 0.5),
    rust: plain('#6b3b31', 0.68),
    shutter: plain('#5e2433', 0.46),
    gate: plain('#17191b', 0.4),
    pole: plain('#4b5257', 0.48),
    beam: plain('#616d73', 0.5),
    capstone: scanned('plaster', 2.4, { color: '#c9b48c' }),
    plasterWhite: plain('#f4f3ee', 0.62),
    pebble: scanned('plaster', 1.2, { color: '#cbbfa8', roughness: 0.72 }),
    slate: scanned('plaster', 1.2, { color: '#4d5254', roughness: 0.66 }),
    lampShade: plain('#f3ead2', 0.35, 0, { emissive: '#f3ead2', emissiveIntensity: 0.15 }),
    soil: scanned('plaster', 2.4, { color: '#8a6848', roughness: 0.98 }),
    orange: plain('#e2701d', 0.6),
    marigold: plain('#f2a516', 0.7, 0, { side: DoubleSide }),
    black: plain('#191a1b', 0.5),
    dark: plain('#23282b', 0.42),
    bookCover: plain('#14141c', 0.38),
    // Open stairs, passages and doorways: dark by day, lit in the evening
    hall: plain('#23282b', 0.42),
    barricade: plain('#f0a500', 0.46),
    glass: plain('#2f4a4c', 0.06, 0.6, { envMapIntensity: 1.4 }),
    // The same glass where somebody is always on duty
    staffed: plain('#2f4a4c', 0.06, 0.6, { envMapIntensity: 1.4 }),
    clearGlass: plain('#cfe3e0', 0.05, 0.1, { transparent: true, opacity: 0.22 }),
    // A clean display case: nothing but a faint edge of light
    caseGlass: plain('#eaf4f4', 0.05, 0, { transparent: true, opacity: 0.07 }),
    caseBack: plain('#4f7f8f', 0.35),
    carPaint: plain('#ffffff', 0.26, 0, { envMapIntensity: 1.15 }),
    carGlass: plain('#27343a', 0.06, 0.45, { envMapIntensity: 1.5 }),
    tailLamp: plain('#a3151a', 0.2),
    headLamp: plain('#aeb6ba', 0.12, 0.5),
    // The same on cars that drive
    tailOn: plain('#a3151a', 0.2, 0, { emissive: '#ff1c14', emissiveIntensity: 0 }),
    headOn: plain('#dfe4e6', 0.12, 0, { emissive: '#fff1d6', emissiveIntensity: 0 }),
    canopy: plain('#d9cdb0', 0.7, 0, { side: DoubleSide }),
    stone: plain('#4c5a55', 0.24),
    ceiling: plain('#eceae4', 0.9),
    // Tubes and ceiling panels that are on all day
    lamp: plain('#ffffff', 1, 0, { emissive: '#fff4dc', emissiveIntensity: 2.4 }),
    // Glass of the floodlights
    flood: plain('#e8eaea', 0.2, 0, { emissive: '#fff3df', emissiveIntensity: 0 }),
    chair: plain('#8c1536', 0.9),
    leaf: foliage(),
    leafDense: foliage({ side: DoubleSide, roughness: 0.74 }),
    blade: foliage({ side: FrontSide, roughness: 0.9 }),
    flower: plain('#ffffff', 0.75, 0, { side: DoubleSide }),
    books: plain('#ffffff', 0.7),
    fallen: plain('#ffffff', 0.9, 0, { side: DoubleSide }),
  }
  Object.assign(m, {
    // For the view from the air
    roofDeck: scanned('plaster', 3.4, { color: '#a49c90', roughness: 0.92 }),
    solar: plain('#17305e', 0.22, 0.35),
    shedRoof: plain('#c4372b', 0.62),
    pool: plain('#3fb4d0', 0.12),
    poolLine: plain('#1d5f86', 0.4),
    farWater: plain('#41616b', 0.75, 0, { envMapIntensity: 0.35 }),
    cityWall: plain('#ffffff', 0.95),
    crown: foliage({ side: FrontSide, roughness: 0.95 }),
    canopyLand: new MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.7 }),
  })
  for (const [name, look] of Object.entries(PANES)) m[name].userData.panes = look
  // The library's porch and the seats along the path: the slabs of the main path in a warmer stone, on the same picture
  m.porch = new MeshStandardMaterial({ map: m.paving.map, color: '#f3e2cf', roughness: 0.6 })
  for (const [kind, names] of Object.entries(SURFACES)) for (const name of names) weather(m[name], kind)
  foliated(m.crown)
  return m
}
