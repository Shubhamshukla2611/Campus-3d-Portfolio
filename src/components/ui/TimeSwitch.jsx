import { useWalk } from '../../store/useWalk'
import { Icon } from './icons'

// Dusk, daylight, night and round again. The button shows what comes next.
const NEXT = {
  dusk: { time: 'day', icon: 'sun', label: 'See it in daylight' },
  day: { time: 'evening', icon: 'moon', label: 'See it at night' },
  evening: { time: 'dusk', icon: 'sunset', label: 'Back to dusk' },
}

// Only shown once the campus itself is, as the opening picture is of dusk.
export function TimeSwitch({ reducedMotion }) {
  const now = useWalk((s) => s.time)
  const ready = useWalk((s) => s.canvasReady)
  const { time, icon, label } = NEXT[now]

  const change = () => {
    const set = () => useWalk.setState({ time })
    if (reducedMotion || !document.startViewTransition) set()
    else document.startViewTransition(set)
  }
  return (
    <button type="button" className="round time-switch" aria-label={label} title={label} disabled={!ready} onClick={change}>
      <Icon name={icon} />
    </button>
  )
}
