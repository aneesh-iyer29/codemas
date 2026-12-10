/**
 * The train feature's World (entry.ts; FEATURES.md §2.14): the boarding prompt on every platform. Mounted near any
 * platform, so with the chunk missing (a failed load) no prompt appears and the halts still stand (train.md §3.9).
 * With the rail switched off there are no trains, so no prompts are registered at all (build-central.md change 4).
 */
import { useEffect } from 'react'
import { featureOn } from '../../activity'
import { registerPlatformPrompts } from './platforms'

export default function TrainFeatureWorld() {
  useEffect(() => (featureOn('rail') ? registerPlatformPrompts() : undefined), [])
  return null
}
