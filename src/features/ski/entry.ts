/**
 * The ski feature's registry entry (FEATURES.md §2.14, build-ski.md): the `ski` and `lift` activities, the "Put on
 * skis" prompts (the lodge's racks, the rental counter, the summit racks) and "Ride the chairlift", how other skiers
 * and chairlift riders look, and the sounds' names. Both activities load as you walk up to the lodge or the summit.
 */
import { lazy } from 'react'
import * as THREE from 'three'
import { CameraGlyph, LiftGlyph, SkiGlyph, featureOn, prefetchActivity, prefetchNear, registerInteractable, registerPresenceView, registerSfx, startActivity, worldSec } from '../../activity'
import type { ActivityDef, FeatureEntry, Interactable, Remote, RemotePose } from '../../activity'
import { LIFT_TIMING, riderPlace } from '../../world/sectors/ski/liftTiming'
import { groundHeight } from '../../world/shape'

/** Where a skier starts (SkiActivity.ts): a route and metres down it, an exact place, or where the player stands. */
export type SkiParams = { run?: string; at?: string | number; v?: string | number; x?: string | number; z?: string | number; yaw?: string | number }
/** dev `chair=<i>`: straight onto chair i (or the chair nearest halfway up), skipping the wait (LiftRide.tsx). */
export type LiftParams = { chair?: string | number }

export const skiDef: ActivityDef<SkiParams> = {
  id: 'ski',
  feature: 'ski',
  title: 'Skiing',
  exitLabel: 'Take off your skis',
  badge: 'Skiing',
  glyph: SkiGlyph,
  movement: 'pose',
  pointer: 'keep',
  presence: 'move',
  policy: { menu: 'pause', map: 'pause', modal: 'pause', hidden: 'pause', unlock: 'pause' },
  touch: 'stick',
  touchButtons: [{ id: 'cam', label: 'Camera', glyph: CameraGlyph }],
  load: () => import('./SkiActivity'),
  // skiing up to the loading mat offers the chairlift
  allowPrompts: (it) => it.id === LIFT_PROMPT,
}

/** FEATURES §2.3's lift row: everything carries on (the chair won't wait), the pointer stays free, a Skip button. */
export const liftDef: ActivityDef<LiftParams> = {
  id: 'lift',
  feature: 'ski',
  title: 'On the chairlift',
  exitLabel: 'Get off',
  badge: 'On the chairlift',
  glyph: LiftGlyph,
  movement: 'pose',
  pointer: 'free',
  presence: 'event',
  policy: { menu: 'continue', map: 'continue', modal: 'continue', hidden: 'continue' },
  touch: 'none',
  load: () => import('./LiftRide'),
}
const LIFT_PROMPT = 'ski-lift-ride'
/** The loading mat (ski.md §3.10: x 331.7–335.1, z 11.0–13.2, plus 0.5 m), its top 0.31 over the lodge's floor. */
const MAT = { x: 333.4, z: 12.1, y: 0.31, r: 2.3 }

/**
 * "Put on skis" (ski.md §7), world (x, z) and reach. The lodge's racks and its rental counter (POI-local → world:
 * x = 330 − local z, z = local x), and the summit's two racks. The first sits on the rack with the gift behind it,
 * 0.9 m from the `ski-rack` spot (build-ski change 17): an unfound gift there outranks it, a found one doesn't.
 */
const RACKS: { id: string; x: number; z: number; r: number }[] = [
  { id: 'lodge-rack', x: 317.5, z: 3.5, r: 2.0 },
  { id: 'lodge-rack-lift', x: 320.6, z: 9.2, r: 2.0 },
  { id: 'lodge-rental', x: 321.4, z: 23, r: 3.2 },
  { id: 'lodge-rack-deck', x: 323.4, z: -20.5, r: 2.0 },
  { id: 'summit-racks', x: 547.5, z: -25.7, r: 3.0 },
]

