import { CopyPass } from 'postprocessing'
import { Frustum, Matrix4, Quaternion, Vector2, Vector3 } from 'three'
import { useWalk } from '../store/useWalk'
import { guideShadow } from './lamps'
import { lifeTime } from './life'

// The contact shadows (N8AO) leave out what is covered by glass, water and glows. For that the library goes through the
// whole campus four times and draws it twice more for every picture. Here only see-through things that are in view are
// drawn again, and where there are none, which is most of the walk, nothing is. The picture stays the same.
export function lighten(pass) {
  // Which of four points it takes is looked up in a list, and the driver spends a third of a second on making a shader of
  // that. Asked for one by one it is the same picture.
  const { material } = pass.depthDownsampleQuad ?? {}
  if (material) material.fragmentShader = material.fragmentShader.replace(/int chosenIndex = 0;[^]*?(?=gNormal = )/, `
        vec2 chosenUv = depth00 == targetDepth ? uvSamples[0] : depth10 == targetDepth ? uvSamples[1] : depth01 == targetDepth ? uvSamples[2] : uvSamples[3];
        vec3 chosenPos = getWorldPos(targetDepth, chosenUv);
        vec3 chosenNormal = computeNormal(chosenPos, chosenUv);
        gl_FragColor = vec4(depthAtCenter(targetDepth, chosenPos, chosenNormal), 0.0, 0.0, 1.0);
        `)
  const frustum = new Frustum()
  const matrix = new Matrix4()
  let known = []
  let size = -1
  const shown = (mesh) => {
    // Glows that cover nothing, see `cover` in lamps.js
    if (mesh.material.uniforms?.cover?.value === 0) return false
    for (let o = mesh; o; o = o.parent) if (!o.visible) return false
    return !mesh.frustumCulled || frustum.intersectsObject(mesh)
  }
  let clear = []
  pass.detectTransparency = () => {
    const { scene, camera } = pass
    if (scene.children.length !== size) {
      size = scene.children.length
      known = []
      scene.traverse((o) => o.material?.transparent && known.push(o))
    }
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    clear = known.filter(shown)
    pass.configuration.transparencyAware = clear.length > 0
    pass.effectCompositerQuad.material.uniforms.transparencyAware.value = clear.length > 0
  }
  // The two pictures for this are made once something needs them, and then kept.
  const { configureTransparencyTarget } = pass
  pass.ready = () => {
    if (pass.transparencyRenderTargetDWTrue) return
    const { transparencyAware } = pass.configuration
    pass.configuration.transparencyAware = true
    configureTransparencyTarget.call(pass)
    pass.configuration.transparencyAware = transparencyAware
    // three.js keeps the depth in its old size if nothing was drawn there since the size last changed, and then nothing can
    // be drawn there at all. So the depth is made anew with every change.
    const target = pass.transparencyRenderTargetDWTrue
    const { setSize } = target
    target.setSize = (width, height) => {
      const { depthTexture } = target
      if (depthTexture.image.width !== width || depthTexture.image.height !== height) {
        Object.assign(depthTexture.image, { width, height })
        depthTexture.dispose()
      }
      setSize.call(target, width, height)
    }
  }
  pass.configureTransparencyTarget = () => {
    if (!pass.configuration.transparencyAware) return
    pass.ready()
    for (const target of [pass.transparencyRenderTargetDWFalse, pass.transparencyRenderTargetDWTrue]) target.setSize(pass.width, pass.height)
  }
  pass.renderTransparency = (renderer) => {
    const { scene, camera } = pass
    const all = scene.children
    const { autoClearDepth } = renderer
    const alpha = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    renderer.autoClearDepth = false
    scene.matrixWorldAutoUpdate = false
    pass.depthCopyPass.material.uniforms.depthTexture.value = pass.depthTexture
    for (const [target, solid] of [[pass.transparencyRenderTargetDWFalse, false], [pass.transparencyRenderTargetDWTrue, true]]) {
      const own = clear.filter(({ material }) => material.depthWrite === solid)
      renderer.setRenderTarget(target)
      renderer.clear(true, true, true)
      if (!own.length) continue
      pass.depthCopyPass.render(renderer)
      // The lights stay in, or the shaders would have to be made anew without them.
      scene.children = [...all.filter((o) => o.isLight), ...own]
      renderer.render(scene, camera)
      scene.children = all
    }
    scene.matrixWorldAutoUpdate = true
    renderer.autoClearDepth = autoClearDepth
    renderer.setClearAlpha(alpha)
  }
  // Drawn straight to where it is wanted, instead of into a picture of its own that is then copied there
  pass.outputTargetInternal.dispose()
  pass.copyQuad.render = () => {}
  const { render } = pass
  pass.render = function (renderer, input, output) {
    pass.outputTargetInternal = output
    render.call(pass, renderer, input, output)
  }
}

