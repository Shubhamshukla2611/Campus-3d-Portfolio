import { sampleCamera, totalLength } from '../data/route'
import { footfall } from '../store/useSound'
import { useWalk } from '../store/useWalk'

// What there is to hear: the campus round about, the steps of the guide, and a quiet piano behind it all.
// The files come from scripts/make-sounds.mjs and are all equally loud, so the shares below say how loud each one is.
const url = (name) => `${import.meta.env.BASE_URL}sound/${name}.mp3`
// Seconds one round takes. The files hold a little more than that on either side, see make-sounds.mjs.
const ROUNDS = { birds: 48, crickets: 9.9, water: 26, traffic: 50, voices: 34, wind: 24 }
const PAD = 0.1
const MASTER = 2
const MUSIC = 0.36
const PIECES = ['piano-1', 'piano-2'] // the first is begun in useSound.js
const REST = 6 // seconds between two pieces
const EVERY = 120 // ms

const clamp = (v) => Math.min(1, Math.max(0, v))
const smooth = (v, from, to) => {
  const t = clamp((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}

// --- How loud everything is, where the visitor stands ---
const spot = { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }) } }
const look = { set() {} }
const near = (x, y, z, reach) => (1 - smooth(Math.hypot(spot.x - x, spot.y - y, spot.z - z), reach * 0.12, reach)) ** 1.6

export function mixAt(s, time) {
  sampleCamera(s, spot, look)
  const up = smooth(spot.y, 8, 70)
  // Between the doors of the library the campus is heard from outside.
  const inside = smooth(s, 21.4, 22) * (1 - smooth(s, 22.8, 23.5))
  const open = 1 - 0.65 * inside
  const [birds, crickets] = { day: [0.13, 0], dusk: [0.07, 0.015], evening: [0, 0.045] }[time]
  return {
    birds: birds * open * (1 - 0.75 * up),
    crickets: crickets * open * (1 - 0.9 * up),
    // The road runs past the gate. The way ends high above it.
    traffic: 0.09 * near(0, 0, 44, 90) + 0.07 * near(0, 0, 60, 260) * up,
    // The lotus and the fountain at the hostels
    water: Math.max(0.45 * near(0, 1, -88, 30), 0.75 * near(-0.5, 1, -350, 42)),
    voices: 0.42 * near(-5, 1, -309, 34) * (time === 'evening' ? 0.6 : 1),
    wind: 0.07 * open + 0.1 * smooth(s, 33, 36) + 0.28 * up,
  }
}

// piano: the player of the pieces, as a source for the context
export function createPlayer(context, piano) {
  const master = context.createGain()
  master.gain.value = 0
  // Holds back what would come out too loud when much is heard at once.
  const limit = context.createDynamicsCompressor()
  limit.threshold.value = -12
  limit.ratio.value = 8
  master.connect(limit).connect(context.destination)

  const load = (name) => fetch(url(name)).then((answer) => {
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`)
    return answer.arrayBuffer()
  }).then((data) => context.decodeAudioData(data))

  // --- Round about ---
  // Each loop is fetched when the visitor first comes near what makes it. It plays twice, from different places in it, on
  // the left and on the right: that sounds as wide as the open air.
  const voices = {}
  function voice(name) {
    const gain = context.createGain()
    gain.gain.value = 0
    gain.connect(master)
    voices[name] = { gain, share: 0 }
    load(name).then((buffer) => {
      const round = ROUNDS[name]
      for (const side of [-1, 1]) {
        const source = new AudioBufferSourceNode(context, { buffer, loop: true, loopStart: PAD, loopEnd: PAD + round })
        const place = new StereoPannerNode(context, { pan: side * 0.8 })
        source.connect(place).connect(gain)
        source.start(0, PAD + (side < 0 ? 0 : round * 0.43))
      }
      gain.gain.cancelScheduledValues(context.currentTime)
      gain.gain.setValueAtTime(0, context.currentTime)
      gain.gain.setTargetAtTime(voices[name].share, context.currentTime, 0.8)
    }, () => {
      // Gets another try the next time it should be heard.
      gain.disconnect()
      setTimeout(() => delete voices[name], 10000)
    })
  }

  let due = 0
  function mix() {
    due = 0
    const { progress, time } = useWalk.getState()
    for (const [name, share] of Object.entries(mixAt(progress * totalLength, time))) {
      if (share > 0.004 && !voices[name]) voice(name)
      const it = voices[name]
      if (!it || Math.abs(it.share - share) < 0.002) continue
      it.share = share
      it.gain.gain.setTargetAtTime(share, context.currentTime, 0.35)
    }
  }
  const soon = (now, was) => {
    if (!due && (now.progress !== was.progress || now.time !== was.time)) due = setTimeout(mix, EVERY)
  }

  // --- Steps: twelve of them in one file, half a second apart. Six on stone, six on grass; left and right in turn ---
  let feet
  let count = 0
  load('steps').then((buffer) => (feet = buffer), () => {})
  const step = (firm, running) => {
    if (!feet || context.state !== 'running') return
    const s = useWalk.getState().progress * totalLength
    const grass = s > 37.9
    count = (count + (Math.random() < 0.25 ? 3 : 1)) % 6
    const source = new AudioBufferSourceNode(context, { buffer: feet, playbackRate: 0.94 + Math.random() * 0.12 + (running ? 0.06 : 0) })
    const dull = new BiquadFilterNode(context, { type: 'lowpass', frequency: running ? 5200 : 3400 })
    const gain = new GainNode(context, { gain: (grass ? 0.2 : 0.15) * (1 - smooth(spot.y, 6, 40)) * (0.4 + 0.6 * firm) * (running ? 1.35 : 1) * (0.85 + Math.random() * 0.3) })
    source.connect(dull).connect(gain).connect(master)
    source.start(0, (grass ? 3 : 0) + count * 0.5, 0.45)
  }

  // --- The piano ---
  const music = piano.mediaElement
  const quiet = context.createGain()
  quiet.gain.value = MUSIC
  piano.connect(quiet).connect(master)
  let piece = 0
  let pause
  let playing = false
  const strike = () => {
    if (playing) music.play().catch(() => {})
  }
  music.addEventListener('ended', () => {
    piece = (piece + 1) % PIECES.length
    music.src = url(PIECES[piece])
    pause = setTimeout(strike, REST * 1000)
  })

  // --- On and off, also while another tab is in front ---
  let on = false
  let still
  function set() {
    const now = on && !document.hidden
    if (now === playing) return
    playing = now
    clearTimeout(still)
    clearTimeout(pause)
    master.gain.cancelScheduledValues(context.currentTime)
    if (now) {
      context.resume()
      mix()
      strike()
      footfall.heard = step
      master.gain.setTargetAtTime(MASTER, context.currentTime, 0.7)
    } else {
      footfall.heard = null
      master.gain.setTargetAtTime(0, context.currentTime, 0.12)
      still = setTimeout(() => {
        music.pause()
        context.suspend()
      }, 700)
    }
  }
  document.addEventListener('visibilitychange', set)
  // A phone call, for one, stops the sound for good; the next touch brings it back.
  window.addEventListener('pointerup', () => playing && context.state !== 'running' && context.resume())
  useWalk.subscribe((now, was) => playing && soon(now, was))

  return {
    play(yes) {
      on = yes
      set()
    },
  }
}
