// Renders the first steps of the walk, from the gate to the first board, out of the 3D campus itself. The page shows them
// until the campus stands: a still at the gate, and a short film that follows the scrolling (src/components/ui/Opening.jsx).
// Usage: npm run dev, then npm run assets:opening [wide|tall] [first picture to draw] (needs Chrome and ffmpeg). Run it again whenever the
// campus, the guide or the light at the gate changes.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import puppeteer from 'puppeteer-core'
import sharp from 'sharp'
import { FILM } from '../src/data/film.js'

const [only, from = 0, url = 'http://localhost:5173/'] = process.argv.slice(2)
const out = resolve(import.meta.dirname, '../public')
const ffmpeg = process.env.FFMPEG_PATH ?? 'ffmpeg'
const executablePath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && existsSync(p))
const STEP = 60 // ms of the campus's own time from one drawn picture to the next
const BETWEEN = 5 // pictures drawn for each one kept: he walks, he does not run

// The page gets a clock that only goes on when it is told to, so that he walks evenly however long a picture takes.
function heldClock() {
  const real = { now: performance.now.bind(performance), raf: window.requestAnimationFrame.bind(window), cancel: window.cancelAnimationFrame.bind(window) }
  let held = null
  let waiting = new Map()
  let id = 1e6
  // Told only to what draws. Work that goes on in between takes its time by the real one.
  let drawing = false
  performance.now = () => (drawing ? held : real.now())
  window.requestAnimationFrame = (f) => {
    if (held === null) return real.raf(f)
    waiting.set(++id, f)
    return id
  }
  window.cancelAnimationFrame = (n) => waiting.delete(n) || real.cancel(n)
  window.clock = {
    hold: () => (held = real.now()),
    step(ms) {
      held += ms
      const now = waiting
      waiting = new Map()
      drawing = true
      for (const f of now.values()) f(held)
      drawing = false
    },
  }
}

const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 120000 })
for (const [name, { width, height, kept }] of Object.entries(FILM.shapes)) {
  if (only && only !== name) continue
  const frames = join(tmpdir(), `campus-opening-${name}`)
  if (!+from) rmSync(frames, { recursive: true, force: true })
  mkdirSync(frames, { recursive: true })
  const page = await browser.newPage()
  await page.setViewport({ width, height })
  await page.evaluateOnNewDocument(heldClock)
  await page.goto(url)
  await page.waitForSelector('.walk-canvas.is-ready', { timeout: 100000 })
  await page.addStyleTag({ content: '#root > :not(.walk-canvas) { opacity: 0 !important } .walk-canvas > div { transition: none !important }' })
  await page.evaluate(() => import('/src/store/useWalk.js').then((m) => (window.walk = m.useWalk)))
  // Everything is built, and he has greeted.
  await new Promise((r) => setTimeout(r, 14000))
  await page.evaluate(() => clock.hold())
  const go = (s, times, by = 0) =>
    page.evaluate(
      async (s, times, by, STEP) => {
        const { totalLength } = await import('/src/data/route.js')
        for (let i = 1; i <= times; i++) {
          walk.setState({ progress: Math.max(0, s - by * (1 - i / times)) / totalLength, opened: 1 })
          walk.setState({ resting: true })
          clock.step(STEP)
          await new Promise((done) => setTimeout(done, 0))
        }
      },
      s, times, by, STEP,
    )
  const gap = FILM.until / (kept - 1)
  const start = Math.max(0, +from - 6)
  await go(start * gap, 40)
  for (let i = start; i < kept; i++) {
    if (i) await go(i * gap, BETWEEN, gap)
    // The graphics driver can give up on the way. The page recovers, but until then its picture is empty.
    const there = await page.evaluate(() => document.querySelector('.walk-canvas').classList.contains('is-ready'))
    if (!there) throw new Error(`The campus was gone at picture ${i}. Go on from there: npm run assets:opening ${name} ${Math.max(0, i - 1)}`)
    if (i >= +from) writeFileSync(join(frames, `${String(i).padStart(3, '0')}.png`), await page.screenshot({ type: 'png', optimizeForSpeed: true }))
    if (i % 20 === 0) console.log(name, i, 'of', kept)
  }
  await page.close()
  await sharp(join(frames, '000.png')).resize(width, height).webp({ quality: 80 }).toFile(join(out, `opening-${name}.webp`))
  // Every few pictures a whole one, so that the film can jump to any place at once, backwards as well.
  execFileSync(ffmpeg, [
    '-y', '-loglevel', 'error', '-framerate', String(FILM.rate), '-i', join(frames, '%03d.png'),
    '-vf', `scale=${width}:${height}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '29', '-g', '8', '-bf', '0', '-an',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', join(out, `opening-${name}.mp4`),
  ])
}
await browser.close()
