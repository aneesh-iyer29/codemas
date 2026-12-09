/**
 * Kill switches (FEATURES.md §2.14). Dev builds: every feature is on, and `?feat=-ski,+train` turns single ones off or
 * on (`touch` too). Production: `VITE_FEATURES`, a comma list inlined at build time (`lake,sled,touch`), so every
 * production flip is a redeploy.
 */
import type { FeatureKey } from '../activity/types'
import { POI_ACTIVITY } from '../lib/config'

const parse = (list: string | undefined | null): string[] =>
  (list ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

const on = new Set<string>()
/** Keys named with `+` (or bare) in `?feat=`: under `?focus=` these mount whatever the focus (dev only). */
const asked = new Set<string>()
if (import.meta.env.DEV) {
  for (const k of ['lake', 'sled', 'ski', 'springs', 'gingerbread', 'rail', 'train', 'skyview', 'tesseract', 'castle', 'touch']) on.add(k)
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('feat') : null
  for (const t of parse(q)) {
    if (t.startsWith('-')) {
      on.delete(t.slice(1))
      asked.delete(t.slice(1))
    } else {
      on.add(t.replace(/^\+/, ''))
      asked.add(t.replace(/^\+/, ''))
    }
  }
} else {
  for (const k of parse(import.meta.env.VITE_FEATURES as string | undefined)) on.add(k)
}

/** Whether a feature (or the phone and tablet path, `touch`) is switched on in this build. Cheap. */
export function featureOn(k: FeatureKey | 'touch'): boolean {
  return on.has(k)
}

/**
 * @internal registry.ts: a feature whose World or Hud failed is switched off for the rest of the page, so its
 * activities no longer start, prompts that check `featureOn` hide, and the map drops its site's activity line.
 */
export function switchOff(k: string): void {
  on.delete(k)
}

/** Whether `?feat=+k` asked for this feature by name (dev builds): `?focus=` then mounts it wherever its anchors are. */
export function featureRequested(k: FeatureKey): boolean {
  return asked.has(k)
}

/** A site's activity line (config.ts `POI_ACTIVITY`) while its feature is on, else null: for the map and the discovery toast. */
export function poiActivityLine(poi: string): string | null {
  const a = POI_ACTIVITY[poi]
  return a && on.has(a.feature) ? a.line : null
}
