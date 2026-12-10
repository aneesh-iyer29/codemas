/**
 * The feature's one frame loop (build-lake.md: one `useFrame` for the feature). The feature World runs it from its
 * single `useFeatureFrame`; the pile, the holes and the fishing rig add their steps here.
 */
export type Tick = (dt: number, t: number) => void

/** Replaced, never changed in place, when a step comes or goes: a frame walks it with no iterator, and a step that
 *  removes itself (or adds one) mid-frame doesn't disturb the walk. */
let ticks: readonly Tick[] = []

export function addTick(f: Tick): () => void {
  ticks = [...ticks, f]
  return () => {
    ticks = ticks.filter((g) => g !== f)
  }
}

export function runTicks(dt: number, t: number): void {
  const list = ticks
  for (let i = 0; i < list.length; i++) list[i](dt, t)
}
