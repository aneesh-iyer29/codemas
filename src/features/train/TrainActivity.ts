/**
 * The train ride (train.md §2–§3 and §6; build-central.md changes 2–6 and 11–13), the activity behind every
 * platform's "Take the train".
 *
 * Phases:
 * - `pick`: on the platform, the destination picker (every other stop, with the time to get there on the next train).
 * - `wait`: a stop is chosen and no train stands here with its doors open: "Next train in 1:12" in the status capsule,
 *   "Skip the wait" (F) when that's more than 20 s off. Boards on its own when the doors open.
 * - `board`: a 0.9 s glide from where you stand, through the door nearest your seat, into it (a crossfade under
 *   reduced motion, or from far down the platform).
 * - `ride`: seated (or on the balcony or footplate, V), dragging to look. E arms getting off at the next stop (again to
 *   cancel) or gets off at once while the train stands; F skips to the chosen stop (else the next) behind a 600 ms fade;
 *   a chosen stop is got off at on its own 1.5 s after arriving, with Stay on until then.
 * - `alight`: the glide back out through the door onto the platform, facing the site.
 * - `leaving`: a fade (skip, Skip the wait, a late alight) runs; its midpoint ends the activity.
 *
 * Every way out lands on a platform (change 3): `exitPose` stands you by a coach door at the stop the train stands at,
 * else the next one (a ≤ 600 ms fade covers that from the × or Esc), or back where you stood before boarding. Bodies
 * only move through the driver (`ctx.end`, `ctx.teleport`); card buttons queue intents (rideStore.ts) read here.
 *
 * Times are rail seconds (`railNow()`, one sample a frame); the glides and the 1.5 s window use performance.now().
 */
import * as THREE from 'three'
import { forEachRemote, prefersReducedMotion, worldNow } from '../../activity'
import type { ActivityCtx, ActivityInput, ActivityModule, ActPresence, CameraOut, ExitReason, PoseOut } from '../../activity'
import { dayDateLabel, poiById } from '../../lib/config'
import { player } from '../../lib/runtime'
import { spawnLocked } from '../../lib/spawnLock'
import { useGame } from '../../lib/store'
import { SEATS, STOPS, TRAINS, assignSeat, carPose, railNow, seatLocal, seatPose, trainState } from '../../world/rail/timetable'
import type { RailPose, TrainState } from '../../world/rail/timetable'
import { trackCoords } from '../../world/rail/route'
import { poiActivityLine } from '../flags'
import { placeInterior } from './Interior'
import { playerPlatform } from './platforms'
import { PH_ALIGHT, PH_BOARD, PH_PLATFORM, PH_RIDE } from './presenceView'
import { RideCard } from './RideCard'
import { EMPTY_CARD, VIEWS, clearIntents, nextIntent, useCard, type Card, type CardRow, type Intent, type Phase, type View } from './rideStore'
import {
  AUTO_ALIGHT_SEC,
  N_STOPS,
  TRAIN_NAMES,
  arrivalToast,
  boardingAt,
  clock,
  decodeSeat,
  doorIndex,
  dwellLeft,
  exitStopOf,
  freeSeat,
  glidePath,
  offersSkipWait,
  pickRows,
  platformStatus,
  rideRows,
  rideStatus,
  rideTime,
  rideYaw,
  seatCode,
  skipTarget,
  standingAt,
  stopIndex,
  stopWindow,
  tau,
  yieldSeat,
  type Boarding,
  type RideStatus,
} from './rules'
import { TrainWorld } from './TrainWorld'
import type { TrainParams } from './types'

// ---- tuning ------------------------------------------------------------------------------------------------------
const DEG = Math.PI / 180
/** Floor to eye standing (the walker's capsule floats 5 cm: eye = floor + 1.65), root to eye seated (SEATS note). */
const EYE_STAND = 1.65
const EYE_SIT = 1.57
const GLIDE_MS = 900
/** Further than this from the door when the doors open, boarding crossfades instead of gliding. */
const GLIDE_MAX = 9
/** E edges this soon after entering or boarding belong to the press that started it. */
const KEY_GRACE_MS = 250
/** Look limits aboard, from the view's default (train.md §2.1). */
const YAW_LIM = 110 * DEG
const PITCH_MIN = -35 * DEG
const PITCH_MAX = 25 * DEG
const WINDOW_YAW = 55 * DEG
const FOOTPLATE_YAW = 12 * DEG
const VIEW_PITCH = -3 * DEG
const VIEW_BLEND_MS = 500
/** The glides' eye at their waypoints (rules.ts `glidePath`): a standing eye over the coach floor. */
const DOOR_EYE_Y = SEATS.floorY + EYE_STAND - 0.05
/** Fades: the skip and Skip the wait (600 ms in all), and leaving a moving train from the × or Esc. */
const SKIP_FADE = { out: 210, hold: 120, in: 270 }
const LEAVE_FADE = { out: 220, hold: 120, in: 260 }
/**
 * The × on a moving train ends the ride at once, and the driver holds the last view until the veil is opaque, with no
 * interior and the coach sliding on: so it cuts to the veil instead, holding as long as LEAVE_FADE takes to get there.
 */
