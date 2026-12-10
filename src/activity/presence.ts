/**
 * Presence (FEATURES.md §2.9): what this tab sends about you, what it keeps about everyone else, and the activity
 * views and events features plug into. Players.tsx joins the world, drives `presenceTick` and draws the remotes;
 * backend.ts owns the wire (encoding, validation, the flood gate and the name roster).
 *
 * All of it is off while SHOW_OTHER_PLAYERS (lib/config.ts) is false: Players.tsx isn't mounted, so nothing is sent
 * or received, and `injectRemote` refuses demo players. Only the views still run, for your own avatar (LocalAvatar).
 *
 * Sending, at FEATURES 5.1's caps. With no activity, or one whose def says `presence: 'move'`: at most 5 a second,
 * and only after moving 5 cm or turning 0.01 rad. Other activities (`'event'`): aim (yaw, pitch, `act.n`, `act.s`)
 * at most once a second. Both: a heartbeat every 2 s, and an immediate packet when `act.k`, `ph`, `o` or `t0`, the
 * pose, `fx` or `tp` change, or you stop moving: at most one a second, gathered over 100 ms so a change that comes
 * with a teleport goes out as one packet. `act.s` and `act.n` ride the move or aim cadence.
 *
 * The budget (addendum 15). Supabase counts each broadcast once per sender plus once per receiver, so the project
 * spends about N × Σ(send rates) for N players. Every second each tab estimates that from what it hears (who moves,
 * who aims, everyone's events and immediate packets) and stretches its own intervals to stay under
 * `PRESENCE_BUDGET`: heartbeats and aim first (up to 4×: one every 8 s and 4 s), then moves (down to one every 4 s).
 * Remotes dead-reckon from `vel` across the longer gaps. At the floors the estimate still passes the budget past
 * about 37 movers or 52 idle players at once: interest management (P1) is the next step after that.
 */
import * as THREE from 'three'
import { kernel } from '../lib/backend'
import { PRESENCE_BUDGET, SHOW_OTHER_PLAYERS } from '../lib/config'
import { player, remotes, type Remote } from '../lib/runtime'
import { useGame } from '../lib/store'
import type { PlayerState, WorldLink } from '../lib/types'
import { activityPose, activityPresence, avatarEye } from './driver'
import { activityDef } from './registry'
import { activeDef } from './store'
import { teleportCount } from './transitions'
import type { ActivityId, ActPresence, AvatarPose, PoseOut } from './types'
import { worldNow } from '../lib/worldTime'

export type { PoseOut }

/** How a remote avatar stands this frame. `pos` uses the `player.pos` convention: avatar root + 1.6 m. */
export interface RemotePose {
  pos: THREE.Vector3
  yaw: number
  pitch: number
  pose: AvatarPose
  lean: number
  crouch: number
  headYaw: number
  /** Hides the hat. */
  hide: boolean
  prop: string | null
}

/**
 * An activity's remote view. `out` arrives filled by the default view (the dead-reckoned position, smoothed yaw,
 * the packet's pitch, `'walk'` or `'stand'`, zeros, no prop); change what the activity needs. Never allocate here.
 */
export interface PresenceView {
  pose(r: Readonly<Remote>, out: RemotePose, dt: number): void
  /** The name tag's second line; the def's `badge` when absent or null. */
  badge?(r: Readonly<Remote>): string | null
}

