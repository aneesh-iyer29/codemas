/**
 * The `sled` activity (sled.md §2–§3, §5 "Camera", §6; build-sled.md items 3, 5, 12, 16, 17): sitting at the top of the
 * run, riding it, crashing back to the top, the finish, and the glide round the house to the porch.
 *
 * - Physics: physics.ts in fixed 1/120 s steps through a SledStepper inside update(); the drawn pose is interpolated
 *   between the last two steps, so a run comes out the same at any frame rate.
 * - States: entering (the white fade from the red sled) → ready → riding → crashed (impact 0.15 s, then the fade
 *   0.25 / 0.35 / 0.35 s with "Back to the top") → ready …; riding past s 498 → finishing (2 s, "You made it down",
 *   the colour floods) → gliding (round the granary, in at the side gate, to the porch) → walking on the porch.
 * - Esc: the first raises the activity's own paused sheet (Enter or [Resume] keeps sledding after a 0.8 s frozen beat),
 *   the next leaves; during the finish and the glide it skips to the porch. The × always ends at once. The window
 *   losing focus at the top or mid-run raises the same sheet.
 * - Enter and Space press a focused sled button (SledHud.tsx); Enter is "yes" to an offer only while none has focus.
 * - Leaving puts you on foot beside the red sled, or on the porch once you have reached the bottom.
 * - The camera follows behind the sled and shows the rider (`showSelf`), a chase rig (the brief's interface) in place
 *   of the design's seated first person.
 * - The Giver colour: the world goes grey with reds kept (pushEnv 'sled'), colour returns with the furthest point
 *   reached this run, snaps back to grey in a crash's white hold, and floods past normal on arrival.
 * - The server (api.ts, 0004) hears after this device: a run token asked for at each push-off, the arrival with its
 *   time and crashes at the finish (a time only for a run from the top with no assist; a dev start part way down or
 *   already moving sends none), and "Fastest today" asked for as the ride starts. None of it waits on the server, or
 *   minds it failing.
 *
 * Params (strings from `?activity=sled&…`, or values from code): `at` (start at this s, at once, no fade), `d`, `v`
 * (start riding at this speed), `bot` (1 | guide | auto | keys | straight), `assist` (0 | 1 | 2), `grade` (freeze the
 * colour's progress p for shots).
 */
import * as THREE from 'three'
import { aim, damp, input as liveInput, kernel, popEnv, prefersReducedMotion, pushEnv, scriptInput } from '../../activity'
import type { ActivityCtx, ActivityInput, ActivityModule, ActPresence, CameraOut, ExitReason, PoseOut } from '../../activity'
import { player } from '../../lib/runtime'
import { useGame } from '../../lib/store'
import { groundHeight } from '../../world/shape'
import { courseFx } from '../../world/sectors/mill/courseFx'
import { FINISH_S, frameAt, POI_X, POI_Z, RUN_LEN, safeLineD, type RunFrame } from '../../world/sectors/mill/run'
import { groundMeshH, runSurfaceY } from '../../world/sectors/mill/ground'
import { PORCH, SLED_STAND, poiToWorld, poiYaw } from '../../world/sectors/mill/anchors'
import { autopilot, botInput, DT, makeBot, newHit, SledStepper, step, STEP_CRASH, STEP_FINISH, tuningFor, type Bot, type BotKind, type SledInput, type SledState, type StepResult, type Tuning } from './physics'
import { glideLine, glideSpeeds, glideY } from './glide'
import { burst, drawn, trail } from './live'
import { DECK_TOP, SEAT_BACK } from './sledProp'
import { changeDay, doorOpenSince, EMPTY_DAY, fmtTime, hudActions, hudView, loadDay, setHudView, today, type Assist, type Cause, type SledDay } from './state'
import { arrivalToast, door, openOnPorch } from './door'
import { sledApi, type SledApi } from './api'
import type { SledParams } from './entry'
import { SledHud } from './SledHud'
import { SledScene } from './SledScene'

const EYE = 1.6
const DEG = Math.PI / 180
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const smooth01 = (t: number) => {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}
const num = (v: unknown, d: number) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? n : d
}

/** The world's grey while riding (build-sled.md item 5): forest detail reaches further, for the backdrop woods. */
const LOD = { near: 60, mid: 280, shadowReach: 60 } as const
const FLOOD = 1.23
const WHITE = '#ffffff'

const TIPS: Record<Cause, { title: string; body: string; touch?: string }> = {
  tree: { title: 'Steer a little early', body: 'The sled takes a moment to turn.' },
  edge: { title: 'Stay between the red posts', body: 'The trees and posts at the edge count as a crash.' },
  gap: { title: 'Line up before the gap', body: 'Aim for the opening while it is still far away.' },
  other: {
    title: 'Brake to turn tighter',
    body: 'Hold S to slow down. You also turn faster while braking.',
    touch: 'Hold both sides to slow down. You also turn faster while braking.',
  },
}

type Phase = 'entering' | 'ready' | 'riding' | 'crashed' | 'finishing' | 'gliding'

