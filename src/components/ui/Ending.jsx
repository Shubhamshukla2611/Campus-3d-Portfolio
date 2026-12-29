import { useEffect, useRef } from 'react'
import { profile } from '../../data/profile'
import { ending, totalLength } from '../../data/route'
import { useWalk } from '../../store/useWalk'
import { Reach } from '../content/Reach'

const smooth = (t) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

// The last picture of the walk: the campus from above goes out of focus, and how to get in touch stands in front of it.
export function Ending({ onAgain, reducedMotion }) {
  const ref = useRef(null)

  useEffect(() => {
    const root = document.documentElement
    const apply = ({ progress, time }) => {
      const s = progress * totalLength
      const [blur, text] = [smooth((s - ending.from) / 0.55), smooth((s - ending.from - 0.2) / 0.55)]
      root.style.setProperty('--ending', blur.toFixed(3))
      // The night is dark enough already for white letters.
      root.style.setProperty('--dim', { day: 0.42, dusk: 0.36 }[time] ?? 0.1)
      // The browser needs a moment to set up the blur, so it is there, still at nothing, before it starts to show.
      root.classList.toggle('is-ending', s > ending.from - 1)
      const { style } = ref.current
      style.visibility = text > 0 ? 'visible' : 'hidden'
      style.opacity = text
      style.transform = reducedMotion ? 'none' : `translate3d(0, ${(1 - text) * 40}px, 0)`
    }
    apply(useWalk.getState())
    const stop = useWalk.subscribe(apply)
    return () => {
      stop()
      root.classList.remove('is-ending')
    }
  }, [reducedMotion])

  const [plain, gold] = profile.contact.headline
  return (
    <section ref={ref} className="ending" aria-labelledby="contact-title">
      <p className="eyebrow">
        {profile.name}, {profile.role}
      </p>
      <h2 id="contact-title">
        {plain} <span className="accent">{gold}.</span>
      </h2>
      <Reach />
      <div className="ending-foot">
        <button type="button" onClick={onAgain}>
          Walk again
        </button>
        <a href={`${import.meta.env.BASE_URL}credits.txt`} target="_blank" rel="noopener noreferrer">
          Credits
        </a>
      </div>
    </section>
  )
}
