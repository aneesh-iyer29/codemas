/**
 * The chairlift ride (ski.md §3.10, build-ski changes 4, 14 and 15). Wait at the yellow line for the next chair (a
 * dial counts it in), sit, and ride the Pine Peak Express up on the shared world clock, so every client sees you on
 * the same chair; at the top you step off over the deck into skiing. "Skip to the top" (Space or the button, from 2 s
 * after boarding) fades and puts you on the deck standing still; "Get off" (Esc or ×) puts you back on the platform
 * before halfway and on the summit deck after. Stepping off the mat before the chair comes calls it off. Nobody rides
 * round a bullwheel.
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { aim, forEachRemote, HudSlot, SkipGlyph, startActivity, useFeatureFrame, worldSec } from '../../activity'
import type { ActivityCtx, ActivityInput, ActivityModule, ActPresence, CameraOut, ExitReason, PoseOut } from '../../activity'
import { touchLayerOn } from '../../activity/input'
import { useGame } from '../../lib/store'
import { useMenu } from '../../ui/Menu'
import { chairPose, DECK_STAND, LIFT_TIMING, nextChair, PLATFORM_EXIT, rideProgress, rideTime, seatPose, UNLOAD_DECK, UNLOAD_HEADING, waitStand } from '../../world/sectors/ski/liftTiming'
import type { LiftParams, SkiParams } from './entry'
import { danglingSkiMatrix } from './gear'

const DEG = Math.PI / 180
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const toast = (title: string) => useGame.getState().toast({ title })
/** A window, the map or the menu is up: skiing can't start yet (and starts standing still once it can, ski.md §3.10). */
const busy = () => {
  const g = useGame.getState()
  return !!g.modal || g.mode === 'map' || useMenu.getState().open
}
/** The avatar faces (−sin yaw, −cos yaw); a chair with heading h travels along (sin h, cos h). */
const riderYaw = (h: number) => h + Math.PI
/** Facing up the line (+x) while waiting; the lodge (−x) after getting off there; Ridge Road after the top. */
const UP_LINE = -Math.PI / 2
const TO_LODGE = Math.PI / 2
const UNLOAD_YAW = Math.atan2(-UNLOAD_HEADING.x, -UNLOAD_HEADING.z)
/** The bar swings down this long after you sit (ski.md §2), starts up this long before the top (§3.10), and takes this long. */
const BAR_DOWN_AT = 2
const BAR_AT = 4
const BAR_TAKES = 1.2
/**
 * While you wait: a camera up the line from the platform, looking back at you. The seats pass about 1.2 m over the
 * platform (the design's "1.25 m above the pad"), so from your own eyes the chair ahead would fill the view; from here
 * you watch yours come round the bullwheel behind you, and the camera settles onto the seat when it scoops you up.
 * Beside the chairs' path and the station's front leg, under its frame.
 */
const WAIT_EYE = new THREE.Vector3(342, 3.4, 14.2)
const waitAt = new THREE.Vector3()
/** Skip appears this long after sitting down (ski.md §7). */
const SKIP_AFTER = 2000
/** The seated eye over the seat, and a hand forward of the hips. */
const EYE_UP = 0.82
const EYE_FWD = 0.06

// ---- state (module-level: one ride at a time) ------------------------------------------------------------------------
type Phase = 'wait' | 'ride' | 'off'
let ctxRef: ActivityCtx<LiftParams> | null = null
let run = 0
let phase: Phase = 'wait'
let chair = 0
let slot = 0
/** World seconds: the wait began, and the chair reaches the yellow line (its ride's zero). */
let waitFrom = 0
let boardAt = 0
let RIDE = 48
let seatedAt = 0
let skipping = false
let skipAsked = false
let firstCam = true
let firstSeat = true
let lookYaw = 0
let lookPitch = 0
let hintUntil = 0
let lastSec = -1
let lastPct = -1
let firstUnload = true
/** At the top with a window up: standing on the deck until it closes. */
let deckWait = false
/** Stepping off the mat calls the wait off, once the stick or keys have been let go (a held key isn't a step). */
let moveArmed = false
/** Where exitPose puts you: back where you waited, the platform's exit side, or the summit deck. */
let off: 'here' | 'lodge' | 'summit' = 'here'
/** The seat over the deck when you stepped off (feet, on the deck's top). */
const stepOff = new THREE.Vector3()
const g4 = [0, 0, 0, 0]
const w4 = [0, 0, 0, 0]
const euler = new THREE.Euler(0, 0, 0, 'YXZ')

