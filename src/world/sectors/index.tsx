import { lazy, type ComponentType } from 'react'
import { Safe } from '../Safe'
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
    for (const { hour, name, load } of PARTS) {
      if (!shows(hour)) continue
      const chunk = load().then((m) => ({ default: m[name] as ComponentType }))
      // a chunk that fails is reported where its sector renders (Safe), not first as an unhandled rejection
      chunk.catch(() => {})
      chunks.set(hour, chunk)
    }
  }
  return chunks
}

/**
 * Each sector's dressing is its own chunk: it loads (and, if broken, fails) on its own. The world's Suspense waits for
 * all of them before the loading screen lifts.
 */
const SECTORS = PARTS.filter((s) => shows(s.hour)).map(({ hour, name }) => ({ hour, name, C: lazy(() => loadSectors().get(hour)!) }))

/** Every themed sector's dressing. Rendered once inside the physics world; each sits in a group `sector-<hour>`. */
export function Sectors() {
  return (
    <>
      {SECTORS.map(({ hour, name, C }) => (
        <group key={hour} name={`sector-${hour}`}>
          <Safe name={name}>
            <C />
          </Safe>
        </group>
      ))}
    </>
  )
}
