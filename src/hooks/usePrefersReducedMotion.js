import { useSyncExternalStore } from 'react'

const query = import.meta.env.SSR ? null : window.matchMedia('(prefers-reduced-motion: reduce)')

const subscribe = (onChange) => {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export const usePrefersReducedMotion = () => useSyncExternalStore(subscribe, () => query.matches, () => false)
