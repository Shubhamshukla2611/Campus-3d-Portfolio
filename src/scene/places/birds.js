import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedMesh, MeshBasicMaterial } from 'three'
import { useWalk } from '../../store/useWalk'
import { place, random } from '../kit'
import { lifeTime } from '../life'

// Birds that circle over the campus by day: middle x and z, how high, how far out, how many
const FLOCKS = [[4, -46, 27, 34, 6], [-6, -235, 44, 46, 7], [-70, -480, 34, 48, 6]]

// Seen from above, flying towards +z: a slim body with a tail and two bent wings, about a metre across
function shape() {
  const [positions, wing] = [[], []]
  const face = (...corners) => corners.forEach(([x, y, z, w]) => {
    positions.push(x, y, z)
    wing.push(w)
  })
  face([0, 0, 0.3, 0], [0.055, 0, 0.02, 0], [-0.055, 0, 0.02, 0])
  face([0.055, 0, 0.02, 0], [0.07, 0, -0.34, 0], [-0.07, 0, -0.34, 0])
  face([0.055, 0, 0.02, 0], [-0.07, 0, -0.34, 0], [-0.055, 0, 0.02, 0])
  for (const s of [-1, 1]) {
    const [a, b, c, d, tip] = [[s * 0.04, 0, 0.16, 0], [s * 0.04, 0, -0.09, 0], [s * 0.3, 0, 0.2, 0.45], [s * 0.3, 0, -0.03, 0.45], [s * 0.62, 0, -0.07, 1]]
    face(a, b, c)
    face(c, b, d)
    face(c, d, tip)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  g.setAttribute('wing', new BufferAttribute(new Float32Array(wing), 1))
  return g
}

export function buildBirds() {
  const rnd = random(404)
  const birds = FLOCKS.flatMap(([x, z, high, out, n], f) => Array.from({ length: n }, (_, i) => ({
    x: x + (rnd() - 0.5) * 9, z: z + (rnd() - 0.5) * 9, high: high + rnd() * 8, out: out * (0.75 + rnd() * 0.4),
    start: i * 0.16 + rnd() * 0.12 + f * 2, way: f % 2 ? -1 : 1, speed: 6.2 + rnd() * 0.7, beat: rnd() * 6,
  })))
  const material = new MeshBasicMaterial({ color: '#3a342f', side: DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lifeTime = lifeTime
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute float wing;\nuniform float lifeTime;\nvoid main() {')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        float own = float(gl_InstanceID) * 1.7;
        // A few beats, then a glide with the wings held a little up
        float beating = smoothstep(-0.25, 0.25, sin(lifeTime * 0.8 + own * 2.1));
        transformed.y += wing * mix(0.1, 0.34 * sin(lifeTime * 13.0 + own - wing * 0.7), beating);`)
  }
  const mesh = new InstancedMesh(shape(), material, birds.length)
  mesh.frustumCulled = false
  const live = (t) => {
    birds.forEach((b, i) => {
      const a = b.start + (b.way * b.speed * t) / b.out
      // The circles are not quite round, and they drift
      const [cx, cz] = [b.x + Math.sin(t * 0.05 + b.start) * 8, b.z + Math.cos(t * 0.04) * 10]
      mesh.setMatrixAt(i, place(cx + Math.cos(a) * b.out, b.high + Math.sin(t * 0.3 + b.beat) * 1.6, cz + Math.sin(a) * b.out * 0.8, b.way > 0 ? -a : Math.PI - a, 1.25, 0, b.way * 0.28))
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  live(lifeTime.value)
  const group = new Group()
  group.add(mesh)
  group.userData.live = live
  group.userData.update = () => {
    mesh.visible = useWalk.getState().time !== 'evening'
    return false
  }
  return group
}
