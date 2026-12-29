import { Canvas } from '@react-three/fiber'
import { useState } from 'react'
import { CustomToneMapping } from 'three'
import { useWalk } from '../store/useWalk'
import { Campus } from './Campus'
import { Effects } from './Effects'

const light = window.matchMedia('(pointer: coarse)').matches

export default function WalkCanvas({ reducedMotion }) {
  const [losses, setLosses] = useState(0)
  const ready = useWalk((s) => s.canvasReady)
  const compiled = useWalk((s) => s.compiled)
  const savings = useWalk((s) => (light ? s.savings : 0))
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
      useWalk.setState({ compiled: false, canvasReady: false, savings: 2 })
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
        dpr={!light ? [1, 1.25] : savings > 2 ? 0.85 : savings ? 1 : [1, 1.5]} // on phones only; elsewhere see Effects.jsx
        camera={{ fov: 50, near: 0.1, far: 900 }}
        gl={{ antialias: light, powerPreference: 'high-performance', toneMapping: CustomToneMapping }}
      >
        <Campus reducedMotion={reducedMotion} />
        {!light && <Effects reducedMotion={reducedMotion} />}
      </Canvas>
    </div>
  )
}
