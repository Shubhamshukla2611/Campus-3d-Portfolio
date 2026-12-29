import { setSound, useSound } from '../../store/useSound'
import { Icon } from './icons'

// Turns the sounds of the campus on and off. It is no sign that the visitor wants to end the tour, hence data-tour, see
// useScrollWalk.
export function SoundButton({ className, children }) {
  const on = useSound((s) => s.on)
  const label = on ? 'Turn sound off' : 'Turn sound on'
  return (
    <button type="button" className={className} aria-label={label} title={label} data-sound data-tour onClick={() => setSound(!on)}>
      <Icon name={on ? 'sound' : 'silent'} />
      {children?.[on ? 1 : 0]}
    </button>
  )
}
