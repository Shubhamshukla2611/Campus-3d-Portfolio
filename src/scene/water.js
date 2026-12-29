import {
  CircleGeometry, Color, CubeCamera, DoubleSide, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearMipmapLinearFilter, Mesh,
  MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Sphere, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4, WebGLCubeRenderTarget,
} from 'three'
import { random } from './kit'
import { lifeTime } from './life'
import { DAYLIGHT } from './lighting'
import { withLamps } from './lamps'

// Water, only where the campus has it: the basin round the lotus and the fountain in front of the hostels.
//
// What is seen through the surface is worked out for each pixel: the line of sight bends by the refractive index
// of water at the rippled surface and is followed to the floor, the wall or the column standing in the pool.
// That gives true refraction without drawing the scene a second time. What is mirrored in it comes from a picture
// of the surroundings, taken once from the water itself (see `takeMirror`).

export const waterTime = lifeTime
// Follows the time of day: colour of the sky, light of the sun and of the sky on falling water, sunshine (0 or 1)
const light = {
  waterSky: { value: DAYLIGHT.horizon.clone() },
  waterSunny: { value: 1 },
  dropSun: { value: new Color() },
  dropSky: { value: new Color() },
}
export function lightWater(time) {
  light.waterSky.value.copy(time.horizon)
  light.waterSunny.value = 1 - time.evening
  light.dropSun.value.copy(time.sun).multiplyScalar(time.evening ? 0.1 : 1.5)
  light.dropSky.value.copy(time.horizon).multiplyScalar(time.evening ? (time.evening < 1 ? 0.7 : 3.5) : 0.95)
}
lightWater(DAYLIGHT)
const GRAVITY = 9.81

