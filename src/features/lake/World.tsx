/**
 * The lake feature's World (build-lake.md change 7): the pile under the tree, mounted at boot (it shows from the
 * clearing and hides itself beyond 300 m), the holes' living parts behind a latch at the fishing corner, and the demo's
 * fisher at long-2 (frostbyte.ts). The feature's one frame loop runs here.
 */
import { useEffect } from 'react'
import { NearLatch, useFeatureFrame } from '../../activity'
import { GiftPile } from './GiftPile'
import { Holes } from './HoleParts'
import { clusters } from './holes'
import { startPile } from './pileStore'
import { startFrostbyte } from './frostbyte'
import { runTicks } from './ticks'
import { camPos } from './frame'
import { view } from './pileView'

const CLUSTERS = clusters()

export default function LakeWorld() {
  useEffect(() => startPile(), [])
  useEffect(() => startFrostbyte(), [])
  useFeatureFrame((state, dt) => {
    camPos.copy(state.camera.position)
    view.camera = state.camera
    view.w = state.size.width
    view.h = state.size.height
    runTicks(Math.min(dt, 1 / 15), state.clock.elapsedTime)
  })
  return (
    <>
      <GiftPile />
      <NearLatch name="lake-holes" anchors={CLUSTERS} r={150}>
        <Holes />
      </NearLatch>
    </>
  )
}
