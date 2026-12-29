import { Pass } from 'postprocessing'
import { HalfFloatType, LinearFilter, Matrix4, NearestFilter, Quaternion, RedFormat, ShaderChunk, ShaderMaterial, Uniform, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three'
import { Figure, FIGURE } from './figure'

// Every picture is drawn a fraction of a pixel aside from the last one, and what the pictures before it have shown is
// kept: it is moved to where the camera sees it now and refined with the new picture. So the campus is as fine while
// walking as it is standing still, with smooth edges, although fewer pixels are drawn each time.

// With fewer pixels the graphics card takes coarser versions of the textures. Here it is told to take the finer ones, or
// brick and paving would turn plain. Phones draw without this pass and need none of it.
if (!window.matchMedia('(pointer: coarse)').matches) {
  for (const [chunk, call, finer] of [
    ['map_fragment', 'texture2D( map, vMapUv )', -0.9],
    ['emissivemap_fragment', 'texture2D( emissiveMap, vEmissiveMapUv )', -0.9],
    ['normal_fragment_maps', 'texture2D( normalMap, vNormalMapUv )', -0.6],
  ]) {
    const told = call.replace(' )', `, ${finer} )`)
    if (ShaderChunk[chunk].includes(call)) ShaderChunk[chunk] = ShaderChunk[chunk].replaceAll(call, told)
    else if (!ShaderChunk[chunk].includes(told)) console.warn(`gather: ${chunk} has changed`)
  }
}

const vertexShader = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`

const refine = /* glsl */ `
uniform sampler2D picture; // the new one, small
uniform sampler2D depths;
uniform sampler2D past; // rgb in steps the eye sees, a: how much has been gathered there
uniform vec2 pixels;
uniform vec2 full;
uniform vec2 aside; // how far the new picture is moved, in its own pixels
uniform mat4 back; // from a point of the new picture to its place in the last one
uniform float still;
uniform float most;
varying vec2 vAt;

vec3 toEye(vec3 c) {
  c = sqrt(clamp(c, 0.0, 1.0));
  return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25)));
}

