import { AdditiveBlending, Color, DataTexture, DataUtils, FloatType, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshStandardMaterial, NearestFilter, PlaneGeometry, RGBAFormat, ShaderMaterial, Vector3, Vector4 } from 'three'

// Every lamp of the campus, each at the fixture that is modelled there (see `Kit.light`).
//
// The lamps never move, so which of them reach a spot is worked out once: a plan of the campus in squares lists, for
// each square, the few lamps whose light arrives there. A surface looks up its own square and adds up those lamps,
// however many there are elsewhere, and none has to be switched while walking past.

const SQUARE = 4 // metres
const X0 = -176
const Z0 = 48
const COLUMNS = 76
const ROWS = 146
const MOST = 128 // lamps in all; 255 marks an empty place
const EACH = 8 // lamps that can reach one square

const table = (width, height, Data, type) => {
  const texture = new DataTexture(new Data(width * height * 4), width, height, RGBAFormat, type)
  texture.minFilter = texture.magFilter = NearestFilter
  return texture
}
const plan = () => {
  const texture = table(COLUMNS * (EACH / 4), ROWS, Uint8Array)
  texture.image.data.fill(255)
  texture.needsUpdate = true
  return texture
}

// Where each lamp is and how far it reaches. Read for every lamp of a square, so it stands by itself.
const lampSpot = table(MOST, 1, Float32Array, FloatType)
// Row 0: direction, start of the beam. Row 1: colour times the strength at that time of day, softness of the beam.
const lampLook = () => table(MOST, 2, Uint16Array, HalfFloatType)
const looks = { dusk: lampLook(), day: lampLook(), evening: lampLook() }
const plans = { dusk: plan(), day: plan(), evening: plan() }
// Few lamps are on by day; away from them nothing is looked up. Edges in metres: x from, z from, x to, z to.
const reached = { day: new Vector4(1, 1, -1, -1), evening: new Vector4(-1e4, -1e4, 1e4, 1e4) }
reached.dusk = reached.evening
// The shadow of the guide, who is never still: how he looks from the sun or the moon (see avatar.js)
export const guideShadow = { on: { value: 0 }, map: { value: null }, view: { value: new Matrix4() } }
const uniforms = {
  lampSpot: { value: lampSpot }, lampLook: { value: looks.day }, lampPlan: { value: plans.day }, lampReach: { value: reached.day }, lampsEach: { value: EACH },
  guideOn: guideShadow.on, guideMap: guideShadow.map, guideView: guideShadow.view,
}

// Reaches every standard material, those with their own additions included.
export const withLamps = (shader) => Object.assign(shader.uniforms, uniforms)
MeshStandardMaterial.prototype.onBeforeCompile = withLamps

export const LAMP_HEAD = /* glsl */ `
uniform highp sampler2D lampSpot;
uniform sampler2D lampLook;
uniform sampler2D lampPlan;
uniform vec4 lampReach;
uniform int lampsEach;
uniform float clearAir;
uniform float paleWall;
uniform float guideOn;
uniform highp sampler2D guideMap;
uniform highp mat4 guideView;`

// Takes the sun or the moon away from what lies in the shadow of the guide, softer the farther it falls.
export const GUIDE_CODE = /* glsl */ `
#if defined(USE_ENVMAP) && defined(STANDARD) && defined(USE_FOG)
if (guideOn > 0.5 && clearAir < 0.5) {
  vec3 seen = (guideView * vec4(cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz, 1.0)).xyz;
  if (seen.z > 0.0 && all(greaterThan(seen.xy, vec2(0.0))) && all(lessThan(seen.xy, vec2(1.0)))) {
    vec2 apart = (1.0 + 7.0 * clamp(seen.z - 0.56, 0.0, 0.5)) / vec2(textureSize(guideMap, 0));
    float lit = 0.0;
    float own = min(seen.z, 1.0) - 0.0022; // the map is empty, 1.0, where he is not
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) lit += step(own, texture2D(guideMap, seen.xy + vec2(x, y) * apart).r);
    directLight.color *= lit / 9.0;
  }
}
#endif`

