/**
 * The geyser activity (springs.md §3.3–3.5 and §3.11, build-springs.md 1, 2 and 6), a motor activity. The Great
 * Geyser throws you up its column on the shared curve, the parasol opens at the apex and you glide down: steer, fold,
 * open it again, or land. Touching down ends it ('done'). Esc in the air lands you gently first; the × never waits
 * (a quick fade to the ground under you).
 *
 * The flight is flight.ts's, stepped at 120 Hz (FlightSim) and synced to the body every frame: the body slides once a
 * frame by what the steps moved, so the ride holds to `ascentY` at any frame rate. Velocity that a wall or a roof took
 * is dropped the next frame, and a roof ends the push. One chase camera follows the whole flight with your own avatar
 * drawn (`showSelf`), posed by the presence view from `presence()`; the parasol in its hand is the module's World.
 */
import * as THREE from 'three'
import { aim, damp, fadeTeleport, findStandSpot, kernel, prefersReducedMotion, touchLayerOn, worldNow, worldSec, wrapAngle } from '../../activity'
import type { ActivityCtx, ActivityInput, ActivityModule, ActPresence, CameraOut, ExitReason, HudPatch, MotorFrame } from '../../activity'
import { player } from '../../lib/runtime'
import { groundHeight } from '../../world/shape'
import { sectorOf } from '../../world/sectors/frame'
import type { GeyserParams } from './defs'
import { FlightSim, openParasol, type FlightInput } from './flight'
import GeyserHud, { writeSpray } from './GeyserHud'
import GeyserWorld from './GeyserWorld'
import { asks, live, phys, setHudView } from './live'
import { holdEndOf, leanOf } from './presence'
import { GREAT, nearestSafe, onDisc } from './sites'
import { geyserState, geyserT, GLIDE, PH, RIDE, type Phase } from './tuning'

/** The eye convention: feet + 1.6 m. */
const EYE = 1.6
/** Seconds the body settles after touchdown (the parasol folds, the camera dips), unless you move first. */
const SETTLE = 0.3
/** How long a start waits for its teleport onto the vent, and how late a ride may start before it restarts from τ 0. */
const WAIT_MAX = 3
const LATE_MAX = 0.12
/** The look's pitch range in the chase camera. */
const PITCH_MIN = -1.2
const PITCH_MAX = 0.9
/** Exits that leave the air at once behind a fade (build-springs.md 2); the rest place you where you are. */
const STAY: ReadonlySet<ExitReason> = new Set<ExitReason>(['done', 'teleport', 'replaced', 'signout'])

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const toward = (v: number, t: number, step: number) => (v < t ? Math.min(t, v + step) : Math.max(t, v - step))
const num = (v: unknown, d: number) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? n : d
}

// ---- the run's state (one geyser run at a time) ----------------------------------------------------------------------
const sim = new FlightSim()
const f = sim.f
const inp: FlightInput = { sx: 0, sz: 0, sink: GLIDE.sink, clear: Infinity }
let ctxRef: ActivityCtx<GeyserParams> | null = null
let exited = false
/** The vent ridden (presence `s`), −1 for a catch. */
let ventIdx = -1
/** The ride's strength, for a start still on its way to the vent. */
let pendingS = 1
/** When the current phase began (`worldNow()` ms): presence `t0`. */
let phaseT0 = 0
let lastPh: Phase = PH.glide
let waitT = 0
let downT = 0
/** The camera's touchdown dip (m). */
let dip = 0
/** Slides asked this run: `grounded` and `hitCeiling` mean nothing before the first. */
let slides = 0
const prevFeet = new THREE.Vector3()
const lastDisp = new THREE.Vector3()
let lastDt = 0
const disp = new THREE.Vector3()
let stuckY = 0
let stuckT = 0
let escAt = -Infinity
let exitSpot: THREE.Vector3 | null = null
let exitYaw = 0
/** The last input's steering, for the camera's roll and the parasol's tilt. */
let moveX = 0
let moveY = 0
// hints (springs.md §7.2): the first two flights, 6 s from the pop or 2 s after the first steering
let hintsOn = false
let hintKey = ''
let hintUntil = 0
let steeredAt = -1
let folded = false
let detail = ''
// the chase camera
let fov = 72
let roll = 0
let dist = 6.5
const T = new THREE.Vector3()
const C = new THREE.Vector3()
const L = new THREE.Vector3()
const dir = new THREE.Vector3()
const nArr = [100]

