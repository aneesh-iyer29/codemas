/**
 * The feature registry (FEATURES.md §2.14). Every feature's `entry.ts` is imported here, into the main bundle. At boot,
 * for each feature that is switched on: its activities are registered and its `boot()` runs. Its World and Hud mount
 * at boot, or once the player comes near one of its `near` anchors (their chunks prefetch from 150 m further out). An
 * entry marked `always` mounts its World and Hud even while it is switched off (rail's static track).
 *
 * `<FeatureWorlds/>` (World.tsx, inside Physics, after the overworld group) and `<FeatureHuds/>` (Hud.tsx, outside the
 * activity shell) wrap each feature in `Safe` and its own `Suspense`, so a loading feature never holds up the loader and
 * a broken one never takes the game down: it ends the feature's activity (or drops a start still loading), switches the
 * feature off for the rest of the page, unmounts it and says so once ("{Title} needs a moment"), or "A new version is
 * ready" when a deploy replaced its chunk.
 *
 * Dev: `?feat=-key` switches one off; `?focus=` mounts only features with an anchor in a focused part (plus
 * `?feat=+key` and the features without anchors); `?featfail=key` (or `key:chunk`) makes its chunks fail.
 * `__codemas.featuresReady()` waits for every mounted World's shader warm-up.
 */
