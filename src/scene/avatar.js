import {
  Box3, BufferAttribute, DepthTexture, Group, MathUtils, Matrix4, MeshBasicMaterial, NearestFilter, OrthographicCamera, Quaternion, Sphere, Vector3, WebGLRenderTarget,
} from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { asideAt, sampleCamera, shownAt, standAt, turnNarrow } from '../data/route'
import walkway from '../data/walkway.json'
import { footfall } from '../store/useSound'
import { voice } from '../store/voice'
import { guideShadow, withLamps } from './lamps'
import { mouthAt } from './speech'
import { level, white } from './surface'

// The guide: he walks a few metres ahead of the visitor, stops when the scrolling stops, turns round and shows what is
// there. Where he is depends on the scroll alone; how he moves follows from how fast that place changes. He walks,
// and runs when the visitor scrolls fast. However fast that is, he stays in the picture, whole.
const { clamp, damp, lerp, smoothstep, degToRad } = MathUtils
const HIDDEN = 42 // screens; from here on the drone is too high to see him
const LAST = 39.9 // he says goodbye

// --- The way he takes: points every tenth of a screen, and the height of the ground along it ---
const points = walkway.way.map((cm) => cm / 100)
const count = points.length / 2
function placeAt(s, out) {
  const t = clamp(s / walkway.step, 0, count - 1)
  const i = Math.min(Math.floor(t), count - 2)
  const u = t - i
  for (const axis of [0, 1]) {
    const p = (k) => points[clamp(k, 0, count - 1) * 2 + axis]
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)]
    out[axis] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)
  }
  return out
}
const FINE = 16 // parts of a step between two points
const metres = [0]
{
  const [a, b] = [[0, 0], [0, 0]]
  placeAt(0, a)
  for (let i = 1; i <= (count - 1) * FINE; i++) {
    placeAt((i / FINE) * walkway.step, b)
    metres.push(metres[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]))
    a.splice(0, 2, ...b)
  }
}
const wayAt = (s) => {
  const t = clamp((s / walkway.step) * FINE, 0, metres.length - 1)
  const i = Math.min(Math.floor(t), metres.length - 2)
  return lerp(metres[i], metres[i + 1], t - i)
}
const profile = walkway.ground.map(([s, y]) => [wayAt(s), y])
function heightAt(way) {
  let [low, high] = [0, profile.length - 1]
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (profile[middle][0] <= way) low = middle
    else high = middle
  }
  const [a, b] = [profile[low], profile[high]]
  return lerp(a[1], b[1], b[0] > a[0] ? clamp((way - a[0]) / (b[0] - a[0]), 0, 1) : 1)
}
const heightAround = (way, reach) => {
  let sum = 0
  for (let i = -3; i <= 3; i++) sum += heightAt(way + (i / 3) * reach)
  return sum / 7
}