// ---- tuning --------------------------------------------------------------------------------------------------------
/** The soonest a packet follows the last one, even an immediate one. */
const SEND_FLOOR_MS = 150
/** FEATURES 5.1's caps (5 a second moving, one heartbeat every 2 s) and the aim cap. The planner only slows them. */
const MOVE_MS = 200
const BEAT_MS = 2000
const AIM_MS = 1000
/** The slowest moves go (remotes must look right at one packet every 4 s), and how far beats and aim stretch. */
const MOVE_SLOWEST_MS = 4000
const QUIET_SLOW_MAX = 4
/** Immediate packets: at most one a second, sent once a change has had COLLECT_MS to gather the rest. */
const IMMEDIATE_MS = 1000
const COLLECT_MS = 100
/** How often the activity's `act` is re-read and the send decided. */
const POLL_MS = 50
/** How often the send planner recounts. */
const PLAN_MS = 1000
const FX_MS = 2000
const FX_REPEAT_MS = 1000
/** How fast the sent velocity follows the body (per second): quick, so a stop reaches `vel` within about 0.2 s. */
const VEL_RATE = 20
/** Below this speed squared (m²/s²) a packet carries no `vel`. */
const VEL_MIN_SQ = 0.0025
/** A remote with no packet for this long is gone; longer when the planner stretches heartbeats (3 beats + 2 s). */
const STALE_MS = 6000
/** Players drawn at most (bots aside): ids past this are ignored until someone leaves. */
const MAX_REMOTES = 200
/** The fade when `act` changes: the old pose fades out over the first half, the new one in over the second. */
export const ACT_FADE = 0.3
const EVENT_MAX_BYTES = 1024
/** Event names and `fx` keys: what receivers accept. */
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9:_.-]{0,31}$/
/** Activity events across every name, per second (with ≤ 5 Hz moves this stays under the receivers' 12/s gate). */
const EVENT_BUDGET = 5

// ---- rates -------------------------------------------------------------------------------------------------------------
/** A message counter over the last 10 s in 250 ms buckets: rates without keeping every timestamp. */
function meter() {
  const B = 250
  const K = 40
  const counts = new Float64Array(K)
  let head = 0
  let headT = 0
  const roll = (now: number) => {
    const t = Math.floor(now / B) * B
    if (t === headT) return
    const steps = Math.min(K, Math.max(1, Math.round((t - headT) / B)))
    for (let i = 0; i < steps; i++) {
      head = (head + 1) % K
      counts[head] = 0
    }
    headT = t
  }
  return {
    add(now: number) {
      roll(now)
      counts[head]++
    },
    /** Messages a second over the last `windowMs` (at most 10 s). */
    rate(now: number, windowMs = 5000): number {
      roll(now)
      const k = Math.min(K, Math.max(1, Math.round(windowMs / B)))
      let n = 0
      for (let i = 0; i < k; i++) n += counts[(head - i + K) % K]
      return n / ((k * B) / 1000)
    },
    clear() {
      counts.fill(0)
    },
  }
}
const sentPos = meter()
const sentImm = meter()
const sentEv = meter()
const recvPos = meter()
const recvImm = meter()
const recvEv = meter()

// ---- demo players ----------------------------------------------------------------------------------------------------
/**
 * Whether demo players may exist: wherever the demo is on (`kernel.demo`: dev and demo builds unless `?demo=0`, or
 * `?demo=1` in any build), and not with `?bots=0`.
 */
export function demoPlayers(): boolean {
  if (!kernel.demo) return false
  return typeof location === 'undefined' || new URLSearchParams(location.search).get('bots') !== '0'
}

// ---- views ---------------------------------------------------------------------------------------------------------
const views = new Map<ActivityId, PresenceView>()

/** Registers how remotes doing activity `k` stand. Returns the unregister (a newer view under the same id stays). */
export function registerPresenceView(k: ActivityId, v: PresenceView): () => void {
  views.set(k, v)
  return () => {
    if (views.get(k) === v) views.delete(k)
  }
}

/** @internal Players.tsx and LocalAvatar.tsx. */
export function presenceView(k: ActivityId | null | undefined): PresenceView | undefined {
  return k ? views.get(k) : undefined
}

// ---- remotes ---------------------------------------------------------------------------------------------------------
/** @internal What presence keeps per remote beyond the shared `Remote`. */
export type RemoteRt = {
  id: string
  r: Remote
  /** This frame's pose; held (not recomputed) while an old activity fades out. */
  pose: RemotePose
  /** Seconds since `act.k` last changed. */
  fadeT: number
  /** Whether the first half of the fade holds the old pose (false for a remote that just appeared). */
  holdOld: boolean
  /** This frame's opacity, 0..1. */
  fade: number
  /** Snap to the packet next frame (first packet, or `tp` changed). */
  snap: boolean
  phase: number
  swing: number
  anchor: THREE.Group | null
  /** Squared distance to the camera, this frame. */
  d2: number
  /** The frame it was last picked for full detail. */
  nearFrame: number
  /** Until when the send planner counts it as moving, or as aiming (an event activity with aim changing). */
  moverUntil: number
  aimerUntil: number
}

