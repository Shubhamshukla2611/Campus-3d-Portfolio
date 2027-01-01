import { BackSide, Color, Mesh, PMREMGenerator, Scene, ShaderChunk, SphereGeometry, Vector3 } from 'three'
import { GUIDE_CODE, LAMP_CODE, LAMP_HEAD } from './lamps'
import { caughtUp, pause, phone } from './breaks'

// One set of lights for the whole campus. Every place is lit by the same sky and the same sun, whichever way
// the walk turns; covered places are described by their roof and openings. There are three times of day: the walk
// opens at dusk, and daylight or the night can be switched on. Real lamps are in lamps.js.

// A direction from degrees clockwise of straight ahead at the gate, and degrees above the horizon
const compass = (round, up) => new Vector3(0, 0, -1).applyAxisAngle(new Vector3(1, 0, 0), (up * Math.PI) / 180).applyAxisAngle(new Vector3(0, 1, 0), (-round * Math.PI) / 180)
const rgb = (r, g, b) => new Color().setRGB(r, g, b)

// Morning sun, ahead and to the right of someone who walks in through the gate: it stands in the sky of the first view
// and comes back along the walk. Long shadows reach towards the walker, and the open sky fills the sides in shade.
const day = {
  evening: 0,
  exposure: 0.77,
  from: compass(27, 26.5),
  sun: new Color('#ffe3b4'),
  power: 10.6,
  // Clear, dry air after rain: blue right down to the roofs
  horizon: new Color('#a4cdf0'),
  zenith: new Color('#1f6fd0'),
  cloud: rgb(1, 0.985, 0.96),
  disk: rgb(1, 0.82, 0.5),
  // The bright haze around the sun works like a large softbox: it wraps light round corners and gives metal
  // and glass a broad highlight on the side the sun is on.
  glow: new Color('#ffe6bd').multiplyScalar(2.6),
  // Light thrown back by paths and lawns, and the dark line of trees low on the horizon
  ground: rgb(0.34, 0.32, 0.265),
  treeline: rgb(0.2, 0.225, 0.16),
  // Kept low enough that shade stays shade: light from all sides at once wipes out relief.
  fill: 1.44,
  visible: 2600,
  // Outdoor lamps are off; tubes and ceiling panels in rooms and at doors stay on.
  lamps: { lampShade: 0.15, flood: 0, lamp: 2.4, lettering: 0.85, gateEmblem: 0.2, jubilee: 0.12, headOn: 0.2, tailOn: 0 },
}

// A clear night with the moon up and every lamp on. The moon stands ahead and to the left, so that it is in the first
// view as the sun is by day, and its light casts the shadows.
// Values are as a camera set for the night would show them, not in proportion to daylight.
const evening = {
  evening: 1,
  exposure: 1.25,
  from: compass(-25, 25),
  sun: rgb(0.8, 0.88, 1),
  power: 1.15,
  horizon: rgb(0.034, 0.042, 0.072),
  zenith: rgb(0.004, 0.007, 0.02),
  cloud: rgb(0.035, 0.041, 0.06),
  disk: rgb(1.25, 1.22, 1.12),
  glow: rgb(0.02, 0.024, 0.034),
  ground: rgb(0.011, 0.011, 0.012),
  treeline: rgb(0.007, 0.008, 0.009),
  // The dark sky lights little by itself; this is what the eye makes of it once it is used to the dark.
  fill: 11,
  visible: 900,
  lamps: { lampShade: 3.2, flood: 5, lamp: 2, lettering: 0.34, gateEmblem: 0.4, jubilee: 1.1, headOn: 5, tailOn: 2.4 },
}
// The lights of the city, low on the horizon
const WEST = [-0.95, 0.31]
const CITY = [0.03, 0.02, 0.009]


