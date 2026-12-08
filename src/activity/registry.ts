/** The activity registry: cheap defs registered at boot, lazy modules loaded on first use (FEATURES.md §2.2). */
import type { ActivityDef, ActivityId, ActivityModule } from './types'

/** Every activity id, so presence packets can be checked against it (the Record type keeps it complete). */
const KNOWN: Record<ActivityId, true> = {
  fish: true, sled: true, ski: true, lift: true, train: true, float: true, geyser: true, soak: true, lookout: true,
  telescope: true, build: true, gallery: true, test: true,
}
/** Whether `k` is an activity id this build knows (the dev-only 'test' only in dev builds). */
export function isActivityId(k: unknown): k is ActivityId {
  return typeof k === 'string' && Object.prototype.hasOwnProperty.call(KNOWN, k) && (k !== 'test' || !!import.meta.env?.DEV)
}

const defs = new Map<ActivityId, ActivityDef>()
const loaded = new Map<ActivityId, Promise<ActivityModule>>()

/** Registers an activity. Returns its unregister function (a newer def under the same id stays). */
export function registerActivity<P>(def: ActivityDef<P>): () => void {
  const d = def as unknown as ActivityDef
  defs.set(def.id, d)
  loaded.delete(def.id)
  return () => {
    if (defs.get(def.id) === d) {
      defs.delete(def.id)
      loaded.delete(def.id)
    }
  }
}

export function activityDef(id: ActivityId): ActivityDef | undefined {
  return defs.get(id)
}

/** Every registered def, for the dev console. */
export function activityDefs(): ActivityDef[] {
  return [...defs.values()]
}

/**
 * The module behind a def, loaded once. A failed load is forgotten, so the next try loads again.
 * @internal the driver's; features call prefetchActivity.
 */
export function loadActivity(id: ActivityId): Promise<ActivityModule> {
  const def = defs.get(id)
  if (!def) return Promise.reject(new Error(`unknown activity ${id}`))
  let p = loaded.get(id)
  if (!p) {
    p = def.load().then((m) => m.default)
    loaded.set(id, p)
    p.catch(() => {
      if (loaded.get(id) === p) loaded.delete(id)
    })
  }
  return p
}

/** Warms def.load(), e.g. as the player walks near. Never rejects. */
export function prefetchActivity(id: ActivityId): Promise<void> {
  return loadActivity(id).then(
    () => {},
    () => {},
  )
}
