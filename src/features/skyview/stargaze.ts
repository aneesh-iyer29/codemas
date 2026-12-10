/**
 * Stargazing (skyview.md §1.2–§1.3, §3.4–§3.7): the 'telescope' activity, lying on a blanket on the star plaza or at
 * the great telescope in the dome (`params.station`). Night falls for this player only (the env), NightSky draws the
 * sky over the world from what `update` writes into `sky`, and the reveal plays: the full one the first time in a
 * session, a 3 s quick one after. Space, a click or a tap skips it; E, Esc or the × gets up.
 *
 * The blanket glides the camera down over 1 s (the director's blend). The telescope fades through dark instead,
 * because a glide would pass through the dome; so does everything under reduced motion. Nothing allocates per frame.
 *
 * Dev and shot params (strings from the URL): `reveal` = 'quick' | 'full' | 'done' | seconds (holds the timeline
 * there), `portrait` = 'placeholder' | 'none' (dev builds only), and `zoom`, `yaw`, `pitch` (degrees, yaw from the
 * view's centre bearing) to aim.
 */
import * as THREE from 'three'
import { popEnv, prefersReducedMotion, pushEnv, touchLayerOn } from '../../activity'
import type { ActPresence, ActivityCtx, ActivityInput, ActivityModule, CameraOut, ExitReason, PoseOut } from '../../activity'
import { player } from '../../lib/runtime'
import { registerSfx, sfx } from '../../lib/sfx'
import { loadPortrait, portraitCaption, PORTRAIT_CENTER } from './portrait'
import { CAPTION, QUICK, REVEAL, SKIP_S, NIGHT_OUT, WINK, effectiveTime, markRevealSeen, revealSeen, smoothstep, through, winkCurve, winkSlot, type Timeline } from './reveal'
import { DEG, easeRig, heading, makeRig, rigYaw, rigZoom, setRig, steerRig, wrap, writeCamera, zoomText, type RigLimits } from './rig'
import { bumpSky, closeEyepiece, liftNight, openEyepiece, setSkyShow, sky } from './skyState'
import { StargazeHud, setStargazeView } from './StargazeHud'
import { OBSERVATORY, STATIONS, STATION_IDS, stationOf, yawToWorld, type StationId } from './stations'

export type StargazeParams = {
  station?: StationId | string
  reveal?: string | number
  portrait?: string
  zoom?: string | number
  yaw?: string | number
  pitch?: string | number
  /** Dev: '1' lets the face wink though `WINK_ON` is off. */
  wink?: string
} | null | undefined

/**
 * The wink (skyview.md §3.6). Whether the face winks is the owner's call (the design's question 2, still open), and the
 * design plays it only "when the owner toggles it on", so it's off: turning it on is this one constant. On, it plays
 * once at the end of the first reveal (12.5 s; a 25% chance after a quick one), then with a 25% chance every 40 s: the
 * lid drops and lifts over 280 ms, eased, and the eye's star dims to 30% at the closed point. Never under reduced motion,
 * and only when the portrait's file has a wink. A single glass ting plays with it (silent while the game's sound is off,
 * as it is for launch).
 */
export const WINK_ON = false

registerSfx('skyview-ting', (ac, out) => {
  const t = ac.currentTime
  for (const [f, g, d] of [
    [2637, 0.16, 1.4],
    [3951, 0.06, 0.9],
    [5274, 0.03, 0.6],
  ] as const) {
    const o = ac.createOscillator()
    const v = ac.createGain()
    o.frequency.value = f
    v.gain.setValueAtTime(0, t)
    v.gain.linearRampToValueAtTime(g, t + 0.004)
    v.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(v).connect(out)
    o.start(t)
    o.stop(t + d + 0.05)
  }
})

const OWNER = 'skyview-night'
const NIGHT = { night: 1, snow: 0, stars: false }
/** Held aim keys (WASD), before the ÷ z^0.6. */
const KEY_AIM = 40 * DEG
/** First-time hints show this long, once per session per place. */
const HINT_S = 6
/** The E that started it can still be in the first frame's input. */
const E_GUARD_S = 0.3