import { createElement, Fragment, lazy, Suspense, useEffect, useRef, useSyncExternalStore, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react'
import { useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import type { FeatureEntry, FeatureKey } from './types'
import { featureOn, featureRequested, switchOff } from './flags'
import { FEATFAIL, FOCUS } from '../lib/devflags'
import { isChunkError, useGame } from '../lib/store'
import { registerActivity } from '../activity/registry'
import { abandonFeature } from '../activity/store'
import { beginWarm, endWarm, markWarmFailed, warmAndReveal, watchNear } from '../activity/hooks'
import { Safe } from '../world/Safe'
import { SECTOR_INNER, SECTOR_OUTER, sectorOf } from '../world/sectors/frame'
import { entry as lake } from './lake/entry'
import { entry as sled } from './sled/entry'
import { entry as ski } from './ski/entry'
import { entry as springs } from './springs/entry'
import { entry as gingerbread } from './gingerbread/entry'
import { entry as rail } from './rail/entry'
import { entry as train } from './train/entry'
import { entry as skyview } from './skyview/entry'
import { entry as tesseract } from './tesseract/entry'
import { entry as castle } from './castle/entry'

/** Every feature, in mount order. */
const ENTRIES: readonly FeatureEntry[] = [lake, sled, ski, springs, gingerbread, rail, train, skyview, tesseract, castle]

/** Names for the error toast: "{Title} needs a moment". */
const TITLES: Record<FeatureKey, string> = {
  lake: 'Ice fishing',
  sled: 'The sled run',
  ski: 'The ski hill',
  springs: 'The hot springs',
  gingerbread: 'Gingerbread Lane',
  rail: 'The railway',
  train: 'The train',
  skyview: 'The lookout',
  tesseract: 'The library',
  castle: 'The ice castle',
}
/** Chunks prefetch this much further out than a `near` anchor's mount radius. */
const PREFETCH_MARGIN = 150

type Slot = {
  entry: FeatureEntry
  title: string
  /** Its World and Hud are mounted (or mounting). One way. */
  latched: boolean
  failed: boolean
  /** featuresReady's token from the latch until the World's warm-up takes over. */
  token: number | null
}
const slots = new Map<string, Slot>()
let version = 0
const listeners = new Set<() => void>()
function bump() {
  version++
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
const snapshot = () => version

/** The focus part a point belongs to (`?focus=`): `center`, `frontier` or the sector's hour as a string. */
function partOf(x: number, z: number): string {
  const r = Math.hypot(x, z)
  if (r < SECTOR_INNER) return 'center'
  if (r > SECTOR_OUTER) return 'frontier'
  return String(sectorOf(x, z))
}
/** `?focus=`: an entry with anchors mounts if one is in a focused part; one without anchors belongs to no part. */
function inFocus(e: FeatureEntry): boolean {
  if (!FOCUS || featureRequested(e.key) || !e.near?.length) return true
  return e.near.some((a) => FOCUS!.includes(partOf(a.x, a.z)))
}

/** `?featfail`: the same entry with every chunk failing, as a broken import (`error`) or a replaced deploy (`chunk`). */
function failing(e: FeatureEntry, how: 'error' | 'chunk'): FeatureEntry {
  const err = () =>
    how === 'chunk'
      ? new TypeError(`Failed to fetch dynamically imported module: /src/features/${e.key} (?featfail)`)
      : new Error(`${e.key} failed to load (?featfail)`)
  const broken = (): LazyExoticComponent<ComponentType> => lazy(() => Promise.reject(err()))
  return {
    ...e,
    World: e.World && broken(),
    Hud: e.Hud && broken(),
    activities: e.activities?.map((d) => ({ ...d, load: () => Promise.reject(err()) })),
  }
}

type LazyInternals = { _payload?: unknown; _init?: (payload: unknown) => unknown }
/** Starts a lazy component's import without rendering it (React keeps the result for the render). */
function touch(c: LazyExoticComponent<ComponentType> | undefined) {
  const l = c as unknown as LazyInternals | undefined
  if (!l || typeof l._init !== 'function') return
  try {
    l._init(l._payload)
  } catch {
    /* still loading (React threw its promise), or failed: the render reports it */
  }
}

function latch(slot: Slot) {
  if (slot.latched || slot.failed) return
  slot.latched = true
  if (slot.entry.World) slot.token = beginWarm(`feature-${slot.entry.key}`)
  bump()
}

function setup(e: FeatureEntry) {
  if (slots.has(e.key)) return
  const on = featureOn(e.key)
  if (!on && !e.always) return
  const how = FEATFAIL.get(e.key)
  const slot: Slot = { entry: how ? failing(e, how) : e, title: TITLES[e.key] ?? 'That', latched: false, failed: false, token: null }
  slots.set(e.key, slot)
  // switched off but `always`: the World and Hud mount, the activities and boot() don't
  if (on) {
    for (const def of slot.entry.activities ?? []) registerActivity(def)
    try {
      slot.entry.boot?.()
    } catch (err) {
      console.error(`[codemas] feature ${e.key}: boot failed`, err)
    }
  }
  if ((!slot.entry.World && !slot.entry.Hud) || !inFocus(e)) return
  const near = e.near
  if (!near?.length) return latch(slot)
  watchNear(near, PREFETCH_MARGIN, () => {
    touch(slot.entry.World)
    touch(slot.entry.Hud)
  })
  watchNear(near, 0, () => latch(slot))
}

/**
 * A feature's World or Hud failed: end its activity (or drop a start still loading), switch it off for the rest of the
 * page (no more starts, its prompts and map line hide), unmount it, and say so once.
 */
function featureFailed(key: string, error: unknown) {
  const slot = slots.get(key)
  if (!slot || slot.failed) return
  slot.failed = true
  if (slot.token !== null) {
    endWarm(slot.token, true)
    slot.token = null
  }
  markWarmFailed(`feature-${key}`)
  switchOff(key)
  abandonFeature(key)
  // a replaced chunk already shows "A new version is ready" (Safe)
  if (!isChunkError(error)) useGame.getState().toast({ title: `${slot.title} needs a moment`, body: 'Try again in a bit.' })
  bump()
}

for (const e of ENTRIES) setup(e)

/** @internal dev.ts's test feature (dev builds only; it switches on with `?feat=+test`). */
export function addDevEntry(e: FeatureEntry, title: string): void {
  if (!import.meta.env.DEV) return
  setup(e)
  const slot = slots.get(e.key)
  if (slot) slot.title = title
}

/** @internal For the dev console: each feature's state. */
export function featureStates(): { key: string; on: boolean; latched: boolean; failed: boolean; world: boolean; hud: boolean; near: number }[] {
  const all = [...ENTRIES, ...[...slots.values()].map((s) => s.entry).filter((e) => !ENTRIES.some((x) => x.key === e.key))]
  return all.map((e) => {
    const s = slots.get(e.key)
    return { key: e.key, on: featureOn(e.key), latched: !!s?.latched, failed: !!s?.failed, world: !!e.World, hud: !!e.Hud, near: e.near?.length ?? 0 }
  })
}

const warmed = new WeakSet<THREE.Object3D>()
/** One feature's World in its named group: hidden until its shaders are compiled, then shown. */
function FeatureGroup({ slot }: { slot: Slot }) {
  const ref = useRef<THREE.Group>(null)
  const get = useThree((s) => s.get)
  useEffect(() => {
    const g = ref.current
    if (!g || warmed.has(g)) return
    warmed.add(g)
    const token = slot.token
    slot.token = null
    const { gl, scene, camera } = get()
    void warmAndReveal(g, { gl, scene, camera }, `feature-${slot.entry.key}`).finally(() => {
      if (token !== null) endWarm(token)
    })
  }, [get, slot])
  return createElement('group', { ref, name: `feature-${slot.entry.key}`, visible: false }, createElement(slot.entry.World!))
}

function mounted(part: 'World' | 'Hud'): ReactNode[] {
  const out: ReactNode[] = []
  for (const s of slots.values()) {
    const C = s.entry[part]
    if (!s.latched || s.failed || !C) continue
    const key = s.entry.key
    out.push(
      createElement(Safe, {
        key,
        name: part === 'World' ? `feature-${key}` : `feature-${key} (hud)`,
        onError: (err: unknown) => featureFailed(key, err),
        children: createElement(Suspense, { fallback: null }, part === 'World' ? createElement(FeatureGroup, { slot: s }) : createElement(C)),
      }),
    )
  }
  return out
}

/** Every mounted feature World, each in `<group name="feature-<key>">`. Goes inside Physics, outside the overworld group. */
export function FeatureWorlds() {
  useSyncExternalStore(subscribe, snapshot)
  return createElement(Fragment, null, ...mounted('World'))
}

/** Every mounted feature Hud. Goes in the HUD, outside the activity shell. */
export function FeatureHuds() {
  useSyncExternalStore(subscribe, snapshot)
  return createElement(Fragment, null, ...mounted('Hud'))
}
