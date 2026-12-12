/**
 * The `ski` activity (ski.md §1–3, build-ski.md): pose movement, the physics in update() through a 120 Hz Substepper,
 * one Rapier ball sweep per substep for obstacles, the behind and first-person cameras, the HUD speed, crashes and
 * recovery, the edge of Pine Peak, the clearing stop and the gentle Esc (a skid stop of at most 0.6 s).
 *
 * Starting points (params, strings from `?activity=ski&…` or values from code):
 * - `run` (snowberry | summit | ibex | ridge | home) and `at` (metres down that route, default 0), `v` (m/s);
 * - `x`, `z` (feet), `yaw`, `v`: an exact place (the chairlift's unload uses these);
 * - nothing: where the player stands, facing their way ("Put on skis").
 */
import * as THREE from 'three'
import type { Ball } from '@dimforge/rapier3d-compat'
import { aim, colliderTag, damp, getSetting, input, prefersReducedMotion, sfx, setSetting, springDamp, Substepper } from '../../activity'
import type { ActivityCtx, ActivityInput, ActivityModule, ActPresence, CameraOut, ExitReason, PoseOut } from '../../activity'
import { touchLayerOn } from '../../activity/input'
import { player } from '../../lib/runtime'
import { useGame } from '../../lib/store'
import { mogulHeight } from '../../world/sectors/ski/moguls'
import { ringLength, ringR } from '../../world/rail/route'
import { CONSIST, CROSSINGS, railNow, TRAINS, trainState, type TrainState } from '../../world/rail/timetable'
import { UNLOAD_DECK } from '../../world/sectors/ski/liftTiming'
import type { SkiParams } from './entry'
import { createSki, EV, placeSki, stepSki, type Caster, type CastHit, type SkiInput, type SkiState } from './physics'
import { isRouteId, nearestOnRoute, route, routePoint, type RouteId } from './routes'
import { phys, rig, SkiRig, SNOW_TO_ROOT } from './SkiRig'
import { rootDrop } from './gear'
import { setPatches, surfaceHeight } from './surface'
import { SKI } from './tuning'

const EYE = 1.6
const DEG = Math.PI / 180
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const num = (v: unknown, d: number) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? n : d
}

/** The stop floor in the clearing (build-ski change 11): 3 m outside the bollards at r 47.2, or 3 m before the first centreline collider. */
const STOP_FLOOR = 50.2
/** Stopped this long (below 0.3 m/s) in the clearing, the skis come off. */
const { stopIdle: STOP_IDLE, stopSpeed: STOP_SPEED } = SKI.clearing

// ---- state (one skier at a time) -----------------------------------------------------------------------------------
let S: SkiState | null = null
const sub = new Substepper(1 / SKI.substep, 8)
const inp: SkiInput = { steer: 0, throttle: 0, pop: false, crouch: false }
let ctxRef: ActivityCtx<SkiParams> | null = null
/** steering after the keyboard's smoothing (τ 0.12 s); the touch stick is analog and goes straight through */
let steerS = 0
/** the skier before and after the last substep, for the pose between them */
const prev = new THREE.Vector3()
const curr = new THREE.Vector3()
let alpha = 0
let ev = 0
/** the mogul bob under the skis, eased */
let bob = 0
let landSquash = 0
let stillT = 0
let leaving: 'outside' | 'escape' | null = null
let leaveT = 0
let tumbleSpin = 0
let crashedOnce = false
let laneHinted = false
let hintUntil = 0
let hudLabel = ''
let hudN = -1
let hudAt = 0
let windAt = 0
let units: 'mph' | 'kmh' = 'mph'
let startedFar = false
const presN = [0, 0, 0]

// camera
let cam: 'behind' | 'first' = 'behind'
let camFresh = true
const cx = { x: 0, v: 0 }, cy = { x: 0, v: 0 }, cz = { x: 0, v: 0 }
let orbitYaw = 0
let orbitPitch = 0
let lookYaw = 0
let lookPitch = 0
let lookIdle = 9
let fovS = 70
let shakeT = 0
let shakeAmp = 0
let hdgX = 0
let hdgZ = -1
const eye = new THREE.Vector3()
const target = new THREE.Vector3()
const euler = new THREE.Euler(0, 0, 0, 'YXZ')

