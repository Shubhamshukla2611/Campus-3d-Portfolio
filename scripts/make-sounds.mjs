// Makes public/sound/*.mp3: the loops, steps and piano pieces of src/sound/player.js. Needs ffmpeg (FFMPEG_PATH) and tar.
//   node scripts/make-sounds.mjs <folder for the originals>
// All originals are CC0 or in the public domain; public/credits.txt names them.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const [cache = 'sound-originals'] = process.argv.slice(2)
const out = 'public/sound'
const ffmpeg = process.env.FFMPEG_PATH ?? 'ffmpeg'
const RATE = 44100
for (const folder of [cache, out]) mkdirSync(folder, { recursive: true })

const OGA = 'https://opengameart.org/sites/default/files/'
const COMMONS = 'https://commons.wikimedia.org/wiki/Special:FilePath/'
async function original(name, url, bytes) {
  const file = path.join(cache, name)
  if (existsSync(file)) return file
  const answer = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', ...(bytes && { Range: `bytes=0-${bytes}` }) } })
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
  writeFileSync(file, Buffer.from(await answer.arrayBuffer()))
  return file
}

const run = (args, input) => execFileSync(ffmpeg, ['-v', 'fatal', '-y', ...args], { input, maxBuffer: 2 ** 29 })
const samples = (buffer) => new Float32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength >> 2)
const read = (file, filter = 'anull', channels = 1) => samples(run(['-i', file, '-af', filter, '-ac', channels, '-ar', RATE, '-f', 'f32le', '-']))