// Just after sunset: the sky still glows where the day sun stood, deep blue above, and every lamp is on. What light is
// left comes from the whole sky, with a soft warm edge from the glow.
const dusk = {
  evening: 0.7, // lamps, windows and rooms follow the night from 0.5 up
  exposure: 2 + 1.14, // from 2 up grade.js develops the picture for dusk; the rest is the exposure itself
  from: compass(36, 37),
  sun: rgb(1, 0.67, 0.44),
  power: 1.7,
  horizon: rgb(0.22, 0.24, 0.38),
  zenith: rgb(0.007, 0.036, 0.17),
  cloud: rgb(0.95, 0.43, 0.28),
  disk: rgb(1, 0.6, 0.3),
  glow: rgb(1.1, 0.55, 0.26),
  ground: rgb(0.1, 0.09, 0.085),
  treeline: rgb(0.055, 0.06, 0.06),
  fill: 2.9,
  visible: 3000,
  lamps: { lampShade: 3.4, flood: 5, lamp: 2.2, lettering: 0.55, gateEmblem: 0.4, jubilee: 1, headOn: 4, tailOn: 2 },
  // Roads still damp from the afternoon, and darker for it: they mirror the bright part of the sky and the lamps.
  // sky: how much of the sky they show, in place of `fill`
  damp: { asphalt: { roughness: 0.46, color: rgb(0.075, 0.09, 0.125), sky: 1.45 }, road: { color: rgb(0.92, 1, 1.16), roughness: 0.72 } },
  // What the lamps and the bright sky behind the walker add on the guide, who would stand dark against the glow
  guide: { skin: 0.36, hair: 0.03, denim: 0.16, rest: 0.02 },
}
// The colours of its sky low over the land, away from the glow and towards it, and a little higher up
const DUSK_LOW = [[0.2, 0.22, 0.36], [1.2, 0.5, 0.18]]
const DUSK_MID = [[0.04, 0.1, 0.32], [0.17, 0.24, 0.42]]
const glowSide = new Vector3(dusk.from.x, 0, dusk.from.z).normalize()

export const TIMES = { dusk, day, evening }
export const DAYLIGHT = day

// The same air everywhere outdoors: visible, in the times above, is how far one sees in metres; at that distance
// haze hides about two thirds of what stands there. It thins out with height, and beyond the campus it closes in on
// the edge of the land.
const HAZE_HEIGHT = 70
const EDGE = 400
const FAR_EDGE = 3200 // the same from the air

// Seen from the air, shadows cover the sports ground first and then the whole campus: where the middle is, how far they
// reach across and along the light, and how far away the sun is set.
const FROM_ABOVE = [
  { from: 39.7, centre: [-40, 0, -480], reach: [75, 60], distance: 200 },
  { from: 40.25, centre: [-50, 0, -480], reach: [130, 95], distance: 340 },
  { from: 40.8, centre: [0, 0, -250], reach: [330, 205], distance: 640 },
]
export const shadowFrom = (s) => FROM_ABOVE.findLast(({ from }) => s > from)

export const SHADOW = { size: 2048, reach: 42, distance: 90, near: 5, far: 170, softness: 2.6 }

// Places under a roof. Metres; min and max are opposite corners.
// open    sides that let daylight in
// depth   how far daylight carries inwards
// least   daylight left at the darkest spot
// lamps   ceiling panels: colour of their light, height, and the grid they hang in
const COVERED = [
  { name: 'library porch', min: [-23.75, -0.2, -243.2], max: [-8.4, 9.1, -202.8], open: ['+x', '+z', '-z'], depth: 8, least: 0.55 },
  { name: 'seminar porch', min: [5.7, 0, -192.4], max: [18.6, 5.45, -179.6], open: ['-x', '+z', '-z'], depth: 5, least: 0.5 },
  { name: 'low bridge', min: [-48, -0.8, -311.5], max: [48, 3.71, -304.5], open: ['+z', '-z'], depth: 4, least: 0.5 },
]
const ROOMS = [
  {
    name: 'library',
    min: [-54.1, 2.5, -240.1], max: [-24.1, 8.15, -205.9],
    // The glass front with its two doorways, facing +x
    window: { x: -24, z: [-230.4, -215.6], y: [2.6, 5.8], depth: 11, light: [0.8, 0.86, 0.92] },
    lamps: { light: [1.12, 1.08, 1.0], y: 7.98, pitch: 2.8, corner: [-24, -206] },
  },
]

