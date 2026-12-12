import { lazy } from 'react'
import { BookGlyph, HouseGlyph, type ActivityDef } from '../../activity'
import type { FeatureEntry } from '../types'
import type { BuildParams } from './build'
import type { GalleryParams } from './gallery'
import { POI_X, POI_Z } from './plots'

/**
 * The gingerbread feature's registry entry (FEATURES.md §2.14, build-gingerbread changes 2 and 5): the World (the
 * Decorating Tent and Gingerbread Lane at the bakery) mounts once the player comes within 450 m of the bakery; the
 * `build` activity (decorating at one of the tent's four stations) and the `gallery` (everyone's houses, at the tent's
 * lectern) each load on their first start. plots.ts imports nothing, so the entry stays tiny. Dev builds add
 * `__codemas.gingerbread` (dev.ts).
 */

/**
 * Build mode (gingerbread.md §1 "Building", §2): params `{ station: 1–4 }`. Its keys have no Ctrl or Meta (FEATURES.md
 * §0): Z undo, Shift+Z or Y redo, B bake, R rotate, Delete or Backspace remove, [ and ] tabs, 1–9 tiles, the arrows.
 */
export const buildDef: ActivityDef<BuildParams> = {
  id: 'build',
  feature: 'gingerbread',
  title: 'Your gingerbread house',
  exitLabel: 'Leave the decorating table',
  badge: 'Decorating',
  glyph: HouseGlyph,
  movement: 'pose',
  pointer: 'free',
  presence: 'event',
  touch: 'gestures',
  // a modal or the map ends the session (gingerbread.md, the framework's guarantee); switching tabs or opening the menu
  // leaves the player at the table
  policy: { hidden: 'continue', menu: 'continue' },
  keys: [
    'KeyZ',
    'KeyY',
    'KeyB',
    'KeyR',
    'Delete',
    'Backspace',
    'BracketLeft',
    'BracketRight',
    'Digit1',
    'Digit2',
    'Digit3',
    'Digit4',
    'Digit5',
    'Digit6',
    'Digit7',
    'Digit8',
    'Digit9',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
  ],
  // E, M and L do nothing while decorating (§2 "Hotkeys during build mode")
  blockKeys: ['KeyE', 'KeyM', 'KeyL'],
  load: () => import('./build'),
}

/**
 * The gallery (gingerbread.md §1 "Seeing it", §2 "Gallery"): everyone's baked houses, read at the tent's lectern, with
 * hearts, Report and "Show me on the lane". No params and no keys of its own; E, M and L do nothing meanwhile.
 */
export const galleryDef: ActivityDef<GalleryParams> = {
  id: 'gallery',
  feature: 'gingerbread',
  title: 'Gingerbread houses',
  exitLabel: 'Leave the gallery',
  badge: 'Browsing houses',
  glyph: BookGlyph,
  movement: 'pose',
  pointer: 'free',
  presence: 'event',
  touch: 'none',
  // as at the decorating table: a modal or the map ends it; switching tabs or opening the menu leaves the player reading
  policy: { hidden: 'continue', menu: 'continue' },
  blockKeys: ['KeyE', 'KeyM', 'KeyL'],
  load: () => import('./gallery'),
}

export const entry: FeatureEntry = {
  key: 'gingerbread',
  activities: [buildDef, galleryDef],
  boot: () => {
    if (import.meta.env.DEV) void import('./dev').then((m) => m.install())
  },
  World: lazy(() => import('./place')),
  near: [{ x: POI_X, z: POI_Z, r: 450 }],
}
