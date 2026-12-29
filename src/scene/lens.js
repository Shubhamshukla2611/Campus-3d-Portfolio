import { Effect, EffectAttribute } from 'postprocessing'
import { Uniform, Vector3 } from 'three'
import { sampleCamera } from '../data/route'

// Depth of field, worked out for a real lens: 50 mm at f/1.4, which is an opening of 36 mm. Seen from where a walker
// stands, such a lens keeps whole buildings sharp and softens only what is much nearer or farther than its subject.
// That is what keeps the campus its true size: more blur than this is what makes a place look like a model on a table.
// For most of the walk everything is sharp. The lens opens only where the walk pauses at something.
const OPENING = 0.036
// Widest blur, as a share of the height of the picture
const MOST = 0.009
const FADE = 0.45

// from, to: screens of scrolling between which the lens is open; at: what stays sharp
const moments = [
  { name: 'campus map', from: 3, to: 3.85, at: [0, 2, -24] },
  { name: 'lotus', from: 4.95, to: 5.75, at: [0, 3, -88] },
  { name: 'hedge letters', from: 10.8, to: 11.9, at: [74, 1.3, -86] },
  { name: 'seated figures', from: 13.95, to: 14.85, at: [Math.sin(2.69) * 21.8, 1.7, -88 + Math.cos(2.69) * 21.8] },
  // Between the name over the steps and the glass front, so that both stay sharp
  { name: 'library entrance', from: 19.9, to: 21.1, at: [-14, 5, -214] },
  { name: 'reading hall', from: 21.4, to: 22.6, at: [-38, 3.5, -221.5] },
  { name: 'Wisdom Tree', from: 25.1, to: 26.1, at: [-9.4, 3, -258] },
  { name: 'hostel fountain', from: 30.75, to: 31.6, at: [0, 1.5, -333] },
].map((moment) => ({ ...moment, at: new Vector3(...moment.at) }))

const smooth = (t) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}
const eye = new Vector3()
const ahead = new Vector3()

// How wide the lens is open at a point of the walk, and how far away it is focused. It depends on the place alone,
// so scrolling back shows the same pictures again.
export function lensAt(screens) {
  for (const { from, to, at } of moments) {
    if (screens <= from || screens >= to) continue
    sampleCamera(screens, eye, ahead)
    const focus = at.clone().sub(eye).dot(ahead.sub(eye).normalize())
    return { opening: OPENING * smooth((screens - from) / FADE) * smooth((to - screens) / FADE), focus: Math.max(focus, 1.5) }
  }
  return { opening: 0, focus: 10 }
}

// Every point gathers colour from its surroundings, as far as the blur there reaches. What is sharp and in front
// neither spreads into the blur behind it nor takes anything from it, so outlines stay clean.
export class LensEffect extends Effect {
  constructor() {
    super(
      'LensEffect',
      /* glsl */ `
      uniform float opening; // over twice the tangent of half the angle of view
      uniform float focus;
      float spread(const in float z) {
        // Whoever walks ahead stays sharp; only what is closer than that goes soft in front of the subject.
        float near = z < focus ? smoothstep(3.0, 1.8, z) : 1.0;
        return near * min(opening * abs(1.0 / focus - 1.0 / z), ${MOST}) * 0.5 * resolution.y;
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        float z = -getViewZ(depth);
        float own = spread(z);
        vec3 sum = inputColor.rgb;
        float count = 1.0;
        float most = min(opening * max(1.0 / focus, abs(1.0 / focus - 1.0)), ${MOST}) * 0.5 * resolution.y;
        for (int i = 0; i < 24; i++) {
          float far = sqrt((float(i) + 0.5) / 24.0) * most;
          float turn = float(i) * 2.399963;
          vec2 at = uv + vec2(cos(turn), sin(turn)) * far * texelSize;
          float there = -getViewZ(readDepth(at));
          float reach = spread(there);
          if (there > z) reach = min(reach, own);
          // Highlights are held back a little, or single bright leaves would turn into dots.
          vec3 seen = min(texture2D(inputBuffer, at).rgb, vec3(6.0));
          sum += mix(sum / count, seen, smoothstep(far - 0.6, far + 0.6, reach));
          count += 1.0;
        }
        outputColor = vec4(sum / count, inputColor.a);
      }`,
      {
        attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
        uniforms: new Map([
          ['opening', new Uniform(0)],
          ['focus', new Uniform(10)],
        ]),
      },
    )
  }

  set({ opening, focus }, camera) {
    this.uniforms.get('opening').value = (opening * camera.projectionMatrix.elements[5]) / 2
    this.uniforms.get('focus').value = focus
  }
}
