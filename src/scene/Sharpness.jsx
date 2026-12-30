import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { useWalk } from '../store/useWalk'

// Phones begin with a fine picture and never go below it. One that has time to spare gets a finer one still, but only
// while the walker stands: on the way a change would be seen. If the finer one turns out too much, it goes back for good.
const QUICK = 0.02 // seconds from one picture to the next
const SLOW = 0.027
const TRIAL = 90 // pictures
const STOOD = 0.5 // seconds

// onChange: is told 1 for the finer picture, 0 for the usual one
export function Sharpness({ onChange }) {
  const run = useRef({ pictures: 0, time: 0, stood: 0, level: 0, wanted: 0, settled: false })
  useFrame((_, delta) => {
    const now = run.current
    if (now.settled) return
    if (!useWalk.getState().resting) {
      now.stood = 0
      if (delta < 0.2) {
        now.pictures++
        now.time += delta
      }
      if (now.pictures < TRIAL) return
      const each = now.time / now.pictures
      Object.assign(now, { pictures: 0, time: 0 })
      if (!now.level) now.wanted = each < QUICK ? 1 : 0
      else if (each > SLOW) now.wanted = 0
      return
    }
    now.stood += Math.min(delta, 0.1)
    if (now.wanted === now.level || now.stood < STOOD) return
    now.settled = now.wanted < now.level
    now.level = now.wanted
    Object.assign(now, { pictures: 0, time: 0 })
    onChange(now.level)
  })
  return null
}
