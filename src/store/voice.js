// Between the campus, in which the guide moves his lips, and the page, which writes down what he says.
export const voice = {
  hit: null, // (x, y, signs) => the sign at this point of the screen
  talk: null, // what he is saying: { from, words, ends }, from in the time of performance.now(), the rest in seconds
  wake: null, // asks for pictures, now that there is something to see
}

// The words of a line with the time each begins and takes, at an easy pace, with a breath at commas and full stops
export function spoken(line) {
  let at = 0.25
  const words = line.split(' ').map((text) => {
    const word = { text, at, takes: 0.13 + 0.045 * text.length }
    at += word.takes + (/[.?!]$/.test(text) ? 0.42 : /[,:]$/.test(text) ? 0.22 : 0.04)
    return word
  })
  return { words, ends: at }
}

export function say(line) {
  const { words, ends } = spoken(line)
  voice.talk = { from: performance.now(), words, ends }
  voice.wake?.()
}
export function hush() {
  voice.talk = null
}
