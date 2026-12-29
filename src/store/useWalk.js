import { create } from 'zustand'

export const useWalk = create(() => ({
  progress: 0, // along the walk, from 0 to 1
  opened: 0, // how far the name at the gate has left the picture
  compiled: false,
  canvasReady: false,
  broken: false, // there is no campus, and none will come: no WebGL, or the graphics driver gave up twice
  // The walk always opens at dusk; daylight and night are there for whoever switches to them. See TIMES in lighting.js.
  time: 'dusk',
  // Phones only: how many pixels are saved for speed, from 0 to 3, see WalkCanvas.jsx. Elsewhere Effects.jsx draws few from
  // the start. Every visit starts at 0 again: what slowed the phone down may be over.
  savings: 0,
  settling: false, // something that belongs into the picture is not built yet, so it stays behind a veil
  touring: false, // the walk goes by itself, see tour in useScrollWalk.js
  jumps: 0, // times the walk was put back to the gate at once
  resting: true, // nobody is scrolling
}))

export function saveMore(steps) {
  const { savings } = useWalk.getState()
  if (savings < 3) useWalk.setState({ savings: Math.min(savings + steps, 3) })
}
