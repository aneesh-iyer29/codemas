/**
 * The skyview feature's registry entry (FEATURES.md §2.14, skyview.md): the lookout at the lighthouse's spyglass, and
 * stargazing at the observatory, on a blanket on the star plaza or through the great telescope. Main bundle, so only
 * the defs, the lazy World and Hud and their anchors live here.
 */
import { lazy } from 'react'
import { SpyglassGlyph, TelescopeGlyph, useActivity, type ActivityDef, type FeatureEntry } from '../../activity'
import { clockPos } from '../../lib/config'
import { ZoomInGlyph, ZoomOutGlyph } from './glyphs'
import type { LookoutParams } from './lookout'
import type { StargazeParams } from './stargaze'

const [lx, lz] = clockPos(8)
const [ox, oz] = clockPos(9)

const lookout: ActivityDef<LookoutParams> = {
  id: 'lookout',
  feature: 'skyview',
  title: 'At the spyglass',
  exitLabel: 'Step back',
  badge: 'At the spyglass',
  glyph: SpyglassGlyph,
  movement: 'pose',
  pointer: 'lock',
  presence: 'event',
  touch: 'look',
  touchButtons: [
    { id: 'zoom-in', label: 'Zoom in', glyph: ZoomInGlyph, hold: true },
    { id: 'zoom-out', label: 'Zoom out', glyph: ZoomOutGlyph, hold: true },
  ],
  hidesGifts: true,
  // Tab and Shift+Tab step between labels; R recentres (as E does)
  keys: ['Tab', 'KeyR'],
  load: () => import('./lookout'),
}

/** At the telescope rather than on a blanket (the × reads 'Step back' there, 'Get up' on a blanket). */
function atScope(): boolean {
  const c = useActivity.getState().current
  return c?.id === 'telescope' && (c.params as { station?: unknown } | null)?.station === 'scope'
}

const telescope: ActivityDef<StargazeParams> = {
  id: 'telescope',
  feature: 'skyview',
  title: 'Stargazing',
  get exitLabel() {
    return atScope() ? 'Step back' : 'Get up'
  },
  badge: 'Stargazing',
  glyph: TelescopeGlyph,
  movement: 'pose',
  pointer: 'lock',
  presence: 'event',
  touch: 'look',
  hidesGifts: true,
  load: () => import('./stargaze'),
}

export const entry: FeatureEntry = {
  key: 'skyview',
  activities: [lookout, telescope],
  boot: () => {
    if (import.meta.env.DEV) void import('./dev').then((m) => m.install())
  },
  World: lazy(() => import('./SkyviewWorld')),
  Hud: lazy(() => import('./SkyviewHud')),
  near: [
    { x: lx, z: lz, r: 170 },
    { x: ox, z: oz, r: 170 },
  ],
}
