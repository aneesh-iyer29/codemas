import { Safe } from '../Safe'
import { loadSectors, SHOWN } from './load'

/** A sector whose chunk failed to load: its Safe drops it, and says a new version is ready if a deploy replaced it. */
function Failed({ error }: { error: unknown }): null {
  throw error
}

let rehearsed = false
/**
 * Throws away the first pass that renders the sectors, once a page. Some sector materials are made the first time their
 * sector renders and kept after (module caches such as mill/mats.ts's iceMaterial); when each chunk arrived on a pass
 * of its own, a sector first rendered in a pass that was then thrown away, so those materials came before the ground's
 * material in the pass that stays. This keeps it so, also when every chunk is in before the scene first renders.
 */
function Rehearsal(): null {
  if (!rehearsed) {
    rehearsed = true
    throw Promise.resolve()
  }
  return null
}

/**
 * Every themed sector's dressing, each in a group `sector-<hour>`, rendered once inside the physics world. `ready` is
 * whether every chunk had loaded when this render of the scene began (World reads it at the top of Scene): until then
 * the render is thrown away here and starts again from the top once they are all in, so the world's Suspense waits for
 * all of them before the loading screen lifts and every sector first renders in the same pass.
 *
 * Why the pass must begin with the chunks in: three.js draws opaque things in the order their materials were made, and
 * the ground's material (made in Ground's useMemo, earlier in the same pass) has to keep coming after the sectors' own
 * module materials. A chunk that ran partway through a pass, after Ground, would make its materials after the ground's.
 * That is also why this throws its promise instead of calling use(): a render that suspends in use() can wait for the
 * promise and carry on from here, keeping the ground material it made before the last chunks ran.
 */
export function Sectors({ ready }: { ready: boolean }) {
  const { loaded, all } = loadSectors()
  if (!ready) throw all
  return (
    <>
      {SHOWN.map(({ hour, name }) => {
        const s = loaded.get(hour)!
        return (
          <group key={hour} name={`sector-${hour}`}>
            <Safe name={name}>{'C' in s ? <s.C /> : <Failed error={s.error} />}</Safe>
          </group>
        )
      })}
      <Rehearsal />
    </>
  )
}
