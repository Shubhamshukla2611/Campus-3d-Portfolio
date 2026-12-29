import { useWalk } from '../../store/useWalk'
import { Icon } from './icons'

// Starts the tour and pauses it. Any other sign of the visitor ends it too, see useScrollWalk (which knows this button
// by data-tour).
export function TourButton({ onTour, className, children }) {
  const touring = useWalk((s) => s.touring)
  const label = touring ? 'Pause tour' : children
  return (
    <button type="button" className={className} aria-label={label} title={label} data-tour onClick={() => onTour(!touring)}>
      <span className="round">
        <Icon name={touring ? 'pause' : 'play'} />
      </span>
      <span className="words">{label}</span>
    </button>
  )
}
