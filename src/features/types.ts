/**
 * The feature registry's types (FEATURES.md §2.14). Each feature exports one `entry: FeatureEntry` from
 * `src/features/<key>/entry.ts`; `registry.ts` imports them all into the main bundle, so an entry stays tiny: defs,
 * lazy components and anchors, never the feature's own code.
 */
import type { ComponentType, LazyExoticComponent } from 'react'
import type { ActivityDef, FeatureKey } from '../activity/types'

export type { FeatureKey } from '../activity/types'

/** Every feature key, in registry order. */
export const FEATURE_KEYS: readonly FeatureKey[] = ['lake', 'sled', 'ski', 'springs', 'gingerbread', 'rail', 'train', 'skyview', 'tesseract', 'castle']

/** A point the player walks near, in world metres. */
export type NearAnchor = { x: number; z: number; r: number }

export interface FeatureEntry {
  key: FeatureKey
  /** Registered at boot (cheap). Their `load()` chunks load on first start or on `prefetchActivity`. (`any`: each def keeps its own params type.) */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  activities?: ActivityDef<any>[]
  /** Main-bundle setup, run once at boot while the feature is on; keep it tiny. May return a cleanup. */
  boot?: () => void | (() => void)
  /**
   * Mounted in `<group name="feature-<key>">` inside Physics, outside the overworld group, in its own Suspense (so it
   * never suspends the loader's and can never delay "ready"). It mounts hidden, its shaders are compiled, then it shows.
   * Run per-frame work through `useFeatureFrame`, never `useFrame`; a throw there unmounts the feature with one toast.
   */
  World?: LazyExoticComponent<ComponentType>
  /**
   * Mounted in the HUD, outside the activity shell (a gift tag, say). It mounts with the World: at boot, or on the latch.
   * The framework hides it (not drawn, and inert) under the loader, the map and a cinematic, and makes it inert under
   * an open window. It is not inert under pointer lock (so its live regions still announce), and it stays mounted and
   * drawn through an activity and the open menu: hide it yourself there if it should go.
   */
  Hud?: LazyExoticComponent<ComponentType>
  /**
   * A one-way mount latch: the World (and Hud) mount once the player is within `r` of any anchor (counted from when
   * the world is ready, so nothing loads under the loading screen), and their chunks prefetch from `r + 150` m. Omit
   * to mount at boot. Under `?focus=`, an entry with anchors mounts only if one is in a focused part (or with
   * `?feat=+key`); an entry without anchors mounts in every focused view.
   */
  near?: NearAnchor[]
  /**
   * Mount the World and Hud even while the feature is switched off (`?feat=-key`, or missing from `VITE_FEATURES`):
   * for permanent world such as rail's static track, halts, crossings and bridges. Its activities and `boot()` still
   * follow the switch, so read `featureOn(key)` inside for what the switch gates (rail: the running trains).
   */
  always?: true
}
