import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BackSide, BufferAttribute, Color, DoubleSide, Fog, FrontSide, Frustum, Group, HalfFloatType, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, OrthographicCamera, PlaneGeometry, Sphere, Texture, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three'
import { FontLoader } from 'three/addons/loaders/FontLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { AIR, lensOf, sampleCamera, totalLength, turnNarrow, uprightOf } from '../data/route'
import { useWalk } from '../store/useWalk'
import { random } from './kit'
import { createAirView } from './air'
import { createGuide } from './avatar'
import { addLamps, clearLamps, halos, lightLamps } from './lamps'
import { addOutlines } from './outline'
import { buildLanterns } from './lanterns'
import { createLife } from './life'
import { aimSun, createSkyLight, DAYLIGHT, SHADOW, shadowFrom, snapToShadow, TIMES } from './lighting'
import { createMaterials, textureUrls } from './materials'
import { breaks, caughtUp } from './breaks'
import { buildCover } from './cover'
import { places as campus } from './places'
import { boardFont } from './places/boards'
import { buildAerial } from './places/aerial'
import { buildBirds } from './places/birds'
import { GROUND } from './places/ground'
import { dip, PASSAGE } from './places/underpass'
import { buildWoods } from './places/woods'
import { createPlants } from './plants'
import { createSkyMaterial, setSky, Sky } from './Sky'
import { voice } from '../store/voice'
import { carryVoice } from './voice'
import { allBuilt, compile, pause, phone, waitFor } from './shaders'
import { lightWater, setWaterPixels, showMirror, takeMirror, waterDisc, waterMaterial, waterTime } from './water'

const sites = [...campus, { id: 'lanterns', build: buildLanterns, from: 0, to: 3 }]
// Grass and low growth go in around everything that is already standing; then come the woods, and what only the flight
// at the end of the walk shows.
const late = [
  { id: 'cover', build: buildCover, from: 1.5, to: AIR },
  { id: 'woods', build: buildWoods, from: 0, to: Infinity },
  { id: 'birds', build: buildBirds, from: 0, to: Infinity },
  { id: 'aerial', build: buildAerial, from: AIR, to: Infinity },
]
const places = [...sites, ...late]
// From the air the whole campus is in view, except the blades of grass, which are too small to be seen.
const seen = ({ id, from, to }, s) => (s > AIR ? id !== 'cover' : s >= from && s <= to)
// On the ground the woods are only a strip on the horizon; nobody has to wait for them, or for the birds. The grass can
// only follow everything else, and grows in when it comes late.
const awaited = (p, s) => seen(p, s) && (s > AIR || !['woods', 'birds', 'cover'].includes(p.id))
const GROWS = 1.4 // seconds
const allSites = (built) => built.filter(({ id }) => sites.some((site) => site.id === id)).length === sites.length

// Sends the shapes and textures of all places to the graphics card, a little at a time, so that reaching them does not
// stall the walk. Each is drawn once into a single pixel. While someone is walking, only what is close by goes on.
const LUMP = 1.2e6 // bytes sent at once
const AHEAD = 8 // screens
const sent = new WeakSet()
const drawn = new WeakSet() // with the shaders they are meant for
const shapeSize = ({ geometry, instanceMatrix }) => [...Object.values(geometry.attributes), geometry.index, instanceMatrix].reduce((sum, a) => sum + (a?.array?.byteLength ?? 0), 0)
const texturesOf = (material) => [material].flat().flatMap((m) => Object.values(m)).filter((v) => v?.isTexture)
const here = () => useWalk.getState().progress * totalLength
const later = (from) => !useWalk.getState().resting && from > here() + AHEAD

const materialsIn = (objects) => {
  const found = new Set()
  for (const object of objects) object.traverse((o) => (o.isMesh || o.isPoints) && [o.material].flat().forEach((m) => found.add(m)))
  return [...found]
}

// Hands a picture over once the graphics card is through with what came before. Until then there may be no room for it in the
// queue, and the page would have to wait there, for as long as the driver is busy with a shader. Not in pieces: some drivers
// then make its smaller versions, for the distance, too dark.
async function sendTexture(gl, texture) {
  await caughtUp(gl)
  gl.initTexture(texture)
}

// The pictures on these surfaces go to the graphics card, one after the other, whoever asks for them.
let sending = Promise.resolve()
function sendTextures(gl, materials) {
  const work = async () => {
    for (const texture of new Set(materials.flatMap(texturesOf))) {
      // Some are drawn only later on
      if (!texture.image || texture.userData.draw || sent.has(texture)) continue
      sent.add(texture)
      await sendTexture(gl, texture)
    }
  }
  const done = sending.then(work)
  sending = done.catch(() => {})
  return done
}

// Buildings stand still, so nobody has to work out in every picture where their parts are. What does move, the wings of
// the gate and the grass as it grows, says so itself.
function standStill(object) {
  object.updateMatrixWorld(true)
  const { updateMatrixWorld } = object
  object.updateMatrixWorld = function (force) {
    if (force) updateMatrixWorld.call(this, true)
  }
}

