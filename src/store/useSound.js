import { create } from 'zustand'

// The sounds of the campus. They are off until the visitor turns them on; who did so last time hears them again from the
// first click or key on, as browsers allow no sound before that. The player itself is only fetched then.
const KEY = 'campus-sound'
export const useSound = create(() => ({ on: false }))

let player
let wake // stops waiting for the first click

const remember = (on) => {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // Storage can be switched off; then every visit begins in silence.
  }
}

export function setSound(on) {
  wake?.()
  remember(on)
  useSound.setState({ on })
  // Has to be made while the click is being dealt with, or some browsers keep it silent.
  if (on && !player) {
    const context = new AudioContext({ latencyHint: 'playback' })
    context.resume()
    const music = new Audio(`${import.meta.env.BASE_URL}sound/piano-1.mp3`)
    const piano = context.createMediaElementSource(music) // silent until the player connects it
    music.play().catch(() => {})
    player = import('../sound/player')
      .then(({ createPlayer }) => createPlayer(context, piano))
      .catch(() => {
        // Could not be fetched: the button goes back to off, and the next click tries again.
        music.pause()
        context.close()
        player = null
        useSound.setState({ on: false })
      })
  }
  player?.then((it) => it?.play(useSound.getState().on))
}

export function awaitSound() {
  let wanted = false
  try {
    wanted = localStorage.getItem(KEY) === 'on'
  } catch {
    // see above
  }
  if (!wanted) return
  const signs = ['pointerup', 'keydown']
  const start = (event) => {
    // The buttons for the sound do this by themselves. Escape does not count as a sign of the visitor for the browser.
    if (event.key === 'Escape' || event.target.closest?.('[data-sound]')) return
    setSound(true)
  }
  wake = () => {
    for (const sign of signs) window.removeEventListener(sign, start, true)
    wake = null
  }
  for (const sign of signs) window.addEventListener(sign, start, true)
  return () => wake?.()
}

// The guide puts a foot down: how firmly (0 to 1), and whether he runs. Set by the player.
export const footfall = { heard: null }
