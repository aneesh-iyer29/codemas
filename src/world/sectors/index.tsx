import { lazy } from 'react'
import { Safe } from '../Safe'
import { loadSectors, SHOWN } from './load'

/**
 * Each sector's dressing is its own chunk: it loads (and, if broken, fails) on its own. The world's Suspense waits for
 * all of them before the loading screen lifts.
 */
const SECTORS = SHOWN.map(({ hour, name }) => ({ hour, name, C: lazy(() => loadSectors().get(hour)!) }))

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