const PHASE_DETAIL: Record<number, string> = { [PH.ride]: 'Rising', [PH.hop]: 'Rising', [PH.glide]: 'Gliding', [PH.fold]: 'Folded', [PH.land]: 'Landing' }

// ---- rays ------------------------------------------------------------------------------------------------------------
type Ray = InstanceType<NonNullable<typeof phys.rapier>['Ray']>
let downRay: Ray | null = null
let camRay: Ray | null = null

/** Metres of air under feet at (x, y, z): a ray down through Rapier's world, else the terrain. */
export function airBelow(x: number, y: number, z: number): number {
  const w = phys.world
  const R = phys.rapier
  if (w && R) {
    downRay ??= new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
    downRay.origin.x = x
    downRay.origin.y = y + 0.1
    downRay.origin.z = z
    // the player's own capsule is kinematic: skipped, with every sensor
    const hit = w.castRay(downRay, 400, true, R.QueryFilterFlags.EXCLUDE_SENSORS | R.QueryFilterFlags.EXCLUDE_KINEMATIC)
    if (hit) return Math.max(0, hit.timeOfImpact - 0.1)
  }
  return Math.max(0, y - groundHeight(x, z))
}

/** Pulls the camera at `c` in toward `t` when something solid stands between them. */
function pullIn(t: THREE.Vector3, c: THREE.Vector3) {
  const w = phys.world
  const R = phys.rapier
  if (!w || !R) return
  const dx = c.x - t.x
  const dy = c.y - t.y
  const dz = c.z - t.z
  const d = Math.hypot(dx, dy, dz)
  if (d < 0.5) return
  camRay ??= new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })
  camRay.origin.x = t.x
  camRay.origin.y = t.y
  camRay.origin.z = t.z
  camRay.dir.x = dx / d
  camRay.dir.y = dy / d
  camRay.dir.z = dz / d
  const hit = w.castRay(camRay, d, true, R.QueryFilterFlags.EXCLUDE_SENSORS | R.QueryFilterFlags.EXCLUDE_KINEMATIC)
  if (!hit) return
  const k = Math.max(0.4, hit.timeOfImpact - 0.35) / d
  c.set(t.x + dx * k, t.y + dy * k, t.z + dz * k)
}

// ---- phases ------------------------------------------------------------------------------------------------------------
function beginRide(x: number, y: number, z: number, t0: number, s: number) {
  const now = worldNow()
  // a start that came late (a slow load) climbs from the bottom rather than jumping up the curve
  if (!(now - t0 >= 0 && now - t0 <= LATE_MAX * 1000)) t0 = now
  live.mode = 'fly'
  f.ph = PH.ride
  f.tau = (now - t0) / 1000
  f.vs = RIDE.vs * s
  // the push ends at the column's drawn top: its full height, or lower for a launch late in the window
  f.t2 = holdEndOf(s, t0)
  f.baseY = y
  f.ax = GREAT.x
  f.az = GREAT.z
  f.nx = f.nz = 0
  f.air = 0
  f.x = x
  f.y = y
  f.z = z
  f.vx = f.vz = f.vy = 0
  live.base = y
  live.s = s
  live.t0 = t0
  live.t2 = f.t2
  phaseT0 = t0
  lastPh = PH.ride
  stuckY = y
  stuckT = performance.now()
  onPhase()
}

/** After a phase change: presence's t0, the pose, the HUD. */
function onPhase() {
  live.ph = f.ph
  live.pose = f.ph === PH.ride || f.ph === PH.hop ? 'ride' : f.ph === PH.glide ? 'glide' : 'fold'
  if (f.ph === PH.glide && hintUntil === 0) hintUntil = performance.now() + 6000
  if (f.ph === PH.fold) folded = true
  if (f.ph === PH.land) setHudView({ land: false })
  const d = PHASE_DETAIL[f.ph] ?? ''
  if (d !== detail) {
    detail = d
    ctxRef?.setHud({ detail: d })
  }
}

function beginLand() {
  if (live.mode !== 'fly' || f.ph === PH.land) return
  f.ph = PH.land
}

function touchdown() {
  live.mode = 'down'
  downT = 0
  // a hard landing (a fold) dips the camera (springs.md §3.5)
  dip = f.vy < -GLIDE.landVy - 0.5 ? 0.18 : 0
  f.vx = f.vz = f.vy = 0
  live.vx = live.vy = live.vz = 0
  live.pose = 'fold'
  setHudView({ land: false })
  hintKey = 'down'
  ctxRef?.setHud({ hint: null })
}