// The usual reflection model of three.js, cut down to what lamplight on stone, leaves and paint needs: with the full
// one, preparing the shaders took several seconds longer.
export const LAMP_CODE = /* glsl */ `
ivec2 square = ivec2(floor(vec2(at.x - ${X0.toFixed(1)}, ${Z0.toFixed(1)} - at.z) / ${SQUARE.toFixed(1)}));
if (!indoors && all(greaterThan(at.xz, lampReach.xy)) && all(lessThan(at.xz, lampReach.zw)) && all(greaterThanEqual(square, ivec2(0))) && all(lessThan(square, ivec2(${COLUMNS}, ${ROWS})))) {
  vec4 ids = texelFetch(lampPlan, ivec2(square.x * ${EACH / 4}, square.y), 0) * 255.0;
  if (ids.x < 254.5) {
  vec3 facingLamps = (vec4(geometryNormal, 0.0) * viewMatrix).xyz;
  vec3 toEye = (vec4(geometryViewDir, 0.0) * viewMatrix).xyz;
  vec3 lampDiffuse = vec3(0.0), lampShine = vec3(0.0);
  float sharp = max(material.roughness * material.roughness, 0.02);
  sharp *= sharp;
  // A number that the driver cannot know keeps it from writing the loop out ${EACH} times, which takes it a third longer.
  for (int k = 0; k < lampsEach; k++) {
    if (k == 4) ids = texelFetch(lampPlan, ivec2(square.x * ${EACH / 4} + 1, square.y), 0) * 255.0;
    int id = int(ids.x + 0.5);
    ids = ids.yzwx;
    if (id == 255) break;
    vec4 lamp = texelFetch(lampSpot, ivec2(id, 0), 0);
    vec3 way = lamp.xyz - at;
    // Lamps behind the surface or out of reach add nothing, and are left before anything else is read about them.
    float facing = dot(facingLamps, way);
    float d2 = dot(way, way);
    float far2 = d2 / (lamp.w * lamp.w);
    if (facing <= 0.0 || far2 >= 1.0) continue;
    float near = inversesqrt(d2);
    way *= near;
    vec4 beam = texelFetch(lampLook, ivec2(id, 0), 0);
    vec4 light = texelFetch(lampLook, ivec2(id, 1), 0);
    // Falls off with the square of the distance, and ends where it no longer matters
    float fade = 1.0 - far2 * far2;
    facing *= near * smoothstep(beam.w, beam.w + light.w, -dot(way, beam.xyz)) * fade * fade / max(d2, 0.09);
    lampDiffuse += light.rgb * facing;
    // Highlight, with the usual spread for this roughness
    float h = max(dot(facingLamps, normalize(way + toEye)), 0.0);
    float spread = h * h * (sharp - 1.0) + 1.0;
    lampShine += light.rgb * (facing * sharp / (spread * spread));
  }
  reflectedLight.directDiffuse += lampDiffuse * RECIPROCAL_PI * material.diffuseContribution;
  reflectedLight.directSpecular += lampShine * RECIPROCAL_PI * 0.25 * material.specularColorBlended / max(material.roughness, 0.2);
  }
}`

// Colours of common lamps, as light: warm lamps on the roads, neutral tubes and panels in rooms and at doors
export const WARM = new Color().setRGB(1, 0.66, 0.34)
export const SOFT = new Color().setRGB(1, 0.8, 0.56)
export const NEUTRAL = new Color().setRGB(1, 0.94, 0.84)

const lamps = []

// Takes up the lamps of a place once it stands. Returns nothing; the plans are drawn anew.
export function addLamps(object) {
  object.updateMatrixWorld(true)
  object.traverse((o) => {
    for (const lamp of o.userData.lamps ?? []) {
      lamps.push({ ...lamp, at: lamp.at.clone().applyMatrix4(o.matrixWorld), towards: lamp.towards.clone().transformDirection(o.matrixWorld) })
    }
  })
  if (lamps.length > MOST) console.warn(`lamps: ${lamps.length} is more than ${MOST}`)
  lamps.slice(0, MOST).forEach(({ at, towards, color, power, reach, cut, soft, day, dusk = 1 }, i) => {
    lampSpot.image.data.set([...at, reach], i * 4)
    for (const [time, share] of Object.entries({ day, dusk, evening: 1 })) {
      const put = (row, values) => looks[time].image.data.set(values.map(DataUtils.toHalfFloat), (row * MOST + i) * 4)
      put(0, [...towards, cut])
      put(1, [...color.toArray().map((c) => c * power * share), soft])
    }
  })
  for (const texture of [lampSpot, ...Object.values(looks)]) texture.needsUpdate = true
  drawPlan(plans.dusk, () => true)
  drawPlan(plans.evening, ({ only }) => !only)
  drawPlan(plans.day, ({ day }) => day > 0)
  const byDay = lamps.filter(({ day }) => day > 0)
  const edge = (side, axis) => side(...byDay.map(({ at, reach }) => at[axis] + (side === Math.min ? -reach : reach)))
  if (byDay.length) reached.day.set(edge(Math.min, 'x'), edge(Math.min, 'z'), edge(Math.max, 'x'), edge(Math.max, 'z'))
}

