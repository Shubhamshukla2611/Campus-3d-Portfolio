import { Box3, Raycaster, Vector2, Vector3 } from 'three'
import { voice } from '../store/voice'

const ray = new Raycaster()
const point = new Vector2()
const box = new Box3()
const met = new Vector3()

// Lets the page ask which of the boards lies at a point of the screen in the present picture.
export function carryVoice(camera, size) {
  voice.hit = (x, y, signs) => {
    ray.setFromCamera(point.set((x / size.width) * 2 - 1, 1 - (y / size.height) * 2), camera)
    let [nearest, found] = [Infinity, null]
    for (const sign of signs) {
      box.min.fromArray(sign.box, 0)
      box.max.fromArray(sign.box, 3)
      if (!ray.ray.intersectBox(box, met)) continue
      const far = met.distanceTo(camera.position)
      if (far < nearest) [nearest, found] = [far, sign]
    }
    return found
  }
}
