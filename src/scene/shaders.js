import { BufferAttribute, BufferGeometry, Group, HalfFloatType, Mesh, WebGLRenderTarget } from 'three'

// Shaders are made by the graphics driver, on the side and many at a time, if it is told about them early enough. Whatever
// is drawn before its shader is there holds up the page.

export const phone = window.matchMedia('(pointer: coarse)').matches
// plain: straight to the page, without effects. Only for phones whose graphics card cannot draw into fine pictures.
export const page = { plain: false }
export const pause = (ms) => new Promise((done) => setTimeout(done, ms))

// What the first picture has to wait for besides the campus: the shaders of the effects.
export const waitFor = { effects: null }

// three's own compileAsync asks about every material every 10 ms, and each time the page waits for the answer.
async function finished(gl, materials) {
  const programs = [...materials].flatMap((material) => [...(gl.properties.get(material).programs?.values() ?? [])])
  // One that was thrown away meanwhile has no program left and never gets ready.
  for (const program of new Set(programs)) while (program.program && !program.isReady()) await pause(20)
}

// The effects draw into an offscreen target, and shaders are specific to that, so one has to be bound here too.
export async function compile(gl, object, camera, scene = null, target = page.plain ? null : new WebGLRenderTarget(1, 1, { type: HalfFloatType })) {
  gl.setRenderTarget(target)
  const materials = gl.compile(object, camera, scene)
  gl.setRenderTarget(null)
  target?.dispose()
  await finished(gl, materials)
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