// ---- state (one run at a time) ----------------------------------------------------------------------------------
let ctxRef: ActivityCtx<SledParams> | null = null
let phase: Phase = 'entering'
/** the entry fade's midpoint has run: the sled is at the top */
let entered = false
/** bumps on every enter and exit, so a stale fade's midpoint does nothing */
let token = 0
const stepper = new SledStepper()
const inp: SledInput = { steer: 0, brake: false, push: false }
const keys = { steer: 0, brake: false, push: false }
const hit = newHit()
let tune: Tuning = tuningFor(0)
let assist: Assist = 0
let botKind: BotKind | null = null
let bot: Bot | null = null
let botWait = 0
/** the guide: run time when the rider last steered */
let lastSteerT = -9
let upHeld = false
let sheet = false
/** the frozen beat after a pause (s left) */
let beat = 0
let crashT = 0
let crashFading = false
let tries = 1
let rec: SledDay = { ...EMPTY_DAY, tips: [] }
let pendingCard: 'easier' | 'guide' | null = null
let gradeFrozen: number | null = null
let gradeSat = -1
let floodT = -1
let finished = false
let finishMs = 0
/** The arrival toast's line, its short form for a new day's toast, and the day the run reached the bottom. */
let arrivalBody = ''
let arrivalDown = ''
let arrivedOn = 0
let toasted = false
/**
 * The server: this run's token (start_sled_run, asked at every push-off, so a finish always has its own run's; null
 * if none came), whether the board may time the run (from the top; not a dev start part way down or already moving),
 * and each player's crashes since their last arrival (by kernel.userId(), a guest's apart), on the day they happened,
 * across rides (sent with that player's next arrival that day; record_sled_run sums them).
 */
let api: SledApi = sledApi()
let runToken: Promise<string | null> = Promise.resolve(null)
let fair = true
const crashesSince = new Map<string | null, { day: number; n: number }>()
let lean = 0
const startEye = new THREE.Vector3()
let startYaw = 0
let startPitch = 0
let firstAt = 0
let firstD = 0
let firstV = 0
let hudTenths = -1
let hudTries = -1
let hudAssist = -1
let hudProg = -1
const presN = [0]
/** The ready HUD (card, hint) and pushing wait for a white veil to lift: until this (performance.now() ms) */
let veilUntil = 0
let hudPending = false

// ---- the drawn sled -----------------------------------------------------------------------------------------------
const F: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
const F2: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
const W = { x: 0, z: 0 }
const poiBase = () => groundHeight(POI_X, POI_Z)

function surf(s: number, d: number): number {
  frameAt(s, F2)
  const x = F2.x + F2.rx * d, z = F2.z + F2.rz * d
  return runSurfaceY(s, d, x, z)
}

/** The sled at course (s, d) heading θ off the tangent: its place on the snow and the snow's tilt under it. */
function placeRun(s: number, d: number, th: number) {
  frameAt(s, F)
  const x = F.x + F.rx * d, z = F.z + F.rz * d
  const c = Math.cos(th), sn = Math.sin(th)
  const hx = F.tx * c + F.rx * sn, hz = F.tz * c + F.rz * sn
  drawn.x = x
  drawn.z = z
  drawn.y = runSurfaceY(s, d, x, z)
  drawn.yaw = Math.atan2(-hx, -hz)
  drawn.pitch = Math.atan2(surf(s + 0.5 * c, d + 0.5 * sn) - surf(s - 0.5 * c, d - 0.5 * sn), 1)
  drawn.roll = Math.atan2(surf(s - 0.3 * sn, d + 0.3 * c) - surf(s + 0.3 * sn, d - 0.3 * c), 0.6)
}

function interp() {
  const a = stepper.alpha, p = stepper.prev, c = stepper.cur
  placeRun(p.s + (c.s - p.s) * a, p.d + (c.d - p.d) * a, p.th + (c.th - p.th) * a)
  drawn.v = p.v + (c.v - p.v) * a
}

// ---- the glide ----------------------------------------------------------------------------------------------------
/** Samples every GS m along the glide's curve: position and speed. */
const GS = 0.25
const GMAX = 2048
const G = { n: 0, x: new Float32Array(GMAX), z: new Float32Array(GMAX), v: new Float32Array(GMAX), len: 0, at: 0, t: 0, y: 0 }

/**
 * The glide from the sled's place (x, z), heading (hx, hz) and speed v0: through the anchors' GLIDE points still ahead
 * of it to the porch. Its speed starts at v0, settles to 6–9 m/s, slows for the bends (4.5 m/s² sideways at most) and
 * comes to rest on the porch (2.2 m/s² at most).
 */
function buildGlide(x: number, z: number, hx: number, hz: number, v0: number) {
  const n = glideLine(x, z, hx, hz, GS, G.x, G.z)
  G.n = n
  G.len = (n - 1) * GS
  glideSpeeds(G.x, G.z, n, GS, v0, G.v)
  G.at = 0
  G.t = 0
  G.y = drawn.y
}

