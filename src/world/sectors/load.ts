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

/** A sector's chunk once it has loaded: its component, or why it failed. */
export type Loaded = { C: ComponentType } | { error: unknown }

type Loading = { loaded: Map<number, Loaded>; all: Promise<void>; done: boolean }
let loading: Loading | undefined

/**
 * Asks for every shown sector's chunk at once (the first call; later calls return the same requests), each its own
 * chunk that loads (and, if broken, fails) on its own. World calls it before the scene first renders. React.lazy would
 * ask for a chunk only when render reached its sector, and render stops at the first sector still loading: the chunks
 * came one after another, and the loading Suspense rendered the world again from scratch for each of them.
 */
export function loadSectors(): Loading {
  if (!loading) {
    const loaded = new Map<number, Loaded>()
    const l: Loading = { loaded, all: Promise.resolve(), done: false }
    l.all = Promise.all(
      SHOWN.map(({ hour, name, load }) =>
        load().then(
          (m) => void loaded.set(hour, { C: m[name] as ComponentType }),
          (error: unknown) => void loaded.set(hour, { error }),
        ),
      ),
    ).then(() => {
      l.done = true
    })
    loading = l
  }
  return loading
}