const CUT_FADE = { out: 0, hold: LEAVE_FADE.out + LEAVE_FADE.hold, in: LEAVE_FADE.in }
/** How often a seated rider checks nobody with an earlier claim shows their seat (ms). */
const SEAT_CHECK_MS = 500
const QUICK_FADE = { out: 160, hold: 80, in: 220 }

// ---- state (one ride at a time) -------------------------------------------------------------------------------
let ctx: ActivityCtx<TrainParams> | null = null
let phase: Phase = 'pick'
/** The platform you started on. */
let here = 0
/** Where you stood on it (floor point), and your look there (absolute). */
const feet = new THREE.Vector3()
let yaw = 0
let pitch = 0
/** Aboard: the train, your seat and view, the look relative to the view's default. */
let k = -1
let seat = 0
let view: View = 'seat'
let prevView: View = 'seat'
let viewAt = -Infinity
let lookYaw = 0
let lookPitch = 0
/** The stop to get off at (−1 for none) and when the train leaves it (rail time: passing it means a hidden tab). */
let chosen = -1
let chosenDep = Infinity
let listOpen = false
let enteredAt = 0
/** When I sat in this seat (worldNow ms): presence t0, and my claim to it in a clash (rules.ts yieldSeat). */
let claimAt = 0
/** A claim's time in whole ms, as presence carries t0 (backend.ts packAct): what I compare is then what others see. */
const claimNow = () => Math.round(worldNow())
/** When the seat was last checked against the other riders' (performance.now). */
let seatCheckAt = 0
/** The seat a seat-to-seat move blends from. */
let prevSeat = 0
/** The 1.5 s window after arriving at the chosen stop. */
let arrivedStop = -1
let arrivedAt = 0
/** Where exitPose stands you: a stop and one of its doors' stand spots, or −1 for back where you stood. */
let exitStop = -1
let exitDoor = 0
/** The arrival toast after the exit lands (a stop index, −1 for none). */
let toastStop = -1
/** Whether the train has left the platform you boarded at: getting off there before it has gets no arrival toast. */
let leftHere = false
/** The pending arrival toast: a ride started before it shows cancels it, so the toast never lands on a new picker. */
let toastTimer: ReturnType<typeof setTimeout> | undefined
/** A glide: start, its waypoints (a door's threshold; the balcony's step and end door), the end (eyes), and the look at
 * either end. */
let glideAt = 0
let glideMs = GLIDE_MS
/** Boarding behind a crossfade (reduced motion, or from far down the platform): the platform view holds till its midpoint. */
let boardFade = false
let glideStop = -1
let glideDoor = 0
const g0 = new THREE.Vector3()
const gWay = [new THREE.Vector3(), new THREE.Vector3()]
let gWays = 1
const g2 = new THREE.Vector3()
let gy0 = 0
let gp0 = 0
let gy1 = 0
let gp1 = 0

// scratch
const _eye = new THREE.Vector3()
const _eyeB = new THREE.Vector3()
const _stand = new THREE.Vector3()
const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const _car: RailPose = { x: 0, y: 0, z: 0, yaw: 0, grade: 0 }
const _seat = { car: 2, x: 0, y: 0, z: 0, back: false }
const _sp = { pos: new THREE.Vector3(), yaw: 0 }
const _ref = { train: 0, seat: 0 }
const _dec = { train: 0, seat: 0 }
const _ts: TrainState = { k: 0, frontS: 0, speed: 0, stop: -1, nextStop: 0, etaNext: 0, dwellLeft: 0 }
const _b: Boarding = { k: 0, open: false, leaveIn: 0, inSec: 0 }
const _rs = {} as RideStatus
const _tc = { s: 0, d: 0 }
const _path = [{ car: 2, x: 0, z: 0 }, { car: 2, x: 0, z: 0 }]

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)
const wrap = (a: number) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI
const aboard = () => phase === 'board' || phase === 'ride' || phase === 'alight' || (phase === 'leaving' && k >= 0)
const seatNow = () => (view === 'seat' ? seat : view === 'balcony' ? SEATS.balcony : SEATS.footplate)