/** The racks' "Put on skis" prompts, as boot() registers them (tests/ski/rack-gift.test.ts checks them against the gift). */
export function rackPrompts(): Interactable[] {
  return RACKS.map((k) => ({
    id: `ski-${k.id}`,
    pos: new THREE.Vector3(k.x, groundHeight(k.x, k.z), k.z),
    radius: k.r,
    priority: 0,
    when: () => featureOn('ski'),
    label: () => 'Put on skis',
    action: () => void startActivity<SkiParams>('ski', {}),
  }))
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

function sounds(): (() => void)[] {
  return [
    // a train's two-tone horn going by
    registerSfx('ski.horn', (ac, out) => {
      const t = ac.currentTime
      const g = ac.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.18, t + 0.06)
      g.gain.setValueAtTime(0.18, t + 0.65)
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.1)
      g.connect(out)
      for (const f of [311, 370]) {
        const o = ac.createOscillator()
        o.type = 'sawtooth'
        o.frequency.setValueAtTime(f * 1.03, t)
        o.frequency.linearRampToValueAtTime(f * 0.97, t + 1.1)
        o.connect(g)
        o.start(t)
        o.stop(t + 1.15)
      }
    }),
    // wind past the ears, brighter with speed
    registerSfx('ski.wind', (ac, out, o) => {
      const t = ac.currentTime
      const dur = 2.4
      const speed = typeof o?.speed === 'number' ? o.speed : 15
      const n = Math.floor(ac.sampleRate * dur)
      const buf = ac.createBuffer(1, n, ac.sampleRate)
      const d = buf.getChannelData(0)
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
      const src = ac.createBufferSource()
      src.buffer = buf
      const f = ac.createBiquadFilter()
      f.type = 'bandpass'
      f.frequency.value = 350 + speed * 25
      f.Q.value = 0.6
      const g = ac.createGain()
      const peak = 0.04 + 0.08 * clamp((speed - 12) / 16, 0, 1)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(peak, t + 0.8)
      g.gain.linearRampToValueAtTime(0, t + dur)
      src.connect(f).connect(g).connect(out)
      src.start(t)
      src.stop(t + dur)
    }),
  ]
}

/**
 * Other riders (build-ski changes 14 and 15): their packet names the chair and seat (`act {k:'lift', s, ph}`) and the
 * chair's place comes from the shared world clock, so they sit on the chair every client draws. Before it comes they
 * wait at the yellow line; for a few seconds after the top they stand on the deck while their skis go on.
 */
const seat4 = [0, 0, 0, 0]
function liftView(r: Readonly<Remote>, out: RemotePose) {
  const a = r.state.act
  const c = typeof a?.s === 'number' && a.s >= 0 && a.s < LIFT_TIMING.count ? a.s | 0 : -1
  out.lean = 0
  out.crouch = 0
  out.prop = null
  if (c < 0) return
  const k = riderPlace(c, a?.ph === 1 ? 1 : 0, worldSec(), seat4)
  // the sit pose has the seat 0.45 m over the avatar's root; standing, out[1] is the feet
  out.pos.set(seat4[0], seat4[1] + (k === 'sit' ? 1.6 - 0.45 : 1.6), seat4[2])
  out.yaw = seat4[3]
  out.pitch = 0
  out.pose = k === 'sit' ? 'sit' : 'stand'
}

function boot() {
  const offs: (() => void)[] = sounds()
  for (const it of rackPrompts()) offs.push(registerInteractable(it))
  offs.push(
    registerInteractable({
      id: LIFT_PROMPT,
      pos: new THREE.Vector3(MAT.x, MAT.y, MAT.z),
      radius: MAT.r,
      priority: 0,
      when: () => featureOn('ski'),
      label: () => 'Ride the chairlift',
      action: () => void startActivity<LiftParams>('lift', {}),
    }),
  )
  // other skiers: the ski stance with their lean and tuck; a tumble cartwheels them round at your own rate (9 rad/s).
  // The yaw they send spins too, but it arrives a few times a second and smoothed (and past a packet every 0.35 s it
  // would turn the wrong way), so the spin replaces that yaw rather than adding to it (which spun them twice as fast)
  offs.push(
    registerPresenceView('ski', {
      pose(r, out) {
        const n = r.state.act?.n
        out.pose = 'ski'
        out.lean = n && Number.isFinite(n[0]) ? clamp(n[0], -1, 1) : 0
        out.crouch = n && Number.isFinite(n[1]) ? clamp(n[1], 0, 1) : 0
        if (n && Number.isFinite(n[2]) && n[2] & 4) out.yaw = ((performance.now() / 1000) * 9) % (Math.PI * 2)
      },
    }),
  )
  offs.push(registerPresenceView('lift', { pose: liftView }))
  // the activities' chunks load as you walk up to the lodge or the summit
  offs.push(
    prefetchNear([{ x: 320, z: 5 }, { x: 545, z: 0 }], 90, () => {
      prefetchActivity('ski')
      prefetchActivity('lift')
    }),
  )
  return () => offs.forEach((f) => f())
}

export const entry: FeatureEntry = {
  key: 'ski',
  activities: [skiDef, liftDef],
  boot,
  // other skiers' skis (one instanced draw), from the first time you come near Pine Peak or the clearing, where the
  // Glide home lane brings skiers in
  World: lazy(() => import('./RemoteSkis')),
  near: [
    { x: 330, z: 0, r: 300 },
    { x: 0, z: 0, r: 120 },
  ],
}
