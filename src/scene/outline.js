import { InstancedMesh, MeshBasicMaterial } from 'three'
import { lifeTime } from './life'
import { WIND } from './surface'

// A tree is thousands of small pictures of twigs, one behind the other, and each would be lit in full even where another
// one covers it. So the crowns are drawn twice: first nothing but how far away they are, which costs little, and then in
// colour only what is in front. The picture is the same.

const outlines = new WeakMap()

function outlineOf(material) {
  if (outlines.has(material)) return outlines.get(material)
  const { map, alphaTest, side } = material
  const outline = new MeshBasicMaterial({ map, alphaTest, side, colorWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 4 }) // a hair further back, so that rounding hides no leaf
  outline.defines = { SWAY: '' }
  outline.onBeforeCompile = (shader) => {
    shader.uniforms.lifeTime = lifeTime
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float lifeTime;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 vSurfacePosition = (instanceMatrix * vec4(transformed, 1.0)).xyz;')
      .replace('#include <project_vertex>', WIND)
  }
  outline.customProgramCacheKey = () => 'outline'
  outlines.set(material, outline)
  // How far away it is stands there already.
  material.depthWrite = false
  return outline
}

export function addOutlines(object) {
  const crowns = []
  object.traverse((o) => o.isInstancedMesh && o.material.userData?.surface === 'foliage' && o.material.alphaTest > 0 && crowns.push(o))
  for (const crown of crowns) {
    const twin = new InstancedMesh(crown.geometry, outlineOf(crown.material), 0)
    twin.instanceMatrix = crown.instanceMatrix
    // Always the shape that the crown itself has at the moment, see air.js
    for (const own of ['geometry', 'count', 'boundingSphere']) Object.defineProperty(twin, own, { get: () => crown[own], set: () => {} })
    twin.renderOrder = -1
    twin.userData.outline = true
    crown.add(twin)
  }
}