const rts = new Map<string, RemoteRt>()
/** The same remotes as an array, for allocation-free iteration. */
let rtList: RemoteRt[] = []
let anchorRoot: THREE.Object3D | null = null

const makePose = (): RemotePose => ({ pos: new THREE.Vector3(), yaw: 0, pitch: 0, pose: 'stand', lean: 0, crouch: 0, headYaw: 0, hide: false, prop: null })

/** Players among the remotes (bots aside). */
let players = 0

function syncCount() {
  let n = 0
  for (const rt of rtList) if (!rt.r.bot) n++
  players = n
  if (useGame.getState().remoteCount !== n) useGame.setState({ remoteCount: n })
}

function listChanged() {
  rtList = [...rts.values()]
  syncCount()
}

/** The parts of `act` whose change sends at once (k, ph, o, t0); `s` and `n` ride the move or aim cadence. */
const sameAct = (a: ActPresence | null | undefined, b: ActPresence | null | undefined) =>
  !a || !b ? !a === !b : a.k === b.k && a.ph === b.ph && a.o === b.o && a.t0 === b.t0
const sameNums = (a?: number[], b?: number[]) => {
  if (a === b) return true
  if (!a || !b || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}
const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** What a packet says about its sender for the planner: moving, aiming, or an immediate change. */
function classify(rt: RemoteRt, s: PlayerState, prev: PlayerState, now: number) {
  const k = s.act?.k
  if (!k || activityDef(k)?.presence === 'move') {
    const moved = (s.p[0] - prev.p[0]) ** 2 + (s.p[1] - prev.p[1]) ** 2 + (s.p[2] - prev.p[2]) ** 2 > 0.0025
    if (moved || s.moving || angleDiff(s.yaw, prev.yaw) > 0.01) rt.moverUntil = now + 2 * plan.moveMs + 1000
  } else if (
    angleDiff(s.yaw, prev.yaw) > 0.01 ||
    Math.abs((s.pitch ?? 0) - (prev.pitch ?? 0)) > 0.01 ||
    s.act?.s !== prev.act?.s ||
    !sameNums(s.act?.n, prev.act?.n)
  ) {
    rt.aimerUntil = now + 2 * plan.aimMs + 1000
  }
  const immediate =
    !sameAct(s.act, prev.act) || (s.tp ?? 0) !== (prev.tp ?? 0) || (!!s.fx && s.fx.t0 !== prev.fx?.t0) || (!!prev.vel && !s.vel)
  if (immediate) recvImm.add(now)
}

/** @internal The backend's onState (and injectRemote): adds or updates a remote. */
export function acceptState(s: PlayerState, bot = false): void {
  const now = performance.now()
  let rt = rts.get(s.id)
  if (!rt) {
    // a flood of made-up ids stops here
    if (!bot && players >= MAX_REMOTES) return
    const r: Remote = { state: s, last: now, pos: new THREE.Vector3(...s.p), yaw: s.yaw, vel: new THREE.Vector3(), actAt: now, bot }
    rt = {
      id: s.id, r, pose: makePose(), fadeT: 0, holdOld: false, fade: 0, snap: true, phase: 0, swing: 0, anchor: null, d2: Infinity,
      nearFrame: -1, moverUntil: 0, aimerUntil: 0,
    }
    rt.pose.pos.set(s.p[0], s.p[1], s.p[2])
    rt.pose.yaw = s.yaw
    remotes.set(s.id, r)
    rts.set(s.id, rt)
    listChanged()
    if (!bot) {
      recvPos.add(now)
      if (s.moving) rt.moverUntil = now + 2 * plan.moveMs + 1000
    }
  } else {
    const r = rt.r
    if (!bot) {
      recvPos.add(now)
      classify(rt, s, r.state, now)
    }
    if ((s.act?.k ?? null) !== (r.state.act?.k ?? null)) {
      r.actAt = now
      // hold the old pose for the first half only if it was showing
      rt.holdOld = rt.fade > 0.5
      rt.fadeT = 0
    }
    if ((s.tp ?? 0) !== (r.state.tp ?? 0)) rt.snap = true
    r.state = s
    r.last = now
    r.bot = bot
  }
  const v = s.vel
  rt.r.vel.set(v ? v[0] : 0, v ? v[1] : 0, v ? v[2] : 0)
}

/** Removes a remote (a demo bot when its feature is done with it; Players for players who leave). */
export function removeRemote(id: string): void {
  const rt = rts.get(id)
  if (!rt) return
  rts.delete(id)
  remotes.delete(id)
  if (rt.anchor) {
    rt.anchor.removeFromParent()
    rt.anchor.clear()
    rt.anchor = null
  }
  listChanged()
}

/** @internal The backend's onLeave: Supabase gives the user id, local mode a tab id; both drop the matching remotes. */
export function dropPlayer(id: string): void {
  for (const rt of rtList) if (!rt.r.bot && (rt.id === id || rt.id.startsWith(id + ':'))) removeRemote(rt.id)
}

/** @internal Every 2 s: players with no packet for 6 s (or 3 stretched heartbeats and 2 s) are gone. Bots stay until removed. */
export function sweepRemotes(now: number): void {
  const stale = Math.max(STALE_MS, 3 * plan.beatMs + 2000)
  for (const rt of rtList) if (!rt.r.bot && now - rt.r.last > stale) removeRemote(rt.id)
}

/** @internal Leaving the world: everyone goes, bots included. */
export function clearRemotes(): void {
  for (const rt of rtList) removeRemote(rt.id)
}

/** @internal The remotes as an array (don't keep it: it's replaced when the set changes). */
export function remoteList(): readonly RemoteRt[] {
  return rtList
}

/**
 * Adds or updates a demo player: ids `bot:…` or `ghost:…`, only while other players are on (SHOW_OTHER_PLAYERS) and
 * demo players may exist (wherever the demo is on, `kernel.demo`; not with `?bots=0`). Bots never count toward
 * `remoteCount` and never time out; `removeRemote` takes them away. Their name tags come from `s.username`.
 */
export function injectRemote(s: PlayerState): void {
  if (!SHOW_OTHER_PLAYERS || !demoPlayers()) return
  if (!/^(bot|ghost):/.test(s.id)) {
    console.warn('[codemas] injectRemote takes bot: or ghost: ids only', s.id)
    return
  }
  acceptState(s, true)
}

/** Calls `cb` for every remote with this frame's pose (bots included: check `r.bot`). */
export function forEachRemote(cb: (id: string, pose: Readonly<RemotePose>, r: Readonly<Remote>) => void): void {
  const list = rtList
  for (let i = 0; i < list.length; i++) cb(list[i].id, list[i].pose, list[i].r)
}

/**
 * A group that follows remote `id`'s avatar root (position and yaw) for feature props, or null if there's no such
 * remote. Children named `hand-l`, `hand-r`, `feet` and `seat` follow the posed avatar. It goes away with the remote.
 */
export function remoteAnchor(id: string): THREE.Object3D | null {
  const rt = rts.get(id)
  if (!rt) return null
  if (!rt.anchor) {
    const g = new THREE.Group()
    g.name = `anchor-${id}`
    for (const n of ['hand-l', 'hand-r', 'feet', 'seat']) {
      const c = new THREE.Object3D()
      c.name = n
      g.add(c)
    }
    rt.anchor = g
    anchorRoot?.add(g)
  }
  return rt.anchor
}

/** @internal Players.tsx: where anchors live in the scene. */
export function setAnchorRoot(o: THREE.Object3D | null) {
  anchorRoot = o
  if (o) for (const rt of rtList) if (rt.anchor && rt.anchor.parent !== o) o.add(rt.anchor)
}

// ---- events -----------------------------------------------------------------------------------------------------------
let link: WorldLink | null = null
let unlink: (() => void) | null = null
const eventSubs = new Map<string, Set<(payload: unknown, from: string) => void>>()
const rates = new Map<string, number>()
const outbox = new Map<string, { last: number; pending: boolean; payload: unknown; timer: ReturnType<typeof setTimeout> | null }>()
/** Recent event send times, for the shared budget. */
const eventTimes: number[] = []

/** @internal Players.tsx, on joining and leaving the world. */
export function bindWorldLink(l: WorldLink | null) {
  unlink?.()
  unlink = null
  link = l
  if (l) {
    unlink = l.onEvent((name, payload, from) => {
      recvEv.add(performance.now())
      const subs = eventSubs.get(name)
      if (!subs) return
      subs.forEach((cb) => {
        try {
          cb(payload, from)
        } catch (e) {
          console.error(`[codemas] activity event ${name} handler threw`, e)
        }
      })
    })
  } else {
    outbox.forEach((o) => o.timer && clearTimeout(o.timer))
    outbox.clear()
  }
}

/** Listens for activity events named `name` from other players (payloads arrive size-checked; validate the rest). */
export function onActivityEvent(name: string, cb: (payload: unknown, from: string) => void): () => void {
  let subs = eventSubs.get(name)
  if (!subs) eventSubs.set(name, (subs = new Set()))
  subs.add(cb)
  return () => {
    subs.delete(cb)
    if (!subs.size) eventSubs.delete(name)
  }
}

/** Raises one event name's send rate, up to 4 per second (the default is 1). */
export function setEventRate(name: string, perSecond: number): void {
  rates.set(name, Math.min(4, Math.max(0.1, perSecond)))
}

function budgetWait(now: number): number {
  while (eventTimes.length && now - eventTimes[0] >= 1000) eventTimes.shift()
  return eventTimes.length < EVENT_BUDGET ? 0 : 1000 - (now - eventTimes[0])
}

function flushEvent(name: string) {
  const o = outbox.get(name)
  if (!o) return
  o.timer = null
  if (!o.pending || !link) return
  const now = performance.now()
  const interval = 1000 / (rates.get(name) ?? 1)
  const wait = Math.max(interval - (now - o.last), budgetWait(now))
  if (wait > 0) {
    o.timer = setTimeout(() => flushEvent(name), wait)
    return
  }
  o.pending = false
  o.last = now
  eventTimes.push(now)
  sentEv.add(now)
  link.emit(name, o.payload)
  o.payload = undefined
}

/**
 * Sends an activity event to everyone else: JSON of 1 KB or less, names up to 32 characters. At most one per second
 * per name (`setEventRate` up to 4); a send inside that window waits, and the latest payload wins.
 */
export function sendActivityEvent(name: string, payload: unknown): void {
  if (!KEY_RE.test(name)) {
    console.warn('[codemas] sendActivityEvent: bad name', name)
    return
  }
  let size = 0
  try {
    size = JSON.stringify(payload ?? null).length
  } catch {
    size = Infinity
  }
  if (size > EVENT_MAX_BYTES) {
    console.warn(`[codemas] sendActivityEvent: ${name} is ${size} bytes (1 KB at most)`)
    return
  }
  if (!link) return
  let o = outbox.get(name)
  if (!o) outbox.set(name, (o = { last: -Infinity, pending: false, payload: undefined, timer: null }))
  o.pending = true
  o.payload = payload ?? null
  if (!o.timer) flushEvent(name)
}

// ---- the send planner (addendum 15) ----------------------------------------------------------------------------------
/** The planner's last count and intervals. */
const plan = {
  at: -Infinity,
  /** N: you and every other player (bots aside). */
  players: 1,
  movers: 0,
  aimers: 0,
  idle: 1,
  moveMs: MOVE_MS,
  aimMs: AIM_MS,
  beatMs: BEAT_MS,
  /** Everyone's events and immediate packets a second, as heard: spent before moves, aim and beats. */
  overhead: 0,
  /** Messages a second the project spends, by the plan: N × Σ(rates). */
  estimate: 0,
}
let meMoverUntil = 0
let meAimerUntil = 0

/**
 * Counts who moves, aims or idles (you included) and picks the intervals that keep N × Σ(rates) under
 * PRESENCE_BUDGET. Every tab runs the same count on the same packets, so they land on about the same plan.
 */
function replan(now: number) {
  plan.at = now
  let n = 1
  let m = 0
  let a = 0
  for (const rt of rtList) {
    if (rt.r.bot) continue
    n++
    if (now < rt.moverUntil) m++
    else if (now < rt.aimerUntil) a++
  }
  if (now < meMoverUntil) m++
  else if (now < meAimerUntil) a++
  const idle = n - m - a
  const overhead = sentEv.rate(now) + recvEv.rate(now) + sentImm.rate(now) + recvImm.rate(now)
  // what each player's moves, aim and beats may add up to, on average
  const room = PRESENCE_BUDGET / n - overhead
  let moveR = 1000 / MOVE_MS
  const quiet = idle * (1000 / BEAT_MS) + a * (1000 / AIM_MS)
  let slow = 1
  if (m * moveR + quiet > room) {
    // idle and seated players slow first, then movers
    const left = room - m * moveR
    slow = left > 0 ? Math.min(QUIET_SLOW_MAX, Math.max(1, quiet / left)) : QUIET_SLOW_MAX
    if (m && m * moveR + quiet / slow > room) moveR = Math.max(1000 / MOVE_SLOWEST_MS, (room - quiet / slow) / m)
  }
  plan.players = n
  plan.movers = m
  plan.aimers = a
  plan.idle = idle
  plan.beatMs = BEAT_MS * slow
  plan.aimMs = AIM_MS * slow
  plan.moveMs = Math.min(MOVE_SLOWEST_MS, Math.max(MOVE_MS, 1000 / moveR))
  plan.overhead = overhead
  plan.estimate = n * (m * (1000 / plan.moveMs) + a * (1000 / plan.aimMs) + idle * (1000 / plan.beatMs) + overhead)
}

/**
 * @internal Players.tsx: how far ahead (seconds) a remote is dead-reckoned before it eases to a stop. The expected
 * gap between move packets, plus some slack for the network.
 */
export function deadReckonHorizon(): number {
  return Math.max(0.35, (plan.moveMs + 150) / 1000)
}

// ---- what this tab sends ----------------------------------------------------------------------------------------------
let fx: { k: string; t0: number } | null = null
let fxUntil = 0
let fxSentAt = 0
let warmUntil = 0

/** A one-shot effect others see on you (the castle peak): sent at once and repeated for 2 s. Keys as event names. */
export function setPresenceFx(k: string): void {
  if (!KEY_RE.test(k)) {
    console.warn('[codemas] setPresenceFx: bad key (letters, digits and :_.- up to 32)', k)
    return
  }
  fx = { k, t0: worldNow() }
  fxUntil = performance.now() + FX_MS
  fxSentAt = 0
}

/** Springs' "toasty": sends `warm` (whole seconds left, 0–255) from now on, counting down; 0 clears it. */
export function setPresenceWarm(seconds: number): void {
  const s = Math.max(0, Math.min(255, Math.round(seconds)))
  warmUntil = s ? performance.now() + s * 1000 : 0
}

const eye = new THREE.Vector3()
const prevEye = new THREE.Vector3()
const vel = new THREE.Vector3()
const inst = new THREE.Vector3()
let velTp = -1
const act: ActPresence = { k: 'test' }
const sent = {
  at: -Infinity,
  aimAt: -Infinity,
  immAt: -Infinity,
  x: NaN,
  y: NaN,
  z: NaN,
  yaw: NaN,
  pitch: NaN,
  hasAct: false,
  act: { k: 'test' } as ActPresence,
  pose: null as AvatarPose | null,
  tp: 0,
  fxT0: 0,
  warmOn: false,
  /** Whether the last packet carried `vel` (so stopping sends one without it). */
  vel: false,
}
/** When the pending immediate change was first seen; -1 when none is pending. */
let pendingAt = -1
let lastPoll = -Infinity
let lastPacket: PlayerState | null = null

function copyAct(from: ActPresence, to: ActPresence) {
  to.k = from.k
  to.ph = from.ph
  to.s = from.s
  to.o = from.o
  to.n = from.n ? from.n.slice() : undefined
  to.t0 = from.t0
}

/**
 * @internal Players.tsx's frame: tracks your velocity every frame and, at most every 50 ms, decides whether a packet
 * goes out. Allocates only when it sends.
 */
export function presenceTick(dt: number, me: { id: string; username: string; avatar: PlayerState['avatar'] }): void {
  avatarEye(eye)
  const tp = teleportCount()
  if (tp !== velTp || !(dt > 0)) {
    velTp = tp
    vel.set(0, 0, 0)
  } else {
    inst.subVectors(eye, prevEye).divideScalar(dt)
    // a frame jump of more than 80 m/s is a placement, not motion
    if (inst.lengthSq() < 6400) vel.lerp(inst, 1 - Math.exp(-dt * VEL_RATE))
  }
  prevEye.copy(eye)

  const now = performance.now()
  if (!link || now - lastPoll < POLL_MS) return
  lastPoll = now
  if (now - plan.at >= PLAN_MS) replan(now)

  const hasAct = activityPresence(act)
  const cls = hasAct ? (activeDef()?.presence ?? 'event') : 'move'
  const pose = activityPose()
  const yaw = pose ? pose.yaw : player.yaw
  const pitch = pose ? pose.pitch : player.pitch
  const poseName = pose ? pose.pose : null
  const fxOn = !!fx && now < fxUntil
  const warmOn = warmUntil > now
  const still = vel.lengthSq() <= VEL_MIN_SQ

  // immediate: changes remotes must see now (gathered for COLLECT_MS), and the stop (sent as soon as allowed)
  const urgent =
    hasAct !== sent.hasAct ||
    (hasAct && !sameAct(act, sent.act)) ||
    poseName !== sent.pose ||
    tp !== sent.tp ||
    (fxOn && (fx!.t0 !== sent.fxT0 || now - fxSentAt >= FX_REPEAT_MS)) ||
    (warmOn && !sent.warmOn)
  const stopped = sent.vel && still
  if (!urgent && !stopped) pendingAt = -1
  else if (pendingAt < 0) pendingAt = now
  const since = now - sent.at
  let go = false
  let immediate = false
  if (pendingAt >= 0 && since >= SEND_FLOOR_MS && now - sent.immAt >= IMMEDIATE_MS && (!urgent || now - pendingAt >= COLLECT_MS)) {
    go = immediate = true
  } else if (cls === 'move') {
    const moved = (eye.x - sent.x) ** 2 + (eye.y - sent.y) ** 2 + (eye.z - sent.z) ** 2 > 0.0025
    const turned = angleDiff(yaw, sent.yaw) > 0.01 || Math.abs(pitch - sent.pitch) > 0.05
    if (moved || turned) meMoverUntil = now + 2 * plan.moveMs + 1000
    const restated = hasAct && sent.hasAct && act.s !== sent.act.s
    go = (moved || turned || restated || !Number.isFinite(sent.x)) && since >= plan.moveMs
  } else {
    const aimed = angleDiff(yaw, sent.yaw) > 0.01 || Math.abs(pitch - sent.pitch) > 0.01 || act.s !== sent.act.s || !sameNums(act.n, sent.act.n)
    if (aimed) meAimerUntil = now + 2 * plan.aimMs + 1000
    go = aimed && now - sent.aimAt >= plan.aimMs && since >= SEND_FLOOR_MS
  }
  if (!go && since >= plan.beatMs) go = true
  if (!go) return

  const speed = Math.hypot(vel.x, vel.z)
  const st: PlayerState = {
    id: me.id,
    username: me.username,
    avatar: me.avatar,
    p: [eye.x, eye.y, eye.z],
    yaw,
    moving: speed > 0.5,
    t: worldNow(),
    pitch,
    act: hasAct ? { ...act, n: act.n ? act.n.slice() : undefined } : null,
  }
  if (!still) st.vel = [vel.x, vel.y, vel.z]
  if (tp) st.tp = tp
  if (warmOn) st.warm = Math.ceil((warmUntil - now) / 1000)
  if (fxOn) {
    st.fx = fx
    fxSentAt = now
  }
  link.send(st)
  lastPacket = st
  sentPos.add(now)
  if (immediate) {
    sentImm.add(now)
    sent.immAt = now
  }
  pendingAt = -1

  sent.at = now
  sent.aimAt = now
  sent.x = eye.x
  sent.y = eye.y
  sent.z = eye.z
  sent.yaw = yaw
  sent.pitch = pitch
  sent.hasAct = hasAct
  if (hasAct) copyAct(act, sent.act)
  sent.pose = poseName
  sent.tp = tp
  sent.fxT0 = fxOn ? fx!.t0 : sent.fxT0
  sent.warmOn = warmOn
  sent.vel = !still
}

/** @internal Leaving the world resets what was last sent (so the next join sends at once) and the counters. */
export function resetSender() {
  sent.at = -Infinity
  sent.aimAt = -Infinity
  sent.immAt = -Infinity
  sent.x = sent.y = sent.z = sent.yaw = sent.pitch = NaN
  sent.hasAct = false
  sent.pose = null
  sent.tp = 0
  sent.vel = false
  pendingAt = -1
  lastPoll = -Infinity
  lastPacket = null
  plan.at = -Infinity
  meMoverUntil = meAimerUntil = 0
  for (const m of [sentPos, sentImm, sentEv, recvPos, recvImm, recvEv]) m.clear()
}

/** What `__codemas.presence.stats()` reports (dev): this tab's traffic, the plan, and the project estimate. */
export type PresenceStats = {
  last: PlayerState | null
  /** Position packets this tab sent a second over the window, and how many. */
  perSecond: number
  sent: number
  sentPerSecond: { pos: number; immediate: number; events: number }
  receivedPerSecond: { pos: number; immediate: number; events: number }
  /** The current send intervals, ms. */
  intervals: { move: number; aim: number; heartbeat: number; immediate: number }
  players: number
  movers: number
  aimers: number
  idle: number
  /** Messages a second the project spends by the plan (N × Σ rates, events and immediates included). */
  estimate: number
  /** The same from what this tab really sent and heard: N × (sent + received a second). */
  measured: number
  budget: number
  overBudget: boolean
}

/** Dev: this tab's presence traffic over the last `windowMs` (default 5 s, at most 10 s) and the planner's view. */
export function presenceStats(windowMs = 5000): PresenceStats {
  const now = performance.now()
  if (now - plan.at >= PLAN_MS) replan(now)
  const r1 = (v: number) => Math.round(v * 100) / 100
  const pos = sentPos.rate(now, windowMs)
  const sentPs = { pos: r1(pos), immediate: r1(sentImm.rate(now, windowMs)), events: r1(sentEv.rate(now, windowMs)) }
  const recvPs = { pos: r1(recvPos.rate(now, windowMs)), immediate: r1(recvImm.rate(now, windowMs)), events: r1(recvEv.rate(now, windowMs)) }
  const measured = plan.players * (sentPs.pos + sentPs.events + recvPs.pos + recvPs.events)
  return {
    last: lastPacket,
    perSecond: r1(pos),
    sent: Math.round((pos * Math.min(windowMs, 10_000)) / 1000),
    sentPerSecond: sentPs,
    receivedPerSecond: recvPs,
    intervals: { move: Math.round(plan.moveMs), aim: Math.round(plan.aimMs), heartbeat: Math.round(plan.beatMs), immediate: IMMEDIATE_MS },
    players: plan.players,
    movers: plan.movers,
    aimers: plan.aimers,
    idle: plan.idle,
    estimate: Math.round(plan.estimate),
    measured: Math.round(measured),
    budget: PRESENCE_BUDGET,
    overBudget: plan.estimate > PRESENCE_BUDGET,
  }
}