// --- Gait: how far the joints are bent through one cycle of two steps, from the moment the heel touches down ---
// Degrees: thigh forwards, knee bent, foot pulled up. Measured averages of people walking and running.
const curve = (keys) => (p) => {
  const at = p - Math.floor(p)
  const n = keys.length
  const next = keys.findIndex(([t]) => t > at)
  const i = next < 0 ? n - 1 : next - 1
  const key = (k) => [keys[((k % n) + n) % n][0] + Math.floor(k / n), keys[((k % n) + n) % n][1]]
  const [a, b, c, d] = [key(i - 1), key(i), key(i + 1), key(i + 2)]
  const span = c[0] - b[0]
  const u = (at - b[0]) / span
  const m0 = ((c[1] - a[1]) / (c[0] - a[0])) * span
  const m1 = ((d[1] - b[1]) / (d[0] - b[0])) * span
  return (2 * u ** 3 - 3 * u * u + 1) * b[1] + (u ** 3 - 2 * u * u + u) * m0 + (3 * u * u - 2 * u ** 3) * c[1] + (u ** 3 - u * u) * m1
}
const WALK = {
  thigh: curve([[0, 25], [0.1, 22], [0.2, 13], [0.3, 4], [0.4, -5], [0.5, -12], [0.6, -9], [0.7, 9], [0.8, 23], [0.9, 28]]),
  knee: curve([[0, 4], [0.1, 15], [0.2, 15], [0.3, 9], [0.4, 6], [0.5, 13], [0.6, 37], [0.72, 62], [0.82, 46], [0.92, 11]]),
  ankle: curve([[0, 0], [0.08, -5], [0.2, 3], [0.3, 7], [0.42, 10], [0.5, 4], [0.6, -16], [0.66, -18], [0.75, -5], [0.85, 1]]),
}
const RUN = {
  thigh: curve([[0, 28], [0.1, 19], [0.2, 2], [0.3, -15], [0.38, -21], [0.5, -10], [0.6, 12], [0.7, 32], [0.8, 41], [0.9, 38]]),
  knee: curve([[0, 15], [0.1, 36], [0.16, 40], [0.24, 32], [0.36, 16], [0.48, 52], [0.6, 88], [0.68, 96], [0.8, 74], [0.91, 30]]),
  ankle: curve([[0, 4], [0.1, 18], [0.17, 22], [0.28, 6], [0.37, -18], [0.5, -12], [0.65, -2], [0.85, 4]]),
}
const RUNS = [5.5, 9] // metres a second: from a walk to a full run
const QUICKEST = [1.12, 1.75] // cycles a second, walking and running
const LEAP = 400 // metres a second; nobody scrolls that fast, so he has been put somewhere else

const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
const shortest = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle))
const ease = (t) => t * t * (3 - 2 * t)
// Rises over the first part of a stretch of time and falls over the last
const during = (t, from, to, fade) => ease(clamp((t - from) / fade, 0, 1)) * ease(clamp((to - t) / fade, 0, 1))

// Where a part of him is, for the order in which things are drawn. three.js would work that out from each of its points, bones
// and all, and the first picture would wait for it; a few of them tell as much.
function around(mesh) {
  const { count } = mesh.geometry.attributes.position
  const box = new Box3()
  const point = new Vector3()
  for (let i = 0; i < count; i += 40) box.expandByPoint(mesh.getVertexPosition(i, point))
  return box.getBoundingSphere(new Sphere())
}

// His own shadow. The shadows of the campus stand still and are drawn only now and then; he moves all the time, so he
// has a small map to himself, which every material looks up (see GUIDE_CODE in lamps.js).
const MAP = 384
const REACH = 1.35
const lightView = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

