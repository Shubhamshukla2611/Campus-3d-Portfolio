import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BackSide, BufferAttribute, Color, DoubleSide, Fog, FrontSide, Frustum, Group, HalfFloatType, ImageBitmapLoader, InstancedMesh, MathUtils, Matrix4, Mesh, MeshDepthMaterial, OrthographicCamera, PlaneGeometry, Sphere, Texture, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three'
import { FontLoader } from 'three/addons/loaders/FontLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { AIR, lensOf, sampleCamera, totalLength, turnNarrow, uprightOf } from '../data/route'
import { saveMore, useWalk } from '../store/useWalk'
import { random } from './kit'
import { createAirView } from './air'
import { createGuide } from './avatar'
import { addLamps, clearLamps, halos, lightLamps } from './lamps'
import { addOutlines } from './outline'
import { buildLanterns } from './lanterns'
import { createLife } from './life'
import { aimSun, createSkyLight, DAYLIGHT, SHADOW, shadowFrom, snapToShadow, TIMES } from './lighting'
import { createMaterials, textureUrls } from './materials'
import { breaks, buildCover } from './cover'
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
import { compile, pause, waitFor } from './shaders'
import { lightWater, setWaterPixels, showMirror, takeMirror, waterTime } from './water'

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
const shapeSize = ({ geometry, instanceMatrix }) => [...Object.values(geometry.attributes), geometry.index, instanceMatrix].reduce((sum, a) => sum + (a?.array?.byteLength ?? 0), 0)
const texturesOf = (material) => [material].flat().flatMap((m) => Object.values(m)).filter((v) => v?.isTexture)
const here = () => useWalk.getState().progress * totalLength
const later = (from) => !useWalk.getState().resting && from > here() + AHEAD

// The pictures on whatever is in view first go to the graphics card while the driver is still busy with the shaders.
async function sendTextures(gl, objects) {
  const textures = new Set()
  for (const object of objects) object.traverse((o) => (o.isMesh || o.isPoints) && texturesOf(o.material).forEach((map) => map.image && !sent.has(map) && textures.add(map)))
  for (const texture of textures) {
    if (sent.has(texture)) continue
    sent.add(texture)
    gl.initTexture(texture)
    await pause(0)
  }
}

const redrawShadows = ({ shadowMap }) => (shadowMap.needsUpdate = true)

