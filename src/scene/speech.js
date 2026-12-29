// How his mouth stands at a moment of what he says. The words and their times come from spoken() in store/voice.js.
const SHAPES = {
  a: ['open', 0.62], e: ['wide', 0.7], i: ['wide', 0.8], y: ['wide', 0.5], o: ['round', 0.85], u: ['round', 0.8], w: ['round', 0.7],
  m: null, b: null, p: null, // lips together
}
const REST = { talks: false, open: 0, wide: 0, round: 0, beat: 0 }

export function mouthAt(talk, now) {
  if (!talk) return REST
  const t = (now - talk.from) / 1000
  if (t < 0 || t > talk.ends) return REST
  const out = { ...REST, talks: true }
  const word = talk.words.find(({ at, takes }) => t >= at && t < at + takes)
  if (!word) return out
  const part = (t - word.at) / word.takes
  const letters = word.text.toLowerCase().replace(/[^a-z]/g, '') || 'a'
  const shape = SHAPES[letters[Math.min(Math.floor(part * letters.length), letters.length - 1)]]
  // Every other consonant leaves the lips a little apart.
  if (shape) out[shape[0]] = shape[1]
  else if (shape === undefined) out.wide = 0.22
  // Long words carry the stress.
  out.beat = Math.sin(Math.PI * part) * Math.min(letters.length / 7, 1)
  return out
}