/** Where the clearing's ramp must have stopped the skier by (found once per page, at the first frame with Rapier). */
let firstHit: number | null = null
let stopMin = STOP_FLOOR
let searched = false

// ---- Rapier: the obstacle sweep and the clearing's centreline search ----------------------------------------------
const shapePos = { x: 0, y: 0, z: 0 }
const shapeVel = { x: 0, y: 0, z: 0 }
const ROT = { x: 0, y: 0, z: 0, w: 1 }
let ball: Ball | null = null
/** Snow and the park's kickers and rails are ridden, not hit. */
const solid = (c: { handle: number }) => {
  const t = colliderTag(c.handle)
  return t !== 'ground' && t !== 'rideable'
}
const caster: Caster = (x, y, z, dx, dy, dz, out: CastHit) => {
  const w = phys.world, R = phys.rapier
  if (!w || !R) return false
  ball ??= new R.Ball(SKI.hit.radius)
  shapePos.x = x
  shapePos.y = y
  shapePos.z = z
  shapeVel.x = dx
  shapeVel.y = dy
  shapeVel.z = dz
  const hit = w.castShape(shapePos, ROT, shapeVel, ball, 0, 1, false, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, solid)
  if (!hit) return false
  out.toi = hit.time_of_impact
  // normal1 is the obstacle's outward normal at the contact, in world axes (rapier casts against the colliders as
  // the first shape); it faces back along our motion, and is turned to if a degenerate contact says otherwise
  const n = hit.normal1
  const k = n.x * dx + n.y * dy + n.z * dz > 0 ? -1 : 1
  out.nx = n.x * k
  out.ny = n.y * k
  out.nz = n.z * k
  return true
}

/** build-ski change 11: one cast along the centreline (|lat| ≤ 1.5) from r 90 inward, for the first collider. */
function searchClearing() {
  const w = phys.world, R = phys.rapier
  if (searched || !w || !R) return
  searched = true
  const box = new R.Cuboid(0.1, 0.8, 1.5)
  const y = surfaceHeight(90, 0) + 1.0
  const hit = w.castShape({ x: 90, y, z: 0 }, ROT, { x: -90, y: 0, z: 0 }, box, 0, 1, true, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, solid)
  firstHit = hit ? 90 - 90 * hit.time_of_impact - 0.1 : null
  stopMin = Math.max(STOP_FLOOR, firstHit !== null ? firstHit + 3 : 0)
}

// ---- helpers ---------------------------------------------------------------------------------------------------------
const toast = (title: string) => useGame.getState().toast({ title })
/** A phone or tablet: the touch layer is up, or the last input was a touch. */
const onTouch = () => touchLayerOn() || input.touch
const laneZone = (s: SkiState) => s.zone.id === 'lane' || s.zone.id === 'through' || s.zone.id === 'clearing'

function startPoint(p: SkiParams, out: { x: number; z: number; yaw: number; v: number }) {
  const run = p.run
  if (isRouteId(run)) {
    routePoint(route(run), num(p.at, 0), out)
    out.v = num(p.v, 0)
    return
  }
  if (p.x !== undefined && p.z !== undefined) {
    out.x = num(p.x, player.pos.x)
    out.z = num(p.z, player.pos.z)
    out.yaw = num(p.yaw, player.yaw)
    out.v = num(p.v, 0)
    return
  }
  out.x = player.pos.x
  out.z = player.pos.z
  out.yaw = player.yaw
  out.v = 0
}
const _start = { x: 0, z: 0, yaw: 0, v: 0 }
const _near = { s: 0, d: 0 }
const _pt = { x: 0, z: 0, yaw: 0 }
const RECOVER_ROUTES: RouteId[] = ['summit', 'snowberry', 'ibex', 'ridge', 'home']