// Draws nothing but the given shapes, wherever they are, into a single pixel. Gives what puts the pixel away again.
function pixel(gl, scene) {
  const target = coarse ? null : new WebGLRenderTarget(1, 1, { type: HalfFloatType })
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
    prepare: (camera) => clear(() => compile(gl, kinds, camera, scene)),
    draw: () => {
      const { draw, done } = pixel(gl, scene)
      clear(() => draw([...kinds.children], true))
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

function warmUp({ gl, scene, list, time, invalidate }) {
  const { draw, camera, done } = pixel(gl, scene)
  const shapes = (object) => {
    const found = []
    object.traverse((o) => (o.isMesh || o.isPoints) && !sent.has(o) && found.push(o))
    return found
  }
  const queue = [...list].sort((a, b) => a.from - b.from)
  // Once everything stands, each stretch of water gets its picture of the surroundings. Phones mirror the sky only.
  const waters = coarse || list.length < places.length ? [] : list.map(({ object }) => object.userData.water).filter((water) => water && !showMirror(water, time))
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
    const waiting = shapes(place.object)
    const part = () => {
      if (!waiting.length) return next()
      if (later(place.from)) return soon(part, 200)
      const texture = texturesOf(waiting[0].material).find((map) => !sent.has(map))
      if (texture) {
        sent.add(texture)
        gl.initTexture(texture)
        return soon(part, 30)
      }
      const lump = []
      let size = 0
      while (waiting.length && lump.length < 40 && size < LUMP && !texturesOf(waiting[0].material).some((map) => !sent.has(map))) {
        const mesh = waiting.shift()
        sent.add(mesh)
        size += shapeSize(mesh)
        lump.push(mesh)
      }
      draw(lump, false)
      // On phones that pixel was drawn on the page itself, so the view is redrawn before it shows.
      if (coarse) invalidate()
      soon(part)
    }
    part()
  }
  soon(next, 250)
  return () => {
    cancelled = true
    clearTimeout(timer)
    done()
  }
}

const REST = 220 // ms without a step before the picture is drawn sharp again
const coarse = window.matchMedia('(pointer: coarse)').matches
const base = import.meta.env.BASE_URL
const guideUrl = `${base}models/avatar.glb`
const treeUrls = ['a', 'b', 'c'].map((n) => `${base}models/tree-${n}.glb`)

function groundGeometry() {
  const g = new PlaneGeometry(520, 960, 104, 192)
  g.rotateX(-Math.PI / 2)
  g.translate(0, -0.06, -300)
  // The sports ground and the passage under the bridge lie below the road, so the land is left open there.
  const open = (x, z) => [GROUND, PASSAGE].some(({ x0, x1, z0, z1 }) => x >= x0 && x <= x1 && z >= z1 && z <= z0)
  const corners = g.index.array
  const kept = []
  for (let i = 0; i < corners.length; i += 3) {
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
const load = (loader, url) => loader.loadAsync(url)
const files = (async () => {
  const pictures = new ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const names = Object.keys(textureUrls)
  const [bitmaps, gltfs, figure, font] = await Promise.all([
    Promise.all(names.map((name) => load(pictures, textureUrls[name]))), Promise.all(treeUrls.map((url) => load(models, url))), load(models, guideUrl), load(new FontLoader(), `${base}fonts/sign.json`),
  ])
  return { bitmaps: Object.fromEntries(names.map((name, i) => [name, bitmaps[i]])), gltfs, figure, font }
})()
files.catch(() => {}) // told to the page below

export function Campus({ reducedMotion }) {
  const gl = useThree((state) => state.gl)
  const sky = useMemo(createSkyMaterial, [])
  const [light, setLight] = useState(null)
  const [found, setFound] = useState(null)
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
    const make = async () => {
      const { bitmaps, gltfs, figure, font } = await files
      // Piece by piece: the page follows the visitor's scrolling meanwhile.
      const rest = breaks()
      const m = await createMaterials(texturesFrom(bitmaps), rest)
      await rest()
      const plants = await createPlants(gltfs, rest)
      if (!cancelled) setFound({ assets: { m, plants, font }, figure })
    }
    make().catch((error) => cancelled || setFound(() => {
      throw error
    }))
    return () => {
      cancelled = true
    }
  }, [])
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
  return light && found && <Grounds reducedMotion={reducedMotion} sky={sky} light={light} {...found} />
}

const texturesFrom = (bitmaps) =>
  Object.fromEntries(Object.entries(bitmaps).map(([name, bitmap]) => {
    const texture = new Texture(bitmap)
    texture.flipY = false
    texture.needsUpdate = true
    return [name, texture]
  }))

function Grounds({ reducedMotion, sky, light, assets, figure }) {
  const { scene, gl, camera, invalidate, advance } = useThree()
  const time = useWalk((state) => state.time)
  const ground = useMemo(groundGeometry, [])
  const [built, setBuilt] = useState([])
  const air = useMemo(() => createAirView(), [])
  const guide = useMemo(() => createGuide(figure), [figure])

  const sun = useRef(null)
  const pointer = useRef(new Vector2())
  const look = useRef(new Vector2())
  const pace = useRef({ frames: -4, time: 0, at: 0, walking: false })
  const flow = useRef(0)
  const compiling = useRef(false)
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
    sendTextures(gl, [guide.object])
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
      // Grass and woods join a picture that is already there, so they come once their shaders are ready. Every other place
      // is shown at once: the visitor may be waiting for it.
      if (compiling.current && late.includes(place) && here() <= AIR) {
        await compile(gl, object, camera, scene)
        if (cancelled) return
        object.userData.made = true
      }
      // The driver starts on the shaders at once; the picture waits for all of them, see below.
      if (!compiled) compile(gl, object, camera, scene).catch(() => {})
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
      clearLamps()
      setBuilt([])
    }
  }, [assets, gl, camera, scene, guide, reducedMotion])

  useEffect(() => {
    redrawShadows(gl)
    invalidate()
    const here = useWalk.getState().progress * totalLength
    const needed = places.filter((p) => awaited(p, here)).length
    const have = built.filter((p) => awaited(p, here)).length
    if (!built.length || have !== needed || useWalk.getState().compiled) return

    // Compiling every shader up front lets the driver work on them in parallel.
    compiling.current = true
    let cancelled = false
    const shadows = shadowKinds(gl, scene, true)
    const others = shadowKinds(gl, scene, false)
    const shown = built.filter((p) => awaited(p, here)).map(({ object }) => object)
    Promise.all([compile(gl, scene, camera), compile(gl, guide.shadowShapes, camera, null, new WebGLRenderTarget(1, 1)), shadows.prepare(camera), waitFor.effects, light.ready, sendTextures(gl, [...shown, ...scene.children.filter((o) => o.isMesh), guide.object])]).finally(() => {
      if (!cancelled) shadows.draw()
      shadows.dispose()
      if (!cancelled) useWalk.setState({ compiled: true })
      // The places further on need these. The first picture goes ahead of them.
      return pause(500).then(() => others.prepare(camera)).catch(() => {}).then(() => {
        if (useWalk.getState().compiled) others.draw()
        others.dispose()
        invalidate()
      })
    })
    return () => {
      cancelled = true
    }
  }, [built, gl, scene, camera, invalidate, guide, light])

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
  useEffect(() => () => air.dispose(), [air])
  useEffect(() => () => guide.dispose(), [guide])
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
    // A walk that stays under about 38 frames a second gives up some quality, and the slower it is the more at once.
    // Only a frame that follows another one of the walk counts: the time before it is not a rest, and running water
    // is drawn at its own, slower pace. Longer gaps than half a second are one-off loads.
    const s = useWalk.getState().progress * totalLength
    const walking = s !== pace.current.at
    pace.current.at = s
    if (walking && pace.current.walking && delta < 0.5 && ++pace.current.frames > 0) pace.current.time += delta
    pace.current.walking = walking
    const { frames, time: spent } = pace.current
    // Ten frames are enough to tell when it is far too slow.
    if (frames === 30 || (frames === 10 && spent > 0.45)) {
      const each = spent / frames
      if (each > 0.026) saveMore(each > 0.06 ? 3 : each > 0.04 ? 2 : 1)
      Object.assign(pace.current, { frames: -12, time: 0 })
    }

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
        invalidate()
      }
      // Places with moving parts follow the scroll too.
      if (visible && object.userData.update?.(s)) changed = true
    }

    air.update(camera, s > AIR, (2 * Math.tan(MathUtils.degToRad(fov / 2))) / gl.domElement.height)
    guide.update({ s, delta, camera, clock: waterTime.value, calm: reducedMotion, upright: portrait / 0.7 })
    carryVoice(camera, size)
    guide.shade(gl, TIMES[useWalk.getState().time])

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
    if (changed) gl.shadowMap.needsUpdate = true
    scene.getObjectByName('sky')?.position.copy(camera.position)

    // Water, leaves, cloth, clouds, birds and traffic keep moving while the walker stands still.
    if (reducedMotion) return
    if (walking) life.seen()
    waterTime.value = (waterTime.value + Math.min(delta, 0.1)) % 3600
    if (coarse) setWaterPixels(gl.domElement.height)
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
      <primitive object={guide.object} />
      {lampGlow && <primitive object={lampGlow} visible={time !== 'day'} />}
      {built.map(({ id, object }) => (
        <primitive key={id} object={object} />
      ))}
    </>
  )
}