const f = (n) => Number(n).toFixed(4)
const c3 = (c) => `vec3(${c.toArray().map(f).join(', ')})`
const v3 = (a) => `vec3(${a.map(f).join(', ')})`
const inside = ({ min, max }) => `all(greaterThan(at, ${v3(min)})) && all(lessThan(at, ${v3(max)}))`

function coveredCode({ name, min, max, open, depth, least }) {
  const edges = open.map((side) => {
    const axis = side[1]
    const i = 'xyz'.indexOf(axis)
    return side[0] === '+' ? `${f(max[i])} - at.${axis}` : `at.${axis} - ${f(min[i])}`
  })
  const nearest = edges.reduce((a, b) => `min(${a}, ${b})`)
  return `if (${inside({ min, max })}) { // ${name}
    float day = mix(${f(least)}, 1.0, exp(-(${nearest}) / ${f(depth)}));
    iblIrradiance *= day;
    radiance *= day;
  }`
}

function roomCode({ name, min, max, window: w, lamps }) {
  return `if (${inside({ min, max })}) { // ${name}
    vec3 facing = (vec4(geometryNormal, 0.0) * viewMatrix).xyz;
    float reach = exp((at.x - ${f(w.x)}) / ${f(w.depth)});
    vec3 day = ${v3(w.light)} * reach * (0.45 + 0.55 * facing.x);
    vec3 panels = ${v3(lamps.light)} * (0.62 + 0.38 * facing.y);
    day *= mix(1.0, 0.06, fogNear);
    indoors = true;
    iblIrradiance = PI * (day + panels);
    // What a polished floor or a table top shows: the glass front, the lit panels, or a dim wall.
    vec3 ray = (vec4(reflect(-geometryViewDir, geometryNormal), 0.0) * viewMatrix).xyz;
    vec3 seen = day * 0.4 + panels * 0.45;
    float away = (${f(w.x)} - at.x) / max(ray.x, 0.001);
    vec2 hit = at.zy + ray.zy * away;
    float blur = 0.05 + material.roughness * away * 0.5;
    vec2 pane = smoothstep(vec2(${f(w.z[0])}, ${f(w.y[0])}) - blur, vec2(${f(w.z[0])}, ${f(w.y[0])}) + blur, hit)
      * (1.0 - smoothstep(vec2(${f(w.z[1])}, ${f(w.y[1])}) - blur, vec2(${f(w.z[1])}, ${f(w.y[1])}) + blur, hit));
    seen += step(0.001, ray.x) * pane.x * pane.y * mix(1.0, 0.08, fogNear) * ${v3(w.light.map((c) => c * 1.6))};
    if (ray.y > 0.05) {
      float up = (${f(lamps.y)} - at.y) / ray.y;
      vec2 cell = (${v3([lamps.corner[0], 0, lamps.corner[1]])}.xz - (at.xz + ray.xz * up)) / ${f(lamps.pitch)};
      vec2 id = floor(cell);
      vec2 off = abs(fract(cell) - 0.5) * ${f(lamps.pitch)};
      float soft = 0.05 + material.roughness * up * 0.5;
      float on = step(abs(mod(id.y + id.x * 2.0, 3.0)), 0.5);
      vec2 lit = 1.0 - smoothstep(vec2(0.25, 0.5) - soft, vec2(0.25, 0.5) + soft, off);
      seen += on * lit.x * lit.y * ${v3(lamps.light.map((c) => c * 1))};
    }
    radiance = seen;
  }`
}