const redrawShadows = ({ shadowMap }) => (shadowMap.needsUpdate = true)

// Draws nothing but the given shapes, wherever they are, into a single pixel. Gives what puts the pixel away again.
function pixel(gl, scene) {
  const target = phone ? null : new WebGLRenderTarget(1, 1, { type: HalfFloatType })
  const camera = new OrthographicCamera(-400, 400, 400, -400, 1, 2000)
  camera.position.set(0, 900, -300)
  camera.lookAt(0, 0, -300)
  camera.updateMatrixWorld()
  const viewport = gl.getViewport(new Vector4())
  const draw = (meshes, shadows) => {
    const { children } = scene
    const before = meshes.map(({ visible, frustumCulled }) => ({ visible, frustumCulled }))
    for (const mesh of meshes) Object.assign(mesh, { visible: true, frustumCulled: false })
    scene.children = [...children.filter((o) => o.isLight), ...meshes]
    scene.matrixWorldAutoUpdate = false
    const { needsUpdate } = gl.shadowMap
    gl.shadowMap.needsUpdate = shadows
    gl.setRenderTarget(target)
    if (!target) gl.setViewport(0, 0, 1, 1)
    gl.render(scene, camera)
    gl.setRenderTarget(null)
    if (!target) gl.setViewport(viewport)
    // The next picture draws the shadows of the walk again.
    gl.shadowMap.needsUpdate = needsUpdate || shadows
    scene.matrixWorldAutoUpdate = true
    scene.children = children
    meshes.forEach((mesh, i) => Object.assign(mesh, before[i]))
  }
  return { draw, camera, done: () => target?.dispose() }
}

// Every kind of shadow has a shader of its own: single and repeated shapes, seen from one side or from both, with a picture
// on them or without, and cut-out leaves. prepare hands one shape of each kind, wearing what three draws shadows with, to
// the driver, which works on them together with all the other shaders. draw then finds them ready, before they are needed.
// now: only the kinds that the campus has so far, or else all others
function shadowKinds(gl, scene, now) {
  const cut = new Map()
  const present = new Set()
  const kindOf = (side, map, repeated, toned) => [side, Boolean(map), Boolean(repeated), Boolean(toned)].join()
  scene.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return
    const { side, map, alphaTest } = o.material
    if (alphaTest > 0) cut.set(o.isInstancedMesh, o)
    else present.add(kindOf(side === DoubleSide ? DoubleSide : BackSide, map, o.isInstancedMesh, o.instanceColor))
  })
  const shape = new PlaneGeometry(1, 1)
  const map = new Texture()
  const kinds = new Group()
  const add = (geometry, look, repeated, toned) => {
    const material = new MeshDepthMaterial({ ...look, shadowSide: look.side })
    const mesh = repeated ? new InstancedMesh(geometry, material, 1) : new Mesh(geometry, material)
    if (toned) mesh.setColorAt(0, new Color())
    mesh.castShadow = true
    kinds.add(mesh)
  }
  // Shadows are drawn with the far sides of a shape, unless it has two.
  for (const side of [BackSide, DoubleSide]) {
    for (const look of [{ side }, { side, map }]) {
      for (const [repeated, toned] of [[false, false], [true, false], [true, true]]) {
        if (present.has(kindOf(side, look.map, repeated, toned)) === now) add(shape, look, repeated, toned)
      }
    }
  }
  if (now) for (const { geometry, material: { side, shadowSide, map, alphaMap, alphaTest }, isInstancedMesh, instanceColor } of cut.values()) {
    add(geometry, { side: shadowSide ?? (side === FrontSide ? BackSide : side), map, alphaMap, alphaTest }, isInstancedMesh, instanceColor)
  }
  // Shadows know no fog, and with it these would be other shaders.
  const clear = (work) => {
    const { fog } = scene
    scene.fog = null
    const result = work()
    scene.fog = fog
    return result
  }
  return {
    // Shadows are never drawn on the page itself, and for that the shaders would be others.
    prepare: (camera) => compile(gl, kinds, camera, scene, new WebGLRenderTarget(1, 1), clear),
    // One after the other: the first use of a shader takes a moment.
    draw: async (cancelled) => {
      const { draw, done } = pixel(gl, scene)
      for (const mesh of [...kinds.children]) {
        if (cancelled()) break
        clear(() => draw([mesh], true))
        await pause(0)
      }
      done()
    },
    dispose: () => {
      shape.dispose()
      for (const mesh of kinds.children) {
        mesh.material.dispose()
        if (mesh.isInstancedMesh) mesh.dispose()
      }
    },
  }
}

