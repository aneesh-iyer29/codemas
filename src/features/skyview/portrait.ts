/**
 * The owner's constellation (skyview.md §3.6, §3.8; build-skyview.md change 6): the JSON the offline script makes from
 * a photo (`scripts/portrait/make_portrait.py`), how it is checked, loaded and mapped onto the sky.
 *
 * Nothing placeholder ever reaches players. The loader takes `portrait.json` when it exists; without it stargazing
 * shows the field stars only, with no portrait, lines or caption. The snowman (`portrait.placeholder.json`) loads only
 * in dev builds with `?portrait=placeholder` (or the activity param), so shots can show a drawn constellation, and
 * `?portrait=none` previews the missing-file case. The caption is only what the owner gave (`name`, `subtitle`):
 * no name, no caption.
 */
import * as THREE from 'three'

export interface PortraitJSON {
  version: 1
  name: string
  subtitle: string
  /** Width over height of the face's box: x spans ±aspect. */
  aspect: number
  /** The first nNaked stars are naked-eye; the rest reveal with zoom (`zr`). */
  nNaked: number
  /** x, y (+1 crown, −1 chin), brightness 0..1; naked-eye first, each part by brightness. */
  stars: [number, number, number][]
  /** Reveal zoom per star: 1 for naked-eye ones. */
  zr: number[]
  /** Star i to star j in group g, in drawing order. */
  lines: [number, number, number][]
  groups: string[]
  anchors?: Record<string, [number, number]>
  /** One eye's upper-lid stars and its centre star, for the wink (P1). */
  wink?: { eye: 'L' | 'R'; lid: number[]; star: number; drop: number }
  source?: Record<string, unknown>
}

export type PortraitSource = 'owner' | 'placeholder'
export type LoadedPortrait = { data: PortraitJSON; source: PortraitSource }

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * The JSON checked and normalised, or null with the reason (one console.warn at the caller). Stars outside the face's
 * box are dropped from nothing: an index that doesn't exist fails the whole file, since lines and the wink point at
 * stars by index.
 */
export function validatePortrait(j: unknown): { ok: true; data: PortraitJSON } | { ok: false; why: string } {
  const no = (why: string) => ({ ok: false as const, why })
  if (!j || typeof j !== 'object') return no('not an object')
  const o = j as Record<string, unknown>
  if (o.version !== 1) return no('version is not 1')
  if (!finite(o.aspect) || o.aspect <= 0 || o.aspect > 3) return no('bad aspect')
  if (!Array.isArray(o.stars) || o.stars.length === 0 || o.stars.length > 4000) return no('bad stars')
  const n = o.stars.length
  for (const s of o.stars) {
    if (!Array.isArray(s) || s.length < 3 || !finite(s[0]) || !finite(s[1]) || !finite(s[2])) return no('bad star entry')
    if (Math.abs(s[0]) > 3 || Math.abs(s[1]) > 3 || s[2] < 0 || s[2] > 1.0001) return no('star out of range')
  }
  if (!finite(o.nNaked) || o.nNaked < 0 || o.nNaked > n || Math.floor(o.nNaked) !== o.nNaked) return no('bad nNaked')
  if (!Array.isArray(o.zr) || o.zr.length !== n || !o.zr.every((z) => finite(z) && z >= 1 && z <= 20)) return no('bad zr')
  if (!Array.isArray(o.groups) || !o.groups.every((g) => typeof g === 'string')) return no('bad groups')
  const groups = o.groups as string[]
  if (!Array.isArray(o.lines) || o.lines.length > 400) return no('bad lines')
  for (const l of o.lines) {
    if (!Array.isArray(l) || l.length < 3) return no('bad line entry')
    const [a, b, g] = l
    if (![a, b, g].every((v) => Number.isInteger(v))) return no('line index not an integer')
    if (a < 0 || a >= n || b < 0 || b >= n || a === b) return no('line star index out of range')
    if (g < 0 || g >= groups.length) return no('line group out of range')
  }
  let wink: PortraitJSON['wink']
  if (o.wink !== undefined && o.wink !== null) {
    const w = o.wink as Record<string, unknown>
    const lid = Array.isArray(w.lid) ? w.lid : null
    const okIdx = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n
    // a broken wink only loses the wink, never the portrait
    if (lid && lid.every(okIdx) && okIdx(w.star) && finite(w.drop) && (w.eye === 'L' || w.eye === 'R'))
      wink = { eye: w.eye, lid: lid as number[], star: w.star as number, drop: w.drop }
  }
  const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 80) : '')
  return {
    ok: true,
    data: {
      version: 1,
      name: str(o.name),
      subtitle: str(o.subtitle),
      aspect: o.aspect,
      nNaked: o.nNaked,
      stars: o.stars as [number, number, number][],
      zr: o.zr as number[],
      lines: o.lines as [number, number, number][],
      groups,
      anchors: (o.anchors as Record<string, [number, number]>) ?? undefined,
      wink,
      source: (o.source as Record<string, unknown>) ?? undefined,
    },
  }
}