/** A point in car `car`'s frame (x forward from its centre, y up from the rail top, z right) at rail time t. */
function carPoint(car: number, t: number, lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
  carPose(k, car, t, _car)
  const c = Math.cos(_car.yaw), s = Math.sin(_car.yaw)
  const g = Math.atan(_car.grade), cg = Math.cos(g), sg = Math.sin(g)
  const x = lx * cg - ly * sg, y = lx * sg + ly * cg
  return out.set(_car.x + x * c + lz * s, _car.y + y, _car.z - x * s + lz * c)
}

/** The eye of view `v` at t (world), from seat `inSeat` for the seat view, returning that view's default look yaw. */
function viewEye(v: View, t: number, out: THREE.Vector3, inSeat = seat): number {
  const st = v === 'seat' ? inSeat : v === 'balcony' ? SEATS.balcony : SEATS.footplate
  _ref.train = k
  _ref.seat = st
  seatPose(_ref, t, _sp)
  out.copy(_sp.pos)
  out.y += v === 'seat' ? EYE_SIT : EYE_STAND
  if (v === 'seat') {
    seatLocal(st, _seat)
    return _sp.yaw + (_seat.z < 0 ? WINDOW_YAW : -WINDOW_YAW)
  }
  return _sp.yaw + (v === 'footplate' ? FOOTPLATE_YAW : 0)
}

/** The camera orientation for a yaw and pitch (the player's convention: yaw about +Y, facing −Z at 0). */
function look(y: number, p: number, out: THREE.Quaternion) {
  return out.setFromEuler(_e.set(p, y, 0, 'YXZ'))
}

/** The side of the train a platform is on at stop j: −1 left (the halts, Central's P2), +1 right (Central's P1). */
function doorSide(j: number, x: number, z: number): number {
  if (j !== 0) return -1
  trackCoords(x, z, _tc)
  return _tc.d < 0 ? 1 : -1
}

/** Stop j's stand spot by door `door` (feet), and its yaw. */
function stand(j: number, door: number, out: THREE.Vector3): number {
  const s = STOPS[j].stands[door] ?? STOPS[j].stands[0]
  out.set(s[0], s[1], s[2])
  return s[3]
}

/** The glide's waypoints (eye height, world) between the platform on side `side` and place `st` at t: boarding's order,
 * or getting off's (`back`). */
function wayPoints(st: number, side: number, t: number, back: boolean) {
  const n = glidePath(st, side, _path)
  for (let i = 0; i < n; i++) {
    const p = _path[back ? n - 1 - i : i]
    carPoint(p.car, t, p.x, DOOR_EYE_Y, p.z, gWay[i])
  }
  gWays = n
}

function siteOf(poi: string | null, j: number): string | null {
  if (!poi || !useGame.getState().visited.includes(poi)) return null
  const name = poiById(poi)?.name ?? null
  return name && name !== STOPS[j].name ? name : null
}

function me(): string {
  return useGame.getState().profile?.id ?? 'me'
}

/** The seats other riders of a train show in presence, each as when it was claimed (Infinity: free). */
const claims = new Float64Array(48)
let claimTrain = 0
const readClaim: Parameters<typeof forEachRemote>[0] = (_id, _p, r) => {
  const a = r.state.act
  if (!a || a.k !== 'train' || a.ph === PH_PLATFORM) return
  const d = decodeSeat(a.s, _dec)
  if (d && d.train === claimTrain && d.seat < 48) claims[d.seat] = Math.min(claims[d.seat], a.t0 ?? 0)
}
function readClaims(train: number) {
  claims.fill(Infinity)
  claimTrain = train
  forEachRemote(readClaim)
}
const isTaken = (st: number) => claims[st] < Infinity

/**
 * A seat on that train nobody shows in presence, from my own start (rules.ts freeSeat): riders' broadcast seats decide,
 * so two tabs of one local account never share one (build-central.md Verification 7).
 */
function pickSeat(train: number): number {
  readClaims(train)
  return freeSeat(assignSeat(train, me(), []), isTaken)
}

/** Sit in seat `st` now: a fresh claim, and a short glide from the old seat when it's in the same coach. */
function moveSeat(st: number) {
  const from = seat
  seat = st
  claimAt = claimNow()
  if (view !== 'seat' || from === st || prefersReducedMotion()) return
  const carA = seatLocal(from, _seat).car
  if (seatLocal(st, _seat).car !== carA) return
  prevSeat = from
  prevView = 'seat'
  viewAt = performance.now()
}