/** The glide's place and heading at arc length `at`. */
function placeGlide(at: number, dt: number) {
  const f = clamp(at / GS, 0, G.n - 1)
  const i = Math.min(G.n - 2, Math.floor(f)), t = f - i
  const x = G.x[i] + (G.x[i + 1] - G.x[i]) * t, z = G.z[i] + (G.z[i + 1] - G.z[i]) * t
  const a = Math.max(0, i - 2), b = Math.min(G.n - 1, i + 3)
  const hx = G.x[b] - G.x[a], hz = G.z[b] - G.z[a]
  drawn.x = x
  drawn.z = z
  G.y = dt > 0 ? damp(G.y, glideY(x, z), 14, dt) : glideY(x, z)
  drawn.y = G.y
  if (hx * hx + hz * hz > 1e-6) drawn.yaw = Math.atan2(-hx, -hz)
  drawn.pitch = damp(drawn.pitch, 0, 6, dt)
  drawn.roll = damp(drawn.roll, 0, 6, dt)
}
const glideV = (at: number) => {
  const f = clamp(at / GS, 0, G.n - 1)
  const i = Math.min(G.n - 2, Math.floor(f))
  return G.v[i] + (G.v[i + 1] - G.v[i]) * (f - i)
}

// ---- the colour --------------------------------------------------------------------------------------------------
function pushGrade(sat: number, force = false, blend = 0) {
  if (!force && Math.abs(sat - gradeSat) < 0.01) return
  gradeSat = sat
  pushEnv('sled', { grade: { saturation: sat, keepRed: 1 }, forestLod: LOD }, blend)
}
/** Saturation for progress p = s_max / 498: grey to p 0.25, then a smoothstep to today's look at p 0.92. */
const satFor = (p: number) => (p <= 0.25 ? 0 : smooth01((p - 0.25) / (0.92 - 0.25)))

function grade(dt: number) {
  if (floodT >= 0) {
    floodT += dt
    pushGrade(floodT < 2 ? FLOOD : FLOOD - (FLOOD - 1) * smooth01((floodT - 2) / 3))
    return
  }
  if (gradeFrozen !== null) return
  pushGrade(satFor(stepper.cur.furthest / FINISH_S))
}

// ---- the run ------------------------------------------------------------------------------------------------------
const toast = (title: string, body?: string, tone?: 'gold' | 'green' | 'plain') => useGame.getState().toast({ title, body, tone })

/**
 * Changes today's record: `rec` now, the stored day later (changeDay runs `f` again under the kv queue). So `f` may
 * only read values captured at the call, never module state that may have moved on by then.
 */
function record(f: (d: SledDay) => void) {
  f(rec)
  changeDay(f)
}

/**
 * The top of the run: state, the drawn sled, the camera; tells others (tp) and recentres the camera. Called inside a
 * white veil's hold (`holdMs`), the ready HUD and pushing off wait until the veil starts to lift.
 */
function toTop(ctx: ActivityCtx<SledParams>, s: number, d: number, holdMs = 0) {
  stepper.reset(s, d)
  fair = s === 0
  if (botKind) bot = makeBot(botKind, { delay: 0.25 })
  botWait = 0
  phase = 'ready'
  entered = true
  courseFx.ribbonDown = 0
  placeRun(s, d, 0)
  drawn.v = 0
  drawn.on = true
  drawn.spray = 0
  lean = 0
  camFresh = true
  const fx = -Math.sin(drawn.yaw), fz = -Math.cos(drawn.yaw)
  ctx.teleport(new THREE.Vector3(drawn.x - fx * SEAT_BACK, drawn.y + DECK_TOP - 0.15, drawn.z - fz * SEAT_BACK), drawn.yaw)
  pushGrade(gradeFrozen !== null ? satFor(gradeFrozen) : satFor(s / FINISH_S), true)
  veilUntil = holdMs > 0 ? performance.now() + holdMs : 0
  hudPending = true
  // a fresh top: the live region empties, so the next crash is announced even if the last one was too
  setHudView({ card: null, ready: false, say: null })
  ctx.setHud({ hint: null })
}

function readyHud(ctx: ActivityCtx<SledParams>) {
  const card = pendingCard ?? (rec.intro ? null : 'intro')
  if (pendingCard) {
    const lvl = pendingCard === 'guide' ? 2 : 1
    record((d) => {
      d.offered = Math.max(d.offered, lvl)
    })
    pendingCard = null
  }
  setHudView({ card, ready: true, assist, unlocked: unlockedAssist() })
  ctx.setHud({ hint: liveInput.touch ? { text: 'Push off' } : { text: 'Push off', key: 'W' } })
  trail.on = assist === 1
  trail.s = stepper.cur.s
}

const unlockedAssist = (): Assist => (assist > 0 ? 0 : rec.offered >= 2 ? 2 : rec.offered >= 1 ? 1 : 0)

function setAssist(a: Assist) {
  assist = a
  tune = tuningFor(a)
  record((d) => {
    d.assist = a
  })
  trail.on = a === 1 && (phase === 'ready' || phase === 'riding')
  setHudView({ assist: a, unlocked: unlockedAssist(), card: null })
}

