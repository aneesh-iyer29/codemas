/**
 * One animation loop per part: everything animated in the springs registers an updater here and the part's
 * single useFrame (SpringsSector / HotSprings) runs them. Updaters get the elapsed time, the frame delta and
 * the camera position, and should skip work when the camera is far away.
 */
import { useEffect } from 'react'
import type * as THREE from 'three'

export type Anim = (t: number, dt: number, cam: THREE.Vector3) => void

export type AnimSet = Set<Anim>

export const makeAnimSet = (): AnimSet => new Set<Anim>()

/** Register `fn` in `set` while the calling component is mounted. */
export function useAnim(set: AnimSet, fn: Anim) {
  useEffect(() => {
    set.add(fn)
    return () => {
      set.delete(fn)
    }
  }, [set, fn])
}

export function runAnims(set: AnimSet, t: number, dt: number, cam: THREE.Vector3) {
  for (const f of set) f(t, dt, cam)
}
