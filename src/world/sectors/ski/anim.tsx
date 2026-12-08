/**
 * One useFrame for the whole sector: animated pieces register a tick with useTick() and the sector's single
 * frame loop calls them. Each tick gets the time, the frame delta and the camera position, and should
 * return early when the camera is far away (no allocations per frame).
 */
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'

export type Tick = (t: number, dt: number, cam: THREE.Vector3) => void
const Ctx = createContext<Tick[] | null>(null)

export function Animator({ children }: { children: ReactNode }) {
  const ticks = useMemo<Tick[]>(() => [], [])
  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime
    for (let i = 0; i < ticks.length; i++) ticks[i](t, Math.min(dt, 0.1), camera.position)
  })
  return <Ctx.Provider value={ticks}>{children}</Ctx.Provider>
}

/** Register a per-frame callback with the sector's animator (stable for the component's life). */
export function useTick(fn: Tick) {
  const ticks = useContext(Ctx)
  useEffect(() => {
    if (!ticks) return
    ticks.push(fn)
    return () => {
      const i = ticks.indexOf(fn)
      if (i >= 0) ticks.splice(i, 1)
    }
  }, [ticks, fn])
}
