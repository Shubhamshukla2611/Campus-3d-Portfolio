import { useEffect, useRef } from 'react'
import { stopAt, stops } from '../../data/route'
import { useWalk } from '../../store/useWalk'
import { Icon } from './icons'

const named = stops.filter(({ label }) => label)
const last = named.length - 1

// The names stand at even distances, the stops along the walk do not. Between two stops the way is stretched to fit,
// so the line always ends under the name of the stop the visitor is at.
function along(progress) {
  const next = named.findIndex(({ at }) => at > progress)
  if (next < 0) return last
  const [a, b] = [named[next - 1].at, named[next].at]
  return next - 1 + (progress - a) / (b - a)
}

export function WalkNav({ onGo }) {
  const way = useRef(null)
  // Parts without a name belong to the last one that has one.
  const active = useWalk((s) => stops.slice(0, stopAt(s.progress) + 1).filter(({ label }) => label).length - 1)

  useEffect(() => {
    const apply = ({ progress }) => way.current.style.setProperty('--walked', along(progress) / last)
    apply(useWalk.getState())
    return useWalk.subscribe(apply)
  }, [])

  return (
    <nav className="walk-nav" aria-label="Campus stops" style={{ '--stops': named.length }}>
      <ol>
        {named.map((stop, i) => (
          <li key={stop.id}>
            <button type="button" aria-current={i === active ? 'step' : undefined} onClick={() => onGo(stop.at)}>
              <Icon name={stop.id} />
              <span data-short={stop.short}>{stop.label}</span>
            </button>
          </li>
        ))}
      </ol>
      <div ref={way} className="way" aria-hidden="true">
        <div className="way-walked" />
      </div>
    </nav>
  )
}
