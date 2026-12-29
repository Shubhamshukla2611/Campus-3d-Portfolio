import { useEffect, useRef } from 'react'
import { profile } from '../../data/profile'
import { stops } from '../../data/route'
import { useWalk } from '../../store/useWalk'
import { Icon } from './icons'
import { SoundButton } from './SoundButton'
import { TourButton } from './TourButton'

const STROLL = { duration: 9, easing: (t) => t * t * (3 - 2 * t) }
const first = stops.find(({ at }) => at > 0)

export function Hero({ onGo, onTour, reducedMotion }) {
  const parts = useRef(null)
  const shade = useRef(null)

  useEffect(() => {
    const apply = ({ opened: t }) => {
      const { style } = parts.current
      style.visibility = t < 1 ? 'visible' : 'hidden'
      style.opacity = (1 - t) ** 2
      // Steps aside to the left, away from the guide, who sets off to the right of it
      style.setProperty('--gone', reducedMotion ? 0 : t)
      shade.current.style.opacity = 1 - t * t * (3 - 2 * t)
    }
    apply(useWalk.getState())
    return useWalk.subscribe(apply)
  }, [reducedMotion])

  const names = profile.name.split(' ')
  return (
    <div className="opening">
      <div ref={shade} className="opening-shade" />
      <div ref={parts} className="opening-parts">
        <header className="hero">
          <p className="eyebrow">Welcome to my portfolio</p>
          <h1>
            {names.slice(0, -1).join(' ')} <span className="accent">{names.at(-1)}.</span>
          </h1>
          <p className="pitch">I&apos;m an {profile.role}. I build LLM, RAG, agentic AI and computer vision systems.</p>
          <div className="hero-start">
            <button type="button" className="button" onClick={() => onGo(first.at, STROLL)}>
              Explore campus
              <Icon name="arrow" />
            </button>
            {!reducedMotion && (
              <TourButton className="tour" onTour={onTour}>
                Watch tour
              </TourButton>
            )}
          </div>
          <SoundButton className="hero-sound">{['Turn on campus sounds', 'Campus sounds are on']}</SoundButton>
        </header>
        <p className="scroll-hint" aria-hidden="true">
          Scroll
        </p>
      </div>
    </div>
  )
}
