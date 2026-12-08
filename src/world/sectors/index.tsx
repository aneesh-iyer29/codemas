import { lazy, type ComponentType } from 'react'
import { Safe } from '../Safe'
import { shows } from '../../lib/devflags'

const load = (f: () => Promise<Record<string, unknown>>, name: string) => lazy(async () => ({ default: (await f())[name] as ComponentType }))

/**
 * Each sector's dressing is its own chunk: it loads (and, if broken, fails) on its own. The world's Suspense
 * waits for all of them before the loading screen lifts.
 */
const SECTORS: { hour: number; name: string; C: ComponentType }[] = [
  { hour: 1, name: 'LakeSector', C: load(() => import('./LakeSector'), 'LakeSector') },
  { hour: 2, name: 'MillSector', C: load(() => import('./MillSector'), 'MillSector') },
  { hour: 3, name: 'SkiSector', C: load(() => import('./SkiSector'), 'SkiSector') },
  { hour: 4, name: 'LibrarySector', C: load(() => import('./LibrarySector'), 'LibrarySector') },
  { hour: 5, name: 'StationSector', C: load(() => import('./StationSector'), 'StationSector') },
  { hour: 6, name: 'SpawnSector', C: load(() => import('./SpawnSector'), 'SpawnSector') },
  { hour: 7, name: 'SpringsSector', C: load(() => import('./SpringsSector'), 'SpringsSector') },
  { hour: 8, name: 'LighthouseSector', C: load(() => import('./LighthouseSector'), 'LighthouseSector') },
  { hour: 9, name: 'ObservatorySector', C: load(() => import('./ObservatorySector'), 'ObservatorySector') },
  { hour: 10, name: 'BakerySector', C: load(() => import('./BakerySector'), 'BakerySector') },
  { hour: 11, name: 'CastleSector', C: load(() => import('./CastleSector'), 'CastleSector') },
  { hour: 12, name: 'RushmoreSector', C: load(() => import('./RushmoreSector'), 'RushmoreSector') },
]

/** Every themed sector's dressing. Rendered once inside the physics world; each sits in a group `sector-<hour>`. */
export function Sectors() {
  return (
    <>
      {SECTORS.filter((s) => shows(s.hour)).map(({ hour, name, C }) => (
        <group key={hour} name={`sector-${hour}`}>
          <Safe name={name}>
            <C />
          </Safe>
        </group>
      ))}
    </>
  )
}