const SURFACE_HEAD = /* glsl */ `
varying vec3 vWater;
uniform float waterTime;
uniform vec4 pool;      // centre x, surface height, centre z, radius of the wall
uniform vec2 poolDepth; // depth, radius of the column standing in it
uniform vec3 bedColor;
uniform vec3 wallColor;
uniform vec3 columnColor;
uniform vec3 absorb;    // light lost per metre
uniform vec3 murk;      // what the water itself scatters back
uniform vec4 spouts;    // where jets come down or stand: how many, on which radius, turned by, strength
uniform vec2 curtain;   // where water falls in all round: radius, strength
uniform vec4 bodies[2]; // things above the pool that it mirrors: radius and height at the foot, and at the top
uniform vec3 bodyColors[2];
uniform samplerCube mirror;
uniform vec3 waterSky;
uniform float waterSunny;
uniform vec4 mirrorAt;  // where the picture was taken, and how far its surroundings are; 0 while there is none
vec3 waterNormal;
vec3 waterSight;
float waterFoam = 0.0;
float waterBlur = 0.0;

float waterHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float waterNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(waterHash(i), waterHash(i + vec2(1, 0)), f.x), mix(waterHash(i + vec2(0, 1)), waterHash(i + vec2(1, 1)), f.x), f.y);
}

// Slope of the surface: a light breeze from several sides, and rings running out from where water comes down.
// across and down are the steps on the water from one pixel to the next. A low view squeezes them unevenly,
// so each wave is left out only when it is too fine in its own direction.
vec2 waterSlope(vec2 q, vec2 across, vec2 down) {
  vec2 slope = vec2(0.0);
  float t = waterTime;
  vec2 bent = q + 0.09 * vec2(waterNoise(q * 1.7 + t * 0.2), waterNoise(q.yx * 1.9 - t * 0.17));
  float calm = pool.w < 2.0 ? 0.5 : 1.0;
  #define SHOWN(dir, k) (1.0 - smoothstep(0.6, 2.2, k * length(vec2(dot(dir, across), dot(dir, down)))))
  #define RIPPLE(dir, k, amount) slope += dir * amount * calm * cos(dot(bent, dir) * k + sqrt(9.81 * k) * t) * SHOWN(dir, k);
  RIPPLE(vec2(0.86, 0.51), 7.0, 0.018)
  RIPPLE(vec2(-0.42, 0.91), 11.0, 0.02)
  RIPPLE(vec2(0.18, -0.98), 17.0, 0.019)
  RIPPLE(vec2(-0.93, -0.37), 25.0, 0.017)
  RIPPLE(vec2(0.67, -0.74), 38.0, 0.013)
  #define RING(dir, d, k, speed, start) cos(d * k - speed * t + start) * SHOWN(dir, k)
  if (spouts.x > 0.0) {
    float sector = 6.2832 / spouts.x;
    float angle = floor((atan(q.x, q.y) - spouts.z) / sector + 0.5);
    float own = waterHash(vec2(angle, 3.1)) * 6.28;
    angle = angle * sector + spouts.z;
    vec2 off = bent - vec2(0.045) - vec2(sin(angle), cos(angle)) * spouts.y;
    float d = length(off);
    float fade = spouts.w * exp(-d * 2.6);
    vec2 away = off / max(d, 0.02);
    slope += away * fade * (0.13 * RING(away, d, 24.0, 15.3, own) + 0.09 * RING(away, d, 41.0, 20.0, own * 2.0));
    waterFoam += spouts.w * smoothstep(0.26, 0.04, d + 0.16 * waterNoise(q * 14.0 + vec2(0.0, t * 2.4)));
  }
  if (curtain.x > 0.0) {
    float r = length(bent);
    float d = r - curtain.x;
    vec2 away = q / max(r, 0.05);
    slope += away * sign(d) * curtain.y * exp(-abs(d) * 2.0) * (0.1 * RING(away, abs(d), 27.0, 16.3, 0.0) + 0.07 * RING(away, abs(d), 46.0, 21.2, 1.3));
    waterFoam += curtain.y * smoothstep(0.13, 0.0, abs(d) + 0.17 * waterNoise(q * 17.0 + t * vec2(1.9, -2.3)));
  }
  return slope;
}

// Bright net that ripples draw on the floor
float caustic(vec2 at) {
  vec2 p = mod(at * 6.2832, 6.2832) - 250.0;
  vec2 i = p;
  float c = 1.0;
  for (int n = 0; n < 3; n++) {
    float t = waterTime * 0.55 * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) * 200.0), p.y / (cos(i.y + t) * 200.0)));
  }
  c = 1.17 - pow(c / 3.0, 1.4);
  return min(pow(abs(c), 8.0), 1.6);
}

// First point where a ray meets an upright round wall seen from outside; -1 when it passes by.
float meetRound(vec2 q, vec2 d, float r) {
  float a = dot(d, d), b = dot(q, d), c = dot(q, q) - r * r;
  float root = b * b - a * c;
  return root < 0.0 || c < 0.0 ? -1.0 : (-b - sqrt(root)) / a;
}

vec3 throughWater(vec2 q) {
  vec3 ray = refract(waterSight, waterNormal, 1.0 / 1.333);
  float toFloor = poolDepth.x / max(-ray.y, 0.05);
  float a = dot(ray.xz, ray.xz), b = dot(q, ray.xz);
  float toWall = (-b + sqrt(max(b * b - a * (dot(q, q) - pool.w * pool.w), 0.0))) / max(a, 1e-4);
  float toColumn = poolDepth.y > 0.0 ? meetRound(q, ray.xz, poolDepth.y) : -1.0;
  float t = min(toFloor, toWall);
  vec3 color;
  vec2 hit;
  if (toColumn > 0.0 && toColumn < t) {
    t = toColumn;
    hit = q + ray.xz * t;
    color = columnColor;
  } else {
    hit = q + ray.xz * t;
    if (toWall < toFloor) {
      // Upright pieces of the rim, with a tide mark near the surface
      float joint = abs(fract(atan(hit.x, hit.y) * 6.3662) - 0.5);
      color = wallColor * (0.72 + 0.28 * smoothstep(0.5, 0.45, joint)) * (0.8 + 0.4 * waterNoise(hit * 5.0));
    } else {
      // Settled silt and stains
      float stain = waterNoise(hit * 1.3) * 0.6 + waterNoise(hit * 4.1) * 0.4;
      color = bedColor * (0.72 + 0.5 * stain);
    }
  }
  float down = -ray.y * t;
  color *= 0.76 + 0.95 * waterSunny * caustic(hit * 0.62 + down * 0.35) * smoothstep(0.02, 0.2, down);
  vec3 left = exp(-absorb * (t + down * 1.15));
  return color * left + murk * (1.0 - left);
}

// Mirrored: the things standing in the pool, or else the picture of the surroundings.
vec4 fromMirror(vec2 q, float blur) {
  vec3 ray = reflect(waterSight, waterNormal);
  ray.y = abs(ray.y);
  for (int i = 0; i < 2; i++) {
    vec4 body = bodies[i];
    if (body.x <= 0.0) continue;
    float grow = (body.z - body.x) / (body.w - body.y);
    float r0 = body.x - grow * body.y;
    float a = dot(ray.xz, ray.xz) - grow * grow * ray.y * ray.y;
    float b = dot(q, ray.xz) - grow * r0 * ray.y;
    float c = dot(q, q) - r0 * r0;
    float root = b * b - a * c;
    if (root < 0.0) continue;
    float t = (-b - sign(a) * sqrt(root)) / a;
    float high = t * ray.y;
    if (t > 0.0 && high > body.y && high < body.w) {
      vec2 hit = q + ray.xz * t;
      // Lit from the side the sun is on
      float day = 0.62 + 0.38 * dot(normalize(hit), normalize(vec2(${DAYLIGHT.from.x.toFixed(3)}, ${DAYLIGHT.from.z.toFixed(3)})));
      return vec4(bodyColors[i] * day * mix(0.16, 1.0, waterSunny), 1.0);
    }
  }
  // Without a picture: hazy sky, with the darker rows of buildings and trees below it.
  if (mirrorAt.w <= 0.0) return vec4(waterSky * mix(0.42, 0.95, smoothstep(0.1, 0.4, ray.y + 0.1 * waterNoise(ray.xz * 9.0))), 1.0);
  // The picture holds for one spot; rays from elsewhere are carried on to about where the surroundings stand.
  vec3 from = vWater - mirrorAt.xyz;
  float along = dot(from, ray);
  vec3 to = from + ray * (-along + sqrt(max(along * along - dot(from, from) + mirrorAt.w * mirrorAt.w, 0.0)));
  return vec4(textureLod(mirror, to, blur).rgb, 1.0);
}
void main() {`