// How loud it sounds, in LUFS
function loudness(data, channels = 1) {
  const text = execFileSync(ffmpeg, ['-hide_banner', '-nostats', '-f', 'f32le', '-ar', RATE, '-ac', channels, '-i', '-', '-af', 'ebur128=metadata=1:framelog=quiet,ametadata=print:file=-', '-f', 'null', '-'], {
    input: Buffer.from(data.buffer, data.byteOffset, data.byteLength), maxBuffer: 2 ** 29, stdio: ['pipe', 'pipe', 'ignore'],
  }).toString()
  return Number([...text.matchAll(/lavfi\.r128\.I=(-?[\d.]+)/g)].at(-1)[1])
}
const LEVEL = -23
function write(name, data, { channels = 1, rate = '64k', level = LEVEL } = {}) {
  if (level !== null) {
    const gain = 10 ** ((level - loudness(data, channels)) / 20)
    // Peaks that are too high now are rounded off.
    data = data.map((v) => (Math.abs(v * gain) < 0.6 ? v * gain : Math.sign(v) * (0.6 + 0.38 * Math.tanh((Math.abs(v * gain) - 0.6) / 0.38))))
  }
  run(['-f', 'f32le', '-ar', RATE, '-ac', channels, '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, `${out}/${name}.mp3`], Buffer.from(data.buffer, data.byteOffset, data.byteLength))
  console.log(name, (data.length / channels / RATE).toFixed(2) + ' s')
}

// A loop without a seam: its end is blended into its beginning. PAD more of it stands on either side, as mp3 moves
// everything by a few hundredths of a second; the player loops a stretch of the full length anywhere in there.
const PAD = 0.2
function loop(data, from, seconds, blend = 3) {
  const [a, n, f, pad] = [from, seconds, blend, PAD].map((t) => Math.round(t * RATE))
  if (data.length < a + n + f) throw new Error(`too short: ${data.length / RATE}`)
  const at = (i) => {
    const k = ((i % n) + n) % n
    if (k >= f) return data[a + k]
    const t = (k / f) * (Math.PI / 2)
    return data[a + k] * Math.sin(t) + data[a + n + k] * Math.cos(t)
  }
  return Float32Array.from({ length: n + pad * 2 }, (_, i) => at(i - pad))
}

// --- Round about ---
const park = read(await original('birds.wav', `${OGA}park_ambience_birds.wav`, 11304590), 'highpass=f=1700:p=2,highpass=f=1500:p=2,afftdn=nr=24:nf=-58')
const singer = read(await original('singer.ogg', `${COMMONS}Bird_sings_in_the_morning_with_cars_in_the_background.ogg`), 'highpass=f=2200:p=2,highpass=f=2000,afftdn=nr=20:nf=-60')
// One bird sings in front, far more quietly than recorded, so that nobody hears it come round again.
const [parkGain, singerGain] = [-26, -33].map((level, i) => 10 ** ((level - loudness([park, singer][i])) / 20))
write('birds', loop(park.map((v, i) => v * parkGain + (singer[i] ?? 0) * singerGain), 1, 48))
write('crickets', loop(read(await original('crickets.mp3', `${OGA}crickets_1.mp3`), 'highpass=f=1500,lowpass=f=7000'), 0.1, 9.9, 1.2))
write('water', loop(read(await original('fountain.ogg', `${COMMONS}Fountain_in_toulouse.ogg`), 'highpass=f=160,lowpass=f=9000'), 6, 26))
write('traffic', loop(read(await original('traffic.ogg', `${OGA}gatve%20Varniu_2.ogg`), 'highpass=f=70,lowpass=f=1300,acompressor=threshold=-30dB:ratio=4:attack=200:release=1200'), 1, 50))
write('voices', loop(read(await original('restaurant.ogg', `${COMMONS}Restaurant_ambience.ogg`), 'highpass=f=180,lowpass=f=3200,acompressor=threshold=-28dB:ratio=3:attack=5:release=300'), 2, 34))

// Wind: noise through a filter that opens and closes with the gusts. Every movement in it fits the loop a whole number of times.
{
  const seconds = 24
  const noise = Float32Array.from({ length: (seconds + 4) * RATE }, () => Math.random() * 2 - 1)
  let [low, band] = [0, 0]
  const wind = noise.map((v, i) => {
    const turn = (i / RATE / seconds) * Math.PI * 2
    const gust = 0.5 + 0.24 * Math.sin(turn * 2 + 1) + 0.16 * Math.sin(turn * 5 + 4) + 0.1 * Math.sin(turn * 9)
    const f = 2 * Math.sin((Math.PI * (170 + 420 * gust)) / RATE)
    low += f * band
    band += f * (v - low - 1.1 * band)
    return (low * 0.7 + band * 0.3) * (0.3 + gust)
  })
  write('wind', loop(wind, 0, seconds))
}

// --- Steps: all in one file, each at its own half second ---
{
  const packed = await original('steps.7z', `${OGA}Fantozzi-footsteps.7z`)
  const tar = process.platform === 'win32' ? 'C:/Windows/System32/tar.exe' : 'tar'
  execFileSync(tar, ['-xf', packed, '-C', cache])
  const all = new Float32Array(12 * RATE * 0.5)
  const names = ['Stone', 'Sand'].flatMap((ground) => [1, 2, 3].flatMap((n) => ['L', 'R'].map((side) => `Fantozzi-${ground}${side}${n}`)))
  names.forEach((name, i) => {
    const step = read(path.join(cache, 'Fantozzi-footsteps', 'flac', `${name}.flac`), 'highpass=f=80')
    const peak = step.reduce((most, v) => Math.max(most, Math.abs(v)), 0)
    const start = Math.max(0, step.findIndex((v) => Math.abs(v) > peak * 0.06) - 90)
    const length = Math.min(step.length - start, 0.42 * RATE)
    for (let k = 0; k < length; k++) {
      const edge = Math.min(1, k / 60, (length - k) / (0.08 * RATE))
      all[Math.round(i * 0.5 * RATE) + k] = (step[start + k] / peak) * 0.8 * edge
    }
  })
  write('steps', all, { level: null, rate: '96k' })
}

// --- The piano ---
for (const [name, file, url] of [
  ['piano-1', 'morning.flac', `${OGA}morning_2d.1_piano.flac`],
  ['piano-2', 'forget.ogg', `${OGA}forget_me_not_in_f_major_looped.ogg`],
]) {
  const data = read(await original(file, url), 'highpass=f=35', 2)
  const [fadeIn, fadeOut, n] = [1.5 * RATE, 5 * RATE, data.length / 2]
  write(name, data.map((v, i) => v * Math.min(1, (i >> 1) / fadeIn, (n - (i >> 1)) / fadeOut)), { channels: 2, rate: '96k' })
}
