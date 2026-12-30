import { lifeTime } from './life'
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector2, Vector3, Vector4 } from 'three'
import { random } from './kit'
import { withLamps } from './lamps'

// Procedural wear and relief for every surface of the campus. One small noise texture, made here in code, is laid over
// the scene by position in metres, so it runs on across joins and does not repeat along with the material's
// own texture. Each kind of surface below sets how large, how strong and in which colour its variation is.
//
// Relief bends the light only; no shape is changed. Its heights are real ones, in metres, so a wall looks as
// rough from one metre as from ten, and the relief fades by itself where it gets too fine to see.

const SIZE = 256
const PATCHES = 4 // patches across one tile of the noise
const GRAINS = 32 // grains across one tile of the noise

// Perlin noise that repeats after `cells`, summed over octaves.
async function layer(cells, octaves, seed, rest) {
  const out = new Float32Array(SIZE * SIZE)
  const rnd = random(seed)
  let weight = 1
  for (let o = 0; o < octaves; o++) {
    const n = cells * 2 ** o
    const angles = Float32Array.from({ length: n * n }, () => rnd() * Math.PI * 2)
    const [gx, gy] = [angles.map(Math.cos), angles.map(Math.sin)]
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)
    for (let j = 0; j < SIZE; j++) {
      if (j % 32 === 0) await rest()
      const y = ((j + 0.5) / SIZE) * n
      const y0 = Math.floor(y)
      const [fy, r0, r1] = [y - y0, y0 * n, ((y0 + 1) % n) * n]
      const v = fade(fy)
      for (let i = 0; i < SIZE; i++) {
        const x = ((i + 0.5) / SIZE) * n
        const x0 = Math.floor(x)
        const x1 = (x0 + 1) % n
        const fx = x - x0
        const u = fade(fx)
        const a = gx[r0 + x0] * fx + gy[r0 + x0] * fy
        const b = gx[r0 + x1] * (fx - 1) + gy[r0 + x1] * fy
        const c = gx[r1 + x0] * fx + gy[r1 + x0] * (fy - 1)
        const d = gx[r1 + x1] * (fx - 1) + gy[r1 + x1] * (fy - 1)
        out[j * SIZE + i] += weight * (a + (b - a) * u + (c + (d - c) * u - a - (b - a) * u) * v)
      }
    }
    weight *= 0.52
  }
  return out
}

// Red: patches. Green: a second, unrelated set of patches. Blue: grain. Alpha: patches of wear, which change how
// a surface shines without changing its colour.
async function noiseTexture(rest) {
  const data = new Uint8Array(SIZE * SIZE * 4).fill(255)
  for (const [channel, kind] of [[PATCHES, 5, 21], [PATCHES, 5, 34], [GRAINS, 2, 55], [PATCHES, 5, 68]].entries()) {
    const values = await layer(...kind, rest)
    // Centred on the middle, so that on average a surface keeps the colour it was given
    const mean = values.reduce((s, v) => s + v, 0) / values.length
    const spread = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length)
    values.forEach((v, i) => {
      data[i * 4 + channel] = Math.max(0, Math.min(255, 127.5 + ((v - mean) / spread) * 46))
    })
  }
  return tiled(data)
}