// Lets the size of the picture differ from that of the page. Changing the size of the page's own canvas makes the
// browser wait for the graphics card, up to half a second; other sizes of the pictures behind it do not.
// gather: the pass that moves every picture a little aside, see gather.js
export function resizable(composer, gather) {
  let share = 1
  const size = new Vector2()
  const apply = () => {
    composer.renderer.getDrawingBufferSize(size).multiplyScalar(share).round()
    for (const part of [composer.inputBuffer, composer.outputBuffer, composer.depthRenderTarget, ...composer.passes]) part?.setSize(size.x, size.y)
  }
  composer.setSize = apply
  composer.share = (wanted) => {
    // A pass added later is given the full size.
    const last = composer.passes.at(-1)
    // The copy that the library puts at the end does nothing here.
    if (last instanceof CopyPass) composer.removePass(last)
    if (wanted === share) return
    share = wanted
    parts.stop()
    apply()
  }
  const { render } = composer
  const whole = (delta) => {
    gather.onward = null
    gather.lean(composer.inputBuffer.width, composer.inputBuffer.height)
    render.call(composer, delta)
    gather.upright()
  }
  const parts = inParts(composer, gather, (delta) => render.call(composer, delta))
  // Whether each picture is drawn over several pictures of the screen, while someone walks
  composer.parted = false
  composer.render = (delta) => {
    gather.figure.leave()
    try {
      if (!composer.parted || !parts.next(delta)) {
        parts.stop()
        whole(delta)
      }
    } finally {
      gather.figure.back()
    }
  }
  composer.pixels = () => composer.inputBuffer.height
}

// A graphics card that needs longer for a picture than the screen shows one would make the walk stumble: some pictures
// stay for two turns of the screen, some for three. So there the campus is drawn in three parts, one per turn: half of
// the shapes, the other half, and the effects. Meanwhile every turn shows the last whole picture the way it looks from
// where the walker is by then, which costs little (see put in gather.js). The camera moves as evenly as the screen allows.
//
// A picture is up from its last part on until the next one is done, so in the middle three turns after it was begun. It
// is drawn for where the walker will be by then, going on as in the last turn. So it has to be moved only by what one
// turn makes, now on, now back, and little of it is missing at the edges or behind something.
const AHEAD = 3
const NEARBY = 0.4 // what a metre onward takes away at the edges, as a share of the picture
const WIDEST = 0.2
const FAR = 1.5 // metres walked during one picture; more is a leap, and is drawn at once
const CALL = 1500 // what drawing one more shape costs, in triangles
const FIRST = 0.5 // share of the shapes that is drawn in the first part