/** Local +Z at the observatory: east, over the tree. The portrait's centre bearing (azimuth 90°) is the same. */
const EAST = wrap(yawToWorld(OBSERVATORY, Math.PI))
const PORTRAIT_YAW = wrap(-PORTRAIT_CENTER.az)

const BLANKET_LIM: RigLimits = { centre: EAST, yawLimit: 120 * DEG, pitchMin: 15 * DEG, pitchMax: 88 * DEG, zMin: 1, zMax: 2.5, aimTau: 0.07, zoomTau: 0.12 }
const SCOPE_LIM: RigLimits = { centre: PORTRAIT_YAW, yawLimit: 60 * DEG, pitchMin: 12 * DEG, pitchMax: 88 * DEG, zMin: 1.5, zMax: 8, aimTau: 0.07, zoomTau: 0.12 }

/**
 * Exits that fade at the telescope (and under reduced motion); the rest leave at once. 'menu' and 'modal' stay in play
 * mode, where the driver holds the view until the veil is opaque. 'map' is not here: the map camera climbs at once and
 * its labels would sit under the veil, so a fade only darkens the map.
 */
const FADE_EXITS: ReadonlySet<ExitReason> = new Set<ExitReason>(['button', 'escape', 'done', 'unlock', 'menu', 'modal'])

type HintId = 'skip' | 'first' | null

const S = {
  live: false,
  token: 0,
  ctx: null as ActivityCtx<StargazeParams> | null,
  station: 'blanket-l' as StationId,
  scope: false,
  /** The camera is the rig's: from the start on a blanket's glide, or once the fade covers the screen. */
  covered: true,
  glide: true,
  reduced: false,
  rig: makeRig(BLANKET_LIM),
  /** Seconds since enter, and the timeline's own clock (stops while held). */
  age: 0,
  t: 0,
  hold: null as number | null,
  skipAt: null as number | null,
  tl: REVEAL as Timeline,
  /** Night at the start (from a lift still running when the player lay back down). */
  n0: 0,
  seen: false,
  captionOn: false,
  hasCaption: false,
  /** The portrait has loaded, so whether there is a caption is known (the first-time hint waits for it). */
  portraitKnown: false,
  hint: null as HintId,
  hintTouch: false,
  firstPending: false,
  firstUntil: 0,
  hudAt: 0,
  chip: '',
  detail: '',
  from: new THREE.Vector3(),
  fromYaw: 0,
  presN: [0, 0],
  exitFeet: new THREE.Vector3(),
  /** The wink: the next chance not yet taken (0 is the first), when the one playing started (timeline s), a dev hold. */
  winkK: 0,
  winkStart: null as number | null,
  winkHold: null as number | null,
}

// ---- small helpers ------------------------------------------------------------------------------------------------

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

const HINT_KEY = 'codemas-skyview-hint-'
function hintSeen(kind: string): boolean {
  try {
    return sessionStorage.getItem(HINT_KEY + kind) === '1'
  } catch {
    return false
  }
}
function markHintSeen(kind: string) {
  try {
    sessionStorage.setItem(HINT_KEY + kind, '1')
  } catch {
    /* private mode: the hint shows every visit */
  }
}

/** The timeline's time now: held, or the clock after the skip mapping. */
const timelineNow = () => (S.hold !== null ? S.hold : effectiveTime(S.t, S.tl, S.skipAt))

const nightAt = (te: number) => S.n0 + (1 - S.n0) * smoothstep(0, S.tl.night, te)

/** The wink's schedule: a chance at the end of the reveal, then one every 40 s (chances it missed are dropped). */
function updateWink(te: number) {
  sky.wink = 0
  if (sky.winkOn && sky.portrait?.data.wink) {
    const k = winkSlot(S.tl, te)
    if (S.winkStart === null && k >= S.winkK) {
      S.winkK = k + 1
      if (Math.random() < (k === 0 ? S.tl.winkOdds : WINK.chance)) {
        S.winkStart = te
        sfx('skyview-ting')
      }
    }
    if (S.winkStart !== null) {
      const e = te - S.winkStart
      sky.wink = winkCurve(e)
      if (e >= WINK.dur) S.winkStart = null
    }
  }
  if (import.meta.env.DEV && S.winkHold !== null) sky.wink = S.winkHold
}