const SURFACE_COLOR = /* glsl */ `
#include <color_fragment>
{
  vec2 q = vWater.xz - pool.xz;
  float far = distance(vWater, cameraPosition);
  waterSight = (vWater - cameraPosition) / far;
  // Ripples finer than a pixel are left out, and widen the reflection instead.
  vec2 across = dFdx(q), down = dFdy(q);
  float seen = max(max(length(across), length(down)), 1e-4);
  vec2 slope = waterSlope(q, across, down);
  waterBlur = smoothstep(0.01, 0.12, seen);
  waterNormal = normalize(vec3(-slope.x, 1.0, -slope.y));
  waterFoam = clamp(waterFoam, 0.0, 0.85);
  diffuseColor.rgb = mix(throughWater(q), vec3(0.86, 0.9, 0.91), waterFoam);
}`

// Lays water over a round pool.
// at [x, surface height, z], radius of the pool's wall, depth, column: radius of what stands in it
export function waterMaterial({
  at, radius, depth, column = 0, bed, wall = bed, columnColor = '#cfc8c0', absorb, murk = '#000000',
  spouts = [0, 0, 0, 0], curtain = [0, 0], bodies = [],
}) {
  const material = new MeshStandardMaterial({ roughness: 0.05 })
  const none = { size: [0, 0, 0, 1], color: '#000000' }
  const own = [bodies[0] ?? none, bodies[1] ?? none]
  const uniforms = {
    waterTime,
    pool: { value: new Vector4(...at, radius) },
    poolDepth: { value: new Vector2(depth, column) },
    bedColor: { value: new Color(bed) },
    wallColor: { value: new Color(wall) },
    columnColor: { value: new Color(columnColor) },
    absorb: { value: new Vector3(...absorb) },
    murk: { value: new Color(murk) },
    spouts: { value: new Vector4(...spouts) },
    curtain: { value: new Vector2(...curtain) },
    // Heights are given above the ground, and used above the water.
    bodies: { value: own.map(({ size: [r0, y0, r1, y1] }) => new Vector4(r0, y0 - at[1], r1, y1 - at[1])) },
    bodyColors: { value: own.map(({ color }) => new Color(color)) },
    mirror: { value: null },
    waterSky: light.waterSky,
    waterSunny: light.waterSunny,
    mirrorAt: { value: new Vector4(0, 0, 0, 0) },
  }
  material.userData.uniforms = uniforms
  material.userData.noShadow = true
  material.onBeforeCompile = (shader) => {
    withLamps(shader)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vWater;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWater = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', SURFACE_HEAD)
      .replace('#include <color_fragment>', SURFACE_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + waterBlur * 0.12, 0.7, waterFoam);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(waterNormal, 0.0)).xyz);')
      // Water mirrors 2 % of what falls on it straight from above, half as much as stone or paint
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(0.02);\nmaterial.specularColorBlended = vec3(0.02);')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
{
  vec4 mirrored = fromMirror(vWater.xz - pool.xz, 0.5 + 3.0 * waterBlur);
  radiance = mix(radiance, mirrored.rgb, mirrored.a * (1.0 - waterFoam));
}`)
  }
  material.customProgramCacheKey = () => 'water'
  return material
}

export function waterDisc(material, [x, y, z], radius, segments = 64) {
  const mesh = new Mesh(new CircleGeometry(radius, segments).rotateX(-Math.PI / 2).translate(x, y, z), material)
  mesh.receiveShadow = true
  return mesh
}

// Gives water the picture for a time of day. Without one it mirrors a plain sky. Returns whether there is one.
export function showMirror(water, time) {
  const shot = water.shots?.[time]
  const ready = shot?.face === 6
  for (const { userData } of water.materials) {
    userData.uniforms.mirror.value = ready ? shot.camera.renderTarget.texture : null
    userData.uniforms.mirrorAt.value.set(...water.centre, ready ? water.surroundings : 0)
  }
  return ready
}

// Six pictures of the surroundings, one per call, as seen from the water. Whatever stands in the pool is left out;
// the shader adds that itself, where it belongs. Returns true once the set is complete.
export function takeMirror({ gl, scene, water, time }) {
  const shot = ((water.shots ??= {})[time] ??= { face: 0, camera: null })
  if (!shot.camera) {
    const target = new WebGLCubeRenderTarget(256, { type: HalfFloatType, minFilter: LinearMipmapLinearFilter, generateMipmaps: true })
    shot.camera = new CubeCamera(0.3, 900, target)
    shot.camera.position.copy(water.centre)
    shot.camera.coordinateSystem = gl.coordinateSystem
    shot.camera.updateCoordinateSystem()
    shot.camera.updateMatrixWorld(true)
  }
  const { renderTarget } = shot.camera
  const sky = scene.getObjectByName('sky')
  const was = sky.position.clone()
  sky.position.copy(water.centre)
  water.centrepiece.visible = false
  renderTarget.texture.generateMipmaps = shot.face === 5
  gl.setRenderTarget(renderTarget, shot.face)
  gl.render(scene, shot.camera.children[shot.face])
  gl.setRenderTarget(null)
  water.centrepiece.visible = true
  sky.position.copy(was)
  shot.face++
  return showMirror(water, time)
}

// Moving water. Every drop and every strand follows a free fall from where it leaves the pipe or the rim, worked
// out on the graphics card from the time alone, so nothing has to be updated from frame to frame.

const FLIGHT = /* glsl */ `
#include <fog_pars_vertex>
uniform float waterTime;
uniform vec2 waterPixel; // height of the picture in pixels
varying vec2 vAcross;
varying float vWhite;
varying float vSolid;
vec3 flight(vec3 from, vec3 speed, float t) { return from + speed * t - vec3(0.0, ${(GRAVITY / 2).toFixed(3)} * t * t, 0.0); }
// No thinner than a pixel; thinner ones turn fainter instead.
float atLeast(float size, float depth, out float faint) {
  float pixel = depth * 2.0 / (projectionMatrix[1][1] * waterPixel.y);
  float shown = max(size, pixel * 0.75);
  faint = size / shown;
  return shown;
}`

const DROPS_VERTEX = /* glsl */ `
${FLIGHT}
attribute vec3 origin;
attribute vec3 speed;
attribute vec4 life; // seconds in the air, start, size, whiteness
void main() {
  float turn = waterTime / life.x + life.y;
  float t = fract(turn) * life.x;
  // Each time round the drop leaves a little differently
  vec3 chance = fract(sin(vec3(floor(turn) + life.y * 91.7) * vec3(12.99, 78.23, 37.72)) * 43758.5) - 0.5;
  vec3 v = speed * (1.0 + chance * vec3(0.5, 0.16, 0.5));
  vec4 centre = viewMatrix * vec4(flight(origin, v, t), 1.0);
  vec2 way = (viewMatrix * vec4(v - vec3(0.0, ${GRAVITY.toFixed(2)} * t, 0.0), 0.0)).xy;
  float fast = length(way);
  vec2 along = fast > 0.05 ? way / fast : vec2(0.0, 1.0);
  float faint;
  float size = atLeast(life.z * (0.7 + 0.6 * t / life.x), -centre.z, faint);
  // Drawn out as far as it moves while the eye takes one picture
  centre.xy += along * position.y * (size + fast * 0.008) + vec2(-along.y, along.x) * position.x * size;
  vAcross = position.xy;
  vWhite = life.w;
  vSolid = faint * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.86, t / life.x);
  vec4 mvPosition = centre;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`

const DROPS_FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform vec3 waterSun;
uniform vec3 waterSky;
varying vec2 vAcross;
varying float vWhite;
varying float vSolid;
void main() {
  float r = dot(vAcross, vAcross);
  if (r > 1.0) discard;
  // Froth scatters light in all directions; a clear drop shows the sky upside down with a glint from the sun.
  vec3 clear = mix(waterSky * 0.55, waterSky, smoothstep(0.5, -0.7, vAcross.y)) + waterSun * 0.5 * smoothstep(0.3, 0.0, distance(vAcross, vec2(0.3, 0.4)));
  vec3 color = mix(clear, waterSun * 0.52 + waterSky * 0.42, vWhite);
  gl_FragColor = vec4(color, vSolid * mix(0.75, 0.5, vWhite) * smoothstep(1.0, mix(0.55, 0.0, vWhite), r));
  if (gl_FragColor.a < 0.08) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

const STRANDS_VERTEX = /* glsl */ `
${FLIGHT}
attribute vec3 origin;
attribute vec3 speed;
attribute vec4 life; // seconds in the air, start, radius, how early it breaks up
varying float vLeft;  // the moment this bit of water left the nozzle
varying float vWay;   // how far along its way, 0 to 1
varying float vBreak;
void main() {
  vWay = position.y;
  float t = vWay * life.x;
  vec4 centre = viewMatrix * vec4(flight(origin, speed, t), 1.0);
  vec2 way = (viewMatrix * vec4(speed - vec3(0.0, ${GRAVITY.toFixed(2)} * t, 0.0), 0.0)).xy;
  vec2 along = normalize(way + vec2(0.0, 1e-4));
  vLeft = waterTime - t + life.y * 37.0;
  float faint;
  // Surface tension draws it in and lets it swell again
  float wobble = 1.0 + (0.18 + 0.4 * vWay) * sin(vLeft * 46.0 + life.y * 9.0) * sin(vLeft * 17.0);
  float size = atLeast(life.z * wobble, -centre.z, faint);
  centre.xy += vec2(-along.y, along.x) * position.x * size;
  vAcross = position.xy;
  vWhite = 0.0;
  vSolid = faint;
  vBreak = life.w;
  vec4 mvPosition = centre;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`

const STRANDS_FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform vec3 waterSun;
uniform vec3 waterSky;
varying vec2 vAcross;
varying float vWhite;
varying float vSolid;
varying float vLeft;
varying float vWay;
varying float vBreak;
float hash(float n) { return fract(sin(n) * 43758.5453); }
float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main() {
  // Smooth where it leaves the nozzle, torn into lengths and drops further on
  float body = noise(vLeft * 34.0) * 0.6 + noise(vLeft * 91.0) * 0.4;
  float torn = smoothstep(vBreak, vBreak + 0.6, vWay);
  float whole = smoothstep(torn * 0.62 - 0.12, torn * 0.62 + 0.06, body);
  float x = vAcross.x;
  float rim = x * x;
  vec3 color = mix(waterSky * 0.62, waterSky * 1.05, rim);
  color += waterSun * (0.75 * smoothstep(0.34, 0.0, abs(x - 0.32)) * (0.5 + 0.5 * body) + 0.18 * torn);
  gl_FragColor = vec4(color, vSolid * whole * mix(0.5, 0.9, rim) * smoothstep(1.0, 0.75, abs(x)));
  if (gl_FragColor.a < 0.08) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

const pixel = { value: new Vector2(1, 800) }
export const setWaterPixels = (height) => pixel.value.setY(height)

function moving(base, list, shaders) {
  const geometry = new InstancedBufferGeometry()
  geometry.index = base.index
  geometry.setAttribute('position', base.attributes.position)
  const put = (name, size) => geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list.flatMap((one) => one[name])), size))
  put('origin', 3)
  put('speed', 3)
  put('life', 4)
  geometry.instanceCount = list.length
  const uniforms = { ...UniformsUtils.clone(UniformsLib.fog), waterSun: light.dropSun, waterSky: light.dropSky }
  // It leaves its depth behind although one sees through it: gather.js has to know how far away it is.
  const material = new ShaderMaterial({ ...shaders, uniforms: { ...uniforms, waterTime, waterPixel: pixel }, transparent: true, depthWrite: true, fog: true, side: DoubleSide })
  const mesh = new Mesh(geometry, material)
  geometry.boundingSphere = new Sphere().setFromPoints(list.map(({ origin }) => new Vector3(...origin)))
  geometry.boundingSphere.radius += 1.5
  mesh.name = 'moving water'
  return mesh
}

// one: { origin [x, y, z], speed [x, y, z], life [seconds, start 0-1, size, whiteness] }
export const drops = (list) => moving(new PlaneGeometry(2, 2), list, { vertexShader: DROPS_VERTEX, fragmentShader: DROPS_FRAGMENT })
// one: { origin, speed, life [seconds, start, radius, where along its way it breaks up 0-1] }
export const strands = (list) => moving(new PlaneGeometry(2, 1, 1, 22).translate(0, 0.5, 0), list, { vertexShader: STRANDS_VERTEX, fragmentShader: STRANDS_FRAGMENT })

// Seconds until something thrown up at this speed has fallen to `drop` metres below where it started
export const airTime = (up, drop) => (up + Math.sqrt(up * up + 2 * GRAVITY * drop)) / GRAVITY

// Water mixed with air stands up as a white, frothing plume. height in metres.
export function plume([x, y, z], height, { count = 60, spread = 0.2, size = 0.022, seed = 1, drop = 0 } = {}) {
  const rnd = random(seed)
  return Array.from({ length: count }, () => {
    const a = rnd() * Math.PI * 2
    const out = rnd() ** 1.4 * spread
    const up = Math.sqrt(2 * GRAVITY * height) * (0.5 + 0.5 * rnd() ** 0.45)
    const near = rnd() * 0.025
    return { origin: [x + Math.cos(a) * near, y, z + Math.sin(a) * near], speed: [Math.cos(a) * out, up, Math.sin(a) * out], life: [airTime(up, drop), rnd(), size * (0.55 + rnd() * 0.9), 0.65 + rnd() * 0.35] }
  })
}

// Small drops thrown up where water strikes water
export function splash([x, y, z], { count = 6, high = 0.09, seed = 1, reach = 0.04 } = {}) {
  const rnd = random(seed)
  return Array.from({ length: count }, () => {
    const a = rnd() * Math.PI * 2
    const up = Math.sqrt(2 * GRAVITY * high) * (0.45 + rnd() * 0.6)
    const out = 0.12 + rnd() * 0.4
    const from = rnd() * reach
    return { origin: [x + Math.cos(a) * from, y, z + Math.sin(a) * from], speed: [Math.cos(a) * out, up, Math.sin(a) * out], life: [airTime(up, 0), rnd(), 0.004 + rnd() * 0.005, rnd() * 0.5] }
  })
}
