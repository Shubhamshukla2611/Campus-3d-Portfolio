import { useEffect, useState } from 'react'
import { profile } from '../../data/profile'
import { sectionAt, sections } from '../../data/route'
import { openPanel } from '../../store/usePanel'
import { useWalk } from '../../store/useWalk'
import { hush, say, spoken, voice } from '../../store/voice'
import { Mark } from './Mark'

const signsAt = (id) => sections.find((s) => s.id === id)?.signs

// What the guide says at the stops. A click on the thing he shows opens the details as well.
export function Guide() {
  const now = useWalk(({ progress, canvasReady }) => (canvasReady || progress > 0 ? sectionAt(progress) : null))
  // The last words stay written while they fade; turn makes him say them anew at every arrival.
  const [said, setSaid] = useState({ id: now ?? 'welcome', turn: 0 })
  const [here, setHere] = useState(now)
  if (now !== here) {
    setHere(now)
    if (now) setSaid({ id: now, turn: said.turn + 1 })
  }
  const { line, button, of = said.id, item = 0 } = profile.guide[said.id]
  // At a project, where it can be seen or read
  const links = (profile[of]?.entries?.[item]?.links ?? []).filter(({ href }) => href)

  useEffect(() => {
    if (now) say(line)
    else hush()
    return hush
  }, [now, said, line])

  useEffect(() => {
    const signs = signsAt(now)
    if (!signs) return
    const root = document.documentElement
    const under = ({ target, clientX, clientY }) => {
      const free = target.closest?.('.walk-canvas') || target === root || target === document.body || target.parentElement?.id === 'root'
      return free && useWalk.getState().canvasReady ? voice.hit?.(clientX, clientY, signs) : null
    }
    const point = (event) => root.classList.toggle('is-on-sign', !!under(event))
    const press = (event) => {
      const sign = under(event)
      if (sign) openPanel(profile.guide[now].of ?? now, sign.item)
    }
    window.addEventListener('pointermove', point)
    window.addEventListener('click', press)
    return () => {
      window.removeEventListener('pointermove', point)
      window.removeEventListener('click', press)
      root.classList.remove('is-on-sign')
    }
  }, [now])

  const { words, ends } = spoken(line)
  return (
    <main className="guide">
      <div className={now ? 'caption is-open' : 'caption'}>
        <p key={said.turn} className="spoken" aria-hidden="true">
          {words.map((word, i) => (
            <span key={i} style={{ '--at': `${word.at.toFixed(2)}s` }}>
              {word.text}{' '}
            </span>
          ))}
        </p>
        <p className="unseen" aria-live="polite">
          {line}
        </p>
        {(button || links.length > 0) && (
          <div key={said.id} className="replies" style={{ '--at': `${(ends * 0.6).toFixed(2)}s` }}>
            {links.map(({ label, href }) => (
              <a key={label} className="button" href={href} target="_blank" rel="noopener noreferrer">
                {label}
                <Mark name="arrow" />
              </a>
            ))}
            {button && (
              <button type="button" className={links.length ? 'button is-line' : 'button'} aria-haspopup="dialog" onClick={() => openPanel(of, item)}>
                {button}
              </button>
            )}
          </div>
        )}
      </div>
    </main>
  )
}

const parts = ['about', 'skills', 'projects', 'journey', 'learning', 'canteen', 'beyond', 'contact']

// For the keyboard and for screen readers: everything there is to read, without the walk. Shows when it has the focus.
export function QuickRead() {
  return (
    <nav className="quick-read" aria-label="Read without the walk">
      <ul>
        {parts.map((id) => (
          <li key={id}>
            <button type="button" aria-haspopup="dialog" onClick={() => openPanel(id)}>
              {profile[id].title}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
