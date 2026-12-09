import type { ComponentType } from 'react'
import { shows } from '../../lib/devflags'

const PARTS: { hour: number; name: string; load: () => Promise<Record<string, unknown>> }[] = [
  { hour: 1, name: 'LakeSector', load: () => import('./LakeSector') },
  { hour: 2, name: 'MillSector', load: () => import('./MillSector') },
  { hour: 3, name: 'SkiSector', load: () => import('./SkiSector') },
  { hour: 4, name: 'LibrarySector', load: () => import('./LibrarySector') },
  { hour: 5, name: 'StationSector', load: () => import('./StationSector') },
  { hour: 6, name: 'SpawnSector', load: () => import('./SpawnSector') },
  { hour: 7, name: 'SpringsSector', load: () => import('./SpringsSector') },
  { hour: 8, name: 'LighthouseSector', load: () => import('./LighthouseSector') },
  { hour: 9, name: 'ObservatorySector', load: () => import('./ObservatorySector') },
  { hour: 10, name: 'BakerySector', load: () => import('./BakerySector') },
  { hour: 11, name: 'CastleSector', load: () => import('./CastleSector') },
  { hour: 12, name: 'RushmoreSector', load: () => import('./RushmoreSector') },
]

/** The sectors this page renders (a dev `?focus=` can leave some out), in hour order. */
export const SHOWN = PARTS.filter((s) => shows(s.hour))

let chunks: Map<number, Promise<{ default: ComponentType }>> | undefined
/**
 * Asks for every shown sector's chunk at once (the first call; later calls return the same requests). World calls it
 * before the scene first renders. React.lazy alone would ask for a chunk only when render reached its sector, and render
 * stops at the first sector still loading: the chunks came one after another, and the loading Suspense rendered the
 * world again from scratch for each of them.
 */
export function loadSectors() {
  if (!chunks) {
    chunks = new Map()
    for (const { hour, name, load } of SHOWN) {
      const chunk = load().then((m) => ({ default: m[name] as ComponentType }))
      // a chunk that fails is reported where its sector renders (Safe), not first as an unhandled rejection
      chunk.catch(() => {})
      chunks.set(hour, chunk)
    }
  }
  return chunks
}