/** Recovery (ski.md §3.7): stand where you stopped, facing the fall line; inside a collider or on a slope over 30°, on the nearest centre line uphill. */
function recover(s: SkiState) {
  const steep = s.surf.ny < Math.cos(30 * DEG)
  let inside = false
  const w = phys.world, R = phys.rapier
  if (w && R) {
    ball ??= new R.Ball(SKI.hit.radius)
    shapePos.x = s.x
    shapePos.y = s.y + SKI.hit.hip
    shapePos.z = s.z
    const found = () => {
      inside = true
      return false
    }
    w.intersectionsWithShape(shapePos, ROT, ball, found, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, solid)
  }
  if (steep || inside) {
    let best: RouteId = 'home', bd = Infinity, bs = 0
    for (const id of RECOVER_ROUTES) {
      nearestOnRoute(route(id), s.x, s.z, _near)
      if (_near.d < bd) {
        bd = _near.d
        best = id
        bs = _near.s
      }
    }
    routePoint(route(best), Math.max(0, bs - 4), _pt)
    placeSki(s, _pt.x, _pt.z, _pt.yaw, 0)
  } else {
    // facing the fall line
    const n = s.surf
    if (Math.hypot(n.nx, n.nz) > 0.02) s.yaw = Math.atan2(-n.nx, -n.nz)
  }
  prev.set(s.x, s.y, s.z)
  curr.copy(prev)
  toast(crashedOnce ? 'Back on your skis' : 'Yard sale! Back on your skis.')
  crashedOnce = true
}

/** A train went through us at the crossing (build-ski change 12): shake, a puff, the horn. Never a slowdown. */
export function nearMiss() {
  if (!S) return
  nearMisses++
  if (!prefersReducedMotion()) {
    shakeT = 0.45
    shakeAmp = 0.12
  }
  rig.burst += 14
  sfx('ski.horn')
}

// ---- the h3 crossing (build-ski change 12, FEATURES §3.3) ------------------------------------------------------------
const H3 = CROSSINGS.find((c) => c.id === 'h3')!
const RING = ringLength()
const _ts: TrainState = { k: 0, frontS: 0, speed: 0, stop: -1, nextStop: 0, etaNext: 0, dwellLeft: 0 }
let crossLatch = false
let nearMisses = 0

/** Metres off the line (+ outside the ring) within 12 m either side of the crossing along it, else null. */
function crossingD(x: number, z: number): number | null {
  const deg = (Math.atan2(x, -z) * 180) / Math.PI
  const r = Math.hypot(x, z)
  if (Math.abs(deg - H3.deg) * (Math.PI / 180) * r > 12) return null
  return r - ringR(deg)
}

/** Some running train covers the crossing now, give or take 3 m: its nose has passed and its tail hasn't. */
function trainOnCrossing() {
  const t = railNow()
  for (let k = 0; k < TRAINS; k++) {
    trainState(k, t, _ts)
    const u = (((_ts.frontS - H3.s) % RING) + RING) % RING
    if (u <= CONSIST.total + 3 || u >= RING - 3) return true
  }
  return false
}

function setHint(ctx: ActivityCtx<SkiParams>, text: string | null, secs = 6) {
  ctx.setHud({ hint: text ? { text } : null })
  hintUntil = text ? performance.now() + secs * 1000 : 0
}

function hud(ctx: ActivityCtx<SkiParams>, s: SkiState, now: number) {
  const label = laneZone(s) ? 'Glide home' : 'Pine Peak'
  const n = Math.round(s.speed * (units === 'kmh' ? 3.6 : 2.23694))
  if (label === hudLabel && (n === hudN || now - hudAt < 200)) return
  hudLabel = label
  hudN = n
  hudAt = now
  ctx.setHud({ detail: label, chips: [{ id: 'speed', text: `${n} ${units === 'kmh' ? 'km/h' : 'mph'}` }] })
}

