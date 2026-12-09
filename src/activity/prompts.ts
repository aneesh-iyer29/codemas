/**
 * The prompt system (FEATURES.md §2.7): which "press E" prompt shows, POI wall tests for hiding spots, the audit,
 * and the ring (a CSS variable written straight to the elements that draw it, never through the store).
 */
import * as THREE from 'three'
import { interactables, player, type Interactable, type PromptLabel } from '../lib/runtime'
import { useGame } from '../lib/store'
import { activeDef, activeId, pendingPromptId } from './store'
import type { ActivityDef, ActivityId } from './types'

export { registerInteractable } from '../lib/runtime'
export type { Interactable, PromptLabel } from '../lib/runtime'

const WORLD: (ActivityId | 'world')[] = ['world']
const BAND: [number, number] = [-0.5, 2.2]

// the scan's state, module-level so the per-frame scan allocates nothing
let scanDef: ActivityDef | null = null
let scanMode: ActivityId | 'world' = 'world'
let feetY = 0
let best: Interactable | null = null
let bestLabel: PromptLabel = null
let bestPri = -Infinity
let bestD = Infinity

let allowWarned: ActivityDef | null = null
/** The active def's `allowPrompts`; one that throws counts as false (logged once per def). */
function allowed(it: Interactable): boolean {
  const def = scanDef
  if (!def?.allowPrompts) return false
  try {
    return def.allowPrompts(it)
  } catch (e) {
    if (allowWarned !== def) {
      allowWarned = def
      console.error(`[codemas] activity ${def.id}: allowPrompts threw`, e)
    }
    return false
  }
}

function consider(it: Interactable) {
  const modes = it.modes ?? WORLD
  if (!modes.includes(scanMode) && !allowed(it)) return
  const pri = it.priority ?? 0
  if (pri < bestPri) return
  let d: number
  if (it.reach === 'sphere') {
    d = it.pos.distanceTo(player.pos)
  } else {
    const band = it.band ?? BAND
    const dy = it.pos.y - feetY
    if (dy < band[0] || dy > band[1]) return
    d = Math.hypot(it.pos.x - player.pos.x, it.pos.z - player.pos.z)
  }
  if (d > it.radius) return
  if (pri === bestPri && d >= bestD) return
  let label: PromptLabel
  try {
    if (it.when && !it.when()) return
    label = it.label()
  } catch (e) {
    // the scan runs in the Player's frame: one throw there would stop every frame, so the broken prompt goes (once)
    console.error(`[codemas] prompt ${it.id}: when() or label() threw, so it was removed`, e)
    if (interactables.get(it.id) === it) interactables.delete(it.id)
    return
  }
  if (label === null || label === '' || (typeof label === 'object' && !label.text)) return
  best = it
  bestLabel = label
  bestPri = pri
  bestD = d
}

/**
 * Picks the prompt for this frame and writes it to the store only when something changed. Among interactables in
 * reach whose `modes` match (or the active def's `allowPrompts` lets through), whose `when()` holds and whose label
 * isn't null: highest priority first, then nearest. Called from Player every frame; allocation-free.
 */
export function resolvePrompt(): void {
  const st = useGame.getState()
  best = null
  bestLabel = null
  bestPri = -Infinity
  bestD = Infinity
  if (st.mode === 'play' && !st.modal && st.phase === 'ready') {
    scanDef = activeDef()
    scanMode = scanDef ? scanDef.id : 'world'
    feetY = player.pos.y - 1.6
    interactables.forEach(consider)
  }
  const cur = st.prompt
  // (read back through casts: the scan assigns these inside consider(), which control-flow narrowing can't see)
  const it = best as Interactable | null
  const label = bestLabel as PromptLabel
  if (!it || label === null) {
    if (cur) st.setPrompt(null)
    return
  }
  const pendingId = pendingPromptId()
  const o = typeof label === 'object' ? label : null
  const text = o ? o.text : (label as string)
  const key = o?.key
  const ring = !!o?.ring
  const disabled = !!o?.disabled
  const pending = !!o?.pending || pendingId === it.id
  if (cur && cur.id === it.id && cur.label === text && cur.key === key && !!cur.ring === ring && !!cur.disabled === disabled && !!cur.pending === pending) return
  st.setPrompt({ id: it.id, label: text, key, ring, disabled, pending })
}