void main() {
  vec2 at = vAt * pixels;
  ivec2 last = ivec2(pixels) - 1;
  ivec2 middle = ivec2(floor(at - aside));
  float grow = full.x / pixels.x;

  // The new picture around this point: sharp is only what lies right here, soft fills in where nothing is known yet.
  vec3 sharp = vec3(0.0), soft = vec3(0.0), mean = vec3(0.0), square = vec3(0.0);
  float sharps = 0.0, softs = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = middle + ivec2(x, y);
    vec3 c = toEye(texelFetch(picture, clamp(q, ivec2(0), last), 0).rgb);
    vec2 off = vec2(q) + 0.5 + aside - at;
    float r = dot(off, off);
    float a = exp(-2.3 * r * grow * grow), b = exp(mix(-2.0, -1.15, still) * r);
    sharp += c * a; sharps += a;
    soft += c * b; softs += b;
    mean += c; square += c * c;
  }
  soft /= softs;
  mean /= 9.0;
  vec3 spread = sqrt(max(square / 9.0 - mean * mean, 0.0));

  // Outlines go with what is in front.
  float depth = texelFetch(depths, clamp(middle, ivec2(0), last), 0).r;
  for (int i = 0; i < 4; i++) {
    ivec2 q = clamp(middle + ivec2((i & 1) * 2 - 1, (i & 2) - 1), ivec2(0), last);
    float d = texelFetch(depths, q, 0).r;
    depth = min(depth, d);
  }
  // Worked out for this very point. The way its neighbour has moved is not quite the same: walking on, everything grows
  // by a few hundredths from picture to picture, and that much beside the mark each time makes letters double.
  vec4 was = back * vec4((vAt - aside / pixels) * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec2 from = was.xy / was.w * 0.5 + 0.5;
  if (all(lessThan(abs((from - vAt) * full), vec2(0.02)))) from = vAt;

  float known = 0.0;
  float lost = 0.0; // how far the pictures before are wrong here
  vec3 kept = soft;
  if (all(greaterThan(from, vec2(0.0))) && all(lessThan(from, vec2(1.0)))) {
    // A curve through the neighbouring pixels: plain blending would make the picture softer with every step.
    vec2 p = from * full;
    vec2 m = floor(p - 0.5) + 0.5;
    vec2 f = p - m;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
    vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
    vec2 w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2;
    vec2 a = (m - 1.0) / full, b = (m + w2 / w12) / full, c = (m + 2.0) / full;
    float wl = w0.x * w12.y, wr = w3.x * w12.y, wb = w12.x * w0.y, wt = w12.x * w3.y, wm = w12.x * w12.y;
    vec4 mid = texture2D(past, b);
    vec3 sum = mid.rgb * wm + texture2D(past, vec2(a.x, b.y)).rgb * wl + texture2D(past, vec2(c.x, b.y)).rgb * wr
      + texture2D(past, vec2(b.x, a.y)).rgb * wb + texture2D(past, vec2(b.x, c.y)).rgb * wt;
    vec3 old = sum / (wm + wl + wr + wb + wt);
    known = min(texelFetch(past, ivec2(p), 0).a, most);

    // What cannot be there any more, because something moved or came into view, is brought back to what is there now.
    // In an even sky any rest of a mast that has gone past would stay as a fine line.
    vec3 room = spread * mix(1.7, 3.4, still) + mix(0.001, 0.004, still);
    vec3 off = (old - soft) / room;
    float over = max(max(abs(off.x), abs(off.y)), max(abs(off.z), 1.0));
    kept = soft + (old - soft) / over;
    float wrong = clamp((over - 1.0) * 0.7, 0.0, 1.0);
    known *= mix(1.0, 0.25, wrong);
    lost = wrong * (1.0 - still);
  }
  float crisp = smoothstep(0.8, 3.2, known);
  vec3 fresh = mix(soft, (sharp + soft * 0.02) / (sharps + 0.02), crisp);
  float share = mix(min(sharps + 0.02, 1.0), 1.0, lost);
  fresh = mix(fresh, soft, lost);
  // The tips of leaves are thinner than a pixel and would light up as single dots on the way.
  vec3 widest = spread * mix(1.2, 9.0, still);
  fresh = mean + clamp(fresh - mean, -widest, widest);
  gl_FragColor = vec4(mix(kept, fresh, share / (share + known)), known + share);
}`

// How near everything in the picture is, for carry. Not written by refine along with the colours: a shader with two results
// is made by the driver only when it is first used, and holds up the first picture.
const nearest = /* glsl */ `
uniform sampler2D depths;
uniform vec2 pixels;
uniform vec2 aside;
varying vec2 vAt;
void main() {
  ivec2 last = ivec2(pixels) - 1;
  ivec2 middle = ivec2(floor(vAt * pixels - aside));
  float depth = texelFetch(depths, clamp(middle, ivec2(0), last), 0).r;
  for (int i = 0; i < 4; i++) depth = min(depth, texelFetch(depths, clamp(middle + ivec2((i & 1) * 2 - 1, (i & 2) - 1), ivec2(0), last), 0).r);
  gl_FragColor = vec4(1.0 - depth);
}`

const shown = (own, body) => /* glsl */ `
#include <common>
#include <dithering_pars_fragment>
uniform sampler2D past;
uniform float crispness;
varying vec2 vAt;
vec3 toLight(vec3 c) {
  float d = c.x - c.z;
  return clamp(vec3(d + c.y, c.x + c.z, d - c.y), 0.0, 1.0);
}
${own}
${FIGURE}
void main() {
  vec3 c;
${body}
  gl_FragColor = vec4(c * c, 1.0);
  #include <colorspace_fragment>
  #include <dithering_fragment>
}`

const show = shown(/* glsl */ `
uniform sampler2D nears; // see carry
vec3 seen(ivec2 q) {
  return toLight(texelFetch(past, clamp(q, ivec2(0), textureSize(past, 0) - 1), 0).rgb);
}`, /* glsl */ `
  ivec2 q = ivec2(gl_FragCoord.xy);
  c = seen(q);
  vec3 a = seen(q + ivec2(1, 0)), b = seen(q - ivec2(1, 0)), d = seen(q + ivec2(0, 1)), e = seen(q - ivec2(0, 1));
  // A little sharper, but never lighter or darker than what is next to it
  vec3 least = min(c, min(min(a, b), min(d, e))), most = max(c, max(max(a, b), max(d, e)));
  c = withFigure(clamp(c + (c * 4.0 - a - b - d - e) * crispness, least, most), texelFetch(nears, q, 0).x);`)

// The camera has gone on since the picture was drawn.
const carry = shown(/* glsl */ `
uniform sampler2D nears; // 1 - depth of each pixel, so that it is fine far away too
uniform mat4 onward; // from a place in the picture to where it is seen now
uniform mat4 backward;
uniform float closest; // how near the nearest things are
vec2 gone(mat4 way, vec2 at, float near) {
  vec4 to = way * vec4(at * 2.0 - 1.0, 1.0 - 2.0 * near, 1.0);
  return to.xy / to.w * 0.5 + 0.5;
}
// What is seen at v now; at: where that lies in the picture
vec3 seenAt(vec2 v, out vec2 at) {
  // Where in the picture lies what is seen here now? What can be seen here lies on a line through the picture, from the
  // things that are nearest to those far away. First what lies behind, found in a few steps: what is there would have moved
  // so far.
  vec2 full = vec2(textureSize(past, 0));
  vec4 end = backward * vec4(v * 2.0 - 1.0, 1.0, 1.0), begin = end - backward[2] * 2.0 * closest;
  vec2 far = end.xy / end.w * 0.5 + 0.5;
  at = far;
  for (int i = 0; i < 5; i++) at += v - gone(onward, at, textureLod(nears, at, 0.0).x);
  float behind = textureLod(nears, at, 0.0).x;
  // Something nearer may be in front of it by now. So the line is followed, and the first thing on it that really ends up
  // here is taken.
  vec2 line = (begin.xy / begin.w * 0.5 + 0.5 - far) * full;
  float steps = min(ceil(length(line) / 5.0), 20.0);
  bool found = false;
  for (float i = 0.5; i < steps; i++) {
    vec4 h = mix(begin, end, i / steps);
    vec3 q = h.xyz / h.w * 0.5 + 0.5;
    if (1.0 - q.z < behind * 1.03) break;
    if (textureLod(nears, q.xy, 0.0).x < 1.0 - q.z) continue;
    vec2 other = q.xy;
    for (int j = 0; j < 3; j++) other += v - gone(onward, other, textureLod(nears, other, 0.0).x);
    float own = textureLod(nears, other, 0.0).x;
    vec2 miss = (gone(onward, other, own) - v) * full;
    if (own > behind * 1.03 && dot(miss, miss) < 0.6) { at = other; found = true; break; }
  }
  vec2 beyond = (gone(onward, at, behind) - v) * full;
  if (!found && dot(beyond, beyond) > 6.0) {
    // Something hid this until now. The first thing next to it that lies well behind comes closest to what must be here.
    vec2 way = normalize(line + 1e-4) / full;
    vec2 start = at;
    for (int i = 0; i < 8; i++) {
      vec2 side = start + way * (i % 2 == 0 ? 1.0 : -1.0) * 4.0 * pow(2.0, float(i / 2));
      float there = textureLod(nears, side, 0.0).x;
      if (there < behind * 0.88) { at = side; behind = there; }
    }
  }
  vec2 p = clamp(at, vec2(0.0), vec2(1.0)) * full;
  vec2 m = floor(p - 0.5) + 0.5;
  vec2 f = p - m;
  vec2 w0 = f * (-0.75 + f * (1.5 - 0.75 * f));
  vec2 w1 = 1.0 + f * f * (-2.25 + 1.25 * f);
  vec2 w3 = f * f * (-0.75 + 0.75 * f);
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 w12 = w1 + w2;
  vec2 a = (m - 1.0) / full, b = (m + w2 / w12) / full, d = (m + 2.0) / full;
  float wl = w0.x * w12.y, wr = w3.x * w12.y, wb = w12.x * w0.y, wt = w12.x * w3.y, wm = w12.x * w12.y;
  vec3 mid = texture2D(past, b).rgb, l = texture2D(past, vec2(a.x, b.y)).rgb, r = texture2D(past, vec2(d.x, b.y)).rgb;
  vec3 u = texture2D(past, vec2(b.x, a.y)).rgb, o = texture2D(past, vec2(b.x, d.y)).rgb;
  vec3 c = (mid * wm + l * wl + r * wr + u * wb + o * wt) / (wm + wl + wr + wb + wt);
  vec3 least = min(mid, min(min(l, r), min(u, o))), most = max(mid, max(max(l, r), max(u, o)));
  return toLight(clamp(c + (c * 4.0 - l - r - u - o) * crispness * 0.5, least, most));
}`, /* glsl */ `
  // Taking each pixel from one place leaves steps at the outlines of near things, so there two places are mixed.
  float near = 0.0, parts = 1.0;
  c = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 at, one = 1.0 / vec2(textureSize(past, 0));
    c += seenAt(vAt + float(i) * 0.45 * one, at);
    if (i > 0) { parts += 1.0; continue; }
    near = textureLod(nears, at, 0.0).x;
    vec4 around = vec4(textureLod(nears, at + vec2(one.x, 0.0) * 1.5, 0.0).x, textureLod(nears, at - vec2(one.x, 0.0) * 1.5, 0.0).x,
      textureLod(nears, at + vec2(0.0, one.y) * 1.5, 0.0).x, textureLod(nears, at - vec2(0.0, one.y) * 1.5, 0.0).x);
    float least = min(near, min(min(around.x, around.y), min(around.z, around.w))), most = max(near, max(max(around.x, around.y), max(around.z, around.w)));
    if (most < least * 1.6 + 1e-6) break;
  }
  c = withFigure(c / parts, near);`)

// Evenly spread places within a pixel
const halton = (i, base) => {
  let f = 1, r = 0
  for (; i > 0; i = Math.floor(i / base)) r += (f /= base) * (i % base)
  return r - 0.5
}
const PLACES = Array.from({ length: 32 }, (_, i) => [halton(i + 1, 2), halton(i + 1, 3)])
// How far a picture can be moved along before too much is missing in it: metres and radians. When the computer falters the
// walker is further on by then, and what is shown stays behind him a little rather than being torn.
const FARTHEST = 0.3
const BEYOND = 1.015 // how far beyond the edge of the picture its last pixels may be drawn out
const TURNED = 0.05
const CORNERS = [[-1, -1], [-1, 1], [1, -1], [1, 1]]
const one = new Vector3(1, 1, 1)
const eye = new Vector3()
const look = new Quaternion()
const sight = new Matrix4()
const middle = new Vector3()
const place = new Vector4()
const size = new Vector2()
// Pictures after which nothing gets finer any more
export const ENOUGH = 32

export class Gather extends Pass {
  constructor(camera, scene, guide) {
    super('Gather')
    this.view = camera
    this.guide = guide // () => the group of whoever walks ahead
    this.figure = new Figure(scene, guide)
    this.needsDepthTexture = true
    this.needsSwap = false
    const target = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false })
    this.targets = [target(), target()]
    this.nears = new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false })
    this.refine = new ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, vertexShader, fragmentShader: refine,
      uniforms: {
        picture: new Uniform(null), depths: new Uniform(null), past: new Uniform(null), pixels: new Uniform(new Vector2()),
        full: new Uniform(new Vector2()), aside: new Uniform(new Vector2()), back: new Uniform(new Matrix4()),
        still: new Uniform(0), most: new Uniform(6),
      },
    })
    this.show = new ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, dithering: true, vertexShader, fragmentShader: show,
      uniforms: {
        past: new Uniform(null), crispness: new Uniform(0.14), nears: new Uniform(this.nears.texture), ...this.figure.uniforms,
      },
    })
    this.carry = this.nearest = null // see prepare
    this.untried = false
    this.count = 0
    this.before = new Matrix4() // what the camera saw last time
    this.now = new Matrix4()
    this.straight = [new Matrix4(), new Matrix4()]
    this.stood = { position: new Vector3(), quaternion: new Quaternion() } // the camera, in the last picture
    // Set when a picture is drawn in parts, see resizable in passes.js: the camera as it is now
    this.onward = null
    this.still = true
  }

  // Makes what moves a picture along. The first picture does not need it, so it does not have to wait for it either.
  async prepare(compile, compileOnPage) {
    const { past, crispness, nears } = this.show.uniforms
    const { depths, pixels, aside } = this.refine.uniforms
    const near = new ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader, fragmentShader: nearest, uniforms: { depths, pixels, aside } })
    const material = new ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, dithering: true, vertexShader, fragmentShader: carry,
      uniforms: {
        past, crispness, nears, ...this.figure.uniforms, onward: new Uniform(new Matrix4()), backward: new Uniform(new Matrix4()), closest: new Uniform(0),
      },
    })
    await Promise.all([compile(near), compileOnPage(material)])
    Object.assign(this, { nearest: near, carry: material, untried: true })
  }

  setDepthTexture(texture) {
    this.refine.uniforms.depths.value = texture
  }

  // Moves the picture that is drawn next a little aside.
  lean(width, height) {
    const { view, straight, refine: { uniforms } } = this
    const [x, y] = PLACES[this.count++ % PLACES.length]
    straight[0].copy(view.projectionMatrix)
    straight[1].copy(view.projectionMatrixInverse)
    uniforms.aside.value.set(x, y)
    view.projectionMatrix.elements[8] += (2 * x) / width
    view.projectionMatrix.elements[9] += (2 * y) / height
    view.projectionMatrixInverse.copy(view.projectionMatrix).invert()
  }

  upright() {
    this.view.projectionMatrix.copy(this.straight[0])
    this.view.projectionMatrixInverse.copy(this.straight[1])
  }

  // Whether there is no picture yet that fits the page
  stale(renderer) {
    const { x, y } = renderer.getDrawingBufferSize(size)
    const [{ width, height }] = this.targets
    return width !== x || height !== y
  }

  render(renderer, input) {
    const { view, targets, before, now, straight, refine: { uniforms: u } } = this
    renderer.getDrawingBufferSize(u.full.value)
    const [past, next] = targets
    for (const target of targets) {
      if (target.width === u.full.value.x && target.height === u.full.value.y) continue
      target.setSize(u.full.value.x, u.full.value.y)
      renderer.setRenderTarget(target)
      renderer.clear(true, false, false)
    }
    now.multiplyMatrices(straight[0], view.matrixWorldInverse)
    u.back.value.multiplyMatrices(before, view.matrixWorld).multiply(view.projectionMatrixInverse)
    const still = now.elements.every((n, i) => Math.abs(n - before.elements[i]) < 1e-6)
    u.still.value = still ? 1 : 0
    // Each time it is moved the kept picture gets a little softer, so on the way fewer of them count, and what is shown is
    // sharpened more.
    u.most.value = still ? 14 : 3
    this.still = still

    u.picture.value = input.texture
    u.pixels.value.set(input.width, input.height)
    u.past.value = past.texture
    this.fullscreenMaterial = this.refine
    renderer.setRenderTarget(next)
    renderer.render(this.scene, this.camera)

    if (this.nearest) {
      this.nears.setSize(next.width, next.height)
      this.fullscreenMaterial = this.nearest
      renderer.setRenderTarget(this.nears)
      renderer.render(this.scene, this.camera)
    }

    targets.reverse()
    before.copy(now)
    this.stood.position.copy(view.position)
    this.stood.quaternion.copy(view.quaternion)
    this.put(renderer)
  }

  // Shows the picture as it is or, if onward is set, as the camera would see it by now.
  put(renderer) {
    const { onward, stood, before, still, view, figure, straight, targets: [{ texture }], show: { uniforms: { past, crispness } } } = this
    past.value = texture
    crispness.value += ((still ? 0.14 : 0.3) - crispness.value) * 0.25
    if (onward) {
      const { uniforms: u } = this.carry
      let part = Math.min(1, FARTHEST / (stood.position.distanceTo(onward.position) + 1e-6), TURNED / (stood.quaternion.angleTo(onward.quaternion) + 1e-6))
      for (let i = 0; i < 6; i++, part *= 0.7) {
        sight.compose(eye.lerpVectors(stood.position, onward.position, part), look.slerpQuaternions(stood.quaternion, onward.quaternion, part), one)
        sight.invert().premultiply(onward.projectionMatrix)
        // Whether the picture reaches to all four corners
        u.backward.value.copy(sight).invert().premultiply(before)
        if (CORNERS.every(([x, y]) => {
          place.set(x, y, 1, 1).applyMatrix4(u.backward.value)
          return Math.max(Math.abs(place.x), Math.abs(place.y)) < place.w * BEYOND
        })) break
      }
      u.onward.value.copy(before).invert().premultiply(sight)
      u.closest.value = this.view.near / 1.2
    }
    if (onward) figure.draw(renderer, view, eye, look, onward.projectionMatrix, middle.subVectors(eye, onward.position), false)
    else figure.draw(renderer, view, view.position, view.quaternion, straight[0], middle.set(0, 0, 0), still)
    renderer.setRenderTarget(null)
    if (onward || this.untried) {
      // The graphics card takes a moment for its first use, so that is over before anyone walks. It is drawn over right away.
      this.untried = false
      this.fullscreenMaterial = this.carry
      renderer.render(this.scene, this.camera)
      if (onward) return
    }
    this.fullscreenMaterial = this.show
    renderer.render(this.scene, this.camera)
  }

  dispose() {
    for (const one of [...this.targets, this.figure, this.nears, this.refine, this.show, this.nearest, this.carry]) one?.dispose()
    super.dispose()
  }
}
