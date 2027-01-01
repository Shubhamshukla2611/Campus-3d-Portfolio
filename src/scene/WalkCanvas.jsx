import { Canvas } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import { CustomToneMapping } from 'three'
import { useWalk } from '../store/useWalk'
import { Campus } from './Campus'
import { Effects } from './Effects'
import { phone } from './shaders'
import { Sharpness } from './Sharpness'

// Pixels of the page to one of the screen's own measure. The same on the way as at rest: another size makes the browser wait
// for the graphics card, and is seen.
// Phones draw every picture anew, straight to the page. The way slow computers save time (see Effects.jsx), with fewer
// pixels and the pictures before, is no quicker there, and grass and flowers get blurred on the way.
const FINE = phone ? [1.5, 2] : [1.25] // the second for quick phones, see Sharpness.jsx

// In a turn of its own: setting up the canvas, the campus and the effects all at once holds up the page.
function Next({ children }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setOn(true), 30)
    return () => clearTimeout(timer)
  }, [])
  return on && children
}

export default function WalkCanvas({ reducedMotion }) {
  const [losses, setLosses] = useState(0)
  const [level, setLevel] = useState(0)
  const ready = useWalk((s) => s.canvasReady)
  const compiled = useWalk((s) => s.compiled)
  // The graphics driver can take the canvas away, most often when memory runs out. Start again once,
  // and after that leave the opening picture up.
  const watch = ({ gl }) => {
    // Asking for a shader's messages makes the page wait for the graphics card.
    gl.debug.checkShaderErrors = import.meta.env.DEV
    // Whatever is asked of the graphics card makes the page wait until it is done with its work, so ask while it has little.
    gl.capabilities.getMaxAnisotropy()
    const canvas = gl.domElement
    canvas.addEventListener('webglcontextlost', () => {
      if (!canvas.isConnected) return
      useWalk.setState({ compiled: false, canvasReady: false })
      setLosses((n) => n + 1)
      if (losses) useWalk.setState({ broken: true })
    }, { once: true })
  }

  if (losses > 1) return <div className="walk-canvas" aria-hidden="true" />
  return (
    <div className={ready ? 'walk-canvas is-ready' : 'walk-canvas'} aria-hidden="true">
      <Canvas
        key={losses}
        onCreated={watch}
        frameloop={compiled ? 'demand' : 'never'}
        shadows="percentage"
        dpr={[1, losses && phone ? 1 : FINE[level]]}
        camera={{ fov: 50, near: 0.1, far: 900 }}
        gl={{ antialias: phone, powerPreference: 'high-performance', toneMapping: CustomToneMapping }}
      >
        <Campus reducedMotion={reducedMotion} />
        {phone ? <Sharpness onChange={setLevel} /> : <Next><Effects reducedMotion={reducedMotion} /></Next>}
      </Canvas>
    </div>
  )
}
