import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, Vignette } from '@react-three/postprocessing'
import { EffectPass } from 'postprocessing'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Matrix4 } from 'three'
import { AIR, totalLength } from '../data/route'
import { useWalk } from '../store/useWalk'
import { ENOUGH, Gather } from './gather'
import { GradeEffect } from './grade'
import { LensEffect, lensAt } from './lens'
import { lighten, resizable } from './passes'
import { compileEffects, compileFlat, page, phone, waitFor } from './shaders'
import { setPixelShare } from './surface'
import { setWaterPixels } from './water'

function Lens({ on }) {
  const camera = useThree((state) => state.camera)
  const [pass, lens] = useMemo(() => {
    const lens = new LensEffect()
    return [new EffectPass(camera, lens), lens]
  }, [camera])
  const drawn = useRef(0)
  useEffect(() => () => pass.dispose(), [pass])
  useFrame(() => {
    const now = lensAt(useWalk.getState().progress * totalLength)
    lens.set(now, camera)
    // Costs nothing while everything is sharp. The first pictures are drawn with it all the same, so that its shader
    // is ready before the walk gets to it.
    pass.enabled = (on && now.opening > 0.001) || drawn.current < 2
    drawn.current++
  })
  return <primitive object={pass} dispose={null} />
}

// Pixels drawn to one of the page. The rest comes from the pictures before, see gather.js, so the campus looks the same
// walking and standing still. Standing, a few more are drawn for the face of the guide: he moves by himself, and what
// moves gets less from the pictures before.
// A phone is held closer, and its page has fewer pixels.
const STANDING = phone ? 1.25 : 1.05
// On the way as many as the graphics card manages: it begins with START and goes up while pictures come quickly. Phones begin
// with all of them and go down if they have to: fewer are seen at once there.
const WALKING = phone ? [0.62, 0.8, 1, STANDING] : [0.8, 0.92, STANDING]
const START = phone ? 3 : 0
const PARTED = phone ? 2 : 1 // the same, for pictures drawn in three parts
const QUICK = 0.0205 // seconds from one picture to the next; more than SLOW with the higher number, and it goes back for good
const SLOW = 0.026
const TRIAL = 40 // pictures
const WAIT = 0.6 // seconds. Changing the size takes a moment itself, so it is left alone in the short rests of scrolling.

function Smoothing({ composer }) {
  const camera = useThree((state) => state.camera)
  const scene = useThree((state) => state.scene)
  const invalidate = useThree((state) => state.invalidate)
  const pass = useMemo(() => {
    let guide
    return new Gather(camera, scene, () => (guide ??= scene.getObjectByName('guide')))
  }, [camera, scene])
  const last = useRef({ left: 0, seen: new Matrix4(), share: 0, stood: WAIT })
  const pace = useRef({ level: START, top: WALKING.length - 1, pictures: -10, time: 0 })
  const gl = useThree((state) => state.gl)
  const canvasReady = useWalk((state) => state.canvasReady)
  useEffect(() => () => pass.dispose(), [pass])
  useEffect(() => {
    if (canvasReady && !pass.carry) pass.prepare((material) => compileFlat(gl, material, camera), (material) => compileFlat(gl, material, camera, null)).then(invalidate, () => {})
  }, [canvasReady, pass, gl, camera, invalidate])
  useFrame((_, delta) => {
    const whole = composer.current
    if (!whole) return
    if (!whole.share) resizable(whole, pass)
    const now = last.current
    now.stood = useWalk.getState().resting ? now.stood + Math.min(delta, 0.1) : 0
    const run = pace.current
    if (!now.stood && delta < 0.2 && ++run.pictures > 0) run.time += delta
    if (run.pictures >= TRIAL) {
      const each = run.time / run.pictures
      if (each < QUICK && run.level < run.top) run.level++
      else if (each > SLOW && run.level) run.top = --run.level
      Object.assign(run, { pictures: -10, time: 0 })
    } else if (!whole.slow && run.pictures === 8 && run.time / 8 > QUICK) {
      // From here on each picture is drawn in three parts, see inParts in passes.js. That leaves time for more pixels, which
      // make up for what a picture loses on being moved along.
      whole.slow = true
      run.level = PARTED
      Object.assign(run, { pictures: -10, time: 0 })
    }
    whole.parted = Boolean(whole.slow && pass.carry && !pass.untried) && !now.stood
    const share = Math.min(1, (now.stood >= WAIT ? STANDING : WALKING[run.level]) / gl.getPixelRatio())
    whole.share(share)
    setPixelShare(share)
    setWaterPixels(whole.pixels())
    // After the last step some more pictures are drawn until everything is as fine as it gets.
    if (!now.seen.equals(camera.matrixWorld) || now.share !== share) {
      now.seen.copy(camera.matrixWorld)
      now.share = share
      now.left = ENOUGH
    }
    if (now.left-- > 0 || now.stood < WAIT) invalidate()
  })
  return <primitive object={pass} dispose={null} />
}

export function Effects(props) {
  return page.plain ? null : <Passes {...props} />
}

function Passes({ reducedMotion }) {
  const grade = useMemo(() => new GradeEffect(), [])
  // Switched off rather than taken out: taking a pass out builds all the others again, and the walk stands still meanwhile.
  const contact = useRef(null)
  const composer = useRef(null)
  useLayoutEffect(() => {
    if (contact.current && !contact.current.light) {
      lighten(contact.current)
      contact.current.light = true
    }
  })
  const { gl, camera } = useThree()
  useEffect(() => {
    let gone = false
    waitFor.effects = compileEffects(gl, () => composer.current, camera, () => gone).catch(() => {})
    return () => {
      gone = true
      waitFor.effects = null
    }
  }, [gl, camera])
  useFrame(() => {
    // From high up they are too small to be seen.
    if (contact.current) contact.current.enabled = useWalk.getState().progress * totalLength < AIR + 1
  })
  return (
    <EffectComposer ref={composer} multisampling={0}>
      {/* Phones go without what costs most and is hardly seen on a small screen. */}
      {!phone && <N8AO ref={contact} halfRes aoRadius={1.6} distanceFalloff={1} intensity={2.4} quality="performance" />}
      {!phone && <Lens on={!reducedMotion} />}
      {/* Only what really shines glows: lamps, the sun on metal and water. Sunlit walls stay below the threshold. */}
      {!phone && <Bloom mipmapBlur intensity={0.3} luminanceThreshold={2.4} luminanceSmoothing={0.6} />}
      <primitive object={grade} dispose={null} />
      <Vignette offset={0.25} darkness={0.26} />
      <Smoothing composer={composer} />
    </EffectComposer>
  )
}