// ---- the module ------------------------------------------------------------------------------------------------------
const mod: ActivityModule<SkiParams> = {
  enter(ctx) {
    ctxRef = ctx
    const p = (ctx.params ?? {}) as SkiParams
    startPoint(p, _start)
    startedFar = Math.hypot(_start.x - player.pos.x, _start.z - player.pos.z) > 25
    // the deck first: a skier starting on it stands on its top, not in its collider (Lifts.tsx)
    setPatches([UNLOAD_DECK.world()])
    S = createSki(_start.x, _start.z, _start.yaw, _start.v)
    crossLatch = false
    prev.set(S.x, S.y, S.z)
    curr.copy(prev)
    sub.reset()
    alpha = 0
    ev = 0
    steerS = 0
    bob = 0
    landSquash = 0
    stillT = 0
    leaving = null
    leaveT = 0
    tumbleSpin = 0
    hudLabel = ''
    hudN = -1
    camFresh = true
    orbitYaw = orbitPitch = 0
    lookIdle = 9
    shakeT = 0
    hdgX = -Math.sin(S.yaw)
    hdgZ = -Math.cos(S.yaw)
    cam = getSetting<string>('ski.cam', 'behind') === 'first' ? 'first' : 'behind'
    units = getSetting<string>('ski.units', 'mph') === 'kmh' ? 'kmh' : 'mph'
    lookYaw = lookPitch = 0
    rig.on = true
    rig.x = S.x
    rig.y = S.y
    rig.z = S.z
    rig.yaw = S.yaw
    rig.nx = S.surf.nx
    rig.ny = S.surf.ny
    rig.nz = S.surf.nz
    rig.lean = rig.crouch = rig.spray = 0
    rig.vx = S.vx
    rig.vy = S.vy
    rig.vz = S.vz
    searchClearing()
    hud(ctx, S, performance.now())
    // on a phone the hint is also the action button's label (TouchControls), so it leads with the hop
    setHint(ctx, onTouch() ? 'Tap to hop · stick steers, up tucks, down brakes' : 'A D steer · W tuck · S brake · Space hop · V camera')
  },

  update(ctx, dt, i: Readonly<ActivityInput>) {
    const s = S
    if (!s) return
    searchClearing()
    const now = performance.now()
    if (hintUntil && now > hintUntil) setHint(ctx, null)

    // controls: keys are smoothed (τ 0.12 s), the stick is analog
    const want = clamp(i.moveX, -1, 1)
    steerS = i.touch ? want : want + (steerS - want) * Math.exp(-dt / 0.12)
    inp.steer = Math.abs(steerS) < 0.01 ? 0 : steerS
    inp.throttle = clamp(i.moveY, -1, 1)
    inp.pop = i.primaryPressed
    // C crouches; W in the moguls soaks them up too
    inp.crouch = i.crouch || (inp.throttle > 0.5 && s.zone.mogul > 0)
    if (i.cyclePressed || i.pressed.cam) {
      cam = cam === 'behind' ? 'first' : 'behind'
      setSetting('ski.cam', cam)
    }

    // the clearing must stop the skier before its first centreline collider (and outside r 50.2)
    if (s.zone.id === 'clearing' && s.grounded && s.tumble <= 0) {
      const r = Math.hypot(s.x, s.z)
      const inward = -(s.vx * s.x + s.vz * s.z) / Math.max(r, 1e-3)
      if (inward > 0.5 && (inward * inward) / (2 * Math.max(r - stopMin, 0.05)) > 3.2) s.forceStop = true
    }

    // physics
    ev = 0
    alpha = sub.step(dt, (h) => {
      prev.set(s.x, s.y, s.z)
      s.ev = 0
      stepSki(s, inp, h, caster)
      inp.pop = false
      ev |= s.ev
      curr.set(s.x, s.y, s.z)
    })

    // events
    if (ev & EV.crash) {
      rig.burst += 18
      if (!prefersReducedMotion()) {
        shakeT = 0.3
        shakeAmp = 0.1
      }
    }
    if (ev & EV.bump && !prefersReducedMotion()) {
      shakeT = Math.max(shakeT, 0.2)
      shakeAmp = Math.max(shakeAmp, 0.06)
    }
    // a landing squats the rig and throws snow, but not after a hop of a single substep (a crest's flicker)
    if (ev & EV.land && (ev & EV.rough || s.air > 1.5 * SKI.substep)) {
      landSquash = ev & EV.rough ? 1 : 0.55
      rig.burst += ev & EV.rough ? 10 : 5
    }
    if (ev & EV.recover) recover(s)
    tumbleSpin = s.tumble > 0 ? tumbleSpin + dt * 9 : 0
    landSquash = damp(landSquash, 0, 5, dt)

    // the first time on the trail home this session
    if (!laneHinted && (s.zone.id === 'lane' || s.zone.id === 'through')) {
      laneHinted = true
      setHint(ctx, onTouch() ? 'Glide home. Push up to tuck.' : 'Glide home. Hold W to tuck.')
    }

    // endings: off Pine Peak, stopped in the clearing, the gentle Esc
    if (s.zone.id === 'outside' && !leaving) {
      leaving = 'outside'
      s.forceStop = true
    }
    if (leaving) {
      leaveT += dt
      s.forceStop = true
      const stopped = s.grounded && s.tumble <= 0 && s.speed < 0.4
      if (leaving === 'outside' && (stopped || leaveT > 2.5)) {
        toast('Skis stay on Pine Peak.')
        ctx.end('done')
        return
      }
      if (leaving === 'escape' && ((s.grounded && s.tumble <= 0 && (s.speed < 0.4 || leaveT >= 0.6)) || leaveT > 2)) {
        ctx.end('escape')
        return
      }
    }
    if (s.zone.id === 'clearing' && s.grounded && s.tumble <= 0 && s.speed < STOP_SPEED) {
      stillT += dt
      if (stillT >= STOP_IDLE) {
        toast('Skis off. Ride again from the lodge.')
        ctx.end('done')
        return
      }
    } else stillT = 0

    // the h3 level crossing: a train on it goes straight through us (the cars have no colliders), once a pass
    const d = crossingD(s.x, s.z)
    if (d === null || Math.abs(d) > 6) crossLatch = false
    else if (!crossLatch && Math.abs(d) < 4 && trainOnCrossing()) {
      crossLatch = true
      nearMiss()
    }

    // speed cues
    if (s.speed > 14 && now - windAt > 2500) {
      windAt = now
      sfx('ski.wind', { speed: s.speed })
    }

    // the rig: skis, poles and spray at the interpolated feet
    const k = alpha
    const fx = prev.x + (curr.x - prev.x) * k, fz = prev.z + (curr.z - prev.z) * k
    let fy = prev.y + (curr.y - prev.y) * k
    const m = s.zone.mogul > 0 && s.grounded ? mogulHeight(fx, fz) * (1 - 0.6 * s.crouch) : 0
    bob = damp(bob, m, 30, dt)
    fy += bob
    rig.x = fx
    rig.y = fy
    rig.z = fz
    rig.yaw = s.yaw + tumbleSpin
    if (s.grounded) {
      rig.nx = s.surf.nx
      rig.ny = s.surf.ny
      rig.nz = s.surf.nz
    } else {
      rig.nx = rig.nz = 0
      rig.ny = 1
    }
    rig.lean = s.tumble > 0 ? Math.sin(tumbleSpin * 0.7) * 0.8 : s.lean
    rig.crouch = clamp(Math.max(s.crouch, s.tuck ? 0.85 : 0, landSquash * 0.7), 0, 1)
    rig.spray = s.grounded ? (s.brake === 2 ? 1 : s.brake === 1 ? 0.35 * clamp(s.speed / 5, 0, 1) : clamp((Math.abs(s.lean) - 0.5) * 2, 0, 1) * clamp(s.speed / 12, 0, 1) * 0.6) : 0
    rig.vx = s.vx
    rig.vy = s.vy
    rig.vz = s.vz

    hud(ctx, s, now)
  },

  pose(out: PoseOut) {
    const s = S
    if (!s) return
    // the root comes down a little in a lean, so the boots stay on the skis' bindings (gear.ts rootDrop)
    out.pos.set(rig.x, rig.y + SNOW_TO_ROOT - rootDrop(rig.lean, rig.crouch) + EYE, rig.z)
    out.yaw = rig.yaw
    out.pitch = 0
    out.pose = 'ski'
    out.lean = rig.lean
    out.crouch = rig.crouch
    out.vel.set(s.vx, s.vy, s.vz)
    out.prop = null
  },

  camera(out: CameraOut, dtRaw: number) {
    const s = S
    if (!s) return false
    const dt = Math.min(dtRaw, 1 / 15)
    const reduced = prefersReducedMotion()
    const i = input
    const speed = s.speed
    const look = Math.abs(i.lookDX) + Math.abs(i.lookDY)
    if (look > 1e-5) lookIdle = 0
    else lookIdle += dt
    if (cam === 'first') {
      // eye 1.45 m over the snow (1.15 tucked); the head turns ±100° and comes back after 1.2 s; pitch half the slope; roll with the lean
      if (look > 1e-5) {
        lookYaw = clamp(lookYaw - i.lookDX, -100 * DEG, 100 * DEG)
        lookPitch = clamp(lookPitch - i.lookDY, -60 * DEG, 40 * DEG)
      } else if (lookIdle > 1.2) {
        lookYaw = damp(lookYaw, 0, 2.5, dt)
        lookPitch = damp(lookPitch, 0, 2.5, dt)
      }
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw)
      const n = s.surf
      const grade = s.grounded && n.ny > 0.2 ? -(n.nx * fx + n.nz * fz) / n.ny : 0
      const pitch = 0.5 * Math.atan(grade) + lookPitch
      const roll = reduced ? 0 : -clamp(0.35 * 40 * DEG * rig.lean, -12 * DEG, 12 * DEG)
      const h = 1.45 - 0.3 * rig.crouch
      eye.set(rig.x, rig.y + h, rig.z)
      out.pos.copy(eye)
      euler.set(pitch, s.yaw + lookYaw + (s.tumble > 0 && !reduced ? tumbleSpin : 0), roll, 'YXZ')
      out.quat.setFromEuler(euler)
      const fov = reduced ? 72 : 72 + 4 * Math.min(1, speed / 20) + 6 * smooth(20, 28, speed)
      fovS = camFresh ? fov : damp(fovS, fov, 3, dt)
      out.fov = fovS
      out.near = 0.08
      out.showSelf = false
    } else {
      // behind: 4.6 m back along 70% velocity / 30% facing, 1.9 m up, a critically damped spring (ω 6)
      if (look > 1e-5) {
        orbitYaw = clamp(orbitYaw - i.lookDX, -60 * DEG, 60 * DEG)
        orbitPitch = clamp(orbitPitch + i.lookDY, -15 * DEG, 40 * DEG)
      } else if (lookIdle > 1.2) {
        orbitYaw = damp(orbitYaw, 0, 2.5, dt)
        orbitPitch = damp(orbitPitch, 0, 2.5, dt)
      }
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw)
      const hv = Math.hypot(s.vx, s.vz)
      const wv = s.tumble > 0 ? 1 : 0.7 * clamp((hv - 0.5) / 2.5, 0, 1)
      let hx = (1 - wv) * fx + (hv > 1e-3 ? (wv * s.vx) / hv : 0)
      let hz = (1 - wv) * fz + (hv > 1e-3 ? (wv * s.vz) / hv : 0)
      const hl = Math.hypot(hx, hz) || 1
      hx /= hl
      hz /= hl
      // the heading turns smoothly too, so a skid doesn't swing the camera round at once
      const ht = 1 - Math.exp(-dt * 5)
      hdgX += (hx - hdgX) * ht
      hdgZ += (hz - hdgZ) * ht
      const hl2 = Math.hypot(hdgX, hdgZ) || 1
      const cyaw = Math.cos(orbitYaw), syaw = Math.sin(orbitYaw)
      // turn the heading by the orbit (positive orbit = to the left, like yaw)
      const ox = (hdgX / hl2) * cyaw + (hdgZ / hl2) * syaw
      const oz = -(hdgX / hl2) * syaw + (hdgZ / hl2) * cyaw
      const el = Math.atan2(0.7, 4.6) + orbitPitch
      const D = Math.hypot(4.6, 0.7)
      target.set(rig.x, rig.y + 1.2, rig.z)
      const wx = target.x - ox * D * Math.cos(el)
      const wy = target.y + D * Math.sin(el)
      const wz = target.z - oz * D * Math.cos(el)
      const omega = reduced ? 9 : 6
      if (camFresh) {
        cx.x = wx
        cy.x = wy
        cz.x = wz
        cx.v = cy.v = cz.v = 0
      } else {
        springDamp(cx, wx, omega, dt)
        springDamp(cy, wy, omega, dt)
        springDamp(cz, wz, omega, dt)
      }
      // never under the snow
      const floor = surfaceHeight(cx.x, cz.x) + 0.7
      if (cy.x < floor) {
        cy.x = floor
        if (cy.v < 0) cy.v = 0
      }
      eye.set(cx.x, cy.x, cz.x)
      if (shakeT > 0) {
        shakeT -= dt
        const a = shakeAmp * clamp(shakeT / 0.3, 0, 1)
        const t = performance.now() / 1000
        eye.x += Math.sin(t * 37) * a
        eye.y += Math.sin(t * 29 + 1) * a
        eye.z += Math.sin(t * 43 + 2) * a
      }
      aim(out, eye, target)
      const fov = reduced ? 70 : 70 + 4 * Math.min(1, speed / 20) + 8 * smooth(20, 28, speed)
      fovS = camFresh ? fov : damp(fovS, fov, 3, dt)
      out.fov = fovS
      out.near = 0.1
      out.showSelf = true
    }
    if (camFresh) out.blend = startedFar ? 0 : 0.7
    camFresh = false
    return true
  },

  presence(out: ActPresence) {
    const s = S
    if (!s) return
    out.k = 'ski'
    presN[0] = Math.round(rig.lean * 100) / 100
    presN[1] = Math.round(rig.crouch * 100) / 100
    presN[2] = (s.tuck ? 1 : 0) | (s.grounded ? 0 : 2) | (s.tumble > 0 ? 4 : 0) | (s.brake ? 8 : 0)
    out.n = presN
  },

  requestExit() {
    const s = S
    // a second Esc, or already slow: off at once; otherwise skid to a stop first (at most 0.6 s once on the snow)
    if (!s || leaving === 'escape' || s.speed < 1.5) return true
    leaving = 'escape'
    leaveT = 0
    s.forceStop = true
    return false
  },

  pause(paused) {
    if (!paused) sub.reset()
  },

  exit(reason: ExitReason) {
    try {
      const s = S
      // the ×, a teleport or anything else at speed: a short veil over the sudden stop
      if (s && s.speed > 4 && ctxRef && (reason === 'button' || reason === 'replaced')) void ctxRef.transition({ out: 160, hold: 80, in: 300 }).catch(() => {})
      if (ctxRef && hintUntil) ctxRef.setHud({ hint: null })
    } catch {
      /* exit never throws */
    }
    rig.on = false
    rig.spray = 0
    setPatches([])
    hintUntil = 0
    ctxRef = null
  },

  exitPose() {
    const s = S
    if (!s) return null
    return { pos: new THREE.Vector3(s.x, surfaceHeight(s.x, s.z), s.z), yaw: s.yaw }
  },

  World: SkiRig,
}

