/**
 * The springs feature's registry entry (FEATURES.md §2.14, build-springs.md): the `geyser` and `soak` activities; how
 * other riders and soakers look; the Great Geyser's countdown prompt and the pools' soaking prompts (prompts.ts); the
 * catch that opens your parasol when you fall in sector 7; the visitors' book's prompt at the shrine by the pond, and
 * its card (BookCard.tsx, the feature's Hud); and the activities' chunks prefetched as you walk up. The launch itself,
 * other players' parasols and towels, the visiting monkeys and the book's walk-away and arrival are the World
 * (World.tsx), mounted near the geyser and the hot springs.
 */
import { lazy } from 'react'
import * as THREE from 'three'
import { activeId, featureOn, kernel, prefetchActivity, prefetchNear, registerFallHook, registerInteractable, startActivity, useActivity, worldSec } from '../../activity'
import type { FeatureEntry, PromptLabel } from '../../activity'
import { player } from '../../lib/runtime'
import { POI_U, uvToXZ } from '../../world/sectors/biomes/springs'
import { SECTOR_INNER, sectorOf } from '../../world/sectors/frame'
import { groundHeight } from '../../world/shape'
import { book } from './book'
import { geyserDef, soakDef, type GeyserParams } from './defs'
import { registerSpringsViews } from './presence'
import { registerSoakPrompts } from './prompts'
import { BOOK_SITE, GREAT, onDisc } from './sites'
import { blankGeyserState, geyserState, geyserT, GLIDE } from './tuning'

const EYE = 1.6
const [POI_X, POI_Z] = uvToXZ(POI_U, 0)
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

// ---- the geyser's countdown (springs.md §7.2) --------------------------------------------------------------------------
const gs = blankGeyserState()

/**
 * The prompt inside the geyser's fence: status lines with nothing to press (shown disabled until prompts have a
 * key-less status form; requests.md), the ring counting down to the burst while you stand on the vent.
 */
function geyserLabel(): PromptLabel {
  const st = geyserState(geyserT(worldSec()), gs)
  const on = onDisc(player.pos.x, player.pos.y - EYE, player.pos.z)
  if (st.launch > 0) return on ? null : { text: 'Step into the spray to ride', disabled: true }
  if (on) return { text: 'Stay on the vent to ride the eruption', ring: true, disabled: true }
  return { text: `Next eruption in ${Math.max(1, Math.ceil(st.untilBurst))} s`, disabled: true }
}

// ---- the catch (springs.md §3.5, build-springs.md 6) ------------------------------------------------------------------
let catching = false
/** The walker's last airborne feet, for the fall's sideways speed (the walker rebuilds it from the keys each frame). */
const lastFall = { x: 0, z: 0, t: -1 }

function boot() {
  const offs: (() => void)[] = []
  offs.push(registerSpringsViews())
  offs.push(registerSoakPrompts())
  // the soak's chunk, before anyone sits down
  offs.push(prefetchNear([{ x: POI_X, z: POI_Z }], 60, () => prefetchActivity('soak')))
  offs.push(
    registerInteractable({
      id: 'springs-geyser',
      pos: new THREE.Vector3(GREAT.x, GREAT.floor, GREAT.z),
      radius: GREAT.fence,
      priority: 0,
      when: () => featureOn('springs'),
      label: geyserLabel,
      action: () => {},
    }),
  )
  // falling in sector 7 (off the chimney, a ledge or the volcano's rim): the parasol opens and you glide
  offs.push(
    registerFallHook((s) => {
      const now = performance.now()
      const gap = (now - lastFall.t) / 1000
      const fresh = lastFall.t >= 0 && gap > 0 && gap < 0.1
      const vx = fresh ? clamp((s.feet.x - lastFall.x) / gap, -12, 12) : 0
      const vz = fresh ? clamp((s.feet.z - lastFall.z) / gap, -12, 12) : 0
      lastFall.x = s.feet.x
      lastFall.z = s.feet.z
      lastFall.t = now
      if (catching || s.vy >= GLIDE.autoVy || s.clearance <= GLIDE.autoClear) return false
      if (!featureOn('springs') || activeId() || useActivity.getState().current) return false
      if (sectorOf(s.feet.x, s.feet.z) !== 7 || Math.hypot(s.feet.x, s.feet.z) < SECTOR_INNER) return false
      catching = true
      void startActivity<GeyserParams>('geyser', { phase: 'glide', vy: s.vy, vx, vz }).finally(() => (catching = false))
      return true
    }),
  )
  // the visitors' book (springs.md §7.2): E signs or reads it, and E again closes its card
  offs.push(
    registerInteractable({
      id: 'springs-book',
      pos: new THREE.Vector3(BOOK_SITE.x, groundHeight(BOOK_SITE.x, BOOK_SITE.z) + 0.3, BOOK_SITE.z),
      radius: BOOK_SITE.reach,
      priority: 0,
      when: () => featureOn('springs'),
      label: () => book.prompt(),
      action: () => book.press(BOOK_SITE),
    }),
  )
  // another player's signature, or an answer meant for the last one, is nobody's now
  offs.push(kernel.onUser(() => book.reset()))
  // the chunk, before anyone needs it: within 60 m of the fence (a catch elsewhere in the sector: the World prefetches it)
  offs.push(prefetchNear([{ x: GREAT.x, z: GREAT.z }], GREAT.fence + 60, () => prefetchActivity('geyser')))
  if (import.meta.env.DEV) void import('./dev').then((m) => offs.push(m.installDev()))
  return () => offs.forEach((f) => f())
}

export const entry: FeatureEntry = {
  key: 'springs',
  activities: [geyserDef, soakDef],
  boot,
  World: lazy(() => import('./World')),
  Hud: lazy(() => import('./BookCard')),
  near: [
    { x: GREAT.x, z: GREAT.z, r: 240 },
    { x: POI_X, z: POI_Z, r: 240 },
  ],
}