export function clearLamps() {
  lamps.length = 0
}

function drawPlan(texture, wanted) {
  const squares = new Map()
  lamps.slice(0, MOST).forEach((lamp, id) => {
    if (!wanted(lamp)) return
    const { at, reach, power } = lamp
    const span = (v) => [Math.floor((v - reach) / SQUARE), Math.floor((v + reach) / SQUARE)]
    const [i0, i1] = span(at.x - X0)
    const [j0, j1] = span(Z0 - at.z)
    for (let j = Math.max(0, j0); j <= Math.min(ROWS - 1, j1); j++) {
      for (let i = Math.max(0, i0); i <= Math.min(COLUMNS - 1, i1); i++) {
        const gap = (v, k) => Math.max(k * SQUARE - v, v - (k + 1) * SQUARE, 0)
        const away = Math.hypot(gap(at.x - X0, i), gap(Z0 - at.z, j))
        if (away >= reach) continue
        const key = j * COLUMNS + i
        if (!squares.has(key)) squares.set(key, [])
        squares.get(key).push([power / (away * away + at.y * at.y + 1), id])
      }
    }
  })
  const { data } = texture.image
  data.fill(255)
  for (const [key, list] of squares) {
    list.sort((a, b) => b[0] - a[0])
    list.slice(0, EACH).forEach(([, id], k) => (data[key * EACH + k] = id))
  }
  texture.needsUpdate = true
}

// The contact shadows leave out whatever a see-through shape covers, going by its alpha. In the dark that does not show,
// but at dusk every halo would stand in a pale square.
const cover = { value: 1 }
export const lightLamps = (time) => {
  cover.value = time === 'dusk' ? 0 : 1
  uniforms.lampPlan.value = plans[time]
  uniforms.lampLook.value = looks[time]
  uniforms.lampReach.value = reached[time]
}

// The air just around a lit lamp glows faintly: light scattered by haze falls off with the distance to the lamp.
export function halos() {
  const shown = lamps.filter(({ halo }) => halo)
  const base = new PlaneGeometry(2, 2)
  const geometry = new InstancedBufferGeometry()
  geometry.index = base.index
  geometry.setAttribute('position', base.attributes.position)
  geometry.setAttribute('lampAt', new InstancedBufferAttribute(new Float32Array(shown.flatMap(({ at, halo }) => [...at, halo])), 4))
  geometry.setAttribute('lampColor', new InstancedBufferAttribute(new Float32Array(shown.flatMap(({ color }) => color.toArray())), 3))
  geometry.instanceCount = shown.length
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true, fog: false,
    uniforms: { cover },
    vertexShader: /* glsl */ `
      attribute vec4 lampAt;
      attribute vec3 lampColor;
      varying vec2 vAcross;
      varying vec3 vColor;
      void main() {
        vec4 centre = viewMatrix * vec4(lampAt.xyz, 1.0);
        float away = length(centre.xyz);
        vAcross = position.xy;
        // Gone when the walker stands in it, and lost in the haze far off
        vColor = lampColor * smoothstep(lampAt.w * 0.6, lampAt.w * 2.5, away) * exp(-away / 220.0);
        // Brought forward a little, clear of the lamp itself
        centre.xyz -= normalize(centre.xyz) * min(0.45, away * 0.2);
        gl_Position = projectionMatrix * (centre + vec4(position.xy * lampAt.w, 0.0, 0.0));
      }`,
    fragmentShader: /* glsl */ `
      uniform float cover;
      varying vec2 vAcross;
      varying vec3 vColor;
      void main() {
        float r = length(vAcross);
        float glow = max(0.075 / (r + 0.12) - 0.067, 0.0);
        gl_FragColor = vec4(vColor * glow, cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  mesh.name = 'halos'
  return mesh
}

export const DOWN = new Vector3(0, -1, 0)
