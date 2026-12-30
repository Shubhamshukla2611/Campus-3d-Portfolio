import { Canvas } from '@react-three/fiber'
import { useState } from 'react'
import { CustomToneMapping, WebGLRenderer } from 'three'
import { useWalk } from '../store/useWalk'
import { Campus } from './Campus'
import { Effects } from './Effects'
import { page, phone } from './shaders'

// Pixels of the page to one of the screen's own measure. The same on the way as at rest: another size makes the browser wait
// for the graphics card, and is seen. What is saved for speed is saved in Effects.jsx.
const FINE = phone ? [1, 1.5] : [1, 1.25]

function createRenderer(props) {
  const gl = new WebGLRenderer({ ...props, antialias: false, powerPreference: 'high-performance' })
  page.plain = phone && !gl.extensions.has('EXT_color_buffer_float') && !gl.extensions.has('EXT_color_buffer_half_float')
  gl.toneMapping = CustomToneMapping
  return gl
}

export default function WalkCanvas({ reducedMotion }) {
  const [losses, setLosses] = useState(0)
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
        dpr={losses && phone ? 1 : FINE}
        camera={{ fov: 50, near: 0.1, far: 900 }}
        gl={createRenderer}
      >
        <Campus reducedMotion={reducedMotion} />
        <Effects reducedMotion={reducedMotion} />
      </Canvas>
    </div>
  )
}
