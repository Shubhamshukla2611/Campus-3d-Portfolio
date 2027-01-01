import { BufferAttribute, BufferGeometry, Group, HalfFloatType, Mesh, WebGLRenderTarget } from 'three'
import { breaks, caughtUp, pause, phone } from './breaks'

// Shaders are made by the graphics driver, on the side and many at a time, if it is told about them early enough. Whatever
// is drawn before its shader is there holds up the page.

export { pause, phone }

// What the first picture has to wait for besides the campus: the shaders of the effects.
export const waitFor = { effects: null }

// The driver works on every shader it knows of at once. With all of them it takes the whole processor, and the page, which has
// to follow the visitor's scrolling, waits its turn for up to a second. So it gets the next one when it is done with another.
const BUILDING = 3
const WAITING = 5 // the campus stands, and there is nothing to do but wait for them
let most = BUILDING
export const allBuilt = (yes) => (most = yes ? WAITING : BUILDING)
const busy = new Set()
async function room() {
  for (;;) {
    for (const program of busy) if (!program.program || program.isReady()) busy.delete(program)
    if (busy.size < most) return
    await pause(12)
  }
}
const programsOf = (gl, material) => [...(gl.properties.get(material).programs?.values() ?? [])]

const asked = new WeakSet()

// three's own compileAsync asks about every material every 10 ms, and each time the page waits for the answer.
async function finished(gl, materials, rest) {
  const programs = [...materials].flatMap((material) => programsOf(gl, material))
  for (const program of new Set(programs)) {
    // One that was thrown away meanwhile has no program left and never gets ready.
    while (program.program && !program.isReady()) await pause(20)
    if (!program.program || asked.has(program)) continue
    // What a shader wants to be told is asked for once. The first picture would ask that of all of them in a row.
    asked.add(program)
    await caughtUp(gl)
    if (!program.program) continue
    program.getUniforms()
    program.getAttributes()
    await rest()
  }
}

// Which shader a shape gets depends on its material and on these. More of the same kind need not be looked at.
const kindOf = (o) => [o.material.uuid, o.isInstancedMesh, Boolean(o.instanceColor), o.isSkinnedMesh, o.receiveShadow, o.geometry.morphAttributes.position?.length, Object.entries(o.geometry.attributes).map(([name, { itemSize }]) => name + itemSize)].join()

// The effects draw into an offscreen target, and shaders are specific to that, so one has to be bound here too.
// within: put around each stretch of the work, which stops now and then to let the page draw
export async function compile(gl, object, camera, scene = null, target = phone ? null : new WebGLRenderTarget(1, 1, { type: HalfFloatType }), within = (work) => work()) {
  const rest = breaks()
  const kinds = new Map()
  object.traverse((o) => {
    if (!o.material) return
    const kind = Array.isArray(o.material) ? o.uuid : kindOf(o)
    if (!kinds.has(kind)) kinds.set(kind, o)
  })
  const materials = new Set()
  for (const one of kinds.values()) {
    // Thrown away meanwhile
    const lone = { traverse: (look) => look(one), traverseVisible: () => {} }
    await room()
    within(() => {
      gl.setRenderTarget(target)
      for (const material of gl.compile(lone, camera, scene ?? object)) {
        materials.add(material)
        for (const program of programsOf(gl, material)) if (!asked.has(program)) busy.add(program)
      }
      gl.setRenderTarget(null)
    })
    await rest()
  }
  target?.dispose()
  await finished(gl, materials, rest)
}

// One that fills a whole picture or, with target null, the page itself
export async function compileFlat(gl, material, camera, target) {
  const shape = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3))
  await compile(gl, new Mesh(shape, material), camera, null, target)
  shape.dispose()
}

// Every material that a pass draws with, wherever the libraries keep it
function materialsOf(thing, found = new Set(), seen = new Set(), depth = 0) {
  if (!thing || typeof thing !== 'object' || seen.has(thing) || depth > 5) return found
  seen.add(thing)
  if (thing.isMaterial) return found.add(thing)
  // Passes keep theirs behind a getter.
  for (const own of [thing.fullscreenMaterial, thing.material]) materialsOf(own, found, seen, depth + 1)
  if (thing.isObject3D || thing.isTexture || thing.isRenderTarget || thing.isWebGLRenderer || ArrayBuffer.isView(thing)) return found
  for (const part of Array.isArray(thing) || thing instanceof Set ? thing : Object.values(thing)) materialsOf(part, found, seen, depth + 1)
  return found
}

export async function compileEffects(gl, find, camera, gone) {
  // The library takes a moment to put its passes together.
  let composer
  while (!(composer = find())?.passes.some(({ show }) => show)) {
    if (gone()) return
    await pause(10)
  }
  // The contact shadows make one of theirs only when something see-through comes into view.
  for (const pass of composer.passes) pass.ready?.()
  const shape = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3))
  const kinds = (materials) => {
    const group = new Group()
    for (const material of materials) if (material.isShaderMaterial) group.add(new Mesh(shape, material))
    return group
  }
  // The last one draws onto the page itself.
  const last = composer.passes.find(({ show }) => show)?.show
  const all = materialsOf(composer.passes)
  all.delete(last)
  await Promise.all([compile(gl, kinds(all), camera), last && compile(gl, kinds([last]), camera, null, null)])
  shape.dispose()
  // This one draws two pictures at once. Windows only makes the shader for that when it is first drawn with, and everything
  // waits for it, so that is done here, long before the first picture.
  for (const { depthDownsampleQuad: quad, depthDownsampleTarget: target } of composer.passes) {
    if (!quad || !target || gone()) continue
    gl.setRenderTarget(target)
    quad.render(gl)
    gl.setRenderTarget(null)
  }
}
