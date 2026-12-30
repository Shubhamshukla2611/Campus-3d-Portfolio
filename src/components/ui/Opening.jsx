import { useEffect, useRef, useState } from 'react'
import { FILM } from '../../data/film'
import { lensOf, totalLength } from '../../data/route'
import { useWalk } from '../../store/useWalk'

const base = import.meta.env.BASE_URL
const { until, rate, shapes } = FILM
const half = (fov) => Math.tan((fov * Math.PI) / 360)
const upright = '(max-aspect-ratio: 7499/10000)'
const nameNow = () => (window.matchMedia(upright).matches ? 'tall' : 'wide')
const BLANK = 0.02 // s, where the film is opened

// The gate and the first steps, drawn beforehand from the same campus. They are there at once and follow the scrolling,
// until the campus itself stands and takes their place. Without WebGL they stay.
export function Opening() {
  const ready = useWalk((s) => s.canvasReady)
  const [over, setOver] = useState(false)
  // Kept below the campus until that has faded in
  useEffect(() => {
    const timer = setTimeout(() => setOver(ready), ready ? 900 : 0)
    return () => clearTimeout(timer)
  }, [ready])
  return over && ready ? null : <Film />
}

function Film() {
  const still = useRef(null)
  const film = useRef(null)
  // Whoever has walked past its end, or comes back to a place further on, is told that the campus is still on its way.
  const over = useWalk((s) => !s.canvasReady && !s.broken && s.progress * totalLength > until + 0.15)

  useEffect(() => {
    const video = film.current
    const name = nameNow()
    const { width, height, kept } = shapes[name]
    video.src = `${base}opening-${name}.mp4`
    let shown = 0 // the picture that is up, or on its way
    let wanted = 0
    const turn = () => {
      if (wanted === shown || video.seeking || video.readyState < 1) return
      shown = wanted
      video.currentTime = (shown + 0.5) / rate
    }
    // The first turn takes the browser longest, so it is made before anyone scrolls.
    const opened = () => {
      video.currentTime = BLANK
      turn()
    }
    const seeked = () => {
      // The still at the gate is finer than the film. The film is there too, though nobody can see it: showing it for the
      // first time takes the browser most of a second.
      video.style.opacity = shown ? 1 : 0.01
      turn()
    }
    const follow = ({ progress }) => {
      const s = Math.min(progress * totalLength, until)
      wanted = Math.round((s / until) * (kept - 1))
      turn()
      aim(video, s)
    }
    // The camera sees as much from top to bottom in every window, and more or less to the sides.
    const aim = ({ style }, s) => {
      const { clientWidth, clientHeight } = video.parentElement
      const aspect = clientWidth / clientHeight
      const { shift, fov } = lensOf(s, aspect)
      const { fov: own } = lensOf(s, width / height)
      style.setProperty('--middle', `${50 + shift * 100}%`)
      style.setProperty('--closer', Math.max(1, half(own) / half(fov)))
    }
    const again = () => {
      // The still is of the gate only. It lies behind the film from the first step on and does not move along: that would
      // have the browser paint it again each time.
      aim(still.current, 0)
      follow(useWalk.getState())
    }
    again()
    const stop = useWalk.subscribe(follow)
    window.addEventListener('resize', again)
    video.addEventListener('loadedmetadata', opened)
    video.addEventListener('seeked', seeked)
    return () => {
      stop()
      window.removeEventListener('resize', again)
      video.removeEventListener('loadedmetadata', opened)
      video.removeEventListener('seeked', seeked)
    }
  }, [])

  return (
    <>
      <div className={over ? 'film is-over' : 'film'} aria-hidden="true">
        <picture ref={still}>
          <source media={upright} srcSet={`${base}opening-tall.webp`} />
          <img src={`${base}opening-wide.webp`} alt="" fetchPriority="high" />
        </picture>
        <video ref={film} preload="auto" muted playsInline disablePictureInPicture tabIndex={-1} />
      </div>
      <p className={over ? 'coming is-on' : 'coming'} role="status">
        {over && 'The rest of the campus is almost ready…'}
      </p>
    </>
  )
}
