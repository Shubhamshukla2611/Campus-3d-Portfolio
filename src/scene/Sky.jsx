import { useMemo } from 'react'
import { BackSide, ShaderMaterial } from 'three'
import { lifeTime } from './life'
import { DAYLIGHT, HAZE } from './lighting'

const FROM_TIME = { uZenith: 'zenith', uSun: 'from', uCloud: 'cloud', uDisk: 'disk', uGlow: 'glow', uGround: 'ground', uTreeline: 'treeline' }

export function setSky(material, time) {
  material.uniforms.uEvening.value = time.evening
  for (const [uniform, key] of Object.entries(FROM_TIME)) material.uniforms[uniform].value.copy(time[key])
}

export function createSkyMaterial() {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uEvening: { value: 0 },
      lifeTime,
      ...Object.fromEntries(Object.entries(FROM_TIME).map(([uniform, key]) => [uniform, { value: DAYLIGHT[key].clone() }])),
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w * 0.99999;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uEvening;
      uniform float lifeTime;
      uniform vec3 uCloud;
      uniform vec3 uDisk;
      uniform vec3 uZenith;
      uniform vec3 uSun;
      uniform vec3 uGlow;
      uniform vec3 uGround;
      uniform vec3 uTreeline;
      ${HAZE}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      // Long, torn clouds after sunset. The sun reaches them from below the horizon: the side turned to it is still lit, gold
      // low in the sky and pink above, the rest is already in the shadow of the earth.
      float drift(vec2 p) {
        p += 0.55 * vec2(noise(p * 0.9 + 3.1), noise(p * 0.9 + 11.7));
        return noise(p) * 0.4 + noise(p * 2.1 + 5.0) * 0.26 + noise(p * 4.7) * 0.17 + noise(p * 10.3) * 0.1 + noise(p * 22.0) * 0.07;
      }
      vec3 duskClouds(vec3 d, float h, vec3 sky) {
        vec2 at = d.xz / (h + 0.1);
        at = vec2(0.82 * at.x + 0.57 * at.y, -0.57 * at.x + 0.82 * at.y) * vec2(0.95, 1.9) + lifeTime * vec2(0.004, 0.001);
        vec2 toGlow = normalize(uSun.xz);
        float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), toGlow);
        float body = drift(at);
        float edge = body - drift(at + vec2(0.82 * toGlow.x + 0.57 * toGlow.y, -0.57 * toGlow.x + 0.82 * toGlow.y) * vec2(0.95, 1.9) * 0.09);
        float cover = smoothstep(0.51, 0.64, body) * smoothstep(0.0, 0.09, h) * (1.0 - 0.5 * smoothstep(0.5, 0.95, h));
        float lit = clamp(0.36 + edge * 4.6, 0.0, 1.0) * mix(0.12, 1.0, side * side) * (1.0 - 0.8 * smoothstep(0.16, 0.56, h));
        vec3 gold = mix(uCloud * vec3(1.35, 1.35, 1.0), uCloud * vec3(0.95, 0.9, 1.25), smoothstep(0.08, 0.4, h));
        return mix(sky, mix(sky * 0.45 + vec3(0.03, 0.035, 0.07), gold, lit), cover * 0.88);
      }
      #ifndef FOR_LIGHT
      // Stars, one at most in each square of a grid on the faces of a cube round the walker. Few are bright, most faint.
      vec3 stars(vec3 d, float pixel) {
        vec3 a = abs(d);
        vec3 face = a.y > a.x && a.y > a.z ? vec3(d.xz / a.y, 1.0) : a.x > a.z ? vec3(d.yz / a.x, 3.0 + sign(d.x)) : vec3(d.xy / a.z, 7.0 + sign(d.z));
        vec2 at = face.xy * 62.0;
        vec2 id = floor(at) + face.z * 151.0;
        if (hash(id) < 0.78) return vec3(0.0);
        vec2 off = fract(at) - 0.2 - 0.6 * vec2(hash(id + 17.3), hash(id + 41.9));
        float size = pow(hash(id + 73.1), 7.0);
        // Never smaller than a pixel, or stars would flicker as the view turns
        float r = pixel * 62.0 * (0.58 + 0.55 * size);
        vec3 tint = mix(vec3(1.0, 0.86, 0.7), vec3(0.76, 0.86, 1.0), hash(id + 5.7));
        return tint * (0.05 + 1.1 * size) * exp(-dot(off, off) / (r * r));
      }
      // The moon a little larger than life: a disk with its dark plains, and the glow around it
      vec3 moon(vec3 d, float near, float pixel) {
        const float SIZE = 0.0165;
        vec3 side = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)));
        vec2 at = vec2(dot(d, side), dot(d, cross(side, uSun))) / SIZE;
        float r = length(at);
        float edge = pixel / SIZE;
        float plains = smoothstep(0.4, 0.72, noise(at * 1.7 + 3.7) * 0.65 + noise(at * 4.2 + 8.0) * 0.35);
        float disk = near > 0.9 ? 1.0 - smoothstep(1.0 - edge, 1.0 + edge, r) : 0.0;
        return uDisk * (disk * mix(1.0, 0.42, plains) * (1.0 - 0.25 * r * r) + 0.05 * pow(near, 900.0) + 0.02 * pow(near, 60.0));
      }
      #endif
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        bool dusk = uEvening > 0.5 && uEvening < 0.9;
        vec3 color = mix(campusHaze(d, uEvening), uZenith, dusk ? smoothstep(0.02, 0.62, h) : pow(smoothstep(0.0, 0.7, h), 0.55));
        vec2 p = d.xz / (h + 0.18) * 1.5 + lifeTime * vec2(0.006, 0.0025);
        float cloud = noise(p) * 0.5 + noise(p * 2.3) * 0.28 + noise(p * 5.1) * 0.15 + noise(p * 11.0) * 0.07;
        float veil = smoothstep(0.58, 0.85, cloud) * 0.55 * smoothstep(0.04, 0.3, h);
        if (dusk) color = duskClouds(d, h, color);
        else color = mix(color, uCloud, veil);
        float sun = max(dot(d, uSun), 0.0);
        #ifdef FOR_LIGHT
          // As the campus sees it: the wide glow of the haze, trees on the horizon, and the ground below
          color += uGlow * pow(sun, 7.0);
          // A deep blue sky would turn every shadow violet, and paving blue at night; the eye sees them as nearly grey.
          color = mix(color, vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.05, 1.0, 0.93), mix(0.35, 0.65, uEvening));
          color = mix(uTreeline, color, smoothstep(0.02, 0.13, d.y + noise(d.xz * 9.0) * 0.05));
          // Paving, lawns and the shade of trees, so that metal has something to mirror. Its average stays uGround.
          vec2 floorAt = d.xz / (0.12 - min(d.y, 0.0));
          float lawn = smoothstep(0.42, 0.6, noise(floorAt * 1.3 + 4.0));
          float shade = smoothstep(0.45, 0.62, noise(floorAt * 2.1 + 21.0));
          vec3 ground = uGround * mix(vec3(1.42, 1.4, 1.36), vec3(0.74, 0.88, 0.56), lawn) * mix(1.12, 0.5, shade);
          color = mix(ground, color, smoothstep(-0.06, 0.0, d.y));
        #else
          float pixel = length(fwidth(d));
          if (dusk) {
            // The afterglow, brightest where the sun went down
            color += uDisk * 0.34 * pow(max(dot(d, normalize(vec3(uSun.x, 0.06, uSun.z))), 0.0), 14.0) * (1.0 - 0.6 * veil);
          } else if (uEvening > 0.5) {
            // Haze hides the stars low in the sky, clouds and the glow of the moon those behind them.
            float clear = smoothstep(0.03, 0.3, h) * (1.0 - smoothstep(0.0, 0.3, veil)) * (1.0 - smoothstep(0.985, 0.9995, sun));
            color += stars(d, pixel) * clear + moon(d, sun, pixel) * (1.0 - veil);
          } else {
          // The sun itself, far brighter than anything else, so that it spreads over what stands in front of it (see
          // Bloom in Effects.jsx), and its glow in the haze: tight and white close by, wide and warm further out
          // Faint rays, where the haze is a little thicker or thinner
          vec3 side = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)));
          float turn = atan(dot(d, cross(side, uSun)), dot(d, side));
          float rays = 0.72 + 0.56 * noise(vec2(cos(turn), sin(turn)) * 5.0 + 9.0);
          color += uDisk * (0.17 * pow(sun, 6.0) + 0.6 * pow(sun, 45.0) * rays + 2.4 * pow(sun, 600.0));
          color += uDisk * 60.0 * smoothstep(0.99984, 0.99994, sun);
          }
        #endif
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

export function Sky({ material }) {
  const args = useMemo(() => [400, 32, 20], [])
  return (
    <mesh material={material} renderOrder={-1} frustumCulled={false} name="sky">
      <sphereGeometry args={args} />
    </mesh>
  )
}
