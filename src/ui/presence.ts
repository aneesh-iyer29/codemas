import { useEffect, useState } from 'react'

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Keeps a surface mounted while it animates out: true while `open`, and for `ms` more once it closes (no wait under
 * reduced motion). Render the surface while this is true, marked data-state="closed" once `open` is false.
 */
export function usePresence(open: boolean, ms: number) {
  const [rendered, setRendered] = useState(open)
  if (open && !rendered) setRendered(true)
  useEffect(() => {
    if (open) return
    const t = setTimeout(() => setRendered(false), reducedMotion() ? 0 : ms)
    return () => clearTimeout(t)
  }, [open, ms])
  return rendered
}
