import { profile } from '../../data/profile'
import { ending, stopAt, stops, totalLength } from '../../data/route'
import { useWalk } from '../../store/useWalk'
import { Icon } from './icons'
import { Logo } from './Logo'
import { SoundButton } from './SoundButton'
import { TimeSwitch } from './TimeSwitch'
import { TourButton } from './TourButton'

// The mark leads back to the gate. Beside it the name.
export function TopBar({ onAgain, onTour, reducedMotion }) {
  const over = useWalk((s) => s.progress * totalLength > ending.from)
  const place = useWalk((s) => stops[stopAt(s.progress)].place)
  return (
    <div className="top-bar">
      <button type="button" className="brand" aria-label={`${profile.name}, back to the main gate`} onClick={onAgain}>
        <Logo />
        <span className="brand-name" aria-hidden="true">
          {profile.name}
        </span>
      </button>
      <p className="place" aria-live="polite">
        <Icon name="pin" />
        {place}
      </p>
      {!reducedMotion && !over && (
        <TourButton className="tour-small" onTour={onTour}>
          Watch the tour
        </TourButton>
      )}
      <SoundButton className="round" />
      <TimeSwitch reducedMotion={reducedMotion} />
    </div>
  )
}
