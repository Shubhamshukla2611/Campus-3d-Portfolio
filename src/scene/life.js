// Seconds of the campus's own time. Everything that moves by itself follows it: water, leaves, cloth, clouds, traffic and
// birds. It stands still when nobody is there or when the visitor asks for less motion.
export const lifeTime = { value: 4 }

const LONGEST = 60000 // ms without a sign of the visitor before all of it comes to rest
const [FAST, SLOW] = [40, 90] // ms between two pictures while nobody scrolls

export function createLife() {
  let last = performance.now()
  let every = FAST
  const seen = () => (last = performance.now())
  return {
    seen,
    awake: () => performance.now() - last < LONGEST,
    // A computer that cannot keep up gets more time between pictures, and with it a cooler graphics card.
    pace(sinceLast) {
      const late = sinceLast * 1000 - every
      if (late > 25 && late < 400) every = Math.min(SLOW, every + 6)
      else if (late < 12) every = Math.max(FAST, every - 1)
      return every
    },
  }
}