// ---- the hints -----------------------------------------------------------------------------------------------------
/**
 * springs.md §7.2: on the first two flights, the intro for 6 s after the pop (or until 2 s after you first steer), and
 * while folded, how to open again. On a phone the framework labels the action button with the hint, so these lead
 * with the tap; outside them the button has no name of its own yet (requests.md: springs-action-label), and no pill
 * sits on the open canopy, which the chase camera frames where a phone's hint goes.
 */
function hints(ctx: ActivityCtx<GeyserParams>, now: number, i: Readonly<ActivityInput>) {
  const touch = touchLayerOn() || i.touch
  let key = ''
  let hint: HudPatch['hint'] = null
  if (live.mode === 'fly' && hintsOn) {
    if (f.ph === PH.fold) {
      key = touch ? 't-open' : 'k-open'
      hint = touch ? { text: 'Tap to open the parasol again' } : { key: 'Space', text: 'opens it again' }
    } else if (f.ph === PH.glide && !folded && now < hintUntil && (steeredAt < 0 || now < steeredAt + 2000)) {
      key = touch ? 't-intro' : 'k-intro'
      hint = touch ? { text: 'Tap to fold and drop faster. The stick steers.' } : { key: 'Space', text: 'folds the parasol. Steer with W A S D.' }
    }
  }
  if (key === hintKey) return
  hintKey = key
  ctx.setHud({ hint })
}