// ---- spot reach -----------------------------------------------------------------------------------------------
const spotTests = new Map<string, (spotId: string, local: THREE.Vector3) => boolean>()

/** A POI's own wall test for its hiding spots: `local` is the player's feet in the POI's frame (+z toward the tree). */
export function registerSpotReach(poi: string, fn: (spotId: string, local: THREE.Vector3) => boolean): () => void {
  spotTests.set(poi, fn)
  return () => {
    if (spotTests.get(poi) === fn) spotTests.delete(poi)
  }
}

/**
 * Whether the player can reach a hiding spot from where they stand; true when the POI registered no test. A test that
 * throws is removed (logged once), so its spots count as reachable rather than stopping the frame.
 */
export function spotReach(poi: string, spotId: string, local: THREE.Vector3): boolean {
  const fn = spotTests.get(poi)
  if (!fn) return true
  try {
    return fn(spotId, local)
  } catch (e) {
    console.error(`[codemas] ${poi}: its spot reach test threw, so it was removed`, e)
    if (spotTests.get(poi) === fn) spotTests.delete(poi)
    return true
  }
}

// ---- the audit ------------------------------------------------------------------------------------------------
let spotSource: (() => { id: string; pos: THREE.Vector3 }[]) | null = null
/** @internal HiddenGifts supplies every POI's hiding spots in world space. */
export function setSpotSource(f: () => { id: string; pos: THREE.Vector3 }[]) {
  spotSource = f
}

/** Dev: every feature interactable within its radius + 1 m of any hiding spot (gifts and presents are skipped). */
export function promptAudit(): { interactable: string; spot: string; distance: number }[] {
  const spots = spotSource?.() ?? []
  const out: { interactable: string; spot: string; distance: number }[] = []
  interactables.forEach((it) => {
    if (it.id.startsWith('gift-') || it.id.startsWith('present-')) return
    for (const s of spots) {
      const d = it.pos.distanceTo(s.pos)
      if (d <= it.radius + 1) out.push({ interactable: it.id, spot: s.id, distance: Math.round(d * 100) / 100 })
    }
  })
  return out.sort((a, b) => a.distance - b.distance)
}

// ---- the ring -------------------------------------------------------------------------------------------------
const ringEls = new Set<HTMLElement>()
let ringValue: number | null = null

function writeRing(el: HTMLElement) {
  if (ringValue === null) el.style.removeProperty('--ring')
  else el.style.setProperty('--ring', ringValue.toFixed(3))
}

/** @internal The prompt, the hint and the touch action button register the element that draws the ring. */
export function ringRef(el: HTMLElement | null, prev: { current: HTMLElement | null }) {
  if (prev.current) ringEls.delete(prev.current)
  prev.current = el
  if (el) {
    ringEls.add(el)
    writeRing(el)
  }
}

/** The ring value, 0..1 (null hides it), written as `--ring` only when it changes. */
export function setRing(v: number | null) {
  const n = v === null ? null : Math.min(1, Math.max(0, v))
  if (n === ringValue || (n !== null && ringValue !== null && Math.abs(n - ringValue) < 0.001)) return
  ringValue = n
  ringEls.forEach(writeRing)
}

/**
 * The world prompt's ring, 0..1, while no activity runs (geyser countdown, vent hold): the same variable as
 * ctx.setRing. Ignored while an activity runs, so a world feature writing it every frame can't fight the activity's.
 */
export function setPromptRing(v: number | null): void {
  if (activeId()) return
  setRing(v)
}