/**
 * Seated: give my seat up when another rider of this train shows it with an earlier claim (two boarding at once, or
 * one back from the balcony to a seat taken meanwhile), at most every SEAT_CHECK_MS.
 */
function checkSeat(now: number) {
  if (view !== 'seat' || now - seatCheckAt < SEAT_CHECK_MS) return
  seatCheckAt = now
  readClaims(k)
  if (!isTaken(seat) || !yieldSeat(claimAt, claims[seat], () => Math.random() < 0.5)) return
  const st = freeSeat(assignSeat(k, me(), []), isTaken)
  if (st !== seat && !isTaken(st)) moveSeat(st)
}

// ---- phases --------------------------------------------------------------------------------------------------------

function choose(j: number, t: number) {
  chosen = j
  chosenDep = j >= 0 && k >= 0 ? stopWindow(k, j, t).dep : Infinity
  arrivedStop = -1
}

/** Board train kk now (its doors are open here). */
function board(kk: number, t: number) {
  const c = ctx!
  k = kk
  seat = pickSeat(k)
  claimAt = claimNow()
  seatCheckAt = performance.now()
  if (chosen >= 0) choose(chosen, t)
  g0.set(feet.x, feet.y + EYE_STAND, feet.z)
  gy0 = yaw
  gp0 = pitch
  wayPoints(seatNow(), doorSide(here, feet.x, feet.z), t, false)
  gy1 = viewEye(view, t, g2)
  gp1 = VIEW_PITCH
  lookYaw = lookPitch = 0
  phase = 'board'
  enteredAt = performance.now()
  // the body stays parked where you stood; this only bumps presence tp, so others snap you into the coach
  c.teleport(feet, yaw, pitch)
  glideMs = GLIDE_MS
  glideAt = performance.now()
  boardFade = prefersReducedMotion() || g0.distanceTo(gWay[0]) > GLIDE_MAX
  if (boardFade)
    void c.transition({
      ...QUICK_FADE,
      mid: () => {
        if (ctx !== c || phase !== 'board') return
        boardFade = false
        phase = 'ride'
      },
    })
}

/** Dev and shots (`__codemas.train.ride`): seated in train kk at once, wherever it is; seat 90 or 95 picks that view. */
function seatAt(c: ActivityCtx<TrainParams>, kk: number, st: number) {
  const t = railNow()
  k = kk
  if (st === SEATS.balcony) view = 'balcony'
  else if (st === SEATS.footplate) view = 'footplate'
  seat = Number.isInteger(st) && st >= 0 && st < 48 ? st : pickSeat(k)
  claimAt = claimNow()
  seatCheckAt = performance.now()
  here = exitStopOf(tau(k, t))
  leftHere = false
  yaw = stand(here, 0, feet)
  pitch = 0
  phase = 'ride'
  enteredAt = performance.now()
  c.teleport(feet, yaw, 0)
}

/** Get off at stop j, where the train stands now: the glide out, or a quick fade with little dwell left. */
function alight(j: number, t: number) {
  const door = doorIndex(seatNow())
  const yawEnd = stand(j, door, _stand)
  const left = dwellLeft(j, tau(k, t))
  if (prefersReducedMotion() || left < GLIDE_MS / 1000 + 0.2) {
    leave(j, door, QUICK_FADE)
    return
  }
  // from the eye the camera has now
  cameraEye(t, g0)
  gy0 = wrap(curYaw)
  gp0 = curPitch
  wayPoints(seatNow(), doorSide(j, _stand.x, _stand.z), t, true)
  g2.set(_stand.x, _stand.y + EYE_STAND, _stand.z)
  gy1 = yawEnd
  gp1 = 0
  glideStop = j
  glideDoor = door
  glideMs = GLIDE_MS
  glideAt = performance.now()
  phase = 'alight'
}

/** Behind a fade, end standing at stop j's stand spot by `door` (skip, Skip the wait, a late alight). */
function leave(j: number, door: number, fade: { out: number; hold: number; in: number }) {
  const c = ctx!
  exitStop = j
  exitDoor = door
  toastStop = j
  phase = 'leaving'
  void c.transition({ ...fade, mid: () => c.end('done') })
}

