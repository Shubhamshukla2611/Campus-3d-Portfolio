import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Guide, QuickRead } from './components/content/Guide'
import { Panel } from './components/content/Panel'
import { Veil } from './components/content/Veil'
import { Ending } from './components/ui/Ending'
import { Hero } from './components/ui/Hero'
import { Opening } from './components/ui/Opening'
import { TopBar } from './components/ui/TopBar'
import { WalkNav } from './components/ui/WalkNav'
import { pageLength } from './data/route'
import { awaitSound } from './store/useSound'
import { useWalk } from './store/useWalk'
import { usePrefersReducedMotion } from './hooks/usePrefersReducedMotion'
import { useScrollWalk } from './hooks/useScrollWalk'
import './styles/content.css'

const WalkCanvas = lazy(() => import('./scene/WalkCanvas'))

// Without WebGL the opening picture stays up, and everything there is to read still opens.
class SceneBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    useWalk.setState({ broken: true })
  }

  render() {
    return this.state.failed ? <div className="walk-canvas" /> : this.props.children
  }
}

export default function App() {
  const track = useRef(null)
  // The page itself comes from index.html, see first.jsx. The campus is begun once that has come to life.
  const [alive, setAlive] = useState(false)
  useEffect(() => setAlive(true), [])
  useEffect(awaitSound, [])
  const reducedMotion = usePrefersReducedMotion()
  const { goTo, tour } = useScrollWalk(track, reducedMotion)
  // Back to the gate at once, with a fade from one picture to the other: the way back is too long to fly.
  const walkAgain = () => {
    const jump = () => {
      goTo(0, { atOnce: true })
      useWalk.setState((s) => ({ progress: 0, opened: 0, jumps: s.jumps + 1 }))
    }
    if (reducedMotion || !document.startViewTransition) jump()
    else document.startViewTransition(jump)
  }

  return (
    <>
      <QuickRead />
      <Opening />
      {alive && (
        <SceneBoundary>
          <Suspense fallback={<div className="walk-canvas" />}>
            <WalkCanvas reducedMotion={reducedMotion} />
          </Suspense>
        </SceneBoundary>
      )}
      <Veil />
      <TopBar onAgain={walkAgain} onTour={tour} reducedMotion={reducedMotion} />
      <Hero onGo={goTo} onTour={tour} reducedMotion={reducedMotion} />
      <Guide />
      <Panel onGo={goTo} />
      <Ending onAgain={walkAgain} reducedMotion={reducedMotion} />
      <WalkNav onGo={goTo} />
      <div ref={track} style={{ height: `${(pageLength + 1) * 100}vh` }} />
    </>
  )
}
