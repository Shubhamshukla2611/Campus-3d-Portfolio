import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { useCallback, useEffect, useRef } from 'react'
import { pageLength, scrollOf, stops, totalLength, walkOf } from '../data/route'
import { useWalk } from '../store/useWalk'

gsap.registerPlugin(ScrollTrigger)

const KEY = 'walk-progress'

// The tour: a calm walk from stop to stop, with time to read at each.
const PACE = 0.42 // screens a second
const PAUSE = 5.5 // seconds
const LONGEST = 130 // ms from one picture to the next that the walk makes up for
const GLIDE = 110 // ms in which a touch screen's walk makes up for most of the way to where the page is
const OPENING = 0.4 // screens of scrolling in which the name leaves the picture
const SIGNS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] // the visitor wants to walk alone again
// Sets off and arrives gently, with an even pace in between
const gently = (t) => {
  const e = 0.18
  const whole = 1 - e
  return t < e ? (t * t) / (2 * e * whole) : t > 1 - e ? 1 - (1 - t) ** 2 / (2 * e * whole) : (t - e / 2) / whole
}

function savedProgress() {
  try {
    return performance.getEntriesByType('navigation')[0]?.type === 'navigate' ? 0 : Number(sessionStorage.getItem(KEY)) || 0
  } catch {
    return 0
  }
}

export function useScrollWalk(trackRef, reducedMotion) {
  const lenisRef = useRef(null)
  // Touch screens scroll by themselves, and tell about it in uneven steps, all the more when they are busy. So there the
  // walk glides after the scrolling. at: how far it is, to: how far the page is
  const glide = useRef({ on: false, at: 0, to: 0 })

  useEffect(() => {
    const own = glide.current
    own.on = !reducedMotion && window.matchMedia('(pointer: coarse)').matches
    const show = (scroll) => {
      useWalk.setState({ progress: walkOf(scroll), opened: Math.min(1, (scroll * pageLength) / OPENING) })
      const { classList } = document.documentElement
      if (scroll && classList.contains('is-back')) classList.remove('is-back') // see first.jsx
    }

    let first = true
    const setProgress = (scroll) => {
      own.to = scroll
      if (own.on && !first) return
      first = false
      own.at = scroll
      show(scroll)
    }
    const follow = (time, delta) => {
      if (own.at === own.to) return
      const left = own.to - own.at
      own.at = Math.abs(left) * pageLength < 0.0008 ? own.to : own.at + left * (1 - Math.exp(-Math.min(delta, LONGEST) / GLIDE))
      show(own.at)
    }

    // A reload or the back button returns to the same spot. The browser's own attempt can come before the page has its full height.
    history.scrollRestoration = 'manual'
    const track = trackRef.current
    const saved = savedProgress()
    if (saved && !window.scrollY) window.scrollTo(0, track.offsetTop + scrollOf(saved) * (track.offsetHeight - window.innerHeight))
    const save = () => {
      try {
        sessionStorage.setItem(KEY, useWalk.getState().progress)
      } catch {
        // Storage can be switched off; the walk then starts at the gate.
      }
    }
    window.addEventListener('pagehide', save)

    // The page itself only stops at whole pixels of the screen, and at a slow pace those make steps of uneven size. While
    // Lenis moves it, the walk goes by where Lenis really is.
    let lenis = null
    const shareOf = ({ start, end, progress }) => (lenis?.isScrolling === 'smooth' && end > start ? gsap.utils.clamp(0, 1, (lenis.animatedScroll - start) / (end - start)) : progress)
    const trigger = ScrollTrigger.create({
      trigger: track,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => setProgress(shareOf(self)),
      onRefresh: (self) => setProgress(shareOf(self)),
    })

    if (reducedMotion) {
      return () => {
        window.removeEventListener('pagehide', save)
        trigger.kill()
      }
    }

    // A turn of the wheel is a few steps at an easy pace.
    lenis = new Lenis({ lerp: 0.07, wheelMultiplier: 0.75 })
    lenisRef.current = lenis
    lenis.on('scroll', () => {
      ScrollTrigger.update()
      const share = shareOf(trigger)
      if (share !== own.to) setProgress(share)
    })
    // The walk has a clock of its own. Pictures come at slightly uneven times, and steps as uneven as those look like
    // stumbling; so the clock takes even steps that follow the real ones. After a long gap it goes on where it was
    // instead of leaping ahead.
    let clock = 0
    let step = 1000 / 60
    const tick = (time, delta) => {
      step += (Math.min(delta, LONGEST) - step) * 0.2
      clock += step
      lenis.raf(clock)
    }
    gsap.ticker.add(tick)
    if (own.on) gsap.ticker.add(follow)
    gsap.ticker.lagSmoothing(0)

    return () => {
      window.removeEventListener('pagehide', save)
      gsap.ticker.remove(tick)
      gsap.ticker.remove(follow)
      lenis.destroy()
      lenisRef.current = null
      trigger.kill()
    }
  }, [trackRef, reducedMotion])

  const goTo = useCallback(
    (progress, { atOnce = false, ...how } = {}) => {
      const track = trackRef.current
      const top = track.offsetTop + scrollOf(progress) * (track.offsetHeight - window.innerHeight)
      if (atOnce) glide.current.at = glide.current.to = scrollOf(progress)
      if (lenisRef.current) lenisRef.current.scrollTo(top, atOnce ? { immediate: true, force: true } : { duration: 2.2, ...how })
      else window.scrollTo(0, top)
    },
    [trackRef],
  )

  const halt = useRef(null)
  const tour = useCallback(
    (on) => {
      halt.current?.()
      if (!on || !lenisRef.current) return
      let timer
      const end = (e) => {
        // Keys that only move the focus leave the tour running, its own button pauses it by itself, and the one for the sound has nothing to do with it.
        if (['Tab', 'Shift'].includes(e?.key) || (e && e.type !== 'wheel' && e.target.closest?.('[data-tour]'))) return
        clearTimeout(timer)
        reading.disconnect()
        for (const sign of SIGNS) window.removeEventListener(sign, end, true)
        halt.current = null
        // Stands still where it is; a turn of the wheel then carries on from there.
        lenisRef.current?.scrollTo(window.scrollY, { immediate: true, force: true })
        useWalk.setState({ touring: false })
      }
      const next = () => {
        const { progress } = useWalk.getState()
        const stop = stops.find(({ at }) => at > progress + 0.002)
        if (!stop) return end()
        goTo(stop.at, {
          duration: Math.max(3, ((stop.at - progress) * totalLength) / PACE),
          easing: gently,
          onComplete: () => (timer = setTimeout(next, PAUSE * 1000)),
        })
      }
      // Nor does it go on behind a panel that is open.
      const reading = new MutationObserver(() => document.documentElement.classList.contains('has-panel') && end())
      reading.observe(document.documentElement, { attributeFilter: ['class'] })
      halt.current = end
      for (const sign of SIGNS) window.addEventListener(sign, end, { capture: true, passive: true })
      useWalk.setState({ touring: true })
      next()
    },
    [goTo],
  )
  useEffect(() => () => halt.current?.(), [reducedMotion])

  return { goTo, tour }
}