function handle(it: Intent, t: number) {
  switch (it.t) {
    case 'pick': {
      if (it.j < 0 || it.j >= N_STOPS) return
      if (phase === 'pick' || phase === 'wait') {
        if (spawnLocked() || it.j === here) return
        chosen = it.j
        const b = boardingAt(here, t, _b)
        if (b.open) board(b.k, t)
        else phase = 'wait'
      } else if (phase === 'ride' || phase === 'board') {
        if (k >= 0 && standingAt(tau(k, t)) === it.j) return // Now: you're there
        choose(chosen === it.j ? -1 : it.j, t)
      }
      return
    }
    case 'change':
      if (phase === 'wait') phase = 'pick'
      return
    case 'skipWait':
      if ((phase === 'wait' || phase === 'pick') && chosen >= 0 && !spawnLocked() && offersSkipWait(boardingAt(here, t, _b))) leave(chosen, 0, SKIP_FADE)
      return
    case 'skip':
      if (phase === 'ride' || phase === 'board') {
        const j = skipTarget(k, t, chosen)
        if (spawnLocked()) return
        leave(j, doorIndex(seatNow()), SKIP_FADE)
      } else if (phase === 'wait' || phase === 'pick') handle({ t: 'skipWait' }, t)
      return
    case 'primary': {
      if (phase !== 'ride') return
      const tk = tau(k, t)
      const at = standingAt(tk)
      if (at >= 0) alight(at, t)
      else if (chosen >= 0) choose(-1, t)
      else choose(rideStatus(k, t, -1, _rs).next, t)
      return
    }
    case 'stay':
      if (phase === 'ride' && arrivedStop >= 0) choose(-1, t)
      return
    case 'list':
      if (phase === 'ride' || phase === 'board') listOpen = !listOpen
      return
    case 'view':
      if (phase !== 'ride') return
      prevView = view
      prevSeat = seat
      view = VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]
      viewAt = prefersReducedMotion() ? -Infinity : performance.now()
      lookYaw = lookPitch = 0
      if (view === 'seat') {
        // back from the balcony or footplate: my seat if nobody took it meanwhile, else a free one; a fresh claim
        // either way, so whoever sat down meanwhile keeps their seat
        readClaims(k)
        seat = isTaken(seat) ? freeSeat(assignSeat(k, me(), []), isTaken) : seat
        claimAt = claimNow()
        seatCheckAt = performance.now()
      }
      return
  }
}

// ---- the camera ----------------------------------------------------------------------------------------------------
/** The camera's current yaw and pitch (for a glide that starts from wherever the view is). */
let curYaw = 0
let curPitch = 0

/** Where the riding camera is at t (the view blend included), filling curYaw/curPitch. */
function cameraEye(t: number, out: THREE.Vector3): THREE.Vector3 {
  const base = viewEye(view, t, out)
  curYaw = base + lookYaw
  curPitch = clamp(VIEW_PITCH + lookPitch, PITCH_MIN, PITCH_MAX)
  const u = (performance.now() - viewAt) / VIEW_BLEND_MS
  if (u < 1) {
    const baseA = viewEye(prevView, t, _eyeB, prevSeat)
    const w = ease(u)
    out.lerpVectors(_eyeB, out, w)
    curYaw = baseA + wrap(curYaw - baseA) * w
  }
  return out
}

/** Glide state at now: eye into `out`, look into curYaw/curPitch; returns progress 0..1. */
function glide(out: THREE.Vector3): number {
  const u = glideMs > 0 ? clamp((performance.now() - glideAt) / glideMs, 0, 1) : 1
  const w = ease(u)
  // along the legs start, waypoints, end, by distance
  let total = 0
  for (let i = 0; i <= gWays; i++) total += (i ? gWay[i - 1] : g0).distanceTo(i < gWays ? gWay[i] : g2)
  let d = total * w
  out.copy(g2)
  for (let i = 0; i <= gWays; i++) {
    const a = i ? gWay[i - 1] : g0, b = i < gWays ? gWay[i] : g2
    const l = a.distanceTo(b)
    if (d <= l) {
      if (l > 1e-6) out.lerpVectors(a, b, d / l)
      else out.copy(b)
      break
    }
    d -= l
  }
  curYaw = gy0 + wrap(gy1 - gy0) * w
  curPitch = gp0 + (gp1 - gp0) * w
  return u
}

// ---- the card ------------------------------------------------------------------------------------------------------
let cardSig = ''
/** The card is rebuilt at most 4 times a second, or at once when the ride's state changes. */
let cardTick = -1
/** What the card last showed it for: phase, chosen stop, list, view, arrival and touch (compared one by one). */
const cardOf = { phase: '' as Phase | '', chosen: -2, listOpen: false, view: '' as View | '', arrived: -2, touch: false }
const stopSite = (poi: string) => {
  const j = STOPS.findIndex((s) => s.poi === poi)
  return siteOf(poi, j < 0 ? 0 : j)
}

