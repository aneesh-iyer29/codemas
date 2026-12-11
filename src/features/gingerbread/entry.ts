import { lazy } from 'react'
import { HouseGlyph, type ActivityDef } from '../../activity'
import type { FeatureEntry } from '../types'
import type { BuildParams } from './build'
import { POI_X, POI_Z } from './plots'

/**
 * The gingerbread feature's registry entry (FEATURES.md §2.14, build-gingerbread changes 2 and 5): the World (the
 * Decorating Tent at the bakery) mounts once the player comes within 450 m of the bakery, and the `build` activity
 * (decorating at one of the tent's four stations) loads on its first start. plots.ts imports nothing, so the entry
 * stays tiny. Dev builds add `__codemas.gingerbread` (dev.ts).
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

export const entry: FeatureEntry = {
  key: 'gingerbread',
  activities: [buildDef],
  boot: () => {
    if (import.meta.env.DEV) void import('./dev').then((m) => m.install())
  },
  World: lazy(() => import('./place')),
  near: [{ x: POI_X, z: POI_Z, r: 450 }],
}