function pushOff(ctx: ActivityCtx<SledParams>) {
  const st = stepper.cur
  st.v = Math.max(st.v, tune.push)
  st.kickCd = tune.kickCd
  stepper.prev.v = st.v
  stepper.acc = 0
  phase = 'riding'
  lastSteerT = -9
  hudPending = false
  courseFx.ribbonDown = 1
  setHudView({ card: null, ready: false, say: null })
  ctx.setHud({ hint: null })
  if (!rec.intro)
    record((d) => {
      d.intro = true
    })
  // the board's run token, asked for as the sled moves, so it is at least as old as the time it will vouch for
  runToken = api.start()
}

function sub(st: SledState): StepResult {
  if (bot) botInput(bot, st, tune, inp)
  else {
    inp.brake = keys.brake
    inp.push = keys.push
    if (assist === 2) {
      // the guide steers along the safe line; the rider's steering wins, and it takes over again 0.6 s after
      if (Math.abs(keys.steer) > 0.05) lastSteerT = st.t
      const w = clamp((st.t - lastSteerT - 0.6) / 0.3, 0, 1)
      inp.steer = clamp(keys.steer + w * autopilot(st, tune), -1, 1)
      if (st.v < tune.kickBelow) inp.push = true
    } else inp.steer = keys.steer
  }
  return step(st, inp, tune, DT, hit)
}

function crash(ctx: ActivityCtx<SledParams>) {
  phase = 'crashed'
  crashT = 0
  crashFading = false
  stepper.cur.v = 0
  stepper.prev.v = 0
  burst.x = hit.x
  burst.z = hit.z
  burst.y = drawn.y
  burst.n++
  drawn.spray = 0
  trail.on = false
  const cause = hit.cause
  const furthest = stepper.cur.furthest
  const easier = assist === 1
  const cd = today(), who = kernel.userId(), was = crashesSince.get(who)
  crashesSince.set(who, { day: cd, n: was?.day === cd ? was.n + 1 : 1 })
  record((d) => {
    d.crashes++
    if (easier) d.easierCrashes++
    d.furthest = Math.max(d.furthest, furthest)
  })
  // the tip from the third crash today, once per cause; the offers at the fifth and the tenth (or the easier run's fourth)
  if (rec.crashes >= 3 && !rec.tips.includes(cause)) {
    const t = TIPS[cause]
    toast(t.title, liveInput.touch && t.touch ? t.touch : t.body)
    record((d) => {
      if (!d.tips.includes(cause)) d.tips.push(cause)
    })
  }
  if (assist < 2 && rec.offered < 2 && (rec.crashes >= 10 || rec.easierCrashes >= 4)) pendingCard = 'guide'
  else if (assist === 0 && rec.offered < 1 && rec.crashes >= 5) pendingCard = 'easier'
  setHudView({ say: 'Crashed' })
  void ctx
}

function crashFade(ctx: ActivityCtx<SledParams>) {
  crashFading = true
  const tk = token
  void ctx
    .transition({
      out: 250,
      hold: 350,
      in: 350,
      color: WHITE,
      caption: 'Back to the top',
      mid: () => {
        if (tk !== token) return
        tries++
        toTop(ctx, 0, 0, 350)
      },
    })
    .catch(() => {})
}

function finish(ctx: ActivityCtx<SledParams>) {
  const st = stepper.cur
  finished = true
  finishMs = Math.round(st.t * 1000)
  phase = 'finishing'
  interp()
  const fx = -Math.sin(drawn.yaw), fz = -Math.cos(drawn.yaw)
  buildGlide(drawn.x, drawn.z, fx, fz, st.v)
  floodT = 0
  pushGrade(FLOOD, true)
  trail.on = false
  // the door opens: today's record says so (the door reads it), written before anything can fail. Today is the
  // finish's: if noon passed on the way down, rec (loaded by enter()) is the day before's, and so is its best
  arrivedOn = today()
  const t = fmtTime(finishMs)
  const best = loadDay(arrivedOn).best
  arrivalBody =
    assist === 2 ? 'Down with a guide.' : assist === 1 ? `Down on the easier run in ${t}.` : best === null || finishMs <= best ? `Down in ${t}, your best today.` : `Down in ${t}. Your best today is ${fmtTime(best)}.`
  arrivalDown = assist === 2 ? 'Down with a guide.' : assist === 1 ? `Down on the easier run in ${t}.` : `Down in ${t}.`
  const ms = finishMs, a = assist, furthest = st.furthest
  record((d) => {
    d.arrived = true
    d.runs++
    d.furthest = Math.max(d.furthest, furthest)
    if (a === 0) d.best = d.best === null ? ms : Math.min(d.best, ms)
    d.bestAny = d.bestAny === null ? ms : Math.min(d.bestAny, ms)
  })
  // then the server: the arrival (its door on every device), and the time if the board may have it, for the player
  // signed in now, with their crashes (record() tells it nothing if they've signed out or changed by the time the
  // token comes back). record() never throws; what it answers joins today's record (the faster best of the two)
  const who = kernel.userId(), mine = crashesSince.get(who)
  const pending = runToken, timed = fair, crashes = mine?.day === arrivedOn ? mine.n : 0
  crashesSince.delete(who)
  void pending.then((tk) => api.record({ token: tk, ms: timed ? ms : null, crashes, assist: a, user: who }))
  setHudView({ caption: 'You made it down', ready: false, card: null, skip: true, say: null })
  ctx.setHud({ hint: liveInput.touch ? null : { text: 'Skip', key: 'Esc' } })
}