/** What the HUD and the rider's rig read: no store updates per frame. */
const view = { seated: false, skip: false, bar: 0 }
const subs = new Set<() => void>()
function setSkip(v: boolean) {
  if (view.skip === v) return
  view.skip = v
  subs.forEach((f) => f())
}
const subscribeSkip = (f: () => void) => {
  subs.add(f)
  return () => void subs.delete(f)
}
const skipShown = () => view.skip

// ---- helpers ----------------------------------------------------------------------------------------------------------

/**
 * A seat on chair c no remote rider has taken (their presence carries chair and seat): `keep` if it is still ours,
 * else the first free one; −1 if both are taken. Two riders who chose the same seat before seeing each other settle
 * it by id: the smaller keeps it.
 */
function freeSlot(c: number, keep = -1): number {
  const me = useGame.getState().profile?.id ?? ''
  const taken = [false, false]
  forEachRemote((id, _pose, r) => {
    const a = r.state.act
    if (a?.k !== 'lift' || a.s !== c || (a.ph !== 0 && a.ph !== 1)) return
    if (a.ph === keep && id > me) return
    taken[a.ph] = true
  })
  if (keep >= 0 && !taken[keep]) return keep
  return !taken[0] ? 0 : !taken[1] ? 1 : -1
}

/** The first chair from `lead` seconds on with a seat free, and the seat (a third rider waits for the following one). */
function chairWithSeat(T: number, lead: number) {
  let n = nextChair(T, lead)
  let s = freeSlot(n.chair)
  for (let k = 0; s < 0 && k < LIFT_TIMING.count; k++) {
    n = nextChair(T, n.wait + 0.1)
    s = freeSlot(n.chair)
  }
  return { chair: n.chair, wait: n.wait, slot: Math.max(0, s) }
}

/** While waiting: keep our seat; if someone else has it, the other one; if both are gone, the following chair. */
function claimSeat(ctx: ActivityCtx<LiftParams>, T: number) {
  const s = freeSlot(chair, slot)
  if (s >= 0) {
    slot = s
    return
  }
  const n = chairWithSeat(T, boardAt - T + 0.1)
  chair = n.chair
  slot = n.slot
  waitFrom = T
  boardAt = T + n.wait
  ctx.setHud({ hint: { text: 'That chair is full. Taking the next one', ring: true } })
}

