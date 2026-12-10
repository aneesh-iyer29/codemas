/**
 * The feature's one frame loop (build-lake.md: one `useFrame` for the feature). The feature World runs it from its
 * single `useFeatureFrame`; the pile, the holes and the fishing rig add their steps here.
 */
export type Tick = (dt: number, t: number) => void

const ticks = new Set<Tick>()

export function addTick(f: Tick): () => void {
  ticks.add(f)
  return () => {
    ticks.delete(f)
  }
}

export function runTicks(dt: number, t: number): void {
  for (const f of ticks) f(dt, t)
}