function toastArrival() {
  if (toasted || !finished) return
  toasted = true
  // the door as the porch finds it: open by the day's record (this run's arrival while its day lasts), or held open
  // through the ride, which the latch keeps open within 4 m even after noon; shut if noon passed on the way down and it
  // was shut. finish() took "best today" from the finish's day; if noon has passed since (on the glide), that is the
  // day before's, so the toast gives the time alone.
  const open = openOnPorch(door.force ?? doorOpenSince(arrivedOn))
  const t = arrivalToast(open, today() === arrivedOn ? arrivalBody : arrivalDown, arrivalDown)
  toast(t.title, t.body, t.tone)
}

/** The run's own paused sheet goes up or down, and the HUD hears (its buttons leave Enter to the sheet's Resume). */
function setSheet(on: boolean) {
  sheet = on
  setHudView({ sheet: on })
}

/** The run's paused sheet (Esc, or the window losing focus mid-run): the sled stops where it is until Enter. */
function raiseSheet(body: string) {
  setSheet(true)
  ctxRef?.setHud({ paused: { title: 'Paused', body } })
}

/** The window lost focus (another app, a notification): at the top or mid-run that pauses, as Esc would (sled.md's states). */
function onBlur() {
  if (ctxRef && entered && !sheet && (phase === 'ready' || phase === 'riding')) raiseSheet('Press Enter to keep sledding, or Esc to leave the run.')
}

/** Is one of the sled's own HUD buttons focused (Enter and Space press it, not the ride's "yes")? */
function sledButtonFocused(): boolean {
  if (typeof document === 'undefined') return false
  const el = document.activeElement
  return el instanceof HTMLButtonElement && el.closest('.sled-card, .sled-chipcard, .sled-skip') !== null
}

function resumeBeat(ctx: ActivityCtx<SledParams>) {
  if (phase !== 'riding') return
  beat = 0.8
  ctx.setHud({ hint: { text: 'Get ready', status: true } })
}

// ---- the camera --------------------------------------------------------------------------------------------------
let camFresh = true
let hx = 0, hz = -1
const off = { x: 0, y: 0, z: 0 }
let orbitYaw = 0, orbitPitch = 0, lookIdle = 9
let fovS = 68
const eye = new THREE.Vector3()
const target = new THREE.Vector3()
/** Behind, up, how far ahead it looks, and how high over the sled. */
const BACK = 5.0, UP = 1.4, AHEAD = 2.6, LOOK_UP = 0.9

