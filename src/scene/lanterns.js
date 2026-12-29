import { AdditiveBlending, BoxGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Vector3 } from 'three'
import { useWalk } from '../store/useWalk'
import { WARM } from './lamps'

// Dusk at the main gate. Low lanterns stand at the feet of its piers and light them from below, and the damp road in
// front mirrors them and the street lamps. By day and at night none of this is there.
const LOW = 0.44
// None at the posts of the lanes: from the start of the walk it would shine right behind the guide's raised hand.
const AT = [15.45, 13.75, 9.9, 2.35].flatMap((x) => [-1, 1].map((s) => [s * x, x > 13 ? 1.5 : x > 9 ? 1.45 : 1]))
// Street lamps beside the gate: x, height, z (see streetLamp in places/gate.js)
const STREET = [[14.7, 7.05, 5.3], [14, 4.65, 5.3], [-16.7, 7.05, 5.3], [-16, 4.65, 5.3]]

// A light over wet ground shows as a long streak towards the eye. Where its middle lies follows from the heights of the
// lamp and of the eye; the rough surface draws it out along the line of sight and breaks it up.
function streaks() {
  const lights = [...AT.map(([x, z]) => [x, LOW, z, 1]), ...STREET.map((at) => [...at, 0.8])]
  const plane = new PlaneGeometry(1, 1)
  const geometry = new InstancedBufferGeometry()
  geometry.index = plane.index
  geometry.setAttribute('position', plane.attributes.position)
  geometry.setAttribute('light', new InstancedBufferAttribute(new Float32Array(lights.flat()), 4))
  geometry.instanceCount = lights.length
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true, fog: false,
    vertexShader: /* glsl */ `
      attribute vec4 light;
      varying vec2 vAcross;
      varying vec2 vGround;
      varying float vStrength;
      void main() {
        vec2 way = cameraPosition.xz - light.xz;
        float far = length(way);
        way /= max(far, 0.01);
        float middle = far * light.y / (light.y + max(cameraPosition.y, 0.5));
        float from = middle * 0.12, to = mix(middle, far, 0.72);
        float along = position.y + 0.5;
        float at = mix(from, to, along);
        // As wide on the screen near the eye as far off
        float wide = 0.05 * (far - at) + 0.12;
        vAcross = vec2(position.x * 2.0, along);
        vGround = light.xz + way * at + vec2(-way.y, way.x) * position.x * 2.0 * wide;
        vStrength = light.w * smoothstep(3.0, 14.0, far);
        gl_Position = projectionMatrix * viewMatrix * vec4(vGround.x, 0.035, vGround.y, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAcross;
      varying vec2 vGround;
      varying float vStrength;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        // Only the road is wet, not the pavements beside it.
        if (vGround.y < (abs(vGround.x) < 7.6 ? 1.0 : 6.1)) discard;
        float wave = noise(vGround * vec2(1.1, 2.6)) * 0.6 + noise(vGround * vec2(4.0, 9.0)) * 0.4;
        float across = exp(-pow(vAcross.x * 2.3 + (wave - 0.5) * 0.7, 2.0)) * smoothstep(1.0, 0.7, abs(vAcross.x));
        float along = smoothstep(0.0, 0.2, vAcross.y) * pow(1.0 - vAcross.y, 1.3);
        float shine = across * along * vStrength * (0.35 + 1.1 * smoothstep(0.3, 0.75, wave));
        gl_FragColor = vec4(vec3(1.0, 0.5, 0.17) * shine * 1.15, 0.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return mesh
}

export function buildLanterns() {
  const glass = new InstancedMesh(new BoxGeometry(0.15, 0.3, 0.15), new MeshBasicMaterial(), AT.length)
  glass.material.color.setRGB(6, 3, 1)
  const cap = new InstancedMesh(new BoxGeometry(0.2, 0.05, 0.2), new MeshBasicMaterial({ color: '#0b0b0c' }), AT.length)
  AT.forEach(([x, z], i) => {
    glass.setMatrixAt(i, new Matrix4().makeTranslation(x, 0.29, z))
    cap.setMatrixAt(i, new Matrix4().makeTranslation(x, 0.465, z))
  })
  const group = new Group()
  const lit = [glass, cap, streaks()]
  group.add(...lit)
  group.userData.lamps = AT.map(([x, z]) => ({
    at: new Vector3(x, 0.5, z + 0.1), towards: new Vector3(0, 1, 0), color: WARM, power: 9, reach: 11, cut: -2, soft: 0.4, day: 0, halo: 0, only: 'dusk',
  }))
  group.userData.update = (s) => {
    const on = s < 4 && useWalk.getState().time === 'dusk'
    for (const mesh of lit) mesh.visible = on
    return false
  }
  return group
}
