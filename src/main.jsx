import '@fontsource-variable/anek-latin/wdth.css'
import '@fontsource-variable/outfit'
import 'lenis/dist/lenis.css'
import { StrictMode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles/main.css'

// The page is there already, see first.jsx.
hydrateRoot(
  document.getElementById('root'),
  <StrictMode>
    <App />
  </StrictMode>,
)