// ---- the module ---------------------------------------------------------------------------------------------------
const mod: ActivityModule<SledParams> = {
  enter(ctx) {
    token++
    ctxRef = ctx
    const p = (ctx.params ?? {}) as SledParams
    rec = loadDay(today())
    assist = p.assist !== undefined ? (clamp(Math.round(num(p.assist, 0)), 0, 2) as Assist) : rec.assist
    tune = tuningFor(assist)
    const b = typeof p.bot === 'string' ? p.bot : p.bot ? '1' : ''
    botKind = b === '' || b === '0' ? null : b === 'auto' || b === 'keys' || b === 'straight' ? b : 'guide'
    bot = null
    gradeFrozen = p.grade !== undefined && Number.isFinite(num(p.grade, NaN)) ? clamp(num(p.grade, 0), 0, 1) : null
    gradeSat = -1
    floodT = -1
    finished = false
    toasted = false
    veilUntil = 0
    hudPending = false
    setSheet(false)
    beat = 0
    tries = 1
    pendingCard = null
    upHeld = false
    hudTenths = hudTries = hudAssist = hudProg = -1
    orbitYaw = orbitPitch = 0
    lookIdle = 9
    phase = 'entering'
    entered = false
    drawn.on = false
    trail.on = false
    // where the player stands (the red sled) until the fade covers the screen
    startEye.copy(player.pos)
    startYaw = player.yaw
    startPitch = player.pitch
    firstAt = p.at !== undefined ? clamp(num(p.at, 0), 0, FINISH_S - 1) : 0
    firstD = p.d !== undefined ? num(p.d, 0) : p.at !== undefined ? safeLineD(firstAt) : 0
    firstV = num(p.v, 0)
    hudActions.choose = (card, yes) => {
      setHudView({ card: null })
      if (yes) setAssist(card === 'guide' ? 2 : 1)
    }
    hudActions.setAssist = (a) => setAssist(a)
    hudActions.skip = () => ctxRef?.end('escape')
    hudActions.leave = () => ctxRef?.end('button')
    if (typeof window !== 'undefined') window.addEventListener('blur', onBlur)
    setHudView({ card: null, caption: null, say: null, skip: false, assist, unlocked: 0, ready: false, board: [] })
    // "Fastest today", asked for now so the entry fade covers the wait; the intro card shows it
    api = sledApi()
    const tb = token
    void api.board().then((b) => {
      if (tb === token) setHudView({ board: b })
    })
    ctx.setHud({ chips: [{ id: 'time', text: '0:00.0' }, { id: 'try', text: 'Try 1' }], progress: 0 })
    const arrive = (holdMs: number) => {
      toTop(ctx, firstAt, firstD, holdMs)
      if (firstV > 0) {
        pushOff(ctx)
        stepper.cur.v = stepper.prev.v = firstV
        fair = false
      }
      setHudView({ say: 'A hill. Deep snow. A sled.' })
    }
    // a dev start part way down comes at once; the hill comes out of a white fade
    if (p.at !== undefined) arrive(0)
    else {
      const tk = token
      void ctx
        .transition({
          out: 350,
          hold: 1400,
          in: 400,
          color: WHITE,
          caption: 'A hill. Deep snow. A sled.',
          mid: () => {
            if (tk === token) arrive(1400)
          },
        })
        .catch(() => {})
    }
  },

  update(ctx, dt, i: Readonly<ActivityInput>) {
    if (!entered) return
    keys.steer = clamp(i.moveX, -1, 1)
    keys.brake = i.brake
    const up = i.moveY > 0.5
    const pushEdge = (up && !upHeld) || i.primaryPressed || i.tap !== null
    upHeld = up
    keys.push = up || i.primary || i.tap !== null
    if (sheet) {
      if (i.confirmPressed) {
        setSheet(false)
        ctx.setHud({ paused: null })
        resumeBeat(ctx)
      }
      return
    }
    if (beat > 0) {
      beat -= dt
      if (beat <= 0) {
        beat = 0
        stepper.acc = 0
        ctx.setHud({ hint: null })
      }
      return
    }
    switch (phase) {
      case 'ready': {
        if (hudPending) {
          // still white: the card, the hint and pushing off wait for the picture
          if (performance.now() < veilUntil) break
          hudPending = false
          readyHud(ctx)
        }
        lean = damp(lean, keys.steer, 8, dt)
        const card = hudView().card
        if (card && card !== 'intro' && i.confirmPressed && !sledButtonFocused()) hudActions.choose(card, true)
        if (bot) {
          botWait += dt
          if (botWait > 0.8) pushOff(ctx)
        } else if (pushEdge) pushOff(ctx)
        break
      }
      case 'riding': {
        const r = stepper.advance(dt, sub)
        if (r === STEP_CRASH) {
          interp()
          crash(ctx)
          break
        }
        if (r === STEP_FINISH) {
          finish(ctx)
          break
        }
        interp()
        const c = stepper.cur
        lean = c.u
        drawn.spray = inp.brake || (bot === null && assist === 2 && tune.vCap !== null && c.v > tune.vCap - 0.3) ? 1 : Math.abs(c.u) > 0.75 && c.v > 9 ? 0.5 : 0
        if (trail.on) trail.s = c.s
        break
      }
      case 'crashed': {
        crashT += dt
        if (crashT >= 0.15 && !crashFading) crashFade(ctx)
        break
      }
      case 'finishing':
      case 'gliding': {
        G.t += dt
        if (phase === 'finishing' && G.t >= 2) {
          phase = 'gliding'
          setHudView({ caption: null })
        }
        // a floor of 0.4 m/s, or the last metres (where the profile goes to 0) would never be covered
        const v = Math.max(glideV(G.at), 0.4)
        G.at = Math.min(G.len, G.at + v * dt)
        drawn.v = v
        drawn.spray = v > 5 ? 0.25 : 0
        lean = damp(lean, 0, 4, dt)
        placeGlide(G.at, dt)
        if (G.at >= G.len - 1e-3) ctx.end('done')
        break
      }
      default:
        break
    }
    grade(dt)
    hud(ctx)
  },

  pose(out: PoseOut) {
    if (!entered) {
      out.pos.copy(startEye)
      out.yaw = startYaw
      out.pitch = startPitch
      out.pose = 'stand'
      out.lean = 0
      out.crouch = 0
      out.vel.set(0, 0, 0)
      out.prop = null
      return
    }
    // the rider's root sits on the deck 0.3 m behind the sled's centre (the deck tilts with the snow)
    const fx = -Math.sin(drawn.yaw), fz = -Math.cos(drawn.yaw)
    const ca = Math.cos(drawn.pitch), sa = Math.sin(drawn.pitch)
    const up = DECK_TOP * ca - SEAT_BACK * sa
    const back = DECK_TOP * sa + SEAT_BACK * ca
    out.pos.set(drawn.x - fx * back, drawn.y + up - 0.15 + EYE, drawn.z - fz * back)
    out.yaw = drawn.yaw
    out.pitch = 0
    out.pose = 'sled'
    out.lean = clamp(lean, -1, 1)
    out.crouch = 0
    out.vel.set(fx * drawn.v * ca, drawn.v * sa, fz * drawn.v * ca)
    out.prop = null
  },

  camera(out: CameraOut, dtRaw: number) {
    if (!entered) return false
    const dt = Math.min(dtRaw, 1 / 15)
    const reduced = prefersReducedMotion()
    const i = liveInput
    // follow the sled's heading, smoothed so a quick steer doesn't swing the view
    const fx = -Math.sin(drawn.yaw), fz = -Math.cos(drawn.yaw)
    if (camFresh) {
      hx = fx
      hz = fz
    } else if (phase !== 'crashed') {
      const k = 1 - Math.exp(-dt * 4)
      hx += (fx - hx) * k
      hz += (fz - hz) * k
      const l = Math.hypot(hx, hz) || 1
      hx /= l
      hz /= l
    }
    // mouse look: ±60° round and ±30° up or down, back to centre 1.5 s after the mouse stops
    const look = Math.abs(i.lookDX) + Math.abs(i.lookDY)
    if (look > 1e-5 && !sheet) {
      lookIdle = 0
      orbitYaw = clamp(orbitYaw - i.lookDX, -60 * DEG, 60 * DEG)
      orbitPitch = clamp(orbitPitch + i.lookDY, -30 * DEG, 30 * DEG)
    } else {
      lookIdle += dt
      if (lookIdle > 1.5) {
        orbitYaw = damp(orbitYaw, 0, 3, dt)
        orbitPitch = damp(orbitPitch, 0, 3, dt)
      }
    }
    const cy = Math.cos(orbitYaw), sy = Math.sin(orbitYaw)
    const ox = hx * cy + hz * sy, oz = -hx * sy + hz * cy
    const el = Math.atan2(UP, BACK) + orbitPitch
    const D = Math.hypot(BACK, UP)
    // the camera's offset from the sled springs (no lag at speed: only turns are smoothed)
    const wx = -ox * D * Math.cos(el), wy = LOOK_UP + D * Math.sin(el), wz = -oz * D * Math.cos(el)
    if (camFresh) {
      off.x = wx
      off.y = wy
      off.z = wz
    } else {
      const k = 1 - Math.exp(-dt * (reduced ? 12 : 7))
      off.x += (wx - off.x) * k
      off.y += (wy - off.y) * k
      off.z += (wz - off.z) * k
    }
    eye.set(drawn.x + off.x, drawn.y + off.y, drawn.z + off.z)
    const floor = groundMeshH(eye.x, eye.z) + 0.9
    if (eye.y < floor) eye.y = floor
    target.set(drawn.x + ox * AHEAD, drawn.y + LOOK_UP, drawn.z + oz * AHEAD)
    if (!reduced) {
      // a little shake with speed, and a jolt toward what you hit
      if (phase === 'riding') {
        const a = 0.02 * (drawn.v / 17) ** 2
        const t = performance.now() / 1000
        eye.x += Math.sin(t * 56.5) * a
        eye.y += Math.sin(t * 61.3 + 1) * a
        eye.z += Math.sin(t * 52.1 + 2) * a
      } else if (phase === 'crashed' && crashT < 0.15) {
        const dx = hit.x - drawn.x, dz = hit.z - drawn.z, l = Math.hypot(dx, dz) || 1
        const j = Math.tan(4 * DEG) * D * Math.sin((crashT / 0.15) * Math.PI)
        target.x += (dx / l) * j
        target.z += (dz / l) * j
      }
    }
    aim(out, eye, target)
    const fov = reduced ? 68 : 68 + 10 * smooth01((drawn.v - 6) / 11)
    fovS = camFresh ? fov : damp(fovS, fov, 3, dt)
    out.fov = fovS
    out.near = 0.1
    out.showSelf = true
    if (camFresh) out.blend = 0
    camFresh = false
    return true
  },

  presence(out: ActPresence) {
    out.k = 'sled'
    if (!entered) {
      // the entry fade: still on foot by the gate, so no s (others' views draw no sled under them until there is one)
      out.ph = 0
      out.s = undefined
      out.n = undefined
      return
    }
    out.ph = phase === 'riding' ? 1 : phase === 'crashed' ? 2 : phase === 'finishing' || phase === 'gliding' ? 3 : 0
    out.s = Math.round((phase === 'finishing' || phase === 'gliding' ? RUN_LEN + G.at : stepper.cur.s) * 10) / 10
    presN[0] = Math.round(clamp(lean, -1, 1) * 10) / 10
    out.n = presN
  },

  requestExit() {
    // before the hill, during the finish and the glide (a skip to the porch), and on the sheet's second Esc: leave
    if (!entered || phase === 'finishing' || phase === 'gliding' || sheet) return true
    raiseSheet('Press Enter to keep sledding, or Esc again to leave the run.')
    return false
  },

  pause(paused) {
    if (paused) {
      stepper.acc = 0
      return
    }
    const ctx = ctxRef
    if (!ctx) return
    if (sheet) {
      setSheet(false)
      ctx.setHud({ paused: null })
    }
    resumeBeat(ctx)
  },

  exit(reason: ExitReason) {
    const ctx = ctxRef
    try {
      if (ctx) {
        // a white veil over the jump: back beside the red sled, or on to the porch (the glide's own end needs none)
        if (!entered) void ctx.transition({ out: 80, hold: 0, in: 300, color: WHITE }).catch(() => {})
        else if (reason === 'button' || reason === 'escape') {
          void ctx.transition({ out: finished ? 200 : 300, hold: 100, in: 400, color: WHITE }).catch(() => {})
          // the door opens behind this veil: its leaves wait for it to lift (the glide's own end swings them at once)
          if (finished) door.veilUntil = performance.now() + 1000
        }
        ctx.setHud({ hint: null, paused: null })
      }
      toastArrival()
    } catch {
      /* exit never throws */
    }
    if (typeof window !== 'undefined') window.removeEventListener('blur', onBlur)
    popEnv('sled', 1.5)
    courseFx.ribbonDown = 0
    drawn.on = false
    trail.on = false
    setHudView({ card: null, caption: null, say: null, skip: false, ready: false })
    hudActions.choose = () => {}
    hudActions.setAssist = () => {}
    hudActions.skip = () => {}
    hudActions.leave = () => {}
    token++
    ctxRef = null
    setSheet(false)
  },

  exitPose() {
    if (!entered) return null
    if (finished) {
      poiToWorld(PORCH.x, PORCH.z, W)
      return { pos: new THREE.Vector3(W.x, poiBase() + PORCH.y, W.z), yaw: poiYaw(PORCH.fx, PORCH.fz), pitch: 0 }
    }
    poiToWorld(SLED_STAND.x, SLED_STAND.z, W)
    return { pos: new THREE.Vector3(W.x, groundHeight(W.x, W.z), W.z), yaw: poiYaw(SLED_STAND.fx, SLED_STAND.fz), pitch: 0 }
  },

  Hud: SledHud,
  World: SledScene,
}