function writeSky(te: number) {
  const tl = S.tl
  sky.t = te
  sky.skipped = S.skipAt !== null
  sky.night = nightAt(te)
  // the star shaders light rank r over [r, r + 0.15], so 1.15 lights the last
  sky.field = 1.15 * through(tl.field, te)
  sky.stars = 1.15 * through(tl.stars, te)
  sky.milky = smoothstep(tl.milky[0], tl.milky[1], te)
  sky.zoom = rigZoom(S.rig)
}

function hintFor(id: HintId, touch: boolean) {
  if (id === 'skip') return touch ? { text: 'Tap to skip', status: true } : { key: 'Space', text: 'Skip' }
  if (id === 'first') {
    if (S.scope) return { text: touch ? 'Pinch to zoom. Fainter stars appear as you zoom in.' : 'Scroll to zoom. Fainter stars appear as you zoom in.' }
    return { text: touch ? 'Drag to look around.' : 'Move the mouse to look around.' }
  }
  return null
}

function updateHints(ctx: ActivityCtx<StargazeParams>, te: number, touch: boolean) {
  const tl = S.tl
  let want: HintId = null
  const over = te >= tl.end || S.skipAt !== null
  if (!over && S.hold === null && tl.hint !== null && te >= tl.hint) want = 'skip'
  else if (over) {
    // after the reveal, and after the caption so the two never stack
    const captionDone = !S.hasCaption || tl.caption === null || te >= tl.caption + CAPTION.rise + CAPTION.hold + CAPTION.fade
    if (S.firstPending && S.portraitKnown && captionDone) {
      S.firstPending = false
      S.firstUntil = S.age + HINT_S
      markHintSeen(S.scope ? 'scope' : 'blanket')
    }
    if (S.age < S.firstUntil) want = 'first'
  }
  if (want === S.hint && touch === S.hintTouch) return
  S.hint = want
  S.hintTouch = touch
  ctx.setHud({ hint: hintFor(want, touch) })
}

/** The capsule's status, at most 4 times a second and only when it changes: the zoom, and at a blanket the heading. */
function updateStatus(ctx: ActivityCtx<StargazeParams>) {
  if (S.age < S.hudAt) return
  S.hudAt = S.age + 0.25
  const chip = zoomText(rigZoom(S.rig))
  const detail = S.scope ? '' : `Facing ${heading(rigYaw(S.rig))}`
  if (chip === S.chip && detail === S.detail) return
  S.chip = chip
  S.detail = detail
  ctx.setHud({ detail: detail || null, chips: [{ id: 'zoom', text: chip }] })
}

// ---- dev hooks (`__codemas.skyview`) -------------------------------------------------------------------------------

/** Dev: holds the wink at v (0 open, 1 closed; only while it's on), or null to let it run. */
export function devWink(v: number | null): boolean {
  if (!S.live) return false
  S.winkHold = v === null ? null : Math.min(1, Math.max(0, v))
  return sky.winkOn
}

/** Jumps the running reveal: seconds (held there), 'done' (its end), or 'play' (runs on from where it is). */
export function devReveal(v: number | 'done' | 'play'): boolean {
  if (!S.live) return false
  if (v === 'play') {
    if (S.hold !== null) S.t = S.hold
    S.hold = null
  } else if (v === 'done') {
    S.hold = null
    S.skipAt = null
    S.t = Math.max(S.t, S.tl.end)
  } else S.hold = Math.max(0, v)
  // the env follows at once, so a shot shows the world at the reveal's night
  pushEnv(OWNER, { ...NIGHT, night: nightAt(timelineNow()) }, 0)
  return true
}

/** Aims the running view: yaw from the centre bearing and pitch in degrees, and the zoom. */
export function devAim(yawDeg: number | null, pitchDeg: number | null, zoom: number | null): boolean {
  if (!S.live) return false
  const r = S.rig
  setRig(r, yawDeg !== null ? yawDeg * DEG : r.ty, pitchDeg !== null ? pitchDeg * DEG : r.tp, zoom ?? Math.exp(r.tz))
  return true
}