// Colour of the air towards a direction: what haze scatters into view. The sky near the horizon is this same colour,
// so buildings fade into the sky behind them and not into a band in front of it. e: 0 by day, 0.7 at dusk, 1 at night.
export const HAZE = /* glsl */ `
vec3 campusHaze(vec3 d, float e) {
  // Haze scatters mostly forwards, so it is a little brighter and warmer on the side the sun is on.
  if (e < 0.5) {
    float sun = max(dot(d, ${v3(day.from.toArray())}), 0.0);
    sun *= sun;
    return ${c3(day.horizon)} * 1.0 + vec3(0.3, 0.2, 0.06) * (sun * sun);
  }
  if (e < 0.9) {
    float near = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), vec2(${f(glowSide.x)}, ${f(glowSide.z)}));
    // Looking down from the air there is less of the glow in the haze, so that the land keeps its colours.
    near *= near * near * near * near * (0.3 + 0.7 * smoothstep(-0.3, -0.02, d.y));
    // From high up one looks over the dusty air near the ground, and most of the gold with it.
    near *= 1.0 - 0.62 * smoothstep(8.0, 60.0, cameraPosition.y);
    return mix(mix(${v3(DUSK_LOW[0])}, ${v3(DUSK_LOW[1])}, near), mix(${v3(DUSK_MID[0])}, ${v3(DUSK_MID[1])}, near), smoothstep(0.0, 0.2, d.y));
  }
  float west = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), vec2(${WEST.map(f).join(', ')}));
  west *= west;
  west *= west;
  return ${c3(evening.horizon)} + ${v3(CITY)} * west * exp(-max(d.y, 0.0) * 6.0);
}`

// Haze between the walker and whatever is drawn, worked out exactly for air that thins out with height. Three.js's
// own fog settings carry the values: near is the time of day, far is how far one sees.
const [hall] = ROOMS
const FOG = /* glsl */ `
#ifdef USE_FOG
#ifdef STANDARD
if (clearAir < 0.5)
#endif
{
  vec3 ray = (vec4(vFogView, 0.0) * viewMatrix).xyz;
  float way = length(ray);
  float inside = 0.0;
  // Rooms have their own, clean air: the part of the view that runs through the room is left out of the haze.
  if (all(lessThan(abs(cameraPosition.xz - ${`vec2(${f((hall.min[0] + hall.max[0]) / 2)}, ${f((hall.min[2] + hall.max[2]) / 2)})`}), vec2(60.0)))) {
    vec3 slope = 1.0 / (ray + vec3(1e-5));
    vec3 a = (${v3(hall.min)} - cameraPosition) * slope;
    vec3 b = (${v3(hall.max)} - cameraPosition) * slope;
    vec3 lo = min(a, b), hi = max(a, b);
    inside = way * max(min(min(hi.x, hi.y), min(hi.z, 1.0)) - max(max(lo.x, lo.y), max(lo.z, 0.0)), 0.0);
  }
  float open = way - inside;
  // How dense the air is on average along the way, close enough up to the roofs of the hostels
  float climb = clamp(ray.y / ${f(HAZE_HEIGHT)}, -0.6, 1.2);
  float thin = 1.0 - climb * (0.5 - climb * 0.14);
  // Seen from high up the air below is thicker, and the land goes on to the horizon.
  float high = smoothstep(6.0, 40.0, cameraPosition.y);
  if (high > 0.0) {
    float fall = ray.y / ${f(HAZE_HEIGHT)};
    float mean = abs(fall) < 0.01 ? 1.0 : (1.0 - exp(-fall)) / fall;
    thin = mix(thin, mean * exp(-cameraPosition.y / ${f(HAZE_HEIGHT)}), high);
  }
  float edge = open / mix(${f(EDGE)}, ${f(FAR_EDGE)}, high);
  // Blue light is scattered more than red, so far things turn paler and a little bluer.
  edge *= edge;
  float haze = open * thin / fogFar + edge * edge;
  vec3 kept = clamp(exp(-haze) * (1.0 + haze * vec3(0.08, 0.0, -0.1)), 0.0, 1.0);
  vec3 air = campusHaze(ray / max(way, 0.001), fogNear);
  // A trace of dust in the light of the hall
  float dust = inside * 0.0033;
  vec3 dusty = mix(${v3([0.62, 0.64, 0.66])}, ${v3([0.5, 0.47, 0.42])}, fogNear);
  #ifdef TONE_MAPPING
    air = toneMapping(air);
    dusty = toneMapping(dusty);
  #endif
  air = linearToOutputTexel(vec4(air, 1.0)).rgb;
  dusty = linearToOutputTexel(vec4(dusty, 1.0)).rgb;
  gl_FragColor.rgb = mix(gl_FragColor.rgb * kept + air * (1.0 - kept), dusty, dust);
}
#endif`

