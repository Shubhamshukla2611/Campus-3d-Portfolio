import { useWalk } from '../store/useWalk'

export const phone = window.matchMedia('(pointer: coarse)').matches
export const pause = (ms) => new Promise((done) => setTimeout(done, ms))

// Comes back as soon as the page has seen to everything else. A timer would add a few ms each time.
const channel = new MessageChannel()
const queue = []
channel.port1.onmessage = () => queue.shift()()
const soon = (done) => {
  queue.push(done)
  channel.port2.postMessage(0)
}

// As good as that, but whatever the page has to draw or answer meanwhile goes first. Messages do not wait for that: many of
// them pass before the browser gets to its next picture. With a picture due at every turn, work goes on all the same.
const PATIENCE = 40 // ms
const behind = (done) => {
  const { scheduler } = globalThis
  if (!scheduler?.postTask || document.hidden) return soon(done)
  let gone = false
  const go = () => {
    if (gone) return
    gone = true
    clearTimeout(timer)
    done()
  }
  const timer = setTimeout(go, PATIENCE)
  scheduler.postTask(go, { priority: 'background' }).catch(() => {})
}

const WALKING = phone ? 4 : 7 // ms
const STANDING = 14

// Lets the page draw and respond in between, whenever a stretch of work has taken long enough.
export function breaks() {
  let since = performance.now()
  return async () => {
    // While someone walks there is only a little time left in every picture, and the next one comes first.
    const walking = !useWalk.getState().resting
    if (performance.now() - since < (walking ? WALKING : STANDING)) return
    await new Promise((done) => (walking ? requestAnimationFrame(() => soon(done)) : behind(done)))
    since = performance.now()
  }
}

// Comes back once the graphics card has done all it was told so far. Whatever is asked of it or sent to it before that can
// make the page wait: for an answer until it gets to the question, and for a picture until there is room for it.
export async function caughtUp(gl) {
  const own = gl.getContext()
  const sync = own.fenceSync(own.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!sync) return
  own.flush()
  const start = performance.now()
  do {
    await pause(0)
  } while (!own.isContextLost() && own.getSyncParameter(sync, own.SYNC_STATUS) !== own.SIGNALED && performance.now() - start < 3000)
  own.deleteSync(sync)
}