/** What `__codemas.skyview.check()` reports about a running stargaze. */
export function stargazeState() {
  return S.live
    ? { station: S.station, t: Math.round(timelineNow() * 100) / 100, held: S.hold !== null, skipped: S.skipAt !== null, quick: S.tl === QUICK, zoom: Math.round(rigZoom(S.rig) * 100) / 100, yawDeg: Math.round(rigYaw(S.rig) / DEG), pitchDeg: Math.round(S.rig.p / DEG) }
    : null
}

// ---- the module ---------------------------------------------------------------------------------------------------

const stargaze: ActivityModule<StargazeParams> = {
  enter(ctx) {
    const p: NonNullable<StargazeParams> = ctx.params ?? {}
    S.live = true
    const token = ++S.token
    S.ctx = ctx
    S.station = stationOf(p.station)
    S.scope = S.station === 'scope'
    S.reduced = prefersReducedMotion()
    S.glide = !S.scope && !S.reduced
    S.covered = S.glide
    S.age = 0
    S.t = 0
    S.hold = null
    S.skipAt = null
    S.seen = false
    S.captionOn = false
    S.hasCaption = false
    S.portraitKnown = false
    S.hint = null
    S.hintTouch = false
    S.firstPending = !hintSeen(S.scope ? 'scope' : 'blanket')
    S.firstUntil = 0
    S.hudAt = 0
    S.chip = ''
    S.detail = ''
    S.from.copy(player.pos)
    S.fromYaw = player.yaw
    S.tl = p.reveal === 'quick' ? QUICK : p.reveal === 'full' ? REVEAL : revealSeen() ? QUICK : REVEAL
    S.n0 = sky.show && !sky.active ? liftNight(performance.now()) : 0

    S.rig = makeRig(S.scope ? SCOPE_LIM : BLANKET_LIM)
    if (S.scope) setRig(S.rig, 0, PORTRAIT_CENTER.el, 2)
    else setRig(S.rig, 0, 40 * DEG, 1)
    const zy = num(p.yaw)
    const zp = num(p.pitch)
    const zz = num(p.zoom)
    if (zy !== null || zp !== null || zz !== null) setRig(S.rig, zy !== null ? zy * DEG : S.rig.ty, zp !== null ? zp * DEG : S.rig.tp, zz ?? Math.exp(S.rig.tz))

    // shots: 'done' starts at the end, a number holds the timeline there
    const held = num(p.reveal)
    if (p.reveal === 'done') S.t = S.tl.end
    else if (held !== null) S.hold = Math.max(0, held)
    const te = timelineNow()

    // the wink's shader code is built only while it's on (a change rebuilds the sky)
    const winkOn = !S.reduced && (WINK_ON || (import.meta.env.DEV && p.wink === '1'))
    if (sky.winkOn !== winkOn) {
      sky.winkOn = winkOn
      bumpSky()
    }
    S.winkK = 0
    S.winkStart = null
    S.winkHold = null
    sky.wink = 0

    sky.active = true
    sky.tl = S.tl
    sky.reduced = S.reduced
    writeSky(te)
    // night falls with the reveal (the env's blend is the same smoothstep); a shot starts where it holds
    if (te > 0) pushEnv(OWNER, { ...NIGHT, night: nightAt(te) }, 0)
    else pushEnv(OWNER, NIGHT, S.tl.night)

    setStargazeView({ caption: null, captionOn: false })
    // the night dome comes up now, over the day sky the env is darkening (the portrait joins it when it has loaded)
    setSkyShow(true)
    void loadPortrait(p.portrait).then((lp) => {
      if (token !== S.token || !S.live) return
      if (lp !== sky.portrait) {
        sky.portrait = lp
        bumpSky()
      }
      const cap = portraitCaption(lp)
      S.hasCaption = !!cap
      S.portraitKnown = true
      setStargazeView({ caption: cap })
    })

    if (!S.covered) {
      const r = S.reduced
      const cover = () => {
        if (token !== S.token || S.covered) return
        S.covered = true
        // the iris opens as the fade comes back
        if (S.scope) openEyepiece('scope')
      }
      void ctx.transition({ out: r ? 120 : 350, hold: 0, in: r ? 150 : 450, mid: cover }).then(cover, cover)
    }
  },

  update(ctx, dt, input: Readonly<ActivityInput>) {
    S.age += dt
    if (S.hold === null) S.t += dt
    const tl = S.tl
    let te = timelineNow()

    // E gets up
    if (input.secondaryPressed && S.age > E_GUARD_S) {
      ctx.end('done')
      return
    }
    // Space, a click or a tap skips the reveal: everything reaches its end over 0.4 s
    if ((input.primaryPressed || input.tap) && S.hold === null && S.skipAt === null && te < tl.end) {
      S.skipAt = S.t
      pushEnv(OWNER, NIGHT, SKIP_S)
      te = timelineNow()
    }
    if (!S.seen && S.hold === null && (te >= tl.end || S.skipAt !== null)) {
      S.seen = true
      markRevealSeen()
    }
    // the caption's CSS animation starts when the timeline reaches it
    if (S.hasCaption && !S.captionOn && tl.caption !== null && te >= tl.caption) {
      S.captionOn = true
      setStargazeView({ captionOn: true })
    }

    if (S.covered) {
      steerRig(S.rig, input, dt, KEY_AIM)
      easeRig(S.rig, dt)
    }
    writeSky(te)
    updateWink(te)
    // touch copy on the touch layer (where the HUD hides key chips), or once the last input was a touch
    updateHints(ctx, te, input.touch || touchLayerOn())
    updateStatus(ctx)
  },

  pose(out: PoseOut) {
    out.pitch = 0
    out.lean = 0
    out.crouch = 0
    out.vel.set(0, 0, 0)
    out.prop = null
    if (!S.covered) {
      // until the fade covers the screen, stay where the prompt was taken
      out.pos.copy(S.from)
      out.yaw = S.fromYaw
      out.pose = 'stand'
      return
    }
    const g = STATIONS[S.station]
    out.pos.copy(g.root)
    out.pos.y += 1.6
    out.yaw = g.rootYaw
    out.pose = S.scope ? 'lean' : 'recline'
  },

  camera(out: CameraOut) {
    if (!S.covered) return false
    writeCamera(S.rig, out, STATIONS[S.station].eye)
    if (S.scope) out.near = 1.0
    // the blanket glides down over 1 s; after a fade the view is simply there
    out.blend = S.glide ? 1.0 : 0
    return true
  },

  presence(out: ActPresence) {
    out.s = STATION_IDS.indexOf(S.station)
    // aim in whole degrees, quantised to 2° (the planner sends it at most once a second)
    S.presN[0] = Math.round(rigYaw(S.rig) / DEG / 2) * 2
    S.presN[1] = Math.round(S.rig.p / DEG / 2) * 2
    out.n = S.presN
  },

  exit(reason: ExitReason) {
    if (!S.live) return
    S.live = false
    S.token++
    sky.active = false
    sky.wink = 0
    sky.endedAt = performance.now()
    sky.nightAtEnd = sky.night
    popEnv(OWNER, NIGHT_OUT)
    setStargazeView({ captionOn: false })
    closeEyepiece(S.reduced)
    const ctx = S.ctx
    S.ctx = null
    if (ctx && S.covered && (S.scope || S.reduced) && FADE_EXITS.has(reason)) {
      const r = S.reduced
      void ctx.transition({ out: r ? 120 : 250, hold: 0, in: r ? 150 : 350 }).catch(() => {})
    }
  },

  exitPose() {
    // left before the fade covered the screen: stay where you stood
    if (!S.covered) return null
    const g = STATIONS[S.station]
    return { pos: S.exitFeet.copy(g.exitFeet), yaw: g.exitYaw, pitch: 0 }
  },

  Hud: StargazeHud,
}

export default stargaze