/**
 * The caption the owner gave, or null. With no name there is no caption at all (never a stand-in). The dev-only
 * snowman keeps its name but never its sub-line, which says what it is.
 */
export function portraitCaption(p: LoadedPortrait | null): { title: string; sub: string } | null {
  if (!p || !p.data.name) return null
  return { title: p.data.name, sub: p.source === 'owner' ? p.data.subtitle : '' }
}

// ---- placement on the sky (§3.6) ------------------------------------------------------------------------------------

const DEG = Math.PI / 180
/** The face's centre: due east from the observatory (world +X, toward the tree), 46° up. */
export const PORTRAIT_CENTER = { az: 90 * DEG, el: 46 * DEG }
/** Chin to crown, degrees: the chin at 24°, the crown at 68°. */
export const PORTRAIT_SPAN_DEG = 44

const HALF = Math.tan((PORTRAIT_SPAN_DEG / 2) * DEG)
const C = new THREE.Vector3(Math.cos(PORTRAIT_CENTER.el), Math.sin(PORTRAIT_CENTER.el), 0)
/** Image right is world +Z (south), so the face reads as in the photo, not mirrored. */
const R = new THREE.Vector3(0, 0, 1)
const U = new THREE.Vector3(-Math.sin(PORTRAIT_CENTER.el), Math.cos(PORTRAIT_CENTER.el), 0)

/** The sky direction of face point (x, y): gnomonic, so straight lines in the face stay straight on the sky. */
export function portraitDir(x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out
    .copy(C)
    .addScaledVector(R, HALF * x)
    .addScaledVector(U, HALF * y)
    .normalize()
}

/** Star i's sky direction with the wink's lid closed: the lid's stars drop `drop` face units, the rest stay put. */
export function winkDir(p: PortraitJSON, i: number, out = new THREE.Vector3()): THREE.Vector3 {
  const [x, y] = p.stars[i]
  const w = p.wink
  return portraitDir(x, w && w.lid.includes(i) ? y - w.drop : y, out)
}

/** The face's up vector on the sky (the wink drops lids along −U). */
export const PORTRAIT_UP = U.clone()
export const PORTRAIT_HALF_TAN = HALF

/**
 * Whether a sky direction falls inside the face's ellipse (with a margin), so the field thins there and the face reads.
 * Gnomonic inverse: the point where the ray meets the tangent plane at C.
 */
export function insidePortrait(d: THREE.Vector3, aspect = 0.82, margin = 1.12): boolean {
  const k = d.dot(C)
  if (k <= 0.2) return false
  const x = d.dot(R) / k / HALF
  const y = d.dot(U) / k / HALF
  const ax = aspect * margin
  const ay = 1.0 * margin
  return (x * x) / (ax * ax) + (y * y) / (ay * ay) < 1
}

// ---- loading --------------------------------------------------------------------------------------------------------

/** Dev only: `?portrait=placeholder|none` (or the activity's `portrait` param) overrides the file. */
export function devPortraitMode(param?: unknown): 'placeholder' | 'none' | null {
  if (!import.meta.env?.DEV) return null
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('portrait') : null
  const v = typeof param === 'string' ? param : q
  return v === 'placeholder' || v === 'none' ? v : null
}

let cached: Promise<LoadedPortrait | null> | null = null
let cachedMode: string | null = null

/** The portrait to draw, or null for stars only. Loaded once per mode; never rejects. */
export function loadPortrait(param?: unknown): Promise<LoadedPortrait | null> {
  const mode = devPortraitMode(param)
  const key = mode ?? 'file'
  if (cached && cachedMode === key) return cached
  cachedMode = key
  cached = (async (): Promise<LoadedPortrait | null> => {
    try {
      let raw: unknown = null
      let source: PortraitSource = 'owner'
      if (mode === 'none') return null
      if (import.meta.env.DEV && mode === 'placeholder') {
        // (a glob, not an import: TS has no JSON modules here, and a production build drops this branch and its chunk)
        const dev = import.meta.glob<{ default: unknown }>('./portrait.placeholder.json')
        const load = dev['./portrait.placeholder.json']
        if (!load) return null
        raw = (await load()).default
        source = 'placeholder'
      } else {
        // absent file: the glob is empty and stargazing shows stars only
        const files = import.meta.glob<{ default: unknown }>('./portrait.json')
        const load = files['./portrait.json']
        if (!load) return null
        raw = (await load()).default
      }
      const v = validatePortrait(raw)
      if (!v.ok) {
        console.warn(`[skyview] the portrait was left out: ${v.why}`)
        return null
      }
      return { data: v.data, source }
    } catch (e) {
      console.warn('[skyview] the portrait failed to load', e)
      return null
    }
  })()
  return cached
}
