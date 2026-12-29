import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import App from './App'
import { FILM } from './data/film'
import { lensOf } from './data/route'

// Runs while the site is built, not in the browser: the page as it looks on arrival, written into index.html by
// vite.config.js. So the gate and the name are there before the first script is.
const half = (fov) => Math.tan((fov * Math.PI) / 360)

// Which part of the picture shows, for windows from FROM to TO (width by height) in steps, as in Opening.jsx
const [FROM, TO, STEPS] = [0.4, 2.4, 80]
const lenses = Array.from({ length: STEPS + 1 }, (_, i) => {
  const aspect = FROM + (i * (TO - FROM)) / STEPS
  const { width, height } = FILM.shapes[aspect < 0.75 ? 'tall' : 'wide']
  const { shift, fov } = lensOf(0, aspect)
  return [50 + shift * 100, Math.max(1, half(lensOf(0, width / height).fov) / half(fov))].map((v) => +v.toFixed(3))
})

// Someone who comes back to a place further on does not see the name at the gate first; see also useScrollWalk.js.
const script = `(()=>{const r=document.documentElement,i=Math.round((innerWidth/innerHeight-${FROM})*${STEPS / (TO - FROM)}),l=${JSON.stringify(lenses)}[Math.min(${STEPS},Math.max(0,i))];
r.style.setProperty('--middle',l[0]+'%');r.style.setProperty('--closer',l[1]);
try{if(performance.getEntriesByType('navigation')[0].type!=='navigate'&&+sessionStorage.getItem('walk-progress'))r.classList.add('is-back')}catch{}})()`

export const first = () => ({
  script,
  html: renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
})
