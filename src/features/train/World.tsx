/**
 * The train feature's World (entry.ts; FEATURES.md §2.14): the boarding prompt on every platform, and Codemas Central's
 * departure board. Mounted near any platform, so with the chunk missing (a failed load) no prompt appears, the halts
 * still stand and Central's board panel stays blank (train.md §3.9). With the rail switched off there are no trains,
 * so no prompts are registered and no board is drawn (build-central.md change 4). The board hangs on Central's panel,
 * so it is drawn only while Central stands (central/standing.ts).
 */
import { useEffect } from 'react'
import { featureOn, NearLatch } from '../../activity'
import { DepartureBoard } from './DepartureBoard'
import { BOARD, station } from './central/frame'
import { useCentralStanding } from './central/standing'
import { registerPlatformPrompts } from './platforms'

/** The board mounts within 70 m of it (it redraws only within 60 m). */
const BOARD_NEAR = (() => {
  const p = station(BOARD.u, 0, BOARD.v, [0, 0, 0])
  return [{ x: p[0], z: p[2] }]
})()

export default function TrainFeatureWorld() {
  const rail = featureOn('rail')
  const central = useCentralStanding()
  useEffect(() => (rail ? registerPlatformPrompts() : undefined), [rail])
  if (!rail || !central) return null
  return (
    <NearLatch name="train-board" anchors={BOARD_NEAR} r={70}>
      <DepartureBoard />
    </NearLatch>
  )
}