// ---- the module ------------------------------------------------------------------------------------------------------
const mod: ActivityModule<GeyserParams> = {
  enter(ctx) {
    ctxRef = ctx
    exited = false
    exitSpot = null
    sim.reset()
    live.on = true
    live.steps = 0
    live.spray = 0
    live.open = 0
    live.lean = live.tilt = 0
    slides = 0
    lastDt = 0
    waitT = downT = dip = 0
    escAt = -Infinity
    moveX = moveY = 0
    inp.clear = Infinity
    asks.land = false
    hintKey = ''
    hintUntil = 0
    steeredAt = -1
    folded = false
    detail = ''
    fov = 72
    roll = 0
    dist = 6.5
    // the hints: the first two flights on this device
    const flights = kernel.kv.read<number>('springs:flights', 0)
    const n = typeof flights === 'number' && Number.isFinite(flights) ? flights : 0
    hintsOn = n < 2
    kernel.kv.write('springs:flights', n + 1)

    const p = ctx.params ?? {}
    const x = player.pos.x
    const y = player.pos.y - EYE
    const z = player.pos.z
    stuckY = y
    stuckT = performance.now()
    if (String(p.phase ?? '') === 'glide') {
      // a fall's catch: the parasol opens where you are, with the fall's speed
      ventIdx = -1
      live.mode = 'fly'
      openParasol(f)
      f.x = x
      f.y = y
      f.z = z
      f.vx = clamp(num(p.vx, 0), -12, 12)
      f.vz = clamp(num(p.vz, 0), -12, 12)
      f.vy = clamp(num(p.vy, 0), -GLIDE.foldMax, 0)
      phaseT0 = worldNow()
      lastPh = PH.glide
      onPhase()
    } else {
      ventIdx = GREAT.index
      const st = geyserState(geyserT(worldSec()))
      let s = num(p.s, NaN)
      if (!(s > 0.5 && s <= 1)) s = st.launch > 0 ? st.launch : 1
      const t0 = num(p.t0, worldNow())
      if (onDisc(x, y, z)) beginRide(x, y, z, t0, s)
      else {
        // a dev start away from the vent: onto it first, then up from there
        live.mode = 'wait'
        pendingS = s
        f.ph = PH.ride
        lastPh = PH.ride
        live.ph = PH.ride
        live.pose = 'ride'
        ctx.teleport(new THREE.Vector3(GREAT.x, GREAT.floor, GREAT.z), player.yaw)
      }
    }
    setHudView({ land: live.mode !== 'down' })
  },

  update(ctx, dt, i) {
    // the look: motor activities turn the player themselves
    player.yaw = wrapAngle(player.yaw - i.lookDX)
    player.pitch = clamp(player.pitch - i.lookDY, PITCH_MIN, PITCH_MAX)
    moveX = i.moveX
    moveY = i.moveY
    const now = performance.now()
    if (live.mode === 'down') {
      downT += dt
      live.open = Math.max(0, live.open - dt / SETTLE)
      // walking away cuts the settle short
      if (downT >= SETTLE || Math.hypot(i.moveX, i.moveY) > 0.15 || i.primaryPressed) ctx.end('done')
      return
    }
    if (live.mode !== 'fly') return
    const land = asks.land || i.secondaryPressed
    asks.land = false
    if (land) beginLand()
    else if (i.primaryPressed) {
      if (f.ph === PH.glide) f.ph = PH.fold
      else if (f.ph === PH.fold) f.ph = PH.glide
    }
    if (f.ph !== lastPh) {
      lastPh = f.ph
      phaseT0 = worldNow()
      onPhase()
    }
    const gliding = f.ph === PH.glide || f.ph === PH.fold
    if (steeredAt < 0 && gliding && Math.hypot(i.moveX, i.moveY) > 0.2) steeredAt = now
    // the canopy pops open over 0.35 s in the glide and furls in 0.3 s for a fold or Land
    const open = f.ph === PH.glide ? 1 : 0
    live.open = toward(live.open, open, (open ? 1 / GLIDE.pop : 1 / 0.3) * dt)
    live.tilt = damp(live.tilt, gliding ? -i.moveY * 0.1 : 0, 6, dt)
    hints(ctx, now, i)
  },

  motor(m: MotorFrame) {
    const dt = m.dt
    if (live.mode === 'wait') {
      m.hold()
      waitT += dt
      if (onDisc(m.feet.x, m.feet.y, m.feet.z)) beginRide(m.feet.x, m.feet.y, m.feet.z, worldNow(), pendingS)
      else if (waitT > WAIT_MAX) ctxRef?.end('done')
      return
    }
    if (live.mode === 'down') {
      m.hold()
      return
    }
    // what last frame's slide delivered: a wall keeps the velocity that got through, a roof ends the push
    if (slides > 0 && lastDt > 0) {
      const want = Math.hypot(lastDisp.x, lastDisp.z)
      const got = Math.hypot(m.feet.x - prevFeet.x, m.feet.z - prevFeet.z)
      if (want > 1e-3 && got < want * 0.9) {
        const k = got / want
        f.vx *= k
        f.vz *= k
      }
      if ((f.ph === PH.ride || f.ph === PH.hop) && m.hitCeiling) {
        openParasol(f)
        f.vy = 0
      }
    }
    f.x = m.feet.x
    f.y = m.feet.y
    f.z = m.feet.z
    // touchdown: on the ground after the last slide, not rising
    if (slides > 1 && m.grounded && f.ph !== PH.ride && f.ph !== PH.hop && f.vy <= 0) {
      live.x = f.x
      live.y = f.y
      live.z = f.z
      touchdown()
      m.hold()
      return
    }
    // steering: the input turned by the camera (the look's yaw)
    const yaw = player.yaw
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    let sx = -s * m.input.moveY + c * m.input.moveX
    let sz = -c * m.input.moveY - s * m.input.moveX
    const sl = Math.hypot(sx, sz)
    if (sl > 1) {
      sx /= sl
      sz /= sl
    }
    inp.sx = sx
    inp.sz = sz
    inp.sink = sectorOf(f.x, f.z) === 7 ? GLIDE.sink : GLIDE.sinkOutside
    const rising = f.ph === PH.ride || f.ph === PH.hop
    live.clear = inp.clear = rising ? Infinity : airBelow(f.x, f.y, f.z)
    const x0 = f.x
    const y0 = f.y
    const z0 = f.z
    // the climb keeps the world clock's time from its t0, as every other client draws it
    live.steps += sim.frame(dt, inp, rising ? (worldNow() - live.t0) / 1000 : undefined)
    disp.set(f.x - x0, f.y - y0, f.z - z0)
    prevFeet.copy(m.feet)
    lastDisp.copy(disp)
    lastDt = dt
    m.slide(disp)
    slides++
    if (f.ph !== lastPh) {
      lastPh = f.ph
      // the ride's apex: the glide's t0 is now
      phaseT0 = worldNow()
      onPhase()
    }
    live.tau = f.tau
    live.x = f.x
    live.y = f.y
    live.z = f.z
    live.vx = f.vx
    live.vy = f.vy
    live.vz = f.vz
    live.lean = f.ph === PH.glide || f.ph === PH.fold ? leanOf(f.vx, f.vz, yaw) : 0
    // never trapped (§3.11): airborne with almost no vertical motion for 1.5 s ends it, and walking takes over. Not
    // while pushed: a push only stalls while the world clock does (a correction back, a dev freeze), and resumes with it
    const now = performance.now()
    if (rising || Math.abs(m.feet.y - stuckY) > 0.05) {
      stuckY = m.feet.y
      stuckT = now
    } else if (now - stuckT > GLIDE.stuckTime * 1000) ctxRef?.end('done')
  },

  camera(out: CameraOut, dt: number) {
    const rm = prefersReducedMotion()
    const rising = live.mode !== 'down' && (f.ph === PH.ride || f.ph === PH.hop)
    const inColumn = rising && live.mode === 'fly' && f.ph === PH.ride && f.tau < f.t2
    // the view widens on the ride, settles in the glide; reduced motion moves it 4° at most
    let want = rising ? RIDE.fov : live.mode === 'down' ? 76 : f.ph === PH.fold ? 84 : GLIDE.fov
    if (rm) want = 72 + clamp(want - 72, -4, 4)
    fov = damp(fov, want, 10, dt)
    dist = damp(dist, rising ? 7.5 : 6.5, 3, dt)
    // behind and above the rider, looking where you look
    T.set(player.pos.x, player.pos.y - EYE + 1.5, player.pos.z)
    if (live.mode === 'down' && dip > 0 && !rm) T.y -= dip * Math.sin(Math.min(1, downT / SETTLE) * Math.PI)
    const p = clamp(player.pitch, PITCH_MIN, PITCH_MAX)
    const yaw = player.yaw
    dir.set(-Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p))
    C.copy(T).addScaledVector(dir, -dist)
    C.y += 1.0
    pullIn(T, C)
    const gy = groundHeight(C.x, C.z) + 0.4
    if (C.y < gy) C.y = gy
    L.copy(T).addScaledVector(dir, 4)
    // a roll into the turn and a nod with forward and back in the glide; a shake in the column
    const gliding = live.mode === 'fly' && (f.ph === PH.glide || f.ph === PH.fold)
    roll = damp(roll, gliding && !rm ? -moveX * GLIDE.roll : 0, 4, dt)
    if (gliding && !rm) L.y -= moveY * GLIDE.pitch * 4
    let shake = 0
    if (inColumn && !rm) {
      const t = performance.now() / 1000
      shake = RIDE.shake * 0.5 * (Math.sin(t * 47.3) + Math.sin(t * 31.7 + 1.3))
      L.y += shake * 4
    }
    aim(out, C, L, roll + shake)
    out.fov = fov
    out.showSelf = true
    out.blend = 0.45
    // the spray's mist at the screen's edges while you're in the column (half with reduced motion)
    live.spray = damp(live.spray, inColumn ? (rm ? 0.27 : 0.55) : 0, inColumn ? 8 : 3, dt)
    writeSpray(live.spray)
    return true
  },

  presence(out: ActPresence) {
    out.ph = live.mode === 'down' ? PH.land : f.ph
    out.s = ventIdx >= 0 ? ventIdx : undefined
    out.t0 = live.mode === 'wait' ? undefined : phaseT0
    if (live.mode !== 'down' && f.ph === PH.ride) {
      nArr[0] = Math.round(live.s * 100)
      out.n = nArr
    } else out.n = undefined
  },

  requestExit() {
    if (live.mode !== 'fly') return true
    // on the ground, or about to be: leave
    if (f.ph !== PH.ride && f.ph !== PH.hop && live.clear < 0.4) return true
    const now = performance.now()
    // landing already: a second Esc within 4 s leaves at once (behind the ×'s fade)
    if (f.ph === PH.land) {
      const quick = now - escAt < 4000
      escAt = now
      return quick
    }
    beginLand()
    escAt = now
    return false
  },

  exit(reason: ExitReason) {
    if (exited) return
    exited = true
    // left in the air (the ×, a second Esc, a cinematic…): a quick fade to the ground under you
    if (live.mode === 'fly' && !STAY.has(reason)) {
      const x = player.pos.x
      const y = player.pos.y - EYE
      const z = player.pos.z
      const below = airBelow(x, y, z)
      if (below > 0.6) {
        const cands = [new THREE.Vector3(x, y - below, z), new THREE.Vector3(x, groundHeight(x, z), z)]
        let spot = findStandSpot(cands, { radius: 6, facing: player.yaw })
        if (!spot) {
          const safe = nearestSafe(x, z)
          spot = new THREE.Vector3(safe.x, safe.y, safe.z)
        }
        exitSpot = spot
        exitYaw = player.yaw
        void fadeTeleport(spot, player.yaw, { ms: 600 })
      }
    }
    live.on = false
    live.mode = 'fly'
    live.spray = 0
    writeSpray(0)
    setHudView({ land: false })
    asks.land = false
    ctxRef = null
  },

  exitPose() {
    return exitSpot ? { pos: exitSpot.clone(), yaw: exitYaw } : null
  },

  Hud: GeyserHud,
  World: GeyserWorld,
}

export default mod
