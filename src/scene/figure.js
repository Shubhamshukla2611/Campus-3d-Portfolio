import { HalfFloatType, Matrix4, PerspectiveCamera, Uniform, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three'
import { GRADE } from './grade'

// The guide is what everyone looks at, and he moves by himself, so little can be gathered from the pictures before.
// Therefore he is left out of the picture of the campus and drawn on his own: anew for every picture of the screen, also
// while the campus takes three of them, and finer than the page. gather.js lays him over the campus.
const SIZE = 1024 // of the picture that he is drawn into; he fills it as far as he can
// Pixels to one of the page, each way: while the camera moves and while it stands. More on the way cost up to six pictures
// a second, and nobody sees them.
const FINEST = [1.4, 2]
const WIDE = 0.95 // metres to each side, for an arm that is stretched out
const TALL = 1.25 // up and down from his middle
const MIDDLE = 1
const FRONT = 0.4 // what is nearer than that before him hides him

export const figureUniforms = () => ({
  figure: new Uniform(null), figureBox: new Uniform(new Vector4()), figurePart: new Uniform(new Vector2()),
  figureNear: new Uniform(0), exposure: new Uniform(1),
})

// c: the campus in the steps the eye sees, near: how near it is there
export const FIGURE = /* glsl */ `
uniform sampler2D figure;
uniform vec4 figureBox; // where he is in the picture: corner and size
uniform vec2 figurePart; // how much of his own picture is used
uniform float figureNear; // what is nearer hides him; 0 when he is not there
uniform float exposure;
${GRADE}
vec3 withFigure(vec3 c, float near) {
  vec2 p = (vAt - figureBox.xy) / figureBox.zw;
  if (figureNear <= 0.0 || near > figureNear || any(lessThan(p, vec2(0.0))) || any(greaterThan(p, vec2(1.0)))) return c;
  vec4 him = textureLod(figure, min(p * figurePart, figurePart - ${(0.5 / SIZE).toFixed(7)}), 0.0);
  if (him.a < 0.004) return c;
  // Darker towards the corners, like the campus: see Vignette in Effects.jsx
  vec3 graded = campusGrade(him.rgb / him.a, exposure) * smoothstep(0.8, 0.25 * 0.799, distance(vAt, vec2(0.5)) * (0.26 + 0.25));
  return mix(c, sqrt(clamp(graded, 0.0, 1.0)), min(him.a, 1.0));
}`

const middle = new Vector3()
const stood = new Vector3()
const crop = new Matrix4()
const page = new Vector2()

export class Figure {
  constructor(scene, guide) {
    this.scene = scene
    this.guide = guide // () => his group
    this.seen = false
    this.view = new PerspectiveCamera()
    this.target = new WebGLRenderTarget(SIZE, SIZE, { type: HalfFloatType })
    this.uniforms = figureUniforms()
    this.uniforms.figure.value = this.target.texture
  }

  // Takes him out of the campus, and puts him back.
  leave() {
    const guide = this.guide()
    this.seen = Boolean(guide?.visible)
    if (guide) guide.visible = false
  }

  back() {
    const guide = this.guide()
    if (guide) guide.visible = this.seen
  }

  // position, quaternion, projection: the camera as it is shown. aside: how far that is from where it really is
  // still: whether it stands
  draw(renderer, { near, far }, position, quaternion, projection, aside, still) {
    const { scene, view, target, uniforms: u } = this
    const guide = this.guide()
    u.figureNear.value = 0
    if (!this.seen) return
    Object.assign(view, { near, far })
    view.position.copy(position)
    view.quaternion.copy(quaternion)
    view.updateMatrixWorld()
    middle.copy(guide.position).add(aside)
    middle.y += MIDDLE
    const away = -middle.applyMatrix4(view.matrixWorldInverse).z
    if (away < 0.3) return
    const closest = Math.max(away - 0.7, 0.3)
    middle.applyMatrix4(projection)
    const across = (projection.elements[0] * WIDE) / closest
    const up = (projection.elements[5] * TALL) / closest
    const [left, right] = [Math.max(middle.x - across, -1), Math.min(middle.x + across, 1)]
    const [low, high] = [Math.max(middle.y - up, -1), Math.min(middle.y + up, 1)]
    if (right <= left || high <= low) return
    renderer.getDrawingBufferSize(page)
    const wide = ((right - left) / 2) * page.x
    const tall = ((high - low) / 2) * page.y
    const fine = Math.min(FINEST[still ? 1 : 0], SIZE / wide, SIZE / tall)
    const [x, y] = [Math.max(1, Math.floor(wide * fine)), Math.max(1, Math.floor(tall * fine))]
    crop.set(2 / (right - left), 0, 0, -(right + left) / (right - left), 0, 2 / (high - low), 0, -(high + low) / (high - low), 0, 0, 1, 0, 0, 0, 0, 1)
    view.projectionMatrix.multiplyMatrices(crop, projection)
    view.projectionMatrixInverse.copy(view.projectionMatrix).invert()
    target.viewport.set(0, 0, x, y)

    const { children, matrixWorldAutoUpdate } = scene
    const { needsUpdate } = renderer.shadowMap
    const { autoClear } = renderer
    const alpha = renderer.getClearAlpha()
    stood.copy(guide.position)
    guide.position.add(aside)
    guide.visible = true
    guide.updateMatrixWorld(true)
    // The lights stay in, or the shaders would have to be made anew without them.
    scene.children = [...children.filter((o) => o.isLight), guide]
    scene.matrixWorldAutoUpdate = false
    renderer.shadowMap.needsUpdate = false
    renderer.autoClear = false
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(target)
    renderer.clear()
    try {
      renderer.render(scene, view)
    } finally {
      Object.assign(scene, { children, matrixWorldAutoUpdate })
      renderer.shadowMap.needsUpdate = needsUpdate
      renderer.autoClear = autoClear
      renderer.setClearAlpha(alpha)
      guide.visible = false
      guide.position.copy(stood)
      guide.updateMatrixWorld(true)
    }
    u.figureBox.value.set(left / 2 + 0.5, low / 2 + 0.5, (right - left) / 2, (high - low) / 2)
    u.figurePart.value.set(x / SIZE, y / SIZE)
    const hides = Math.max(away - FRONT, near)
    u.figureNear.value = (near * (far - hides)) / (hides * (far - near))
    u.exposure.value = renderer.toneMappingExposure
  }

  dispose() {
    this.target.dispose()
  }
}