// A few things further on look like nothing near the gate, so the first picture leaves their shaders out. Unless the driver
// is told about them early, each holds up the walk for up to a second when it comes into view.
function ahead(m) {
  const shape = new PlaneGeometry(1, 1)
  const group = new Group()
  for (const [material, repeated, toned] of [[m.black, true], [m.books, true, true], [m.clearGlass], [m.caseGlass], [m.marigold], [m.chair, true]]) {
    const mesh = repeated ? new InstancedMesh(shape, material, 1) : new Mesh(shape, material)
    if (toned) mesh.setColorAt(0, new Color())
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return group
}

// Draws everything once into a single pixel, a few shapes at a time. The first picture would otherwise do all at once what
// is only done the first time, and take ten times as long as those after it.
async function rehearse(gl, scene, guide, cancelled) {
  const { draw, done } = pixel(gl, scene)
  const waiting = []
  scene.traverseVisible((o) => (o.isMesh || o.isPoints) && waiting.push(o))
  while (waiting.length && !cancelled()) {
    const few = waiting.splice(0, 6)
    draw(few, false)
    for (const mesh of few) drawn.add(mesh)
    await caughtUp(gl)
  }
  done()
  if (!cancelled()) guide.shade(gl, TIMES[useWalk.getState().time])
  await caughtUp(gl)
}

const unsent = (object) => {
  const found = []
  object.traverse((o) => (o.isMesh || o.isPoints) && !sent.has(o) && found.push(o))
  return found
}

// Takes the next few from a list of shapes: as many as can go to the graphics card without anyone noticing.
function lumpOf(waiting, ready = () => true) {
  const lump = []
  let size = 0
  while (waiting.length && lump.length < 40 && size < LUMP && ready(waiting[0])) {
    const mesh = waiting.shift()
    sent.add(mesh)
    size += shapeSize(mesh)
    lump.push(mesh)
  }
  return lump
}

// Sends what the first picture shows while the driver is still busy with the shaders for it. Together with that picture it
// would hold up the page for half a second. Whatever draws a shape sends all of it, so the plainest of materials will do.
function createSender(gl, scene, camera) {
  const plain = new MeshBasicMaterial()
  const shape = new PlaneGeometry(1, 1)
  const kinds = new Group()
  kinds.add(new Mesh(shape, plain), new InstancedMesh(shape, plain, 1), new InstancedMesh(shape, plain, 1))
  kinds.children[2].setColorAt(0, new Color())
  const ready = compile(gl, kinds, camera, scene)
  const { draw, done } = pixel(gl, scene)
  const all = []
  const known = new Set()
  let stopped = false
  let last = ready
  const work = async (object) => {
    const waiting = unsent(object)
    while (waiting.length && !stopped) {
      const lump = lumpOf(waiting)
      all.push(...lump)
      // The guide takes shaders of his own even for this, and so do shapes without normals.
      const others = lump.filter((mesh) => {
        const kind = [mesh.isSkinnedMesh, mesh.isInstancedMesh, Boolean(mesh.instanceColor), mesh.morphTargetInfluences?.length, Object.keys(mesh.geometry.attributes)].join()
        return !known.has(kind) && known.add(kind)
      })
      if (others.length) await compile(gl, { traverse: (look) => others.forEach((mesh) => look(Object.create(mesh, { material: { value: plain } }))) }, camera, scene)
      if (stopped) return
      // Asked for with the first picture, all at once, these take a while too.
      for (const mesh of lump) if (!mesh.isInstancedMesh && !mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
      scene.overrideMaterial = plain
      try {
        draw(lump, false)
      } finally {
        scene.overrideMaterial = null
      }
      await caughtUp(gl)
    }
  }
  return {
    // Gives when this and everything before it is there
    send: (object) => (last = last.then(() => work(object)).catch(() => {})),
    dispose: () => {
      if (stopped) return
      stopped = true
      done()
      // They have yet to be drawn with the shaders they are meant for, see warmUp.
      for (const mesh of all) if (!drawn.has(mesh)) sent.delete(mesh)
      shape.dispose()
      plain.dispose()
      for (const mesh of kinds.children) if (mesh.isInstancedMesh) mesh.dispose()
    },
  }
}

function warmUp({ gl, scene, list, time, invalidate }) {
  const { draw, camera, done } = pixel(gl, scene)
  const queue = [...list].sort((a, b) => a.from - b.from)
  // Once everything stands, each stretch of water gets its picture of the surroundings. Phones mirror the sky only.
  const waters = phone || list.length < places.length ? [] : list.map(({ object }) => object.userData.water).filter((water) => water && !showMirror(water, time))
  let timer
  let cancelled = false
  const soon = (step, wait = 70) => (timer = setTimeout(step, wait))

  const mirror = () => {
    const [water] = waters
    if (!water) return done()
    if (later(water.screen)) return soon(mirror, 200)
    const shown = list.map(({ object }) => object.visible)
    for (const { object, from, to } of list) object.visible = water.screen >= from && water.screen <= to
    const taken = takeMirror({ gl, scene, water, time })
    list.forEach(({ object }, i) => (object.visible = shown[i]))
    if (taken) {
      waters.shift()
      invalidate()
    }
    soon(mirror, 90)
  }

  const next = async () => {
    const [place] = queue
    if (!place) return mirror()
    if (later(place.from)) return soon(next, 200)
    queue.shift()
    if (!place.object.visible && !place.object.userData.made) {
      // Drawing before the shaders are ready would hold up the walk.
      await compile(gl, place.object, camera, scene)
      if (cancelled) return
      place.object.userData.made = true
    }
    const waiting = unsent(place.object)
    const part = () => {
      if (!waiting.length) return next()
      if (later(place.from)) return soon(part, 200)
      const texture = texturesOf(waiting[0].material).find((map) => !sent.has(map))
      if (texture) {
        sent.add(texture)
        return sendTexture(gl, texture).then(() => cancelled || soon(part, 30))
      }
      draw(lumpOf(waiting, ({ material }) => texturesOf(material).every((map) => sent.has(map))), false)
      // Without effects that pixel was drawn on the page itself, so the view is redrawn before it shows.
      if (phone) invalidate()
      soon(part)
    }
    part()
  }
  // Some places have shaders of their own, such as falling water. All of them go to the driver now, also those far away:
  // it can take half a second for one, and whoever walks fast would be there before.
  const shaders = async () => {
    for (const { object } of [...queue]) {
      if (cancelled) return
      if (object.visible || object.userData.made) continue
      await compile(gl, object, camera, scene)
      object.userData.made = true
      await pause(30)
    }
  }
  setTimeout(() => shaders().catch(() => {}), 100)
  soon(next, 250)
  return () => {
    cancelled = true
    clearTimeout(timer)
    done()
  }
}

const REST = 220 // ms without a step before the picture is drawn sharp again
const base = import.meta.env.BASE_URL
const guideUrl = `${base}models/avatar.glb`
const treeUrls = ['a', 'b', 'c'].map((n) => `${base}models/tree-${n}.glb`)

async function groundGeometry(rest) {
  const g = new PlaneGeometry(520, 960, 104, 192)
  g.rotateX(-Math.PI / 2)
  g.translate(0, -0.06, -300)
  await rest()
  // The sports ground and the passage under the bridge lie below the road, so the land is left open there.
  const open = (x, z) => [GROUND, PASSAGE].some(({ x0, x1, z0, z1 }) => x >= x0 && x <= x1 && z >= z1 && z <= z0)
  const corners = g.index.array
  const kept = []
  for (let i = 0; i < corners.length; i += 3) {
    if (i % 6000 === 0) await rest()
    const middle = (axis) => (axis.call(g.attributes.position, corners[i]) + axis.call(g.attributes.position, corners[i + 1]) + axis.call(g.attributes.position, corners[i + 2])) / 3
    const x = middle(g.attributes.position.getX)
    const z = middle(g.attributes.position.getZ)
    if (!open(x, z)) kept.push(corners[i], corners[i + 1], corners[i + 2])
  }
  g.setIndex(kept)
  const rnd = random(77)
  const waves = Array.from({ length: 7 }, () => [rnd() * 0.22, rnd() * 0.22, rnd() * 6])
  const { position, uv } = g.attributes
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    if (i % 2000 === 0) await rest()
    const x = position.getX(i)
    const z = position.getZ(i)
    uv.setXY(i, x, z)
    const n = waves.reduce((sum, [a, b, c]) => sum + Math.sin(x * a + z * b + c), 0) / 7
    colors[i * 3] = 0.9 + n * 0.22
    colors[i * 3 + 1] = 0.92 + n * 0.1
    colors[i * 3 + 2] = 0.85 + n * 0.1
  }
  g.setAttribute('color', new BufferAttribute(colors, 3))
  return g
}

// All files are asked for at once. index.html does so even before this script is there.
// The loader of three.js for pictures reads them in a way that Chrome sometimes breaks off when a file is still arriving.
const pictures = {
  async loadAsync(url) {
    const answer = await fetch(url)
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
    return createImageBitmap(new Blob([await answer.arrayBuffer()]), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  },
}

// On a poor line one of them may break off on the way. Without it there would be no campus at all, so it is asked for again.
async function load(loader, url, tries = 3) {
  try {
    return await loader.loadAsync(url)
  } catch (error) {
    if (tries < 2) throw error
    await pause(700)
    return load(loader, url, tries - 1)
  }
}
const files = (() => {
  const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  return {
    pictures: Object.fromEntries(Object.entries(textureUrls).map(([name, url]) => [name, load(pictures, url)])),
    trees: Promise.all(treeUrls.map((url) => load(models, url))),
    guide: load(models, guideUrl),
    font: load(new FontLoader(), `${base}fonts/sign.json`),
  }
})()
for (const file of [files.trees, files.guide, files.font, ...Object.values(files.pictures)]) file.catch(() => {}) // told to the page below

export function Campus({ reducedMotion }) {
  const gl = useThree((state) => state.gl)
  const sky = useMemo(createSkyMaterial, [])
  const [light, setLight] = useState(null)
  const [found, setFound] = useState(null)
  const [figure, setFigure] = useState(null)
  // The light of the sky needs none of the files, so it is begun while they are on their way.
  useEffect(() => {
    setSky(sky, TIMES[useWalk.getState().time])
    const light = createSkyLight(gl, sky)
    setLight(light)
    return () => {
      setLight(null)
      light.dispose()
    }
  }, [gl, sky])
  useEffect(() => {
    let cancelled = false
    const failed = (error) => cancelled || setFound(() => {
      throw error
    })
    // Most of the work needs no files, so it is done while they are on their way. A picture is put onto its surfaces once it
    // is there; the campus can be built and its shaders made without it.
    const make = async () => {
      // Piece by piece: the page follows the visitor's scrolling meanwhile.
      const rest = breaks()
      const textures = emptyTextures()
      const m = await createMaterials(textures, rest)
      const surfaces = Object.values(m)
      sendTextures(gl, surfaces)
      const arrived = {}
      for (const [name, file] of Object.entries(files.pictures)) {
        arrived[name] = file.then((bitmap) => {
          const { source } = textures[name]
          source.data = bitmap
          for (const texture of new Set(surfaces.flatMap(texturesOf))) if (texture.source === source) texture.needsUpdate = true
        })
      }
      const pictures = Promise.all(Object.values(arrived)).then(() => sendTextures(gl, surfaces))
      pictures.catch(failed)
      await rest()
      const ground = await groundGeometry(rest)
      const plants = await createPlants(files.trees, rest)
      const font = await files.font
      if (!cancelled) setFound({ assets: { m, plants, font, emblem: arrived.emblem }, ground, pictures })
      // His file is the largest by far. The campus does not wait for him, only the first picture does.
      const guide = await files.guide
      if (!cancelled) setFigure(guide)
    }
    make().catch(failed)
    return () => {
      cancelled = true
    }
  }, [gl])
  useEffect(() => {
    let timer
    const stop = useWalk.subscribe((s, prev) => {
      if (s.progress === prev.progress) return
      clearTimeout(timer)
      timer = setTimeout(() => useWalk.setState({ resting: true }), REST)
      if (s.resting) useWalk.setState({ resting: false })
    })
    return () => {
      stop()
      clearTimeout(timer)
      useWalk.setState({ resting: true })
    }
  }, [])
  return light && found && <Grounds reducedMotion={reducedMotion} sky={sky} light={light} figure={figure} {...found} />
}

const emptyTextures = () =>
  Object.fromEntries(Object.keys(textureUrls).map((name) => {
    const texture = new Texture()
    texture.flipY = false
    return [name, texture]
  }))

function Grounds({ reducedMotion, sky, light, assets, figure, ground, pictures }) {
  const { scene, gl, camera, invalidate, advance } = useThree()
  const time = useWalk((state) => state.time)
  const [built, setBuilt] = useState([])
  const air = useMemo(() => createAirView(), [])
  const guide = useMemo(() => figure && createGuide(figure), [figure])

  const sun = useRef(null)
  const pointer = useRef(new Vector2())
  const look = useRef(new Vector2())
  const at = useRef(0)
  const owed = useRef(0) // pictures since the shadows should have been drawn again
  const shaded = useRef(false)
  const flow = useRef(0)
  const compiling = useRef(false)
  const sender = useRef(null)
  const life = useMemo(() => createLife(), [])
  const temp = useMemo(() => ({ target: new Vector3(), centre: new Vector3(Infinity, 0, 0), next: new Vector3(), view: new Frustum(), matrix: new Matrix4(), pool: new Sphere() }), [])

  useEffect(() => {
    // Only values change between the times of day, never a shader, so the switch takes one frame.
    const { asphalt, road } = assets.m
    const dry = {}
    for (const [name, { roughness, color, envMapIntensity }] of Object.entries({ asphalt, road })) dry[name] = { roughness, color: color.clone(), envMapIntensity }
    // How wet the roads are. With a sky of their own they show less of it than everything else.
    const pave = (looks, light) => {
      for (const [name, { roughness, color, sky, envMapIntensity = 1 }] of Object.entries(looks)) {
        const material = assets.m[name]
        material.color.copy(color)
        Object.assign(material, { roughness, envMap: sky ? light : null, envMapIntensity: sky ?? envMapIntensity })
      }
    }
    const set = (name) => {
      const time = TIMES[name]
      gl.toneMappingExposure = time.exposure
      setSky(sky, time)
      scene.environment = light.at(name)
      scene.environmentIntensity = time.fill
      scene.fog ??= new Fog(time.horizon, 0, time.visible)
      scene.fog.near = time.evening // see FOG in lighting.js
      scene.fog.far = time.visible
      sun.current.color.copy(time.sun)
      sun.current.intensity = time.power
      for (const [lamp, glow] of Object.entries(time.lamps)) assets.m[lamp].emissiveIntensity = glow
      pave(time.damp ?? dry, scene.environment)
      lightLamps(name)
      lightWater(time)
      temp.centre.set(Infinity, 0, 0)
    }
    set(useWalk.getState().time)
    let gone = false
    light.ready.then(() => gone || set(useWalk.getState().time))
    // The campus as a whole never moves, see standStill.
    scene.matrixAutoUpdate = false
    // The sun is still, so its shadows are redrawn only when the walk moves on.
    gl.shadowMap.autoUpdate = false
    invalidate()
    const stop = useWalk.subscribe((s, prev) => {
      if (s.time === prev.time && s.jumps === prev.jumps) return
      if (s.time !== prev.time) set(s.time)
      // Drawn at once, so that the page can fade from one picture to the other
      if (s.compiled) advance(performance.now())
    })
    return () => {
      stop()
      gone = true
      scene.environment = null
      scene.fog = null
      pave(dry)
    }
  }, [scene, gl, sky, light, assets, temp, advance, invalidate])

  // Places are built one per frame, so the page stays responsive: always the one next to where the visitor is by now, since
  // the bar at the bottom can take them far away before everything stands.
  useEffect(() => {
    let cancelled = false
    // The driver takes longest over the shader of the water, so it gets that first.
    const first = waterDisc(waterMaterial({ at: [0, 0, 0], radius: 1, depth: 1, bed: '#000000', absorb: [1, 1, 1] }), [0, 0, 0], 1, 3)
    compile(gl, first, camera, scene).catch(() => {})
    const early = (sender.current = createSender(gl, scene, camera))
    const waiting = [...places]
    const done = []
    const rank = (p) => {
      const here = useWalk.getState().progress * totalLength
      if (!late.includes(p)) return Math.max(p.from - here, here - p.to, 0)
      // The grass needs everything it grows around. From the air it is not seen, so the rest goes first.
      return 1000 + late.indexOf(p) + (here > AIR && p.id === 'cover' ? 100 : 0)
    }
    let held = 0
    let lingered = 0
    const next = async () => {
      if (!waiting.length || cancelled) return
      const { compiled, canvasReady } = useWalk.getState()
      const place = waiting.reduce((a, b) => (rank(b) < rank(a) ? b : a))
      // First the picture that the visitor is waiting for. What does not belong into it would only hold it up.
      // The effect below starts on that picture a moment after its last place is there.
      if (!canvasReady && !awaited(place, here()) && (compiling.current || (done.length && lingered++ < 25))) {
        setTimeout(next, 40)
        return
      }
      // Building one takes a moment in which nothing else happens. While someone walks, those further on wait for a pause,
      // but not for long: the grass, which is due soon, can only follow them.
      if (compiling.current && later(place.from) && (place.from > AIR - AHEAD || held < 1200)) {
        held += 100
        setTimeout(next, 100)
        return
      }
      held = 0
      waiting.splice(waiting.indexOf(place), 1)
      let object
      try {
        object = await place.build({ ...assets, rest: breaks() }, done)
      } catch (error) {
        // One place that fails must not keep the others from being built.
        console.error(`The place "${place.id}" could not be built.`, error)
        object = new Group()
      }
      if (cancelled) return
      addLamps(object)
      addOutlines(object)
      standStill(object)
      // Grass and woods join a picture that is already there, so they come once their shaders are ready. Every other place
      // is shown at once: the visitor may be waiting for it.
      if (compiling.current && late.includes(place) && here() <= AIR) {
        await compile(gl, object, camera, scene)
        if (cancelled) return
        object.userData.made = true
      }
      // The driver starts on the shaders at once; the picture waits for all of them, see below.
      if (!compiled) {
        compile(gl, object, camera, scene).catch(() => {})
        sendTextures(gl, materialsIn([object]))
        early.send(object)
      }
      if (place.id === 'cover' && !reducedMotion && useWalk.getState().canvasReady && seen(place, here())) object.userData.grown = 0
      done.push({ ...place, object })
      setBuilt((list) => [...list, { ...place, object }])
      setTimeout(next, 30)
    }
    // The letters on the boards are drawn while the places are built, so their font has to be there by then.
    const soon = new Promise((done) => setTimeout(done, 3000))
    Promise.race([boardFont().catch(() => {}), soon]).then(next)
    return () => {
      cancelled = true
      early.dispose()
      clearLamps()
      setBuilt([])
    }
  }, [assets, gl, camera, scene, reducedMotion])

  useEffect(() => {
    if (!guide) return
    compile(gl, guide.object, camera, scene).catch(() => {})
    sendTextures(gl, materialsIn([guide.object]))
    return () => guide.dispose()
  }, [guide, gl, camera, scene])

  const [whole, setWhole] = useState(false)
  useEffect(() => {
    redrawShadows(gl)
    invalidate()
    const here = useWalk.getState().progress * totalLength
    const needed = places.filter((p) => awaited(p, here)).length
    const have = built.filter((p) => awaited(p, here)).length
    if (guide && built.length && have === needed) setWhole(true)
  }, [built, gl, invalidate, guide])

  // Everything that the first picture needs is there, so now it is made. Places that join later leave that alone.
  useEffect(() => {
    if (!whole || useWalk.getState().compiled) return
    // Compiling every shader up front lets the driver work on them in parallel.
    compiling.current = true
    allBuilt(true)
    let cancelled = false
    const shadows = shadowKinds(gl, scene, true)
    const others = shadowKinds(gl, scene, false)
    Promise.all([compile(gl, scene, camera), compile(gl, guide.shadowShapes, camera, null, new WebGLRenderTarget(1, 1)), shadows.prepare(camera), waitFor.effects, light.ready, pictures, sendTextures(gl, materialsIn(scene.children.filter((o) => o.isMesh))), sender.current.send(new Group())]).catch(() => {}).then(async () => {
      await shadows.draw(() => cancelled)
      shadows.dispose()
      if (!cancelled) await rehearse(gl, scene, guide, () => cancelled)
      if (cancelled) return others.dispose()
      sender.current.dispose()
      allBuilt(false)
      useWalk.setState({ compiled: true })
      // The places further on need these. The first picture goes ahead of them.
      const next = ahead(assets.m)
      return pause(120).then(() => cancelled || compile(gl, next, camera, scene)).then(() => others.prepare(camera)).catch(() => {}).then(async () => {
        for (const mesh of next.children) if (mesh.isInstancedMesh) mesh.dispose()
        await others.draw(() => cancelled || !useWalk.getState().compiled)
        others.dispose()
        invalidate()
      })
    })
    return () => {
      cancelled = true
    }
  }, [whole, gl, scene, camera, invalidate, guide, light, assets, pictures])

  // Any sign of the visitor wakes the campus up again.
  useEffect(() => {
    if (reducedMotion) return
    const wake = () => {
      const asleep = !life.awake()
      life.seen()
      if (asleep) invalidate()
    }
    const signs = ['pointermove', 'pointerdown', 'keydown', 'scroll', 'focus']
    for (const sign of signs) window.addEventListener(sign, wake, { passive: true })
    return () => {
      for (const sign of signs) window.removeEventListener(sign, wake)
    }
  }, [life, invalidate, reducedMotion])

  const canvasReady = useWalk((state) => state.canvasReady)
  useEffect(() => {
    // The ground cover takes longest to set out, so the places do not wait for it.
    if (canvasReady && allSites(built)) return warmUp({ gl, scene, list: built, time, invalidate })
  }, [canvasReady, built, time, gl, scene, invalidate])
  useEffect(() => {
    // Plants far away are drawn with fewer leaves. The places that are in view already need that most, so it does not wait
    // for the rest of the campus.
    if (!canvasReady) return
    const objects = built.map(({ object }) => object)
    let timer
    const next = () => {
      // Little at a time while someone walks
      const until = performance.now() + (useWalk.getState().resting ? 12 : 4)
      let more = true
      while (more && performance.now() < until) more = air.prepare(objects)
      if (more) timer = setTimeout(next, 40)
      else invalidate()
    }
    timer = setTimeout(next, 100)
    return () => clearTimeout(timer)
  }, [canvasReady, built, air, invalidate])
  // Shadows are soft, so for them plants with fewer and larger leaves will do.
  useEffect(() => {
    const { shadowMap } = gl
    const { render } = shadowMap
    shadowMap.render = (...how) => {
      if (!shadowMap.needsUpdate) return
      air.shade(true)
      try {
        render.apply(shadowMap, how)
      } finally {
        air.shade(false)
      }
    }
    return () => (shadowMap.render = render)
  }, [gl, air])
  useEffect(() => () => air.dispose(), [air])
  useEffect(() => {
    voice.wake = () => {
      life.seen()
      invalidate()
    }
    return () => (voice.wake = null)
  }, [life, invalidate])

  const standing = allSites(built)
  const lampGlow = useMemo(() => (standing ? halos() : null), [standing])

  useEffect(
    () => () => {
      clearTimeout(flow.current)
      flow.current = 0
      compiling.current = false
      useWalk.setState({ compiled: false, canvasReady: false, settling: false })
    },
    [],
  )

  useEffect(() => useWalk.subscribe((s, prev) => s.progress !== prev.progress && invalidate()), [invalidate])

  useEffect(() => {
    if (reducedMotion || !window.matchMedia('(pointer: fine)').matches) return
    const target = pointer.current
    const onMove = (e) => {
      target.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
      invalidate()
    }
    window.addEventListener('pointermove', onMove)
    return () => {
      window.removeEventListener('pointermove', onMove)
      target.set(0, 0)
      invalidate()
    }
  }, [invalidate, reducedMotion])

  useFrame(({ camera, size, gl }, delta) => {
    const s = useWalk.getState().progress * totalLength
    const walking = s !== at.current
    at.current = s

    const { target, centre, next, view, matrix, pool } = temp

    sampleCamera(s, camera.position, target)
    camera.position.y -= dip(camera.position.z)
    const aspect = size.width / size.height
    const portrait = uprightOf(aspect)
    turnNarrow(s, portrait / 0.7, target)
    camera.lookAt(target)
    const { aside, fov, shift: right } = lensOf(s, aspect)
    const shift = -right * size.width
    const offset = camera.view?.enabled ? camera.view : null
    const moved = offset ? offset.offsetX !== shift || offset.fullWidth !== size.width || offset.fullHeight !== size.height : shift !== 0
    // High up nothing is near, and the city lies far away. Depth is only fine enough for both if the range moves along.
    const near = Math.max(0.1, (camera.position.y - 10) * 0.12)
    if (moved || camera.fov !== fov || Math.abs(camera.near - near) > near * 0.04) {
      Object.assign(camera, { fov, near, far: near > 0.1 ? 5200 : 900 })
      if (shift) camera.setViewOffset(size.width, size.height, shift, 0, size.width, size.height)
      else camera.clearViewOffset()
    }

    const step = Math.min(delta, 0.05)
    look.current.x = MathUtils.damp(look.current.x, pointer.current.x, 3.5, step)
    look.current.y = MathUtils.damp(look.current.y, pointer.current.y, 3.5, step)
    // Up in the air the camera holds still.
    const free = 1 - MathUtils.smoothstep(s, AIR, 41)
    camera.rotateY(-look.current.x * 0.13 * free * (1 - aside * 0.6))
    camera.rotateX(look.current.y * 0.06 * free)
    if (free && look.current.distanceTo(pointer.current) > 0.002) invalidate()
    // Asked for here and not only when the walk moves on: that comes just before a picture in some turns of the screen and
    // just after it in others, and then every second turn would go without a picture.
    if (!useWalk.getState().resting) invalidate()

    if (!useWalk.getState().canvasReady) requestAnimationFrame(() => useWalk.setState({ canvasReady: true }))

    // Whoever gets somewhere before it stands sees a veil in the colour of the sky until it does.
    const { canvasReady, settling } = useWalk.getState()
    const lacking = canvasReady && built.length < places.length && places.some((p) => awaited(p, s) && !built.some(({ id }) => id === p.id))
    if (lacking !== settling) useWalk.setState({ settling: lacking })

    let changed = false
    for (const { object, ...stretch } of built) {
      const visible = seen(stretch, s)
      if (object.visible !== visible) {
        object.visible = visible
        changed = true
      }
      if (visible && object.userData.grown < 1) {
        object.userData.grown = Math.min(1, object.userData.grown + Math.min(delta, 0.05) / GROWS)
        object.scale.y = MathUtils.smootherstep(object.userData.grown, 0, 1) || 0.001
        object.updateMatrixWorld(true)
        invalidate()
      }
      // Places with moving parts follow the scroll too.
      if (visible && object.userData.update?.(s)) changed = true
    }

    air.update(camera, s > AIR, (2 * Math.tan(MathUtils.degToRad(fov / 2))) / gl.domElement.height)
    guide?.update({ s, delta, camera, clock: waterTime.value, calm: reducedMotion, upright: portrait / 0.7 })
    carryVoice(camera, size)
    // On phones his shadow is one picture behind every other time, which nobody can tell.
    if (!phone || !walking || (shaded.current = !shaded.current)) guide?.shade(gl, TIMES[useWalk.getState().time])

    // Shadows cover the area ahead of the walker.
    next.subVectors(target, camera.position).setY(0).normalize().multiplyScalar(26).add(camera.position)
    const light = TIMES[useWalk.getState().time]
    const above = shadowFrom(s)
    if (above) next.fromArray(above.centre)
    else snapToShadow(next, light)
    if (!next.equals(centre)) {
      centre.copy(next)
      aimSun(sun.current, centre, light, above)
      changed = true
    }
    // Each time costs as much as a third of a picture. Phones leave some out on the way, and the shadows stay where they are
    // until then.
    owed.current = changed || owed.current ? owed.current + 1 : 0
    if (owed.current && (!phone || !walking || owed.current > 3)) {
      gl.shadowMap.needsUpdate = true
      owed.current = 0
    }
    if (owed.current) invalidate()
    scene.getObjectByName('sky')?.position.copy(camera.position)

    // Water, leaves, cloth, clouds, birds and traffic keep moving while the walker stands still.
    if (reducedMotion) return
    if (walking) life.seen()
    waterTime.value = (waterTime.value + Math.min(delta, 0.1)) % 3600
    if (phone) setWaterPixels(gl.domElement.height)
    camera.updateMatrixWorld()
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const inSight = (thing) => thing && camera.position.distanceTo(thing.centre) < (s > AIR ? 420 : thing.sight) && view.intersectsSphere(pool.set(thing.centre, thing.radius))
    for (const { object } of built) {
      if (!object.visible) continue
      if (inSight(object.userData.flag)) object.userData.flag.wave(waterTime.value)
      object.userData.live?.(waterTime.value)
    }
    const every = life.pace(delta)
    if (life.awake() && !flow.current) {
      flow.current = setTimeout(() => {
        flow.current = 0
        invalidate()
      }, every)
    }
  })

  return (
    <>
      <Sky material={sky} />
      <directionalLight
        ref={sun}
        castShadow
        color={DAYLIGHT.sun}
        intensity={DAYLIGHT.power}
        shadow-mapSize={[SHADOW.size, SHADOW.size]}
        shadow-radius={SHADOW.softness}
        shadow-camera-left={-SHADOW.reach}
        shadow-camera-right={SHADOW.reach}
        shadow-camera-top={SHADOW.reach}
        shadow-camera-bottom={-SHADOW.reach}
        shadow-camera-near={SHADOW.near}
        shadow-camera-far={SHADOW.far}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
      />
      <mesh geometry={ground} material={assets.m.grass} receiveShadow />
      {guide && <primitive object={guide.object} />}
      {lampGlow && <primitive object={lampGlow} visible={time !== 'day'} />}
      {built.map(({ id, object }) => (
        <primitive key={id} object={object} />
      ))}
    </>
  )
}
