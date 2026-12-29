import { useWalk } from '../../store/useWalk'

// Lies over the campus while something that belongs into the picture is not built yet: only after a jump right at the start.
export function Veil() {
  const settling = useWalk((s) => s.settling)
  const time = useWalk((s) => s.time)
  return <div className={settling ? `veil is-${time} is-on` : `veil is-${time}`} aria-hidden="true" />
}