function writeCard(t: number, touch: boolean) {
  const c = ctx
  if (!c) return
  const tick = Math.floor(t * 4)
  const o = cardOf
  if (tick === cardTick && o.phase === phase && o.chosen === chosen && o.listOpen === listOpen && o.view === view && o.arrived === arrivedStop && o.touch === touch) return
  cardTick = tick
  o.phase = phase
  o.chosen = chosen
  o.listOpen = listOpen
  o.view = view
  o.arrived = arrivedStop
  o.touch = touch
  const locked = spawnLocked()
  let status = ''
  let statusKey = ''
  let title = 'Choose a stop'
  let hintCap: { text: string; status: boolean } | null = null
  let primary: Card['primary'] = null
  let skip: string | null = null
  let stayOn = false
  let skipWait = false
  let rows: CardRow[] = []
  let secs = 0
  if (phase === 'pick' || phase === 'wait') {
    const b = boardingAt(here, t, _b)
    secs = Math.ceil(b.open ? b.leaveIn : b.inSec)
    if (locked) {
      status = `Trains run from ${dayDateLabel(1)}`
      statusKey = 'locked'
    } else if (phase === 'pick') {
      status = platformStatus(b)
      statusKey = `pick:${b.open ? 'open' : b.inSec <= 15 ? 'soon' : 'next'}:${b.k}`
    } else {
      title = 'Waiting for a train'
      status = `Your stop: ${STOPS[chosen].name} in ${clock(rideTime(here, chosen, b, t))}`
      statusKey = `wait:${chosen}`
      hintCap = { text: platformStatus(b), status: true }
      skipWait = offersSkipWait(b)
    }
    if (phase === 'pick')
      rows = pickRows(here, t, stopSite, b).map((r) => ({ j: r.j, name: r.name, site: r.site, time: clock(r.sec), now: false }))
  } else if (k >= 0) {
    const r = rideStatus(k, t, chosen, _rs)
    title = TRAIN_NAMES[k] ?? 'On the train'
    status = r.line
    statusKey = `ride:${r.at}:${r.next}:${r.chosen}:${r.arriving}`
    secs = Math.ceil(r.at >= 0 ? r.leaveIn : r.chosen >= 0 ? r.chosenIn : r.nextIn)
    if (r.hint) hintCap = { text: r.hint, status: true }
    if (phase === 'ride' || phase === 'board') {
      primary = r.at >= 0 ? { label: 'Get off here', pressed: false } : { label: `Get off at ${STOPS[r.chosen >= 0 ? r.chosen : r.next].name}`, pressed: r.chosen >= 0 }
      skip = `Skip to ${STOPS[skipTarget(k, t, chosen)].name}`
      stayOn = r.arriving && arrivedStop === chosen
      if (listOpen) rows = rideRows(k, t, stopSite).map((x) => ({ j: x.j, name: x.name, site: x.site, time: x.now ? 'Now' : clock(x.sec), now: x.now }))
    }
  }
  const hint = phase === 'ride' ? (touch ? 'Drag to look around.' : 'Drag to look around. Press V to change view.') : null
  const sig = `${phase}|${statusKey}|${secs}|${chosen}|${listOpen}|${view}|${stayOn}|${skipWait}|${locked}|${hint}|${rows.length ? rows[0].time + rows[rows.length - 1].time : ''}`
  if (sig === cardSig) return
  cardSig = sig
  useCard.setState({ phase, title, status, statusKey, rows, chosen, listOpen, skipWait, primary, skip, stayOn, view, locked: locked ? status : null, hint })
  c.setHud({
    detail: phase === 'pick' || phase === 'wait' ? STOPS[here].name : null,
    expanded: true,
    hint: hintCap,
  })
}

// ---- the module ----------------------------------------------------------------------------------------------------