/** Dev (`__codemas.ski`): the skier's state, the clearing search. */
export function skiState() {
  const s = S
  const r1 = (v: number) => Math.round(v * 10) / 10
  return {
    on: !!s && rig.on,
    x: s ? r1(s.x) : null,
    y: s ? r1(s.y) : null,
    z: s ? r1(s.z) : null,
    r: s ? r1(Math.hypot(s.x, s.z)) : null,
    speed: s ? r1(s.speed) : null,
    zone: s?.zone.id ?? null,
    grounded: s?.grounded ?? null,
    tumble: s ? r1(s.tumble) : null,
    crashes: s?.crashes ?? 0,
    cam,
    nearMisses,
    crossingD: s ? (() => { const d = crossingD(s.x, s.z); return d === null ? null : r1(d) })() : null,
    trainOnCrossing: trainOnCrossing(),
    firstHit: firstHit === null ? null : r1(firstHit),
    stopMin: r1(stopMin),
    searched,
  }
}

// dev: `__codemas.ski.state()` (shots and checks), `__codemas.ski.nearMiss()` (the crossing's effect on demand)
if (import.meta.env.DEV && typeof window !== 'undefined') {
  // added in place: a page script holding `__codemas` from before this chunk loaded still finds it
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  const dev = (w.__codemas ??= {})
  dev.ski = { state: skiState, nearMiss }
}

export default mod