/** Dev `chair=<i>`: chair i if it is on its way up, else the chair nearest halfway up. */
function chairOnTheWayUp(T: number, want: number) {
  if (want >= 0 && want < LIFT_TIMING.count) {
    const p = rideProgress(want, T)
    if (p >= 0 && p < 0.95) return want
  }
  let best = 0, bd = Infinity
  for (let i = 0; i < LIFT_TIMING.count; i++) {
    const p = rideProgress(i, T)
    if (p >= 0 && p < 1 && Math.abs(p - 0.5) < bd) {
      bd = Math.abs(p - 0.5)
      best = i
    }
  }
  return best
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function look(i: Readonly<ActivityInput>, yawMax: number, pitchMin: number, pitchMax: number) {
  lookYaw = clamp(lookYaw - i.lookDX, -yawMax, yawMax)
  lookPitch = clamp(lookPitch - i.lookDY, pitchMin, pitchMax)
}

function setHint(ctx: ActivityCtx<LiftParams>, text: string | null, secs = 6) {
  ctx.setHud({ hint: text ? { text } : null })
  hintUntil = text ? performance.now() + secs * 1000 : 0
}

function sit(ctx: ActivityCtx<LiftParams>) {
  phase = 'ride'
  seatedAt = performance.now()
  view.seated = true
  lookYaw = lookPitch = 0
  ctx.setRing(null)
  ctx.setHud({ ring: false })
  // the lift has no touch look (FEATURES §2.3: touch 'none'), so a phone just rides
  setHint(ctx, touchLayerOn() ? "Enjoy the view. You'll hop off at the top." : "Look around with the mouse. You'll hop off at the top.")
  hud(ctx, worldSec())
}

/** The capsule: time to the top and the progress line, when either changes. */
function hud(ctx: ActivityCtx<LiftParams>, T: number) {
  const p = clamp((T - boardAt) / RIDE, 0, 1)
  const left = Math.max(0, Math.ceil(RIDE * (1 - p)))
  const pct = Math.round(p * 100)
  if (left === lastSec && pct === lastPct) return
  lastSec = left
  lastPct = pct
  ctx.setHud({ chips: [{ id: 'top', text: `${mmss(left)} to the top` }], progress: p })
}

/**
 * Step off over the deck into skiing (at 2.5 m/s, or standing for a skip). With a window up, stand on the deck until
 * it closes and then ski off standing; on foot at the summit if skiing can't start at all.
 */
async function unload(ctx: ActivityCtx<LiftParams>, v: number) {
  if (phase === 'off') return
  deckSpot(v === 0)
  phase = 'off'
  // a × while skiing loads leaves you on the deck too
  off = 'summit'
  view.seated = false
  setSkip(false)
  ctx.setHud({ chips: [], progress: null, hint: null })
  if (firstUnload) toast('Welcome to the summit. Pick a run.')
  firstUnload = false
  if (busy()) deckWait = true
  else await skiOff(ctx, v)
}

/**
 * Where you come off at the top: your seat's place on the deck when you ski straight off, else beside the chairs'
 * sweep on the deck (DECK_STAND), out of the way of the chairs coming round behind you.
 */
function deckSpot(still: boolean) {
  const top = UNLOAD_DECK.world().top
  if (still) {
    stepOff.set(DECK_STAND.x(slot), top, DECK_STAND.z)
    return
  }
  seatPose(chair, slot, boardAt + RIDE, g4)
  stepOff.set(g4[0], top, g4[2])
}

const skiAtDeck = (v: number): SkiParams => ({ x: +stepOff.x.toFixed(2), z: +stepOff.z.toFixed(2), yaw: +UNLOAD_YAW.toFixed(4), v })

async function skiOff(ctx: ActivityCtx<LiftParams>, v: number) {
  const me = run
  const ok = await startActivity<SkiParams>('ski', skiAtDeck(v))
  if (ok || me !== run || ctxRef !== ctx) return
  // a window opened while skiing loaded: wait for it again; anything else leaves you on foot on the deck
  if (busy()) deckWait = true
  else ctx.end('done')
}

function skip(ctx: ActivityCtx<LiftParams>) {
  skipping = true
  setSkip(false)
  void ctx.transition({ out: 250, hold: 120, in: 250, mid: () => unload(ctx, 0) })
}

/** Called by the HUD's button: handled on the next update, like Space. */
function askSkip() {
  skipAsked = true
}

// ---- the module -------------------------------------------------------------------------------------------------------

const lift: ActivityModule<LiftParams> = {
  enter(ctx) {
    ctxRef = ctx
    run++
    RIDE = rideTime()
    const T = worldSec()
    phase = 'wait'
    skipping = skipAsked = false
    firstCam = firstSeat = true
    lookYaw = lookPitch = 0
    lastSec = lastPct = -1
    off = 'here'
    deckWait = false
    view.seated = false
    view.bar = 1
    setSkip(false)
    const want = ctx.params?.chair
    ctx.setHud({ detail: 'Pine Peak chair' })
    if (want !== undefined && want !== '' && Number.isFinite(Number(want))) {
      // dev: straight onto a chair already on its way up
      chair = chairOnTheWayUp(T, Math.round(Number(want)))
      slot = Math.max(0, freeSlot(chair))
      boardAt = T - rideProgress(chair, T) * RIDE
      sit(ctx)
      return
    }
    const n = chairWithSeat(T, 0.6)
    chair = n.chair
    slot = n.slot
    moveArmed = false
    waitFrom = T
    boardAt = T + n.wait
    ctx.setHud({ hint: { text: 'Chair coming', ring: true } })
    ctx.setRing(0)
  },

  update(ctx, _dt, i) {
    const T = worldSec()
    if (phase === 'wait') {
      // stepping off the mat calls it off (a key still held from walking up doesn't, until it has been let go)
      const push = Math.max(Math.abs(i.moveX), Math.abs(i.moveY))
      if (push < 0.2) moveArmed = true
      else if (moveArmed && push > 0.5) {
        ctx.end('done')
        return
      }
      // every frame up to the one we sit down on: someone else may have chosen our seat
      claimSeat(ctx, T)
      ctx.setRing(clamp(1 - (boardAt - T) / Math.max(0.1, boardAt - waitFrom), 0, 1))
      if (T >= boardAt) sit(ctx)
      return
    }
    if (phase === 'off') {
      if (deckWait && !busy()) {
        deckWait = false
        void skiOff(ctx, 0)
      }
      return
    }
    // up over your head while you sit down, swinging down into view, and up again before the top
    const down = clamp(((performance.now() - seatedAt) / 1000 - BAR_DOWN_AT) / BAR_TAKES, 0, 1)
    view.bar = Math.max(1 - down, clamp((T - (boardAt + RIDE - BAR_AT)) / BAR_TAKES, 0, 1))
    look(i, 110 * DEG, -65 * DEG, 30 * DEG)
    if (hintUntil && performance.now() > hintUntil) setHint(ctx, null)
    const p = (T - boardAt) / RIDE
    if (skipping) return
    const canSkip = performance.now() - seatedAt >= SKIP_AFTER && p < 0.95
    setSkip(canSkip)
    if (canSkip && (i.primaryPressed || skipAsked)) {
      skipAsked = false
      skip(ctx)
      return
    }
    skipAsked = false
    hud(ctx, T)
    if (p >= 1) void unload(ctx, busy() ? 0 : UNLOAD_HEADING.v)
  },

  pose(out: PoseOut) {
    if (phase === 'wait') {
      // beside the line until the chair ahead has gone by, then on the seat's spot (liftTiming.ts waitStand)
      waitStand(slot, boardAt - worldSec(), w4)
      out.pos.set(w4[0], w4[1] + 1.6, w4[2])
      out.yaw = UP_LINE
      out.pitch = 0
      out.pose = 'stand'
    } else if (phase === 'ride') {
      // on the seat (the sit pose has the seat 0.45 over the root); the chair keeps going until you're off it
      seatPose(chair, slot, worldSec(), g4)
      out.pos.set(g4[0], g4[1] - 0.45 + 1.6, g4[2])
      out.yaw = riderYaw(g4[3])
      out.pitch = 0
      out.pose = 'sit'
    } else {
      out.pos.set(stepOff.x, stepOff.y + 1.6, stepOff.z)
      out.yaw = UNLOAD_YAW
      out.pitch = 0
      out.pose = 'stand'
    }
    out.lean = 0
    out.crouch = 0
    out.vel.set(0, 0, 0)
    out.prop = null
  },

  camera(out: CameraOut) {
    if (phase === 'wait') {
      waitStand(slot, boardAt - worldSec(), w4)
      waitAt.set(w4[0] - 0.4, 1.3, w4[2] - 0.35)
      aim(out, WAIT_EYE, waitAt)
      out.fov = 50
      out.near = 0.1
      out.showSelf = true
      if (firstCam) {
        out.blend = 0.5
        firstCam = false
      }
      return true
    }
    // stepping off: the normal eye at the pose
    if (phase !== 'ride') return false
    seatPose(chair, slot, worldSec(), g4)
    const h = g4[3]
    out.pos.set(g4[0] + EYE_FWD * Math.sin(h), g4[1] + EYE_UP, g4[2] + EYE_FWD * Math.cos(h))
    euler.set(lookPitch, riderYaw(h) + lookYaw, 0, 'YXZ')
    out.quat.setFromEuler(euler)
    out.fov = 72
    out.near = 0.08
    out.showSelf = false
    if (firstSeat) {
      out.blend = 0.35
      firstSeat = false
    }
    return true
  },

  presence(out: ActPresence) {
    out.k = 'lift'
    // standing at the top (a window up): no chair or seat, so others draw you where you stand and nobody counts the
    // seat as taken (entry.ts liftView, freeSlot)
    if (phase === 'off') {
      out.ph = 2
      return
    }
    out.s = chair
    out.ph = slot
  },

  requestExit() {
    return true
  },

  exit(reason: ExitReason) {
    const ctx = ctxRef
    const wasRiding = phase === 'ride'
    view.seated = false
    deckWait = false
    setSkip(false)
    ctx?.setRing(null)
    if (reason === 'replaced' || !ctx) {
      // a skip's fade runs its mid after this: nothing may start from this ride any more
      phase = 'off'
      return
    }
    if (wasRiding) {
      // Get off: back to the platform before halfway; after it, onto the summit deck as at the top (ski.md §3.10),
      // skis on and standing still once the fade is dark
      const p = (worldSec() - boardAt) / RIDE
      let mid: (() => Promise<void> | undefined) | undefined
      if (p < 0.5) {
        off = 'lodge'
        toast('Back at the lodge')
      } else {
        deckSpot(true)
        off = 'summit'
        toast("You're at the summit")
        if (reason === 'button' || reason === 'escape') {
          const params = skiAtDeck(0)
          mid = () => (busy() ? undefined : startActivity<SkiParams>('ski', params).then(() => {}))
        }
      }
      phase = 'off'
      void ctx.transition({ out: 220, hold: 100, in: 260, mid })
    } else if (off === 'summit' && phase === 'off') toast("You're at the summit")
  },

  exitPose() {
    if (off === 'lodge') return { pos: new THREE.Vector3(PLATFORM_EXIT.x, PLATFORM_EXIT.y, PLATFORM_EXIT.z), yaw: TO_LODGE }
    if (off === 'summit') return { pos: stepOff.clone(), yaw: UNLOAD_YAW }
    waitStand(slot, boardAt - worldSec(), w4)
    return { pos: new THREE.Vector3(w4[0], w4[1], w4[2]), yaw: UP_LINE }
  },

  Hud: LiftHud,
  World: LiftRig,
}
export default lift

/** dev: `__codemas.lift.state()` */
export function liftState() {
  const T = worldSec()
  return { phase, chair, slot, progress: Math.round(((T - boardAt) / RIDE) * 1000) / 1000, ride: Math.round(RIDE * 10) / 10, waitLeft: phase === 'wait' ? Math.round((boardAt - T) * 10) / 10 : 0, skip: view.skip, bar: Math.round(view.bar * 100) / 100 }
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  const dev = (w.__codemas ??= {})
  // look(yawDeg, pitchDeg): turn the seated head for shots (the next mouse move carries on from there)
  dev.lift = {
    state: liftState,
    skip: askSkip,
    look: (y: number, p: number) => {
      lookYaw = y * DEG
      lookPitch = p * DEG
    },
  }
}

// ---- HUD: the skip button -------------------------------------------------------------------------------------------

function LiftHud() {
  const shown = useSyncExternalStore(subscribeSkip, skipShown, skipShown)
  if (!shown) return null
  return (
    <HudSlot name="dock">
      <style>{CSS}</style>
      <div className="lift-skip-row">
        <button type="button" className="btn lift-skip lg lg-thick lg-sheen lg-lens lg-capsule" onClick={askSkip}>
          <SkipGlyph size={18} />
          <span>Skip to the top</span>
          {!touchLayerOn() && <kbd>Space</kbd>}
        </button>
      </div>
    </HudSlot>
  )
}
// the dock is a full-width bottom sheet on touch and in narrow windows: keep the button centred, off the edge
const CSS = `
.lift-skip-row { display: flex; justify-content: center; pointer-events: none; }
@media (pointer: coarse), (max-width: 899px) { .lift-skip-row { padding: 0 16px 16px; } }
.lift-skip { pointer-events: auto; height: 44px; padding: 0 14px 0 16px; display: inline-flex; align-items: center; gap: 8px; }
.lift-skip kbd { font: inherit; font-size: 12px; line-height: 1; padding: 4px 6px; border-radius: 6px; background: rgb(255 255 255 / 0.5); box-shadow: inset 0 0 0 1px rgb(30 34 50 / 0.12); }
`

// ---- World: the rider's lowered bar and dangling skis (drawn only while seated) ----------------------------------------

/** The bar: a lap bar 0.8 m under the hinge and 0.65 forward, with its two arms (chair-local, hinge at the origin). */
function barGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const cross = new THREE.BoxGeometry(1.5, 0.05, 0.05)
  cross.translate(0, -0.8, 0.65)
  parts.push(cross)
  const L = Math.hypot(0.8, 0.65)
  for (const s of [-1, 1]) {
    const arm = new THREE.BoxGeometry(0.045, L, 0.045)
    arm.rotateX(Math.atan2(-0.65, 0.8))
    arm.translate(s * 0.74, -0.4, 0.325)
    parts.push(arm)
  }
  // the footrest under the skis' bindings, hung from the lap bar
  const foot = new THREE.BoxGeometry(0.9, 0.04, 0.24)
  foot.translate(0, -1.78, 1.0)
  parts.push(foot)
  for (const s of [-1, 1]) {
    const strut = new THREE.BoxGeometry(0.035, 0.98, 0.035)
    strut.translate(s * 0.42, -1.29, 0.82)
    parts.push(strut)
  }
  return merge(parts)
}