const mod: ActivityModule<TrainParams> = {
  enter(c) {
    ctx = c
    phase = 'pick'
    k = -1
    seat = 0
    view = VIEWS.includes(c.params.view as View) ? (c.params.view as View) : 'seat'
    prevView = view
    viewAt = -Infinity
    lookYaw = lookPitch = 0
    chosen = -1
    chosenDep = Infinity
    listOpen = false
    arrivedStop = -1
    exitStop = -1
    exitDoor = 0
    toastStop = -1
    leftHere = false
    clearTimeout(toastTimer)
    toastTimer = undefined
    glideStop = -1
    boardFade = false
    cardSig = ''
    cardTick = -1
    cardOf.phase = ''
    clearIntents()
    useCard.setState(EMPTY_CARD)
    enteredAt = performance.now()
    const on = playerPlatform()
    const asked = stopIndex(c.params.stop)
    here = asked >= 0 ? asked : on >= 0 ? on : 0
    if (on === here) {
      feet.set(player.pos.x, player.pos.y - EYE_STAND, player.pos.z)
      yaw = player.yaw
      pitch = player.pitch
    } else {
      // a dev or scripted start: onto that platform first
      yaw = stand(here, 0, feet)
      pitch = 0
      c.teleport(feet, yaw, 0)
    }
    const to = stopIndex(c.params.to)
    if (to >= 0 && to !== here) handle({ t: 'pick', j: to }, railNow())
    const rk = Number(c.params.ride ?? NaN)
    if (c.params.ride !== undefined && Number.isInteger(rk) && rk >= 0 && rk < TRAINS) seatAt(c, rk, Number(c.params.seat ?? NaN))
    c.setHud({ expanded: true, detail: STOPS[here].name })
  },

  update(c, _dt, input: Readonly<ActivityInput>) {
    if (c !== ctx) return
    const t = railNow()
    const now = performance.now()
    for (let it = nextIntent(); it; it = nextIntent()) handle(it, t)
    const keysOk = now - enteredAt > KEY_GRACE_MS
    if (keysOk && input.secondaryPressed) handle({ t: 'primary' }, t)
    if (keysOk && input.pressed.KeyF) handle({ t: 'skip' }, t)
    if (input.cyclePressed) handle({ t: 'view' }, t)

    if (phase === 'pick' || phase === 'wait') {
      yaw = wrap(yaw - input.lookDX)
      pitch = clamp(pitch - input.lookDY, -1.2, 1.2)
    } else if (phase === 'ride') {
      lookYaw = clamp(lookYaw - input.lookDX, -YAW_LIM, YAW_LIM)
      lookPitch = clamp(lookPitch - input.lookDY, PITCH_MIN - VIEW_PITCH, PITCH_MAX - VIEW_PITCH)
    }

    switch (phase) {
      case 'wait': {
        if (spawnLocked()) break
        const b = boardingAt(here, t, _b)
        if (b.open) board(b.k, t)
        break
      }
      case 'board':
        if (!boardFade && now - glideAt >= glideMs) phase = 'ride'
        break
      case 'ride': {
        checkSeat(now)
        const at = standingAt(tau(k, t))
        if (at !== here) leftHere = true
        if (chosen >= 0 && t >= chosenDep) {
          // the train left your stop while this tab slept: you're on its platform now (train.md §3.7)
          leave(chosen, doorIndex(seatNow()), QUICK_FADE)
          break
        }
        if (chosen >= 0 && at === chosen) {
          if (arrivedStop !== chosen) {
            arrivedStop = chosen
            arrivedAt = now
          } else if (now - arrivedAt >= AUTO_ALIGHT_SEC * 1000) alight(chosen, t)
        } else arrivedStop = -1
        break
      }
      case 'alight':
        // the glide holds at the platform end until the driver ends the activity (the next tick)
        if (exitStop < 0 && now - glideAt >= glideMs) {
          exitStop = glideStop
          exitDoor = glideDoor
          toastStop = glideStop
          c.end('done')
        }
        break
    }
    writeCard(t, input.touch)
  },

  pose(out: PoseOut) {
    out.lean = 0
    out.crouch = 0
    out.prop = null
    out.vel.set(0, 0, 0)
    const t = railNow()
    if ((phase === 'board' && !boardFade) || phase === 'alight') {
      glide(out.pos)
      out.pos.y -= EYE_STAND - 1.6
      out.yaw = curYaw
      out.pitch = curPitch
      out.pose = 'stand'
    } else if (aboard() && !boardFade) {
      _ref.train = k
      _ref.seat = seatNow()
      seatPose(_ref, t, _sp)
      out.pos.set(_sp.pos.x, _sp.pos.y + 1.6, _sp.pos.z)
      // other clients pose riders from their own clock and ignore these: a yaw drifting round the ring, or the look,
      // would only send packets (rules.ts rideYaw)
      out.yaw = rideYaw(_sp.yaw)
      out.pitch = 0
      out.pose = view === 'seat' ? 'sit' : 'stand'
      trainState(k, t, _ts)
      if (_ts.speed > 0) {
        carPose(k, 2, t, _car)
        out.vel.set(Math.cos(_car.yaw) * _ts.speed, 0, -Math.sin(_car.yaw) * _ts.speed)
      }
    } else {
      out.pos.set(feet.x, feet.y + EYE_STAND, feet.z)
      out.yaw = yaw
      out.pitch = pitch
      out.pose = 'stand'
    }
  },

  camera(out: CameraOut) {
    if (!aboard() || boardFade) {
      placeInterior(null, 0)
      return false
    }
    const t = railNow()
    if (phase === 'board' || phase === 'alight') glide(out.pos)
    else cameraEye(t, out.pos)
    look(curYaw, curPitch, out.quat)
    out.blend = 0
    out.near = 0.05
    out.showSelf = false
    // inside the coach in the window-seat view, and while blending to or from it
    const inside = view === 'seat' || (prevView === 'seat' && performance.now() - viewAt < VIEW_BLEND_MS)
    placeInterior(inside ? k : null, t, seat)
    return true
  },

  presence(out: ActPresence) {
    out.k = 'train'
    if (!aboard() || k < 0) {
      out.ph = PH_PLATFORM
      out.s = undefined
      out.t0 = undefined
      return
    }
    out.ph = phase === 'board' ? PH_BOARD : phase === 'ride' ? PH_RIDE : PH_ALIGHT
    out.s = seatCode(k, seatNow())
    out.t0 = claimAt
  },

  requestExit() {
    if (phase !== 'ride' || !ctx) return true
    if (listOpen) {
      listOpen = false
      return false
    }
    // Esc ends as the × does (build-central.md change 3): at once onto the platform at a stop; between stops, to the
    // next stop's platform behind the same 600 ms fade, here started from the moving seat rather than a held view
    const t = railNow()
    if (standingAt(tau(k, t)) >= 0) return true
    leave(rideStatus(k, t, -1, _rs).next, doorIndex(seatNow()), LEAVE_FADE)
    return false
  },

  exit(reason: ExitReason) {
    try {
      const c = ctx
      if (c && exitStop < 0 && aboard() && phase !== 'board') {
        const t = railNow()
        const tk = tau(k, t)
        const at = standingAt(tk)
        exitStop = phase === 'alight' && glideStop >= 0 ? glideStop : at >= 0 ? at : rideStatus(k, t, -1, _rs).next
        exitDoor = phase === 'alight' ? glideDoor : doorIndex(seatNow())
        if (reason === 'button' || reason === 'escape' || reason === 'done') {
          toastStop = exitStop
          // leaving a moving train: the move to the next platform happens behind the veil, which comes down at once
          // (the driver holds the last view till it's opaque, and this ride's interior is already gone)
          if (at < 0 && phase === 'ride') void c.transition(CUT_FADE)
        }
      }
      if (reason === 'teleport' || reason === 'signout' || reason === 'error' || reason === 'cinematic' || reason === 'phase') toastStop = -1
      if (toastStop === here && !leftHere) toastStop = -1
      if (toastStop >= 0) arrivalToastLater(toastStop)
    } catch (e) {
      console.error('[codemas] train: exit', e)
    }
    useCard.setState(EMPTY_CARD)
    clearIntents()
    placeInterior(null, 0)
    phase = 'leaving'
    ctx = null
  },

  exitPose() {
    if (exitStop >= 0) {
      const y = stand(exitStop, exitDoor, _eye)
      return { pos: _eye.clone(), yaw: y, pitch: 0 }
    }
    return { pos: feet.clone(), yaw, pitch }
  },

  Hud: RideCard,
  World: TrainWorld,
}