function hud(ctx: ActivityCtx<SledParams>) {
  const st = stepper.cur
  const tenths = finished ? Math.floor(finishMs / 100) : phase === 'riding' || phase === 'crashed' ? Math.floor(st.t * 10) : 0
  if (tenths !== hudTenths || tries !== hudTries || assist !== hudAssist) {
    hudTenths = tenths
    hudTries = tries
    hudAssist = assist
    const chips: { id: string; text: string; tone?: 'plain' | 'gold' | 'green' | 'warn' }[] = [
      { id: 'time', text: fmtTime(tenths * 100) },
      { id: 'try', text: `Try ${tries}` },
    ]
    if (assist) chips.push({ id: 'assist', text: assist === 2 ? 'Guided' : 'Easier run', tone: 'gold' })
    ctx.setHud({ chips })
  }
  const prog = finished ? 1 : Math.round(Math.min(1, st.furthest / FINISH_S) * 100) / 100
  if (prog !== hudProg) {
    hudProg = prog
    ctx.setHud({ progress: prog })
  }
}

/** Dev (`__codemas.sled`): the run's state, and moves for checks. */
export function sledState() {
  const st = stepper.cur
  const r2 = (v: number) => Math.round(v * 100) / 100
  return {
    on: !!ctxRef,
    phase,
    entered,
    s: r2(st.s),
    d: r2(st.d),
    th: r2(st.th),
    v: r2(st.v),
    t: r2(st.t),
    furthest: r2(st.furthest),
    assist,
    bot: botKind,
    tries,
    finished,
    finishMs,
    glide: { len: r2(G.len), at: r2(G.at), t: r2(G.t) },
    sat: r2(gradeSat),
    drawn: { x: r2(drawn.x), y: r2(drawn.y), z: r2(drawn.z), yaw: r2(drawn.yaw) },
    day: rec,
  }
}

