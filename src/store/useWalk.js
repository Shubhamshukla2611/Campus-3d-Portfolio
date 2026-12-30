import { create } from 'zustand'

export const useWalk = create(() => ({
  progress: 0, // along the walk, from 0 to 1
  opened: 0, // how far the name at the gate has left the picture
  compiled: false,
  canvasReady: false,
  broken: false, // there is no campus, and none will come: no WebGL, or the graphics driver gave up twice
  // The walk always opens at dusk; daylight and night are there for whoever switches to them. See TIMES in lighting.js.
  time: 'dusk',
  settling: false, // something that belongs into the picture is not built yet, so it stays behind a veil
  touring: false, // the walk goes by itself, see tour in useScrollWalk.js
  jumps: 0, // times the walk was put back to the gate at once
  resting: true, // nobody is scrolling
}))