/** "Arrived at Icemere" once the exit has landed, unless discovering the site just said it (store.ts visit()). */
function arrivalToastLater(j: number) {
  const poi = STOPS[j].poi
  const known = !poi || useGame.getState().visited.includes(poi)
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastTimer = undefined
    const st = useGame.getState()
    if (st.phase !== 'ready') return
    if (poi && !known && st.visited.includes(poi)) return
    const site = siteOf(poi, j)
    const line = site && poi ? poiActivityLine(poi) : null
    st.toast({ ...arrivalToast(j, site, line), tone: 'plain' })
  }, 700)
}

/** Dev hooks (dev.ts) read the ride's state through this. */
export function rideState() {
  return { phase, here, k, seat, view, chosen, exitStop, exitDoor, listOpen }
}

/** Dev hooks (`__codemas.train.look`): the look from the view's default, in degrees (left and up positive), clamped like
 * the player's own; a view change or a new ride resets it. */
export function devLook(yawDeg: number, pitchDeg: number) {
  lookYaw = clamp(yawDeg * DEG, -YAW_LIM, YAW_LIM)
  lookPitch = clamp(pitchDeg * DEG, PITCH_MIN - VIEW_PITCH, PITCH_MAX - VIEW_PITCH)
  return { yaw: +(lookYaw / DEG).toFixed(1), pitch: +(lookPitch / DEG).toFixed(1) }
}

export default mod
