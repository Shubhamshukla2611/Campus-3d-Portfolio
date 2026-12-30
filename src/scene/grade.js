import { Effect } from 'postprocessing'
import { ShaderChunk, Uniform } from 'three'

// One way of developing the picture for the whole campus, day, dusk and night, indoors and out, so that no place looks
// as if another camera had taken it. The aim is a plain architectural photograph: neutral greys, brick that is red
// and not pink, leaves that are green and not neon, and shadows deep enough to give buildings weight.
// Exposure is the only setting that changes with the time of day (see TIMES in lighting.js).
export const GRADE = /* glsl */ `
vec3 campusGrade(vec3 color, float exposure) {
  // White balance: the open sky lights everything a little blue, which a camera set for daylight takes out.
  // By day (an exposure below 1) it is set a little warmer, for the yellow of sunshine.
  // At dusk (2 is added to the exposure to tell) it is in between: more contrast than by day, more colour than at night.
  float dusk = step(2.0, exposure);
  exposure -= 2.0 * dusk;
  float sunny = mix(1.0 - step(1.0, exposure), 0.5, dusk);
  color *= mix(vec3(1.015, 1.0, 0.97), vec3(1.035, 1.0, 0.925), sunny) * exposure / 0.6;

  // The film curve of three.js (ACES), which all materials were matched with
  color = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * color;
  color = (color * (color + 0.0245786) - 0.000090537) / (color * (0.983729 * color + 0.432951) + 0.238081);
  color = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * color;

  // From here on in the steps the eye sees
  vec3 c = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
  c = max(c - 0.012, 0.0) / 0.988;
  // Contrast, mostly in brightness, so that colours do not grow louder with it
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // By day less of it: sunlight and shade are far enough apart already, and pale walls would turn plain white.
  float curved = mix(y, y * y * (3.0 - 2.0 * y), 0.3 - 0.22 * sunny);
  c = 0.4 * mix(c, c * c * (3.0 - 2.0 * c), 0.3 - 0.22 * sunny) + 0.6 * c * (curved / max(y, 0.001));
  // Bright surfaces in the sun level off early, which keeps their colour and grain; the sun itself may shine.
  float bright = max(curved - 0.58, 0.0);
  c *= 1.0 - 0.6 * sunny * bright * bright * (1.0 - smoothstep(0.95, 1.0, curved));
  // Brick in the shade picks up blue from the sky and turns pink; sunlit lawns come out light and neon.
  c.b -= 0.12 * max(c.r - max(c.g, c.b), 0.0);
  float green = max(c.g - max(c.r, c.b), 0.0);
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), min(green * 1.1, 0.3) * (1.0 - 0.7 * sunny)) * (1.0 - 0.55 * green);
  // A little more colour where there is hardly any, none where there is plenty
  y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float strength = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = mix(vec3(y), c, 1.0 + mix(0.06, 0.66, sunny) * (1.0 - min(strength * mix(1.6, 1.15, sunny), 1.0)));
  return pow(clamp(c, 0.0, 1.0), vec3(2.2));
}`

// Where the campus is drawn straight to the page, without effects (see `page` in shaders.js), the same grade is the tone mapping of every material.
const EMPTY = 'vec3 CustomToneMapping( vec3 color ) { return color; }'
if (ShaderChunk.tonemapping_pars_fragment.includes(EMPTY)) {
  ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
    EMPTY,
    () => `${GRADE}\nvec3 CustomToneMapping( vec3 color ) { return campusGrade( color, toneMappingExposure ); }`,
  )
} else console.warn('grade: tonemapping_pars_fragment has changed')

export class GradeEffect extends Effect {
  constructor() {
    super(
      'GradeEffect',
      `uniform float exposure;
      ${GRADE}
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        outputColor = vec4(campusGrade(inputColor.rgb, exposure), inputColor.a);
      }`,
      { uniforms: new Map([['exposure', new Uniform(1)]]) },
    )
  }

  update(renderer) {
    this.uniforms.get('exposure').value = renderer.toneMappingExposure
  }
}