function inParts(composer, gather, finish) {
  const { view } = gather
  let part = 0
  let then = null // what the camera, the time and the page were like when the picture was begun
  const rest = { opaque: [], transparent: [] }
  const own = { at: new Vector3(), turn: new Quaternion() }

  const keep = (to = { position: new Vector3(), quaternion: new Quaternion(), matrixWorld: new Matrix4(), matrixWorldInverse: new Matrix4(), projectionMatrix: new Matrix4(), projectionMatrixInverse: new Matrix4() }) => {
    for (const key of ['position', 'quaternion', 'matrixWorld', 'matrixWorldInverse', 'projectionMatrix', 'projectionMatrixInverse']) to[key].copy(view[key])
    return Object.assign(to, { near: view.near, far: view.far, fov: view.fov })
  }
  const take = (from) => {
    for (const key of ['position', 'quaternion', 'matrixWorld', 'matrixWorldInverse', 'projectionMatrix', 'projectionMatrixInverse']) view[key].copy(from[key])
    Object.assign(view, { near: from.near, far: from.far, fov: from.fov })
  }
  const last = { ...keep(), at: 0, guide: new Vector3() } // one turn of the screen ago
  const step = new Vector3()
  const swing = new Quaternion()
  // Puts the camera and the shadow of the guide where they will be. Gives what puts the shadow back.
  const lead = (guide, time) => {
    const shadow = guideShadow.view.value
    const before = shadow.clone()
    const steady = time - last.at < 60 && last.position.distanceTo(view.position) < FAR / AHEAD
    if (steady) {
      view.position.addScaledVector(step.subVectors(view.position, last.position), AHEAD)
      swing.copy(last.quaternion).invert().premultiply(view.quaternion)
      for (let i = 0; i < AHEAD; i++) view.quaternion.premultiply(swing)
      view.quaternion.normalize()
      // From further on less is seen at the edges, and that is needed until the walker is there. So the faster he is, the
      // more is drawn around the picture.
      const wide = 1 + Math.min(step.length() * AHEAD * NEARBY + view.quaternion.angleTo(last.quaternion) * 1.3, WIDEST)
      for (const i of [0, 5, 8, 9]) {
        const { elements } = view.projectionMatrix
        elements[i] = (elements[i] + (elements[i] - last.projectionMatrix.elements[i]) * AHEAD) / wide
      }
      view.projectionMatrixInverse.copy(view.projectionMatrix).invert()
      view.updateMatrixWorld()
      if (guide && step.subVectors(guide.position, last.guide).length() < 0.5) {
        shadow.multiply(new Matrix4().makeTranslation(step.multiplyScalar(-AHEAD)))
      }
    }
    return () => shadow.copy(before)
  }
  const live = keep()
  const held = keep()

  const weigh = ({ object, geometry, group }) => {
    const corners = group?.count ?? Math.min(geometry.drawRange.count, geometry.index?.count ?? geometry.attributes.position?.count ?? 0)
    return CALL + (corners / 3) * (object.isInstancedMesh ? object.count : 1)
  }
  // The shapes of a picture are listed from near to far, and listed anew for each. Here is where a list is cut.
  let cut = null
  const lists = new WeakSet()
  const watch = (renderer, scene) => {
    const list = renderer.renderLists.get(scene, 0)
    if (lists.has(list)) return
    lists.add(list)
    const { sort } = list
    list.sort = (...how) => {
      sort(...how)
      cut?.(list)
    }
  }
  const halve = ({ opaque, transparent }) => {
    const items = [...opaque]
    const weights = items.map(weigh)
    const half = weights.reduce((sum, w) => sum + w, 0) * FIRST
    let sum = 0
    const n = weights.findIndex((w) => (sum += w) > half)
    opaque.splice(0, Infinity, ...items.slice(0, n))
    // The library uses the entries of its list again.
    rest.opaque = items.slice(n).map((item) => ({ ...item }))
    rest.transparent = transparent.map((item) => ({ ...item }))
    let i = 0
    for (const list of [rest.opaque, rest.transparent]) for (const { object } of list) (places[i++] ??= new Matrix4()).copy(object.matrixWorld)
    transparent.splice(0, Infinity)
  }
  // What moves by itself, such as the wings of the gate, has gone on since the first part. It is drawn where it was then,
  // or half of it would be ahead of the other half: the writing on the gate would lie behind its own cloth.
  const places = []
  const asBegun = (render) => {
    const moved = []
    let i = 0
    for (const list of [rest.opaque, rest.transparent]) for (const { object } of list) {
      const place = places[i++]
      if (object.matrixWorld.equals(place)) continue
      moved.push([object, object.matrixWorld.clone()])
      object.matrixWorld.copy(place)
    }
    render()
    for (const [object, now] of moved.reverse()) object.matrixWorld.copy(now)
  }
  const others = ({ opaque, transparent }) => {
    opaque.splice(0, Infinity, ...rest.opaque)
    transparent.splice(0, Infinity, ...rest.transparent)
  }
  const draw = (delta, how, fresh) => {
    const { renderer, passes: [pass], inputBuffer, outputBuffer } = composer
    const { scene } = pass
    watch(renderer, scene)
    cut = how
    pass.clearPass.enabled = fresh
    const { children, matrixWorldAutoUpdate } = scene
    const { needsUpdate } = renderer.shadowMap
    const { autoClear } = renderer
    if (!fresh) {
      // Everything was gone through for the first part.
      scene.children = children.filter((o) => o.isLight)
      scene.matrixWorldAutoUpdate = false
      renderer.shadowMap.needsUpdate = false
      renderer.autoClear = false
    }
    try {
      pass.render(renderer, inputBuffer, outputBuffer, delta)
    } finally {
      cut = null
      pass.clearPass.enabled = true
      if (!fresh) {
        Object.assign(scene, { children, matrixWorldAutoUpdate })
        renderer.shadowMap.needsUpdate = needsUpdate
        renderer.autoClear = autoClear
      }
    }
  }

  return {
    stop: () => (part = 0),
    // Draws the next part. Says no when the picture has to be drawn at once.
    next(delta) {
      const { time, jumps, compiled } = useWalk.getState()
      if (!compiled) return false
      view.updateMatrixWorld()
      if (part && (then.time !== time || then.jumps !== jumps)) return false
      if (gather.stale(composer.renderer) || own.at.distanceTo(view.position) > FAR || own.turn.angleTo(view.quaternion) > 0.2) {
        own.at.copy(view.position)
        own.turn.copy(view.quaternion)
        return false
      }
      keep(live)
      const now = lifeTime.value
      const turn = performance.now()
      if (!part) {
        then = { time, jumps, life: now }
        const guide = gather.guide()
        const back = lead(guide, turn)
        own.at.copy(view.position)
        own.turn.copy(view.quaternion)
        gather.lean(composer.inputBuffer.width, composer.inputBuffer.height)
        keep(held)
        draw(delta, halve, true)
        back()
      } else {
        take(held)
        lifeTime.value = then.life
        if (part === 1) asBegun(() => draw(delta, others, false))
      }
      gather.onward = live
      if (part === 2) {
        const [pass] = composer.passes
        if (pass.needsDepthBlit && composer.depthRenderTarget) composer.blitDepthBuffer(composer.inputBuffer)
        pass.enabled = false
        finish(delta)
        pass.enabled = true
      }
      take(live)
      keep(last)
      last.at = turn
      const guide = gather.guide()
      if (guide) last.guide.copy(guide.position)
      lifeTime.value = now
      if (part < 2) gather.put(composer.renderer)
      part = (part + 1) % 3
      return true
    },
  }
}
