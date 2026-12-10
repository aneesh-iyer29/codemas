/**
 * Skyview's one frame hook (FEATURES.md §1: one `useFrame` per feature). `SkyviewWorld` runs `runTicks` through the
 * framework's `useFeatureFrame`, so a throw still reaches the feature's error boundary. The parts that need a frame (the
 * spyglass, the blankets, the long beam and its gate, the night sky) register a tick with `useTick` while they're mounted,
 * and the ticks run in mount order with the frame's state and dt. Nothing allocates per frame.
 */
import { useLayoutEffect, useRef } from 'react'
import type { RootState } from '@react-three/fiber'

export type Tick = (state: RootState, dt: number) => void

const ticks: Tick[] = []

/** Runs every mounted part's tick: SkyviewWorld's frame hook, once a frame. */
export function runTicks(state: RootState, dt: number) {
  for (let i = 0; i < ticks.length; i++) ticks[i](state, dt)
}

/** A component's per-frame work, run by skyview's one frame hook while the component is mounted. */
export function useTick(cb: Tick) {
  const ref = useRef(cb)
  useLayoutEffect(() => {
    ref.current = cb
  })
  useLayoutEffect(() => {
    const t: Tick = (state, dt) => ref.current(state, dt)
    ticks.push(t)
    return () => {
      const i = ticks.indexOf(t)
      if (i >= 0) ticks.splice(i, 1)
    }
  }, [])
}

/** How many parts have a tick now (the dev check). */
export const tickCount = () => ticks.length
