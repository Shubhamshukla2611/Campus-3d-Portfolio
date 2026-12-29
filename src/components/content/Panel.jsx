import { useEffect, useRef, useState } from 'react'
import { profile } from '../../data/profile'
import { where } from '../../data/route'
import { closePanel, openPanel, usePanel } from '../../store/usePanel'
import { useWalk } from '../../store/useWalk'
import { Details } from './Details'

// The details of one part of the portfolio, in a sheet beside the campus. The browser's own dialog keeps the keyboard
// inside, closes on Escape and gives the focus back.
export function Panel({ onGo }) {
  const sheet = useRef(null)
  const body = useRef(null)
  const { open, item } = usePanel()
  // What was open stays written on the sheet while it slides away.
  const [shown, setShown] = useState(open)
  if (open && open !== shown) setShown(open)

  // Closes the sheet and walks on to another stop. Without the campus there is no way to walk, so its text opens instead.
  const walkTo = (id) => {
    if (!useWalk.getState().canvasReady) return openPanel(id)
    closePanel()
    onGo(where(id), { duration: 4 })
  }

  useEffect(() => {
    const dialog = sheet.current
    const root = document.documentElement
    if (!open) {
      if (dialog.open) dialog.close()
      return
    }
    if (!dialog.open) dialog.showModal()
    root.classList.add('has-panel')
    body.current.scrollTop = 0
    if (item) body.current.querySelectorAll('[data-entry]')[item]?.scrollIntoView({ block: 'start' })
    return () => root.classList.remove('has-panel')
  }, [open, item])

  return (
    <dialog
      ref={sheet}
      className="panel"
      aria-labelledby="panel-title"
      data-lenis-prevent
      onClose={closePanel}
      onClick={(event) => event.target === sheet.current && closePanel()}
    >
      <div className="panel-sheet">
        <header>
          <h2 id="panel-title">{shown && profile[shown].title}</h2>
          <button type="button" className="panel-close" aria-label="Close" onClick={closePanel}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        </header>
        {/* Can take the focus, so that the arrow keys scroll it */}
        <div ref={body} className="panel-body" tabIndex={0} role="region" aria-labelledby="panel-title">
          {shown && <Details of={shown} onWalk={walkTo} />}
        </div>
      </div>
    </dialog>
  )
}