export function createGuide(gltf) {
  const group = new Group()
  group.name = 'guide'
  // A copy, since React may set this up twice, and a figure can only stand in one place.
  const figure = clone(gltf.scene)
  group.add(figure)
  const bones = {}
  const meshes = []
  const faces = [] // the parts that move when he speaks
  figure.traverse((o) => {
    if (o.isBone) bones[o.name] = o
    if (!o.isMesh) return
    // He is close by whenever he is there at all, and his bones move far from where the shapes were made.
    o.frustumCulled = false
    o.receiveShadow = true
    // Which bones a point hangs on comes as whole numbers. For those Windows makes each of his shaders a second time, while
    // everything waits, so they are given as ordinary ones.
    const { skinIndex } = o.geometry.attributes
    if (skinIndex && !(skinIndex.array instanceof Float32Array)) {
      const { count } = skinIndex
      o.geometry.setAttribute('skinIndex', new BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => skinIndex.getComponent(i >> 2, i & 3)), 4))
    }
    if (o.material.map) {
      o.material.map.anisotropy = 4
      // Lights his face a little at night; see shade()
      o.material.emissiveMap = o.material.map
      o.material.emissive.set('#ffd9b8')
      o.material.emissiveIntensity = 0
    }
    // Eyes, lashes and teeth make do with the shaders of the skin, see `level` in surface.js.
    if (!o.material.transparent) {
      const { material } = o
      if (!material.map) Object.assign(material, { map: white, emissiveMap: white })
      if (!material.normalMap) {
        material.normalMap = level
        material.normalScale.set(0, 0)
      }
      material.roughnessMap ??= white
      material.metalnessMap ??= white
    }
    o.material.onBeforeCompile = withLamps
    o.material.customProgramCacheKey = () => 'guide'
    if (o.morphTargetInfluences) faces.push(o)
    meshes.push(o)
  })
  figure.updateMatrixWorld(true)
  for (const mesh of meshes) mesh.boundingSphere = around(mesh)
  const rest = Object.fromEntries(Object.entries(bones).map(([name, bone]) => [name, bone.position.clone()]))
  const down = (name) => rest[name].clone().normalize()
  const SIDES = [
    { x: 1, n: 'L', after: 0 },
    { x: -1, n: 'R', after: 0.5 },
  ].map((side) => ({ ...side, thigh: rest[`shin${side.n}`].length(), shin: rest[`foot${side.n}`].length() }))
  const leg = SIDES[0].thigh + SIDES[0].shin
  const hipJoint = rest.hips.clone().add(rest.thighL)
  const standing = hipJoint.clone().add(rest.shinL).add(rest.footL) // the ankle of someone who stands
  const sole = standing.y
  const ball = rest.toesL.z

  const depthTarget = new WebGLRenderTarget(MAP, MAP, { depthTexture: new DepthTexture(MAP, MAP), minFilter: NearestFilter, magFilter: NearestFilter })
  const depthOnly = new MeshBasicMaterial({ colorWrite: false })
  const lamp = new OrthographicCamera(-REACH, REACH, REACH, -REACH, 0.1, 8)

  const now = {
    s: -1, way: 0, ground: 0, speed: 0, cycle: 0, yaw: 0, moving: 0, turning: 0, still: 0, running: 0, slope: 0, pelvis: 0, foot: 0, sign: 1, gaze: [0, 0], sinceStart: 0,
    point: 0, wave: 0, arm: 1, talk: 0, tilt: 0, face: [0, 0, 0, 0, 0, 0], drawn: 0,
  }
  const spot = [0, 0]
  const before = [0, 0]
  const after = [0, 0]
  const v = Array.from({ length: 5 }, () => new Vector3())
  const eye = new Vector3()
  const subject = new Vector3() // where the camera looks
  const shown = new Vector3() // what he points to
  const q = Object.fromEntries(['hips', 'spine', 'chest', 'neck', 'shoulder', 'upper', 'fore', 'hand', 'a', 'b', 'c'].map((name) => [name, new Quaternion()]))

  // One leg at a moment of the cycle: the ankle, seen from the hip joint, and the pitch of the foot (radians, toes up)
  const stepAt = (p, size, running, side, out) => {
    const mix = (joint) => lerp(WALK[joint](p), RUN[joint](p), running) * size
    const thigh = degToRad(mix('thigh'))
    const shin = thigh - degToRad(Math.max(mix('knee'), 2))
    out.z = side.thigh * Math.sin(thigh) + side.shin * Math.sin(shin)
    out.y = -side.thigh * Math.cos(thigh) - side.shin * Math.cos(shin)
    out.pitch = shin + degToRad(mix('ankle'))
    // The lowest of heel and ball of the foot
    const [c, n] = [Math.cos(out.pitch), Math.sin(out.pitch)]
    out.low = out.y - sole * c + Math.min(-0.055 * n, ball * n)
    return out
  }
  const steps = [{}, {}]
  const probe = [{}, {}]
  // Metres he gets on in one cycle: as far as the foot that stands on the ground moves back under him.
  const strideOf = (size, running) => {
    const [from, to] = [0.12, lerp(0.42, 0.3, running)]
    stepAt(from, size, running, SIDES[0], probe[0])
    stepAt(to, size, running, SIDES[0], probe[1])
    return Math.max((probe[0].z - probe[1].z) / (to - from), 0.3)
  }

  function legs(ahead, moving, size, running) {
    SIDES.forEach((side, i) => stepAt(now.cycle + side.after, size, running, side, steps[i]))
    const lowest = Math.min(steps[0].low, steps[1].low)
    // In a run both feet leave the ground for a moment.
    const flight = running * 0.055 * Math.max(0, Math.sin((now.cycle * 2 - 0.62) * Math.PI * 2)) * moving
    const bob = lerp(hipJoint.y, -lowest + flight, moving)
    const base = heightAround(now.ground, 0.42)
    const width = lerp(standing.x * 0.86, 0.066, moving)
    const feet = SIDES.map((side, i) => {
      const step = steps[i]
      const stagger = i ? -0.05 : 0.05
      const z = lerp(standing.z - hipJoint.z + stagger, step.z, moving)
      const floor = heightAround(now.ground + z * ahead, 0.1) - base
      const lift = lerp(sole, step.y - lowest + flight, moving)
      return { x: side.x * width, y: floor + lift, z, pitch: step.pitch * moving, stands: lift < sole + 0.05 }
    })
    // The hips come down as far as the lower foot needs.
    let height = bob
    for (const { x, y, z, stands } of feet) if (stands || moving < 0.5) height = Math.min(height, y + Math.sqrt(Math.max((leg * 0.992) ** 2 - z * z - (Math.abs(x) - hipJoint.x) ** 2, 0.2)))
    now.pelvis = height
    return { feet, height, base }
  }

  function setLeg(side, foot, height, hips, inverse) {
    const { n } = side
    const joint = v[0].copy(rest[`thigh${n}`]).applyQuaternion(hips)
    const to = v[1].set(foot.x - joint.x - bones.hips.position.x, foot.y - height, foot.z)
    const far = clamp(to.length(), 0.3, leg * 0.999)
    to.normalize()
    const bend = Math.acos(clamp((side.thigh ** 2 + far * far - side.shin ** 2) / (2 * side.thigh * far), -1, 1))
    // The knee goes forwards, square to the line from hip to ankle.
    const forwards = v[2].set(side.x * 0.1, 0, 1).addScaledVector(to, -v[2].dot(to)).normalize()
    const thigh = v[3].copy(to).multiplyScalar(Math.cos(bend)).addScaledVector(forwards, Math.sin(bend))
    const shin = v[4].copy(to).multiplyScalar(far).addScaledVector(thigh, -side.thigh).normalize()
    q.a.setFromUnitVectors(down(`shin${n}`), thigh)
    bones[`thigh${n}`].quaternion.copy(inverse).multiply(q.a)
    q.b.setFromUnitVectors(down(`foot${n}`), shin)
    bones[`shin${n}`].quaternion.copy(q.a.invert()).multiply(q.b)
    q.c.setFromAxisAngle(Y, side.x * 0.09).multiply(q.a.setFromAxisAngle(X, -foot.pitch))
    bones[`foot${n}`].quaternion.copy(q.b.invert()).multiply(q.c)
    // While the heel comes up, the toes stay flat on the ground.
    bones[`toes${n}`].quaternion.setFromAxisAngle(X, foot.stands ? Math.min(foot.pitch, 0) * 0.85 : 0)
  }

  // Arms, each turn seen from the chest. A gesture is given by where the upper arm and the forearm point.
  const aim = (name, x, y, z, twist, out) => {
    const way = v[0].set(x, y, z).normalize()
    out.setFromUnitVectors(down(name), way)
    if (twist) out.premultiply(q.c.setFromAxisAngle(way, twist))
    return out
  }
  function setArm(side, { swing, elbow, wave, point, towards, talk, beat, clock }) {
    const { n, x } = side
    q.shoulder.identity()
    q.upper.setFromAxisAngle(Z, x * -0.05).multiply(q.a.setFromAxisAngle(X, -swing))
    q.fore.setFromAxisAngle(Z, x * -0.07).multiply(q.a.setFromAxisAngle(X, -swing - elbow))
    // The palms turn towards the thighs.
    q.fore.multiply(q.a.setFromAxisAngle(Y, -x * 0.4))
    q.hand.copy(q.fore).multiply(q.a.setFromAxisAngle(Y, -x * 0.65))
    // While he speaks: the forearm up, the palm open, a small stroke with every stressed word
    if (talk > 0.001) {
      const open = 0.5 + 0.5 * Math.sin(clock * 1.1 + x)
      q.upper.slerp(aim(`fore${n}`, x * (0.2 + 0.08 * open), -1, 0.2 + 0.1 * beat, 0, q.a), talk)
      q.fore.slerp(aim(`hand${n}`, x * (0.3 * open - 0.12), 0.12 + 0.32 * beat, 0.9, -x * 0.7, q.a), talk)
      q.hand.slerp(aim(`hand${n}`, x * (0.36 * open - 0.1), 0.02 + 0.42 * beat, 0.9, -x * 1.2, q.a), talk)
    }
    if (wave > 0.001) {
      const beat = Math.sin(clock * 9.5)
      q.shoulder.slerp(q.a.setFromAxisAngle(Z, x * 0.24), wave)
      q.upper.slerp(aim(`fore${n}`, x * 0.9, -0.1, 0.42, 0, q.a), wave)
      q.fore.slerp(aim(`hand${n}`, x * (0.12 + 0.24 * beat), 1, 0.2, 0, q.a), wave)
      q.hand.slerp(aim(`hand${n}`, x * (0.06 + 0.4 * beat), 1, 0.12, 0, q.a), wave)
    }
    if (point > 0.001) {
      const out = clamp(towards, 0.5, 1.9)
      const [sideways, front] = [x * Math.sin(out), Math.cos(out)]
      q.shoulder.slerp(q.a.setFromAxisAngle(Z, x * 0.1), point)
      q.upper.slerp(aim(`fore${n}`, sideways * 0.8, -0.62, front * 0.8 + 0.1, 0, q.a), point)
      q.fore.slerp(aim(`hand${n}`, sideways, 0.1 + 0.03 * Math.sin(clock * 1.7), front + 0.12, -x * 0.5, q.a), point)
      q.hand.slerp(aim(`hand${n}`, sideways, 0.02, front + 0.02, -x * 1.1, q.a), point)
    }
    bones[`shoulder${n}`].quaternion.copy(q.shoulder)
    bones[`arm${n}`].quaternion.copy(q.shoulder.invert()).multiply(q.upper)
    bones[`fore${n}`].quaternion.copy(q.upper.invert()).multiply(q.fore)
    bones[`hand${n}`].quaternion.copy(q.fore.invert()).multiply(q.hand)
  }

  // On narrow screens he keeps closer to the middle of the picture.
  const side = new Vector3()
  function keepInSight(camera, upright, s) {
    const [x, z] = [subject.x - eye.x, subject.z - eye.z]
    const length = Math.hypot(x, z) || 1
    side.set(-z / length, 0, x / length)
    const [dx, dz] = [spot[0] - eye.x, spot[1] - eye.z]
    const across = dx * side.x + dz * side.z
    const ahead = (dx * x + dz * z) / length
    const most = Math.max(ahead, 1) * Math.tan(degToRad(camera.fov / 2)) * camera.aspect * lerp(0.55, asideAt(s), upright)
    // On an upright screen he stands well to one side, so that there is room for his words on the other.
    const wanted = upright > 0 ? lerp(clamp(across, -most, most), most * Math.tanh((3 * across) / most), upright) : clamp(across, -most, most)
    side.multiplyScalar(wanted - across)
    spot[0] += side.x
    spot[1] += side.z
  }

  // clock: the campus's own time in seconds; calm: the visitor asked for less motion
  function update({ s, delta, camera, clock, calm, upright }) {
    group.visible = s < HIDDEN
    guideShadow.on.value = group.visible ? 1 : 0
    if (!group.visible) {
      now.s = -1
      return
    }
    const dt = clamp(delta, 0.001, 0.1)
    const held = standAt(s)
    const way = wayAt(held)
    const moved = now.s < 0 ? 0 : way - now.way
    const pace = Math.abs(moved) / dt
    const jumped = now.s < 0 || pace > LEAP || calm
    now.way = way
    now.s = s
    placeAt(held, spot)
    sampleCamera(s, eye, subject)
    turnNarrow(s, upright, subject)
    const show = shownAt(s)
    if (show) shown.fromArray(show)
    else shown.copy(subject)
    keepInSight(camera, upright, s)
    placeAt(held - 0.06, before)
    placeAt(held + 0.06, after)
    // Moved aside he may stand before the steps or beyond them.
    const [dx, dz] = [after[0] - before[0], after[1] - before[1]]
    now.ground = way + (side.x * dx + side.z * dz) / (Math.hypot(dx, dz) || 1)

    const speed = jumped ? 0 : pace
    now.speed = damp(now.speed, speed, speed > now.speed ? 9 : 7, dt)
    now.still = Math.abs(moved) > 0.0015 ? 0 : now.still + dt
    now.sinceStart += dt
    if (Math.abs(moved) > 0.004) now.sign = Math.sign(moved)

    // Which way he faces: along the way while he walks, and towards the visitor once he has come to a stop.
    const along = Math.atan2((after[0] - before[0]) * now.sign, (after[1] - before[1]) * now.sign)
    const toEye = Math.atan2(camera.position.x - spot[0], camera.position.z - spot[1])
    const toSubject = Math.atan2(shown.x - spot[0], shown.z - spot[1])
    const greeting = s < 0.3 || s > LAST
    const aside = shortest(toSubject - toEye)
    // Standing, he is turned a little towards what he shows.
    const open = greeting ? 0 : clamp(aside, -1, 1) * 0.32
    const faces = calm || now.still > 0.22 ? toEye + open : along
    const off = shortest(faces - now.yaw)
    const rate = jumped ? 0 : clamp(off * (now.still ? 4.2 : 8), -4.5 - now.speed, 4.5 + now.speed)
    now.yaw = shortest(jumped ? faces : now.yaw + Math.sign(rate) * Math.min(Math.abs(rate) * dt, Math.abs(off)))
    now.turning = damp(now.turning, now.still ? Math.min(Math.abs(rate) / 2.4, 1) : 0, 10, dt)

    // Slow steps are short, quick ones long; a fast scroll makes him run.
    now.running = damp(now.running, smoothstep(now.speed, ...RUNS), 5, dt)
    now.moving = calm ? 0 : damp(now.moving, clamp(now.speed / 0.55, 0, 1), 9, dt)
    const size = clamp(0.5 + 0.34 * now.speed, 0.5, 1.12) * lerp(1, 1.02, now.running)
    const stride = strideOf(size, now.running)
    now.cycle += Math.min((Math.abs(moved) * (jumped ? 0 : 1)) / stride, lerp(...QUICKEST, now.running) * dt) + (now.turning * dt * 0.95) * (1 - now.moving)
    const moving = Math.max(now.moving, now.turning * 0.8)
    const gait = lerp(0.34, size, now.moving)
    // A heel touches the ground twice in a cycle.
    const foot = Math.floor(now.cycle * 2)
    if (foot !== now.foot && !jumped && moving > 0.25) footfall.heard?.(moving * Math.min(size, 1), now.running > 0.5)
    now.foot = foot
    // Steps on the spot while he turns hardly go forwards.
    const facing = Math.cos(shortest(now.yaw - Math.atan2(after[0] - before[0], after[1] - before[1])))
    const { feet, height, base } = legs(facing, moving, gait, now.running)

    group.position.set(spot[0], base, spot[1])
    group.rotation.y = now.yaw

    const wave = Math.sin(now.cycle * Math.PI * 2)
    const other = Math.cos(now.cycle * Math.PI * 2)
    const idle = 1 - moving
    const breath = calm ? 0 : Math.sin(clock * 1.55)
    const shift = calm ? 0.4 : Math.sin(clock * 0.41)
    const climb = heightAround(now.ground + 0.8 * now.sign, 0.3) - heightAround(now.ground - 0.8 * now.sign, 0.3)
    now.slope = damp(now.slope, climb, 5, dt)
    const lean = degToRad(moving * (2 + 8 * now.running) + clamp(now.slope * 8, -3, 8) * now.moving)

    // Left heel down at 0: that hip is in front and the weight is about to go over to it.
    const { hips } = bones
    q.hips.setFromAxisAngle(Y, -other * degToRad(5.5 + 3 * now.running) * now.moving)
      .multiply(q.a.setFromAxisAngle(Z, wave * degToRad(2.4) * now.moving + shift * 0.02 * idle))
      .multiply(q.b.setFromAxisAngle(X, lean * 0.45))
    hips.quaternion.copy(q.hips)
    hips.position.set(wave * 0.02 * now.moving + shift * 0.014 * idle, height - rest.thighL.y, rest.hips.z)
    q.a.copy(q.hips).invert()
    const inverse = q.neck.copy(q.a)
    SIDES.forEach((side, i) => setLeg(side, feet[i], height, q.hips, inverse))

    // The shoulders turn against the hips.
    const counter = other * degToRad(5 + 4 * now.running) * now.moving
    q.chest.setFromAxisAngle(Y, counter).multiply(q.b.setFromAxisAngle(X, lean - breath * 0.008 * idle))
    q.spine.copy(q.hips).slerp(q.chest, 0.5)
    bones.spine.quaternion.copy(inverse).multiply(q.spine)
    bones.chest.quaternion.copy(q.spine.invert()).multiply(q.chest)

    // He greets at the gate, waves goodbye to the drone, and in between shows what the visitor is looking at.
    const beat = now.still % 13
    const speech = mouthAt(voice.talk, performance.now())
    const waving = calm ? (greeting ? 1 : 0) : s > LAST ? during(now.sinceStart, 0, Infinity, 0.5) : greeting ? during(beat, -1, 3.4, 0.5) : 0
    const showing = calm ? (greeting ? 0 : 1) : greeting ? 0 : during(now.still, 0.75, 5.5, 0.55) + during(now.still % 16, 11, 14.5, 0.6) * (now.still > 16 ? 1 : 0)
    now.wave = calm ? waving : damp(now.wave, waving, 9, dt)
    now.point = calm ? showing : damp(now.point, showing, 9, dt)
    now.talk = damp(now.talk, !calm && speech.talks && now.still > 0.4 ? 1 : 0, 6, dt)
    const towards = shortest(toSubject - now.yaw)
    if (now.point < 0.05) now.arm = towards >= 0 ? 1 : -1
    const reach = degToRad(lerp(19, 40, now.running)) * now.moving * lerp(0.7, 1, clamp(size, 0, 1))
    for (const side of SIDES) {
      setArm(side, {
        swing: -side.x * other * reach + degToRad(2) * idle,
        elbow: degToRad(lerp(lerp(7, 14, now.moving), 76, now.running)) + Math.max(0, -side.x * other) * degToRad(14) * now.moving,
        wave: side.x < 0 ? now.wave : 0,
        point: side.x === now.arm ? now.point : 0,
        towards: Math.abs(towards),
        // The arm that does not show anything; without anything to show now the one, now the other
        talk: now.talk * (side.x === now.arm ? (1 - now.point) * smoothstep(Math.sin(clock * 0.9), -0.2, 0.4) : 1 - (side.x < 0 ? now.wave : 0)) * 0.92,
        beat: speech.beat,
        clock,
      })
    }

    // His eyes go to the visitor, now and then also on the way; for a moment to what he shows.
    const glance = calm ? 0 : during((clock + 3) % 9, 0, 1.9, 0.45) * now.moving * (1 - now.running)
    const look = Math.max(idle * (now.still > 0.1 || calm ? 1 : 0), glance)
    const glimpse = during(now.still, 0.8, 1.9, 0.35)
    const wanted = clamp(shortest(toEye + clamp(aside * 0.6, -0.75, 0.75) * glimpse - now.yaw), -1.25, 1.25) * look
    const far = Math.hypot(camera.position.x - spot[0], camera.position.z - spot[1])
    const raise = clamp(Math.atan2(camera.position.y - base - 1.62, far), -0.4, 0.75) * look
    now.gaze[0] = jumped ? wanted : damp(now.gaze[0], wanted, 6, dt)
    now.gaze[1] = jumped ? raise : damp(now.gaze[1], raise, 6, dt)
    const nod = calm ? 0 : Math.sin(clock * 0.9) * 0.012 * idle + (speech.beat - 0.35) * 0.06 * now.talk
    now.tilt = damp(now.tilt, Math.sin(clock * 0.8) * 0.05 * now.talk, 5, dt)
    q.a.setFromAxisAngle(Y, now.gaze[0]).multiply(q.b.setFromAxisAngle(X, -now.gaze[1] + nod)).multiply(q.b.setFromAxisAngle(Z, now.tilt))
    q.neck.copy(q.chest).slerp(q.a, 0.45)
    bones.neck.quaternion.copy(q.chest.invert()).multiply(q.neck)
    bones.head.quaternion.copy(q.neck.invert()).multiply(q.a)
    face({ speech, calm, clock, dt })
    group.updateMatrixWorld(true)
  }

  // The face: blink, open, wide, round, smile, brows; see FACES in metaperson.py
  function face({ speech, calm, clock, dt }) {
    const round = Math.floor(clock / 3.4)
    const lid = clock - round * 3.4 - 0.4 - 2.2 * Math.abs(Math.sin(round * 12.9))
    const wanted = [calm ? 0 : during(lid, 0, 0.22, 0.09), speech.open, speech.wide, speech.round, speech.talks ? 0.25 : 0.35, speech.beat * 0.5]
    const quick = [60, 24, 20, 20, 5, 7]
    now.face = now.face.map((k, i) => (calm ? wanted[i] : damp(k, wanted[i], quick[i], dt)))
    const mouth = now.face[1] + now.face[2] + now.face[3]
    for (const part of faces) {
      now.face.forEach((k, i) => (part.morphTargetInfluences[i] = k))
      // Nothing of the teeth shows behind closed lips. The first pictures are drawn with them all the same: made ready only
      // when he first speaks, they would hold up the walk.
      if (part.name === 'teeth') part.visible = mouth > 0.02 || now.drawn < 2
    }
    now.drawn++
  }

  // Draws him as the sun or the moon sees him.
  const middle = new Vector3()
  function shade(gl, light) {
    if (!group.visible) return
    for (const { material, name } of meshes) {
      const [kind] = name.split('_') // skin_head and skin_body are both skin
      if (material.emissiveMap) material.emissiveIntensity = light.guide ? light.guide[kind] ?? light.guide.rest : light.evening * (kind === 'skin' ? 0.07 : kind === 'denim' ? 0.02 : 0)
    }
    middle.copy(group.position).setY(group.position.y + 0.92)
    lamp.position.copy(middle).addScaledVector(light.from, 4)
    lamp.lookAt(middle)
    lamp.updateMatrixWorld()
    guideShadow.view.value.multiplyMatrices(lightView, lamp.projectionMatrix).multiply(lamp.matrixWorldInverse)
    guideShadow.map.value = depthTarget.depthTexture
    const worn = meshes.map((mesh) => mesh.material)
    for (const mesh of meshes) mesh.material = depthOnly
    const target = gl.getRenderTarget()
    gl.setRenderTarget(depthTarget)
    gl.clear()
    gl.render(group, lamp)
    gl.setRenderTarget(target)
    meshes.forEach((mesh, i) => (mesh.material = worn[i]))
  }

  // Everything that is drawn of him, for the driver: once as he looks and once for his shadow
  const shapes = new Group()
  shapes.children = meshes.map((mesh) => Object.assign(Object.create(mesh), { material: depthOnly }))

  return {
    object: group,
    shadowShapes: shapes,
    get here() {
      return group.visible
    },
    shown,
    update,
    shade,
    dispose() {
      guideShadow.on.value = 0
      depthTarget.depthTexture.dispose()
      depthTarget.dispose()
      depthOnly.dispose()
    },
  }
}