function patch(chunk, find, replacement) {
  if (ShaderChunk[chunk].split(find).length !== 2) {
    // Another version of three.js: the scene still works, without this refinement.
    console.warn(`lighting: ${chunk} has changed`)
    return
  }
  ShaderChunk[chunk] = ShaderChunk[chunk].replace(find, () => replacement)
}

// Built into three.js's own shader code, so that every material follows, signs and books included.
// Done once, when this file loads, before any material is compiled.
if (!ShaderChunk.lights_fragment_maps.includes('campus light')) {
  ShaderChunk.lights_fragment_maps += `
#if defined(USE_ENVMAP) && defined(STANDARD) && defined(USE_FOG) // campus light
if (clearAir < 0.5) {
  bool indoors = false;
  vec3 at = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz;
  ${[...ROOMS.map(roomCode), ...COVERED.map(coveredCode)].join('\n  else ')}
  #ifndef LEAF
    // By day, walls that face away from the sun look out on sunlit paving and lawns, which light them warmly. Without
    // this, brick turns maroon and the yellow hostels khaki. Ground and roofs keep their full shade.
    if (!indoors && fogNear < 0.5) {
      vec3 wall = (vec4(geometryNormal, 0.0) * viewMatrix).xyz;
      float upright = 1.0 - smoothstep(0.35, 0.8, abs(wall.y));
      float away = max(-dot(wall, ${v3(day.from.toArray())}), 0.0);
      away *= 1.0 + 1.6 * paleWall; // yellow plaster loses its colour first, and its neighbours are as pale as it is
      iblIrradiance *= 1.0 + upright * (0.2 + 0.75 * away) * vec3(1.12, 1.0, 0.82);
    }
  #endif
  #ifdef LEAF
    // Seen against the sun, leaves would shine white as if they were lacquered. In reality they shade one another.
    reflectedLight.directSpecular *= 0.2;
    reflectedLight.directDiffuse *= 0.82;
    // Leaves with the sun behind them light up, yellower than from the front. Shadows of the sun are already in directLight.
    #if NUM_DIR_LIGHTS > 0
      reflectedLight.directDiffuse += max(-dot(geometryNormal, directLight.direction), 0.0) * directLight.color * diffuseColor.rgb * vec3(0.2, 0.22, 0.06);
    #endif
  #else
    // The same for matt paint and stone, but only a little: the sun has to bring out how rough they are.
    reflectedLight.directSpecular *= mix(1.0 - 0.35 * smoothstep(0.24, 0.46, material.roughness), 1.0, metalnessFactor);
  #endif
  ${LAMP_CODE}
}
#endif`
  ShaderChunk.lights_pars_begin += LAMP_HEAD
  // Standard materials already pass on where a point is seen from.
  ShaderChunk.fog_pars_vertex = '#if defined(USE_FOG) && !defined(STANDARD)\n  varying vec3 vFogView;\n#endif'
  ShaderChunk.fog_vertex = '#if defined(USE_FOG) && !defined(STANDARD)\n  vFogView = mvPosition.xyz;\n#endif'
  ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n  #ifdef STANDARD\n    #define vFogView (-vViewPosition)\n  #else\n    varying vec3 vFogView;\n  #endif\n  uniform vec3 fogColor;\n  uniform float fogNear;\n  uniform float fogFar;\n${HAZE}\n#endif`
  ShaderChunk.fog_fragment = FOG
  // Leaves are shaded by the shape of the whole plant (see scatterLeaf in plants.js). Turning that round for every leaf
  // seen from behind would light both halves of a bush alike and leave it without form.
  patch('normal_fragment_begin', '#ifdef DOUBLE_SIDED\n\t\tnormal *= faceDirection;', '#if defined( DOUBLE_SIDED ) && ! defined( LEAF )\n\t\tnormal *= faceDirection;')
  patch('lights_fragment_begin', 'getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );\n${GUIDE_CODE}`)
  // Shadows end softly at the edge of the area they are drawn for, instead of along a line.
  patch('shadowmap_pars_fragment', ') * 0.2;', `) * 0.2;
				vec2 rim = abs( shadowCoord.xy * 2.0 - 1.0 );
				shadow = mix( shadow, 1.0, smoothstep( 0.86, 1.0, max( rim.x, rim.y ) ) );`)
}

// The visible sky, seen by the scene's materials: same colours, same clouds, same place of the sun.
// Used for fill light and reflections, so neither can disagree with the sky behind the buildings.
// Its shaders take the driver most of a second. So they are asked for in a first round that draws nothing, and until they are
// there everyone gets that empty light: whatever is made meanwhile fits the real one too.
export function createSkyLight(gl, skyMaterial) {
  const material = skyMaterial.clone()
  material.uniforms = skyMaterial.uniforms
  material.defines = { FOR_LIGHT: '' }
  material.side = BackSide
  const dome = new Mesh(new SphereGeometry(10, 48, 32), material)
  const scene = new Scene()
  scene.add(dome)
  const generator = new PMREMGenerator(gl)
  const make = () => generator.fromScene(scene, 0, 0.1, 50)

  const { render } = gl
  const known = gl.info.programs.length
  let empty
  gl.render = (...what) => gl.compile(...what)
  try {
    empty = make()
  } finally {
    gl.render = render
  }
  const programs = gl.info.programs.slice(known)
  const lights = {}
  let ready = false
  let gone = false
  return {
    // The sky has to be set for that time already, see setSky.
    at: (time) => (ready ? (lights[time] ??= make()) : empty).texture,
    ready: (async () => {
      for (const program of programs) while (!gone && !program.isReady()) await pause(10)
      await caughtUp(gl)
      ready = true
    })(),
    dispose() {
      gone = true
      for (const thing of [empty, ...Object.values(lights), generator, dome.geometry, material]) thing.dispose()
    },
  }
}

const axes = ({ from }) => {
  const right = new Vector3(0, 1, 0).cross(from).normalize()
  return [right, new Vector3().crossVectors(from, right), from]
}
const STEP = ((SHADOW.reach * 2) / SHADOW.size) * (phone ? 244 : 146) // whole texels, about 6 m, on phones 10

// Snaps a point to the grid of the shadow picture, so that shadow edges hold still when it moves on.
export function snapToShadow(point, time) {
  const frame = axes(time)
  const steps = frame.map((axis) => Math.round(point.dot(axis) / STEP) * STEP)
  point.set(0, 0, 0)
  frame.forEach((axis, i) => point.addScaledVector(axis, steps[i]))
  return point
}

export function aimSun(light, centre, time, { reach: [across, along] = [SHADOW.reach, SHADOW.reach], distance = SHADOW.distance } = {}) {
  light.target.position.copy(centre)
  light.target.updateMatrixWorld()
  light.position.copy(centre).addScaledVector(time.from, distance)
  const { camera } = light.shadow
  if (camera.right === across && camera.top === along) return
  Object.assign(camera, { left: -across, right: across, top: along, bottom: -along, far: distance === SHADOW.distance ? SHADOW.far : distance * 2 })
  camera.updateProjectionMatrix()
  light.shadow.normalBias = across === SHADOW.reach ? 0.05 : across / 700
}
