/**
 * The tesseract feature's World (FEATURES.md §2.14): a host that stays empty until the pocket is shown, then mounts
 * the pocket scene (the lazy chunk) under `<group name="activity-float">`, so the census reports it.
 *
 * The pocket hangs here rather than on the activity module's World because the driver unmounts a module's World the
 * moment an exit begins, and the × can't be vetoed: the pocket would vanish before the exit's veil covered it. Shown
 * from here, it mounts behind the entry's opaque veil (where `warmPrograms()` compiles it) and stays drawn until the
 * exit's veil is opaque.
 */
import { lazy, Suspense, useSyncExternalStore } from 'react'
import { activeId, endActivity } from '../../activity'
import { Safe } from '../../world/Safe'
import { onPocket, pocket } from './state'

const PocketScene = lazy(() => import('./Pocket').then((m) => ({ default: m.PocketScene })))

const shownNow = () => pocket.shown

export default function TesseractWorld() {
  const shown = useSyncExternalStore(onPocket, shownNow)
  if (!shown) return null
  return (
    <group name="activity-float">
      <Safe
        name="tesseract pocket"
        onError={() => {
          if (activeId() === 'float') endActivity('error')
        }}
      >
        <Suspense fallback={null}>
          <PocketScene />
        </Suspense>
      </Safe>
    </group>
  )
}