function merge(parts: THREE.BufferGeometry[]) {
  let n = 0, ni = 0
  for (const g of parts) {
    n += g.attributes.position.count
    ni += g.index!.count
  }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx = new Uint32Array(ni)
  let o = 0, oi = 0
  for (const g of parts) {
    pos.set(g.attributes.position.array as Float32Array, o * 3)
    nor.set(g.attributes.normal.array as Float32Array, o * 3)
    const src = g.index!.array
    for (let k = 0; k < src.length; k++) idx[oi + k] = src[k] + o
    o += g.attributes.position.count
    oi += src.length
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  out.computeBoundingSphere()
  return out
}

const _m = new THREE.Matrix4()
const s4 = [0, 0, 0, 0]

function LiftRig() {
  const root = useRef<THREE.Group>(null)
  const bar = useRef<THREE.Group>(null)
  const skis = useRef<THREE.InstancedMesh>(null)
  const res = useMemo(
    () => ({
      bar: barGeometry(),
      steel: new THREE.MeshStandardMaterial({ color: '#aab3bd', roughness: 0.45, metalness: 0.6 }),
      box: new THREE.BoxGeometry(1, 1, 1),
      red: new THREE.MeshStandardMaterial({ color: '#d8323f', roughness: 0.5 }),
    }),
    [],
  )
  useEffect(
    () => () => {
      res.bar.dispose()
      res.steel.dispose()
      res.box.dispose()
      res.red.dispose()
    },
    [res],
  )
  useFeatureFrame(() => {
    const g = root.current
    if (!g) return
    const on = view.seated && phase === 'ride'
    g.visible = on
    if (skis.current) skis.current.visible = on
    if (!on) return
    // the chair's own frame (Lifts.tsx hangs the art 0.05 m under the grip point)
    chairPose(chair, worldSec(), g4)
    g.position.set(g4[0], g4[1] + 0.05, g4[2])
    g.rotation.set(0, g4[3], 0)
    if (bar.current) {
      // down over the lap, then up over the head for the last BAR_AT seconds (the chair's raised bar takes over)
      bar.current.rotation.x = -2.0 * view.bar
      bar.current.visible = view.bar < 0.98
    }
    const sk = skis.current
    if (sk) {
      // two skis hanging off the rider's boots, tips down, placed as other riders' are (gear.ts), in world space
      seatPose(chair, slot, worldSec(), s4)
      for (let k = 0; k < 2; k++) sk.setMatrixAt(k, danglingSkiMatrix(_m, k ? 1 : -1, s4[0], s4[1], s4[2], riderYaw(s4[3])))
      sk.instanceMatrix.needsUpdate = true
    }
  }, 0)
  return (
    <>
      <group ref={root} visible={false} name="lift-rider">
        <group ref={bar} position={[0, -1.72, 0.2]}>
          <mesh geometry={res.bar} material={res.steel} />
        </group>
      </group>
      <instancedMesh ref={skis} args={[res.box, res.red, 2]} name="lift-rider-skis" visible={false} frustumCulled={false} />
    </>
  )
}