function devSetS(s: number, d?: number) {
  if (!ctxRef || !entered || (phase !== 'ready' && phase !== 'riding')) return false
  const c = stepper.cur
  c.s = clamp(s, 0, FINISH_S - 0.5)
  c.d = d ?? safeLineD(c.s)
  c.th = 0
  c.furthest = Math.max(c.furthest, c.s)
  stepper.prev.s = c.s
  stepper.prev.d = c.d
  stepper.prev.th = 0
  placeRun(c.s, c.d, 0)
  camFresh = true
  return true
}
function devCrash() {
  const ctx = ctxRef
  if (!ctx || phase !== 'riding') return false
  hit.id = 'dev'
  hit.kind = 'edge'
  hit.cause = 'other'
  hit.x = drawn.x
  hit.z = drawn.z
  crash(ctx)
  return true
}
function devFinish() {
  const ctx = ctxRef
  if (!ctx || (phase !== 'ready' && phase !== 'riding')) return false
  if (phase === 'ready') pushOff(ctx)
  const c = stepper.cur
  c.s = FINISH_S
  c.d = safeLineD(FINISH_S)
  c.th = 0
  c.v = Math.max(c.v, 7)
  c.furthest = FINISH_S
  copyStep()
  finish(ctx)
  return true
}
function copyStep() {
  const c = stepper.cur, p = stepper.prev
  p.s = c.s
  p.d = c.d
  p.th = c.th
  p.v = c.v
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  const dev = (w.__codemas ??= {})
  dev.sled = { ...((dev.sled ?? {}) as Record<string, unknown>), state: sledState, setS: devSetS, crash: devCrash, finish: devFinish, input: scriptInput }
}

export default mod