function tiled(data) {
  const texture = new DataTexture(data, SIZE, SIZE)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

// Slopes rather than heights, which the graphics card can blend smoothly and read in one go.
// Red and green: fine relief, across and along. Blue and alpha: broad unevenness.
const FINE = 32
const BROAD = 6
const STEEPEST = 3.5 // slopes beyond this many times the usual are cut off
async function reliefTexture(rest) {
  const data = new Uint8Array(SIZE * SIZE * 4)
  const scale = []
  for (const [k, kind] of [[FINE, 2, 89], [BROAD, 4, 144]].entries()) {
    const h = await layer(...kind, rest)
    const spread = Math.sqrt(h.reduce((sum, v) => sum + v * v, 0) / h.length)
    const at = (i, j) => h[((j + SIZE) % SIZE) * SIZE + ((i + SIZE) % SIZE)] / spread
    const slopes = new Float32Array(h.length * 2)
    for (let j = 0; j < SIZE; j++) {
      if (j % 32 === 0) await rest()
      for (let i = 0; i < SIZE; i++) {
        slopes[(j * SIZE + i) * 2] = ((at(i + 1, j) - at(i - 1, j)) * SIZE) / 2
        slopes[(j * SIZE + i) * 2 + 1] = ((at(i, j + 1) - at(i, j - 1)) * SIZE) / 2
      }
    }
    const most = STEEPEST * Math.sqrt(slopes.reduce((sum, v) => sum + v * v, 0) / slopes.length)
    slopes.forEach((v, i) => {
      data[(i >> 1) * 4 + k * 2 + (i & 1)] = Math.max(0, Math.min(255, 127.5 + (v / most) * 127.5))
    })
    scale.push(most)
    await rest()
  }
  return { texture: tiled(data), scale }
}

// patch, grain   size of the variation in metres
// streak         how far patches are drawn out down a wall, as rain does
// tone           light and dark of [patches, grain]
// warm           drift between a warmer and a cooler shade
// rough          drift in roughness: [wear, grain, on the marks set by `stain`, from one brick or slab to the next].
//                Added to the material's own roughness; below zero means polished, as where tyres run
// pores          [strength, average brightness of the texture]: dark pores are rougher than the raised, rubbed parts
// stain          [red, green, blue, strength, how rare 0-1] of the marks that show only here and there
// splash         dust thrown up on the foot of a wall
// unit           difference from one brick or slab to the next, with [columns, rows] of the texture in `cells`
// relief         [tile, fine, broad]: size of the pattern, height of the fine grain (a 32nd of the tile across)
//                and of the broad unevenness (a 6th of it). Kinds without it are smooth: glass, paint, polished stone,
//                bare metal, and grass, whose scanned texture already has relief
// joint          [depth, half width, tilt]: grooves between the `cells`, and how unevenly each piece was laid
// size           of the texture in metres, for kinds with `cells`; bond: every other row is shifted by half
const KINDS = {
  brick: { patch: 1.7, grain: 0.012, streak: 1.8, tone: [0.2, 0.13], warm: 0.06, rough: [0.11, 0.08, 0.1, 0.13], stain: [1.38, 1.36, 1.34, 0.7, 0.62], splash: 0.6, unit: 0.36, cells: [4, 16], size: 1.15, bond: true, joint: [0.0065, 0.008, 0.055], relief: [0.55, 0.0004, 0.0012] },
  plaster: { patch: 1.5, grain: 0.03, streak: 3.4, tone: [0.14, 0.08], warm: 0.03, rough: [0.1, 0.07, 0.07, 0], stain: [0.74, 0.73, 0.68, 0.8, 0.55], splash: 0.6, relief: [1.1, 0.0006, 0.0018] },
  paintedWall: { patch: 1.5, grain: 0.03, streak: 3.4, tone: [0.075, 0.05], warm: 0.03, rough: [0.1, 0.07, 0.07, 0], stain: [0.88, 0.85, 0.76, 0.6, 0.6], splash: 0.6, relief: [1.1, 0.0005, 0.0015], pale: true },
  concrete: { patch: 0.9, grain: 0.018, streak: 2, tone: [0.16, 0.11], warm: 0.03, rough: [0.1, 0.08, 0.08, 0], stain: [0.76, 0.76, 0.72, 0.7, 0.57], splash: 0.55, relief: [0.8, 0.0008, 0.0026] },
  ceiling: { patch: 1.8, grain: 0.02, tone: [0.03, 0.015], warm: 0.012, rough: [0.03, 0.02, 0, 0], relief: [1.2, 0.00016, 0.0008] },
  asphalt: { patch: 2.4, grain: 0.014, tone: [0.15, 0.15], warm: 0.025, rough: [0.07, 0.07, -0.14, 0], pores: [0.5, 0.227], stain: [0.7, 0.7, 0.72, 0.7, 0.59], relief: [0.42, 0.0011, 0.0018] },
  road: { patch: 3.1, grain: 0.022, tone: [0.13, 0.08], warm: 0.035, rough: [0.07, 0.05, -0.09, 0], pores: [0.35, 0.172], stain: [0.77, 0.75, 0.71, 0.7, 0.57], relief: [0.6, 0.0009, 0.0028] },
  slabs: { patch: 2.2, grain: 0.016, tone: [0.12, 0.1], warm: 0.035, rough: [0.12, 0.08, 0.1, 0.1], stain: [0.8, 0.79, 0.75, 0.6, 0.58], unit: 0.17, cells: [6, 6], size: 4.8, bond: true, joint: [0.006, 0.012, 0.018], relief: [0.5, 0.00034, 0.0008] },
  tiles: { patch: 1.3, grain: 0.012, tone: [0.1, 0.06], warm: 0.025, rough: [0.08, 0.05, 0.08, 0], stain: [0.8, 0.78, 0.73, 0.6, 0.57], relief: [0.5, 0.00018, 0.0004] },
  tactile: { patch: 1.3, grain: 0.012, tone: [0.06, 0.05], warm: 0.02, rough: [0.07, 0.05, 0.08, 0.03], stain: [0.8, 0.78, 0.73, 0.5, 0.58], unit: 0.03, cells: [6, 1], size: 0.45, joint: [0.0035, 0.012, 0.004], relief: [0.5, 0.00016, 0.0003] },
  statue: { patch: 0.5, grain: 0.008, tone: [0.04, 0.02], warm: 0.012, rough: [0.07, 0.03, 0, 0], relief: [0.35, 0.00008, 0.0005] },
  polished: { patch: 0.55, grain: 0.007, tone: [0.09, 0.14], warm: 0.03, rough: [0.08, 0.025, 0, 0] },
  roughStone: { patch: 0.35, grain: 0.012, tone: [0.13, 0.09], warm: 0.03, rough: [0.09, 0.06, 0, 0], relief: [0.35, 0.0003, 0.0016] },
  clay: { patch: 0.22, grain: 0.006, tone: [0.16, 0.11], warm: 0.035, rough: [0.09, 0.06, 0.07, 0], stain: [1.22, 1.24, 1.26, 0.5, 0.62], relief: [0.3, 0.0003, 0.001] },
  paint: { patch: 0.7, grain: 0.01, tone: [0.05, 0.02], warm: 0.016, rough: [0.08, 0.03, 0, 0] },
  roadPaint: { patch: 0.4, grain: 0.012, tone: [0.1, 0.07], warm: 0.025, rough: [0.08, 0.05, 0.14, 0], stain: [0.72, 0.7, 0.66, 0.6, 0.62], relief: [0.42, 0.0004, 0.0007] },
  paintedMetal: { patch: 0.45, grain: 0.005, streak: 2.2, tone: [0.075, 0.03], warm: 0.02, rough: [0.1, 0.04, 0.18, 0], stain: [0.9, 0.87, 0.82, 0.4, 0.62] },
  bareMetal: { patch: 0.6, grain: 0.006, streak: 4, tone: [0.1, 0.06], warm: 0.014, rough: [0.13, 0.09, 0.09, 0], stain: [0.86, 0.86, 0.85, 0.4, 0.58] },
  glazing: { patch: 1.1, grain: 0.02, streak: 2.4, tone: [0.035, 0], warm: 0.01, rough: [0.025, 0.01, 0.09, 0], stain: [1.2, 1.18, 1.14, 0.2, 0.6] },
  wood: { patch: 0.35, grain: 0.006, streak: 2, tone: [0.12, 0.07], warm: 0.03, rough: [0.06, 0.04, 0, 0], pores: [1.4, 0.235], relief: [0.4, 0.0001, 0.0003] },
  bark: { patch: 0.4, grain: 0.012, streak: 2.5, tone: [0.1, 0.06], warm: 0.025, rough: [0.04, 0.03, 0, 0], relief: [0.4, 0.0006, 0.0032] },
  cloth: { patch: 0.6, grain: 0.004, tone: [0.07, 0.05], warm: 0.012, rough: [0.04, 0.03, 0, 0], relief: [0.16, 0.0001, 0.0003] },
  soil: { patch: 0.5, grain: 0.025, tone: [0.12, 0.12], warm: 0.03, rough: [0.03, 0.03, 0, 0], relief: [0.6, 0.0016, 0.006] },
  turf: { patch: 3.6, grain: 0.05, tone: [0.12, 0.09], warm: 0.07, rough: [0.05, 0.03, 0.04, 0], stain: [1.16, 1.02, 0.9, 0.5, 0.64] },
  clean: { patch: 1, tone: [0, 0], warm: 0, rough: [0, 0, 0, 0] },
  foliage: { patch: 1.3, tone: [0.26, 0], warm: 0.1, rough: [0.09, 0, 0, 0], coarse: true },
}

const VERTEX = /* glsl */ `
#include <begin_vertex>
vec4 surfacePosition = vec4(transformed, 1.0);
vec3 surfaceNormal = objectNormal;
#ifdef USE_INSTANCING
  surfacePosition = instanceMatrix * surfacePosition;
  surfaceNormal = mat3(instanceMatrix) * surfaceNormal;
#endif
vSurfacePosition = surfacePosition.xyz;
vSurfaceNormal = surfaceNormal;`

// A light wind. Leaves move more the higher they hang, neighbours nearly together; roots and trunks stay where they are.
// Pennants, which are held above and below, fill and fall slack in between. Shadows keep still: they are not redrawn.
export const WIND = /* glsl */ `
#include <project_vertex>
#ifndef SWAY
if (pennant > 0.5)
#endif
{
  vec3 at = vSurfacePosition;
  float gust = 0.65 + 0.35 * sin(lifeTime * 0.47 + at.x * 0.04 + at.z * 0.03);
  #ifndef SWAY
    float belly = sin(3.14159 * uv.y) * (sin(lifeTime * 1.7 + at.x * 1.3 + at.z * 0.7) + 0.4 * sin(lifeTime * 4.3 + at.y * 3.0 + at.z));
    vec3 push = vec3(0.012, 0.0, 0.075) * belly * gust;
  #else
    float lift = smoothstep(0.2, 0.8, at.y) * (0.012 + 0.06 * smoothstep(2.0, 10.0, at.y));
    vec3 push = lift * gust * vec3(
      sin(lifeTime * 1.3 + at.x * 0.35 + at.z * 0.2) + 0.4 * sin(lifeTime * 3.1 + at.x * 1.7 + at.y * 1.3),
      0.3 * sin(lifeTime * 2.3 + at.z * 1.9),
      0.6 * cos(lifeTime * 1.1 + at.z * 0.4) + 0.35 * sin(lifeTime * 3.7 + at.z * 1.5 + at.y));
  #endif
  mvPosition.xyz += (viewMatrix * vec4(push, 0.0)).xyz;
  gl_Position = projectionMatrix * mvPosition;
}`

const HEAD = /* glsl */ `
varying vec3 vSurfacePosition;
varying vec3 vSurfaceNormal;
uniform sampler2D noiseMap;
uniform vec4 noiseSize;  // patches and grains per metre, streak, relief tiles per metre
uniform vec3 noiseTone;  // patch, grain, warm
uniform vec4 noiseRough; // wear, grain, marks, units
uniform vec3 noiseFoot;  // strength of the pores, their average, dust at the foot of a wall
uniform vec4 noiseStain; // colour, strength
uniform vec4 noiseUnit;  // columns, rows, difference, how rare stains are
uniform float noiseSplash;
#ifdef PANES
  uniform vec2 paneLook; // share of lit rooms, brightness
  uniform vec2 paneRoom;
  uniform float paneHall;
#endif
uniform float pixelShare;
float surfaceWear = 0.0;
#ifdef NOISE_RELIEF
  uniform sampler2D reliefMap;
  uniform vec2 reliefSlope; // steepness of the fine and the broad relief
  vec3 surfaceSlope = vec3(0.0);

  vec2 slopeAt(vec2 at, vec2 dx, vec2 dy) {
    vec4 s = textureGrad(reliefMap, at * noiseSize.w, dx * noiseSize.w, dy * noiseSize.w) * 2.0 - 1.0;
    return s.xy * reliefSlope.x + s.zw * reliefSlope.y;
  }
#endif
#if defined(NOISE_UNITS) && defined(USE_MAP)
  uniform vec4 unitJoint; // depth, half width, tilt, bond
  uniform vec2 unitSize;  // of one brick or slab, in metres
  vec2 jointSlope = vec2(0.0);
#endif

void addNoise(inout vec4 large, inout vec4 small, float weight, vec2 at, vec2 dx, vec2 dy, float streak) {
  vec2 k = vec2(1.0, 1.0 / streak) * noiseSize.x;
  large += weight * textureGrad(noiseMap, at * k, dx * k, dy * k);
  #ifndef NOISE_COARSE
    small += weight * textureGrad(noiseMap, at * noiseSize.y, dx * noiseSize.y, dy * noiseSize.y);
  #endif
}
void main() {`

// Size of a pixel of the page to one of the picture drawn. The pictures are put together to the size of the page, see
// gather.js, so detail may be as fine as that shows.
const pixelShare = { value: 1 }
export const setPixelShare = (share) => (pixelShare.value = share)

const COLOR = /* glsl */ `
#include <color_fragment>
vec4 noiseLarge = vec4(0.0);
vec4 noiseSmall = vec4(0.0);
vec3 noiseFacing = abs(normalize(vSurfaceNormal + 1e-5));
{
  // Seen along the axis the surface faces; only slanted and round surfaces need more than one.
  vec3 w = max(noiseFacing - 0.5, 0.0);
  w /= w.x + w.y + w.z;
  vec3 p = vSurfacePosition;
  vec3 dx = dFdx(p) * pixelShare;
  vec3 dy = dFdy(p) * pixelShare;
  if (w.x > 0.0) addNoise(noiseLarge, noiseSmall, w.x, p.zy, dx.zy, dy.zy, noiseSize.z);
  if (w.y > 0.0) addNoise(noiseLarge, noiseSmall, w.y, p.xz, dx.xz, dy.xz, 1.0);
  if (w.z > 0.0) addNoise(noiseLarge, noiseSmall, w.z, p.xy, dx.xy, dy.xy, noiseSize.z);
  #ifdef NOISE_RELIEF
    // Beyond this the relief is finer than a pixel, so it is not worth reading.
    float close = 1.0 - smoothstep(18.0, 30.0, vViewPosition.z);
    if (close > 0.0) {
      w *= close;
      if (w.x > 0.0) surfaceSlope.zy += w.x * slopeAt(p.zy, dx.zy, dy.zy);
      if (w.y > 0.0) surfaceSlope.xz += w.y * slopeAt(p.xz, dx.xz, dy.xz);
      if (w.z > 0.0) surfaceSlope.xy += w.z * slopeAt(p.xy, dx.xy, dy.xy);
    }
  #endif
}
#ifdef NOISE_COARSE
  noiseSmall = vec4(0.5);
#endif
float noisePatch = noiseLarge.r * 2.0 - 1.0;
float noiseGrain = noiseSmall.b * 2.0 - 1.0;
diffuseColor.rgb *= 1.0 + noiseTone.x * noisePatch + noiseTone.y * noiseGrain;
diffuseColor.rgb *= 1.0 + noiseTone.z * (noiseLarge.g * 2.0 - 1.0) * vec3(1.0, 0.1, -1.0);
#if defined(NOISE_UNITS) && defined(USE_MAP)
{
  // Bricks and slabs lie in running bond; far away, where they blur together, the difference fades.
  vec2 at = vMapUv * noiseUnit.xy;
  float row = floor(at.y);
  float column = at.x - unitJoint.w * 0.5 * (1.0 - mod(row, 2.0));
  vec3 h = fract(vec3(floor(column), row, row + 3.7) * 0.1031);
  h += dot(h, h.yzx + 33.33);
  float shade = fract((h.x + h.y) * h.z) * 2.0 - 1.0;
  surfaceWear += noiseRough.w * (fract(h.y * 5.1 + h.z) * 2.0 - 1.0);
  vec2 blur = fwidth(at) * pixelShare;
  float near = 1.0 - smoothstep(0.35, 1.0, max(blur.x, blur.y));
  diffuseColor.rgb *= 1.0 + noiseUnit.z * shade * near;
  surfaceWear *= near;
  #ifdef NOISE_RELIEF
    // Each piece lies a little askew, and its edges round off into the joint.
    surfaceSlope += (fract(h * 7.3) - 0.5) * 2.0 * unitJoint.z * near;
    vec2 q = fract(vec2(column, at.y));
    vec2 wide = max(vec2(unitJoint.y), 1.5 * blur * unitSize);
    vec2 t = clamp(min(q, 1.0 - q) * unitSize / wide, 0.0, 1.0);
    vec2 clear = 1.0 - smoothstep(0.2, 0.5, wide / unitSize);
    jointSlope = 6.0 * t * (1.0 - t) * unitJoint.x / wide * sign(0.5 - q) * clear;
    // Less light reaches down into it.
    vec2 shut = (1.0 - t) * clear;
    float gap = max(shut.x, shut.y);
    diffuseColor.rgb *= 1.0 - 0.3 * gap;
    surfaceWear += 0.14 * gap;
  #endif
}
#endif
float surfaceMark = 0.0;
#ifndef NOISE_COARSE
{
  float mark = smoothstep(noiseUnit.w, noiseUnit.w + 0.22, noiseLarge.g * 0.72 + noiseSmall.r * 0.28);
  diffuseColor.rgb *= mix(vec3(1.0), noiseStain.rgb, mark * noiseStain.a);
  float y = vSurfacePosition.y;
  float foot = step(-0.3, y) * (1.0 - smoothstep(0.0, 0.55 + 0.4 * noisePatch, y)) * (1.0 - smoothstep(0.4, 0.7, noiseFacing.y));
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.74, 0.66), foot * noiseSplash);
  surfaceMark = mark;
  surfaceWear += noiseFoot.z * foot;
}
#endif`

const ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
surfaceWear += noiseRough.x * (noiseLarge.a * 2.0 - 1.0) + noiseRough.y * noiseGrain + noiseRough.z * surfaceMark;
#ifdef USE_MAP
  surfaceWear += noiseFoot.x * (noiseFoot.y - dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
#endif
roughnessFactor = clamp(roughnessFactor + surfaceWear, 0.04, 1.0);`

// Clear glass shows what is behind it when faced, and mirrors the sky at a low angle.
const GLASS = /* glsl */ `
#ifdef NOISE_CLEAR
  diffuseColor.a = mix(diffuseColor.a, 1.0, 0.85 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0));
#endif
#include <opaque_fragment>`

// The slopes are turned into a change of height from one pixel to the next, and that into a tilt of the
// surface (Mikkelsen's method), which holds however the object itself is turned.
const NORMAL = /* glsl */ `
#include <normal_fragment_maps>
#ifdef NOISE_RELIEF
if (vViewPosition.z < 30.0 || surfaceSlope != vec3(0.0)) {
  vec2 rise = vec2(dot(surfaceSlope, dFdx(vSurfacePosition)), dot(surfaceSlope, dFdy(vSurfacePosition)));
  #if defined(NOISE_UNITS) && defined(USE_MAP)
    vec2 at = vMapUv * noiseUnit.xy;
    rise += vec2(dot(jointSlope * unitSize, dFdx(at)), dot(jointSlope * unitSize, dFdy(at)));
  #endif
  vec3 sx = -dFdx(vViewPosition);
  vec3 sy = -dFdy(vViewPosition);
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 lean = (rise.x * r1 + rise.y * r2) * sign(det) / max(abs(det), 1e-12);
  // Never steeper than about 35 degrees, whatever the pixel
  normal = normalize(normal - lean * min(1.0, 0.7 / max(length(lean), 1e-6)));
}
#endif`

// Rooms with the light on, seen through their windows. Some are warm, some neutral; a drawn curtain evens the light out,
// and through a bare window the room is brightest near the ceiling, where the lamp is.
const EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
#if defined(PANES) && defined(USE_FOG)
if (fogNear > 0.0 && clearAir < 0.5) {
  vec2 number = floor(vUv / 64.0);
  vec2 spot = vUv - number * 64.0;
  vec4 room = vec4(number, floor(spot / paneRoom));
  vec3 h = fract(sin(vec3(dot(room, vec4(12.99, 78.23, 37.72, 9.16)), dot(room, vec4(39.35, 11.14, 83.16, 27.17)), dot(room, vec4(73.16, 52.24, 9.15, 61.81)))) * 43758.5453);
  float high = fract(spot.y / paneRoom.y);
  vec3 lit;
  if (paneHall > 0.5) {
    lit = vec3(1.0, 0.86, 0.64) * (0.15 + 0.85 * smoothstep(0.05, 0.75, high)) * (0.6 + 0.4 * h.y);
  } else {
    float drawn = step(0.5, h.y);
    lit = mix(vec3(1.0, 0.8, 0.54), vec3(1.0, 0.56, 0.24), step(0.4, h.z)) * (0.4 + 0.6 * fract(h.z * 7.0));
    lit *= mix(0.4 + 0.6 * smoothstep(0.0, 0.42, high), 0.5, drawn);
  }
  totalEmissiveRadiance += fogNear * step(h.x, paneLook.x) * paneLook.y * lit;
}
#endif`

let shared
let relief

// Every different set of maps and defines needs a shader of its own, and the first picture waits until all are made, about a
// quarter of a second each. So where it makes no difference to see, a material is given what its neighbours have: level
// means no bumps, and white no change.
const dot = (...bytes) => {
  const texture = new DataTexture(new Uint8Array(bytes), 1, 1)
  texture.needsUpdate = true
  return texture
}
export const level = dot(128, 128, 255, 255)
export const white = dot(255, 255, 255, 255)

// Makes the two textures that all wear is read from. Has to be done before the first call of weather.
export async function readyWeather(rest) {
  shared ??= { value: await noiseTexture(rest) }
  if (relief) return
  const { texture, scale } = await reliefTexture(rest)
  relief = { map: { value: texture }, scale }
}

// Adds the wear of one kind of surface to a material. A cloned material needs it again.
export function weather(material, kind) {
  const k = KINDS[kind]
  const [r, g, b, strength, rare] = k.stain ?? [1, 1, 1, 0, 1]
  // Signs shine like the emblem over the gate: not at all, unless they are told to.
  if (material.map && !material.normalMap && !k.relief && !k.coarse && !material.emissiveMap) material.emissiveMap = material.map
  if (material.map && !material.normalMap && k.relief && !k.cells) {
    material.normalMap = level
    material.normalScale.set(0, 0)
  }
  const uniforms = {
    clearAir: { value: material.userData.clearAir ? 1 : 0 }, // stands clear of the haze and of the light in it
    pennant: { value: material.userData.pennant ? 1 : 0 }, // hangs free and moves in the wind
    paleWall: { value: k.pale ? 1 : 0 }, // see lighting.js
    pixelShare,
    noiseMap: shared,
    noiseSize: { value: new Vector4(1 / (k.patch * PATCHES), 1 / ((k.grain ?? 1) * GRAINS), k.streak ?? 1, k.relief ? 1 / k.relief[0] : 1) },
    noiseTone: { value: new Vector3(...k.tone, k.warm) },
    noiseRough: { value: new Vector4(...k.rough) },
    noiseFoot: { value: new Vector3(...(k.pores ?? [0, 0]), k.splash ? 0.1 : 0) },
    noiseStain: { value: new Vector4(r, g, b, strength) },
    noiseUnit: { value: new Vector4(...(k.cells ?? [1, 1]), k.unit ?? 0, rare) },
    noiseSplash: { value: k.splash ?? 0 },
  }
  if (k.relief) {
    const [tile, fine, broad] = k.relief
    uniforms.reliefMap = relief.map
    uniforms.reliefSlope = { value: new Vector2((fine * relief.scale[0]) / tile, (broad * relief.scale[1]) / tile) }
  }
  if (kind === 'turf') material.vertexColors = true
  if (k.cells) {
    uniforms.unitJoint = { value: new Vector4(...k.joint, k.bond ? 1 : 0) }
    uniforms.unitSize = { value: new Vector2(k.size / k.cells[0], k.size / k.cells[1]) }
  }
  material.userData.surface = kind
  material.defines = { ...material.defines }
  if (k.coarse) material.defines.NOISE_COARSE = ''
  if (k.unit) material.defines.NOISE_UNITS = ''
  if (k.relief) material.defines.NOISE_RELIEF = ''
  const { panes } = material.userData
  if (panes) {
    material.defines.PANES = ''
    material.defines.USE_UV = ''
    uniforms.paneHall = { value: panes.hall ? 1 : 0 }
    uniforms.paneLook = { value: new Vector2(panes.share, panes.bright) }
    uniforms.paneRoom = { value: new Vector2(...panes.room) }
  }
  if (material.transparent) material.defines.NOISE_CLEAR = ''
  material.onBeforeCompile = (shader) => {
    withLamps(shader)
    Object.assign(shader.uniforms, uniforms, { lifeTime })
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vSurfacePosition;\nvarying vec3 vSurfaceNormal;\nuniform float lifeTime;\nuniform float pennant;\nvoid main() {')
      .replace('#include <begin_vertex>', VERTEX)
      .replace('#include <project_vertex>', WIND)
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', HEAD)
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <roughnessmap_fragment>', ROUGHNESS)
      .replace('#include <opaque_fragment>', GLASS)
      .replace('#include <emissivemap_fragment>', EMISSIVE)
      .replace('#include <normal_fragment_maps>', NORMAL)
  }
  // The code is the same for every kind; only the numbers and the defines differ.
  material.customProgramCacheKey = () => 'weather'
  if (kind === 'foliage') material.defines.SWAY = ''
  return material
}
