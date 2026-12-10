/**
 * The lighthouse lookout (skyview.md §1.1, §3.1–§3.2): the 'lookout' activity at the brass spyglass on the gallery.
 * The view is the spyglass's: zoom 1–6× (entering at 2.2×), a ±100° window around the tree's bearing, labels on the
 * places in view (names only where the map shows them), and gifts never drawn while looking.
 *
 * Mouse (or a drag, or WASD) aims; the wheel, a pinch, + / − or the touch buttons zoom. A click, Space or a tap on a
 * label glides in on it (or steps the zoom presets with nothing focused); Tab and Shift+Tab (or V) step between
 * labels and Enter zooms in on one; E or R recentres on the tree. Esc or the × steps back.
 *
 * The eye never moves, so every label's aim and distance is worked out once. Labels are projected in `late()`, after
 * the camera's matrices are final, and written only when they move. Nothing allocates per frame.
 *
 * Dev and shot params: `zoom`, `yaw` (degrees from the tree's bearing, left positive), `pitch` (degrees), `target` (a
 * label's id to aim at), `lod=0` (no detail bias, to measure what the bias costs).
 */
import * as THREE from 'three'
import { findStandSpot, popEnv, prefersReducedMotion, pushEnv } from '../../activity'
import { touchLayerOn } from '../../activity/input'
import type { ActPresence, ActivityCtx, ActivityInput, ActivityModule, CameraOut, PoseOut } from '../../activity'
import { TREE } from '../../lib/config'
import { player } from '../../lib/runtime'
import { useGame } from '../../lib/store'
import { groundHeight } from '../../world/shape'
import { DISTANCES, LookoutHud, labelEls, lookoutView, setLookoutView } from './LookoutHud'
import { DEG, easeRig, glideRig, heading, makeRig, nudgeZoom, rigYaw, rigZoom, setRig, steerRig, wrap, writeCamera, zoomText, type Rig, type RigLimits } from './rig'
import { beamYaw, headingOf } from './beam'
import { closeEyepiece, flushEyepiece, openEyepiece, spy } from './skyState'
import { LOOKOUT_GEO, yawToward } from './stations'
import { TARGETS, focusLine, labelView, occlusion, occlusionLine } from './targets'

export type LookoutParams = { zoom?: string | number; yaw?: string | number; pitch?: string | number; lod?: string; target?: string } | null | undefined

const EYE = LOOKOUT_GEO.eye
const TREE_YAW = yawToward(EYE, 0, 0)
const LIM: RigLimits = { centre: TREE_YAW, yawLimit: 100 * DEG, pitchMin: -25 * DEG, pitchMax: 35 * DEG, zMin: 1, zMax: 6, aimTau: 0.07, zoomTau: 0.12 }
const ENTER_ZOOM = 2.2
const PRESETS = [1, 2.5, 4, 6]
const OWNER = 'skyview-lookout'
const KEY_AIM = 40 * DEG
/** The touch zoom buttons: ×1.8 a second held. */
const BUTTON_ZOOM = Math.log(1.8)
const HINT_S = 6
const E_GUARD_S = 0.3
const FOCUS_HOLD_MS = 250
const ANNOUNCE_MS = 600
const DOUBLE_TAP_MS = 320

/** Each label's aim from the eye: yaw from the tree's bearing, pitch, and the zoom a glide goes to (distance / 70). */
const AIMS = TARGETS.map((t, i) => {
  const h = Math.hypot(t.anchor.x - EYE.x, t.anchor.z - EYE.z)
  return { rel: wrap(yawToward(EYE, t.anchor.x, t.anchor.z) - TREE_YAW), pitch: Math.atan2(t.anchor.y - EYE.y, h), zoom: Math.min(6, Math.max(2, DISTANCES[i] / 70)) }
})
const TREE_I = TARGETS.findIndex((t) => t.id === 'tree')
/** What hides each place from the eye. The eye, the anchors, the land and the tree never move, so this is fixed. */
const OCC = TARGETS.map((t) => occlusion(EYE, t))
/** Occluded labels are drawn at 45% (skyview.md §3.2); a focused one comes up to full so its card reads. */
const OCC_ALPHA = 0.45

/*
 * The tree fade (`treeFade`, framework P1: the env accepts it but doesn't draw it yet). While a place the tree hides is
 * focused, within 4° of the trunk at 2× or more, the lookout asks for it, so the place can show through. The opening view
 * is centred on the tree's own label at 2.2×, so it keeps its tree. It comes back past 5°, so it doesn't flicker.
 */
const FADE_IN = 4 * DEG
const FADE_OUT = 5 * DEG
const FADE_ZOOM = 2
const TREE_D = Math.hypot(EYE.x, EYE.z)
const TRUNK_LO = Math.atan2(groundHeight(0, 0) - EYE.y, TREE_D)
const TRUNK_HI = Math.atan2(TREE.height - EYE.y, TREE_D)
/** How far the view's centre is from the tree's trunk, as an angle (the rig's yaw is relative to the tree's bearing). */
const trunkAngle = (r: Rig) => Math.hypot(r.y * Math.cos(r.p), r.p - Math.min(TRUNK_HI, Math.max(TRUNK_LO, r.p)))
/** Labels from near to far: the farther of two overlapping labels moves down. */
const NEAR_FIRST = TARGETS.map((_, i) => i).sort((a, b) => DISTANCES[a] - DISTANCES[b])

/** Aim and zoom are remembered for the session and restored on the next look. */
const memory = { has: false, y: 0, p: 0, z: ENTER_ZOOM }

type Screen = { x: number; y: number; on: boolean; alpha: number; wx: number; wy: number; wa: number; wv: boolean; w: number; h: number; ahead: boolean; litUntil: number; wl: boolean }
/** wx, wy, wa, wl: what was last written (far off to start, so the first frame writes; NaN would never compare). */
const SCR: Screen[] = TARGETS.map(() => ({ x: 0, y: 0, on: false, alpha: 0, wx: -1e9, wy: -1e9, wa: -1, wv: false, w: 120, h: 26, ahead: false, litUntil: 0, wl: false }))

/*
 * The long beam (skyview.md §3.3). A label whose bearing from the lens is within 3° of the beam's lights warm for
 * 700 ms (`data-lit`: an attribute, so React's className writes leave it alone). When the beam runs within 6° of the
 * view, the eyepiece's rim flushes warm, once per pass (not under reduced motion).
 */
const LIT = 3 * DEG
const LIT_MS = 700
const FLUSH_COS = Math.cos(6 * DEG)
const LENS = LOOKOUT_GEO.lens
const BEAM_HEADING = TARGETS.map((t) => headingOf(t.anchor.x - LENS.x, t.anchor.z - LENS.z))

const S = {
  live: false,
  ctx: null as ActivityCtx<LookoutParams> | null,
  rig: makeRig(LIM),
  age: 0,
  reduced: false,
  blend: -1,
  fromFeet: new THREE.Vector3(),
  focus: -1,
  cand: -1,
  candAt: 0,
  measureAt: 0,
  lastTapAt: -1e9,
  lastTapX: 0,
  lastTapY: 0,
  envZ: 0,
  treeFade: false,
  /** The beam runs along the view (the flush plays as it enters). */
  inBeam: false,
  hint: false,
  hintUntil: 0,
  hintPending: false,
  hudAt: 0,
  chip: '',
  detail: '',
  announce: '',
  announceAt: 0,
  /** The entry line ("Looking through the spyglass…") hasn't been announced yet. */
  entryPending: false,
  touch: false,
  presN: [0, 0, 0],
  /** Dev `lod=0`: no detail bias. */
  noLod: false,
  exitFeet: new THREE.Vector3(),
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const lod = (z: number) => (z >= 1.5 && !S.noLod ? Math.min(z, 4) : 1)
/** The lookout's env: the level-of-detail bias for the zoom, light snow (it fills a zoomed view), and the tree fade. */
const lookEnv = (blend: number) => pushEnv(OWNER, { lodScale: lod(S.envZ), snow: 0.3, treeFade: S.treeFade ? 1 : 0 }, blend)

const HINT_KEY = 'codemas-skyview-hint-lookout'
function hintSeen(): boolean {
  try {
    return sessionStorage.getItem(HINT_KEY) === '1'
  } catch {
    return false
  }
}
function markHintSeen() {
  try {
    sessionStorage.setItem(HINT_KEY, '1')
  } catch {
    /* private mode */
  }
}

/** Glides in on label i: centred, at its zoom. */
function zoomTo(i: number) {
  const a = AIMS[i]
  glideRig(S.rig, a.rel, a.pitch, a.zoom, S.reduced ? 0.05 : 0.7)
}

/** The next zoom preset up from the current zoom, wrapping to 1×. */
function stepPreset() {
  const z = Math.exp(S.rig.tz)
  const next = PRESETS.find((p) => p > z + 0.05) ?? PRESETS[0]
  glideRig(S.rig, S.rig.ty, S.rig.tp, next, S.reduced ? 0.05 : 0.35)
}

/** Tab and Shift+Tab: the next visible label left to right (or back), centred at the current zoom. */
function cycle(dir: 1 | -1) {
  let order: number[] = []
  for (let i = 0; i < SCR.length; i++) if (SCR[i].on) order.push(i)
  if (!order.length) return
  order = order.sort((a, b) => SCR[a].x - SCR[b].x)
  const at = order.indexOf(S.focus)
  const next = order[(at < 0 ? (dir > 0 ? 0 : order.length - 1) : at + dir + order.length) % order.length]
  const a = AIMS[next]
  glideRig(S.rig, a.rel, a.pitch, Math.exp(S.rig.tz), S.reduced ? 0.05 : 0.45)
  setFocus(next, performance.now())
}

function setFocus(i: number, now: number) {
  S.focus = i
  S.cand = i
  S.candAt = now
  setLookoutView({ focus: i })
  if (i >= 0) {
    const s = useGame.getState()
    const t = TARGETS[i]
    const occ = OCC[i]
    const line = focusLine(labelView(t, s.visited, s.questions, s.finds), DISTANCES[i], occ ? occlusionLine(occ) : undefined)
    // the entry line still waiting (the first focus lands within 250 ms of it): say both, in order
    S.announce = S.entryPending ? `${S.announce} ${line}` : line
    S.entryPending = false
    S.announceAt = now + ANNOUNCE_MS
  }
}

/** A tap on a label (CSS px from the canvas's top-left), with a little slop: its index, or −1. */
function labelAt(x: number, y: number): number {
  let best = -1
  let bestD = Infinity
  for (let i = 0; i < SCR.length; i++) {
    const s = SCR[i]
    if (!s.on) continue
    const l = s.x - s.w / 2 - 8, r = s.x + s.w / 2 + 8, t = s.y - 6 - s.h - 8, b = s.y + 2
    if (x < l || x > r || y < t || y > b) continue
    const d = Math.abs(x - s.x) + Math.abs(y - (s.y - 6 - s.h / 2))
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

function updateStatus(ctx: ActivityCtx<LookoutParams>) {
  if (S.age < S.hudAt) return
  S.hudAt = S.age + 0.25
  const chip = zoomText(rigZoom(S.rig))
  const detail = `Facing ${heading(rigYaw(S.rig))}`
  if (chip === S.chip && detail === S.detail) return
  S.chip = chip
  S.detail = detail
  ctx.setHud({ detail, chips: [{ id: 'zoom', text: chip }] })
}

function updateHint(ctx: ActivityCtx<LookoutParams>, touch: boolean) {
  if (S.hintPending && S.age > 0.8) {
    S.hintPending = false
    S.hintUntil = S.age + HINT_S
    markHintSeen()
  }
  const want = S.age < S.hintUntil
  if (want === S.hint && touch === S.touch) return
  S.hint = want
  ctx.setHud({ hint: want ? { text: touch ? 'Drag to look around. Pinch to zoom.' : 'Move the mouse to look around. Scroll to zoom.' } : null })
}

// ---- dev hooks (`__codemas.skyview`) -------------------------------------------------------------------------------

/** Aims the running lookout: degrees from the tree's bearing (left positive) and up, and the zoom. */
export function devAim(yawDeg: number | null, pitchDeg: number | null, zoom: number | null): boolean {
  if (!S.live) return false
  const r = S.rig
  setRig(r, yawDeg !== null ? yawDeg * DEG : r.ty, pitchDeg !== null ? pitchDeg * DEG : r.tp, zoom ?? Math.exp(r.tz))
  return true
}

/** Aims the running lookout straight at a label (TARGETS id), at its glide zoom or the one given. */
export function devAimAt(id: string, zoom: number | null): boolean {
  const i = TARGETS.findIndex((t) => t.id === id)
  if (!S.live || i < 0) return false
  setRig(S.rig, AIMS[i].rel, AIMS[i].pitch, zoom ?? AIMS[i].zoom)
  return true
}

/** What `__codemas.skyview.check()` reports about a running lookout: the view and every label on screen. */
export function lookoutState() {
  if (!S.live) return null
  return {
    zoom: Math.round(rigZoom(S.rig) * 100) / 100,
    yawDeg: Math.round(wrap(S.rig.y) / DEG),
    pitchDeg: Math.round(S.rig.p / DEG),
    focus: S.focus >= 0 ? TARGETS[S.focus].id : null,
    occluded: TARGETS.flatMap((t, i) => (OCC[i] ? [`${t.id}:${OCC[i]}`] : [])),
    treeFade: S.treeFade,
    labels: TARGETS.flatMap((t, i) => (SCR[i].on ? [{ id: t.id, x: Math.round(SCR[i].x), y: Math.round(SCR[i].y), alpha: Math.round(SCR[i].alpha * 100) / 100 }] : [])),
  }
}

// ---- the module ---------------------------------------------------------------------------------------------------

const _v = new THREE.Vector3()
const _fwd = new THREE.Vector3()

const lookout: ActivityModule<LookoutParams> = {
  enter(ctx) {
    const p: NonNullable<LookoutParams> = ctx.params ?? {}
    S.live = true
    S.ctx = ctx
    S.age = 0
    S.reduced = prefersReducedMotion()
    S.blend = -1
    S.fromFeet.copy(player.pos)
    S.fromFeet.y -= 1.6
    S.focus = -1
    S.cand = -1
    S.candAt = 0
    S.measureAt = 0
    S.lastTapAt = -1e9
    S.hint = false
    S.hintUntil = 0
    S.hintPending = !hintSeen()
    S.hudAt = 0
    S.chip = ''
    S.detail = ''
    S.touch = false
    for (const s of SCR) {
      s.on = false
      s.wx = s.wy = -1e9
      s.wa = -1
      // as LookoutHud renders them: hidden until a frame puts them on screen, and unlit
      s.wv = false
      s.wl = false
      s.litUntil = 0
    }
    S.inBeam = false
    S.rig = makeRig(LIM)
    if (memory.has) setRig(S.rig, memory.y, memory.p, memory.z)
    else setRig(S.rig, 0, AIMS[TREE_I].pitch, ENTER_ZOOM)
    const zy = num(p.yaw)
    const zp = num(p.pitch)
    const zz = num(p.zoom)
    if (zy !== null || zp !== null || zz !== null) setRig(S.rig, zy !== null ? zy * DEG : S.rig.ty, zp !== null ? zp * DEG : S.rig.tp, zz ?? Math.exp(S.rig.tz))
    S.noLod = p.lod === '0'
    if (p.target) devAimAt(p.target, zz)
    S.envZ = rigZoom(S.rig)
    S.treeFade = false
    lookEnv(0.6)
    spy.active = true
    openEyepiece('lookout')
    spy.yaw = rigYaw(S.rig)
    spy.pitch = S.rig.p
    S.announce = `Looking through the spyglass. Facing ${heading(rigYaw(S.rig))}.`
    S.entryPending = true
    S.announceAt = performance.now() + 300
    setLookoutView({ focus: -1, announce: '', occluded: OCC })
  },

  update(ctx, dt, input: Readonly<ActivityInput>) {
    S.age += dt
    const r = S.rig
    const now = performance.now()
    // touch copy on the touch layer (where the HUD hides key chips), or once the last input was a touch
    const touch = input.touch || touchLayerOn()
    if (touch !== lookoutView.touch) setLookoutView({ touch })

    // E or R recentres on the tree (the E that started it may still be in the first frame)
    if ((input.secondaryPressed && S.age > E_GUARD_S) || input.pressed.KeyR) glideRig(r, 0, AIMS[TREE_I].pitch, ENTER_ZOOM, S.reduced ? 0.05 : 0.7)
    // Tab / Shift+Tab, or V: step between labels; Enter zooms in on the focused one
    if (input.pressed.Tab || input.cyclePressed) cycle(input.boost ? -1 : 1)
    if (input.confirmPressed && S.focus >= 0) zoomTo(S.focus)
    // a click or Space: in on the focused label, or the next preset
    if (input.primaryPressed && !input.tap) {
      if (S.focus >= 0) zoomTo(S.focus)
      else stepPreset()
    }
    // a tap: on a label, glide in on it; a second tap close by steps the presets
    if (input.tap) {
      const hit = labelAt(input.tap.x, input.tap.y)
      const dbl = now - S.lastTapAt < DOUBLE_TAP_MS && Math.abs(input.tap.x - S.lastTapX) < 30 && Math.abs(input.tap.y - S.lastTapY) < 30
      if (hit >= 0) {
        setFocus(hit, now)
        zoomTo(hit)
        S.lastTapAt = -1e9
      } else if (dbl) {
        stepPreset()
        S.lastTapAt = -1e9
      } else {
        S.lastTapAt = now
        S.lastTapX = input.tap.x
        S.lastTapY = input.tap.y
      }
    }
    steerRig(r, input, dt, KEY_AIM)
    const zb = (input.buttons['zoom-in'] ? 1 : 0) - (input.buttons['zoom-out'] ? 1 : 0)
    if (zb) nudgeZoom(r, zb * BUTTON_ZOOM * dt)
    easeRig(r, dt)

    const z = rigZoom(r)
    const fade = z >= FADE_ZOOM && S.focus >= 0 && OCC[S.focus] === 'tree' && trunkAngle(r) < (S.treeFade ? FADE_OUT : FADE_IN)
    if (fade !== S.treeFade || Math.abs(z - S.envZ) >= 0.1) {
      S.treeFade = fade
      S.envZ = z
      lookEnv(0.3) // blending from where it is, so a zoom mid-fade doesn't snap the fade
    }
    spy.yaw = rigYaw(r)
    spy.pitch = r.p

    if (S.announce && now >= S.announceAt) {
      setLookoutView({ announce: S.announce })
      S.announce = ''
      S.entryPending = false
    }
    updateHint(ctx, touch)
    S.touch = touch
    // the card's "Click to zoom in" only while a click would
    const canZoom = S.focus >= 0 && AIMS[S.focus].zoom > Math.exp(r.tz) + 0.1
    if (canZoom !== lookoutView.canZoom) setLookoutView({ canZoom })
    updateStatus(ctx)
  },

  pose(out: PoseOut) {
    out.pos.copy(LOOKOUT_GEO.standRoot)
    out.pos.y += 1.6
    out.yaw = wrap(LOOKOUT_GEO.yaw + Math.PI)
    out.pitch = 0
    out.pose = 'lean'
    out.lean = 0
    out.crouch = 0
    out.vel.set(0, 0, 0)
    out.prop = null
  },

  camera(out: CameraOut) {
    // glide in from the player's eyes; snap if the camera was somewhere else entirely (a dev start)
    if (S.blend < 0) S.blend = S.reduced || out.pos.distanceToSquared(EYE) > 100 ? 0 : 0.9
    writeCamera(S.rig, out, EYE)
    // the gallery railing stands 1.6 m in front of the eye, its tree-side post right under the tree: a near plane
    // past it keeps it (and the spyglass's own tube) out of the eyepiece; to the sides it is farther and still shows
    out.near = 1.7
    out.fogScale = 1 / (1 + 0.22 * (rigZoom(S.rig) - 1))
    out.blend = S.blend
    return true
  },

  late(camera: THREE.PerspectiveCamera) {
    const W = window.innerWidth
    const H = window.innerHeight
    const R = Math.min(0.46 * W, 0.46 * H)
    const cx = W / 2
    const cy = H / 2
    const now = performance.now()
    camera.getWorldDirection(_fwd)

    // the long beam: both cones' headings, a flush as one comes along the view
    const by = beamYaw()
    const cb = Math.cos(by)
    const sb = Math.sin(by)
    const inBeam = Math.abs(_fwd.x * cb - _fwd.z * sb) > FLUSH_COS
    if (inBeam && !S.inBeam && !S.reduced) flushEyepiece()
    S.inBeam = inBeam

    // sizes, 4 times a second (read before this frame's writes)
    if (now >= S.measureAt) {
      S.measureAt = now + 250
      for (let i = 0; i < SCR.length; i++) {
        const el = labelEls[i]
        if (el && SCR[i].wv) {
          SCR[i].w = el.offsetWidth || SCR[i].w
          SCR[i].h = el.offsetHeight || SCR[i].h
        }
      }
    }

    // project, and find the label nearest the view's centre
    const thr = Math.max(1.5 * DEG, 0.12 * (camera.fov / 2) * DEG)
    let cand = -1
    let candA = thr
    for (let i = 0; i < SCR.length; i++) {
      const s = SCR[i]
      const a = TARGETS[i].anchor
      _v.copy(a).sub(camera.position)
      s.ahead = _v.dot(_fwd) > 0
      if (s.ahead) {
        const ang = _fwd.angleTo(_v)
        if (ang < candA) {
          candA = ang
          cand = i
        }
      }
      _v.copy(a).project(camera)
      s.x = ((_v.x + 1) / 2) * W
      s.y = ((1 - _v.y) / 2) * H
      const d = Math.hypot(s.x - cx, s.y - cy)
      s.on = s.ahead && d < R - 12
      // fade over the last 24 px before the rim
      s.alpha = s.on ? Math.min(1, (R - 12 - d) / 24) * (OCC[i] && i !== S.focus ? OCC_ALPHA : 1) : 0
      if (s.on && Math.min(Math.abs(wrap(by - BEAM_HEADING[i])), Math.abs(wrap(by + Math.PI - BEAM_HEADING[i]))) < LIT) s.litUntil = now + LIT_MS
    }
    // overlap: the farther of two intersecting labels moves down by its height + 4 px
    for (let k = 0; k < NEAR_FIRST.length; k++) {
      const i = NEAR_FIRST[k]
      const s = SCR[i]
      if (!s.on) continue
      for (let m = 0; m < k; m++) {
        const o = SCR[NEAR_FIRST[m]]
        if (!o.on) continue
        const overlapX = Math.abs(s.x - o.x) < (s.w + o.w) / 2
        const overlapY = s.y - s.h < o.y && o.y - o.h < s.y
        if (overlapX && overlapY) s.y = o.y + s.h + 4
      }
    }
    // writes, only when something moved
    for (let i = 0; i < SCR.length; i++) {
      const el = labelEls[i]
      if (!el) continue
      const s = SCR[i]
      if (s.on !== s.wv) {
        s.wv = s.on
        el.style.visibility = s.on ? 'visible' : 'hidden'
      }
      if (!s.on) continue
      if (Math.abs(s.x - s.wx) >= 0.5 || Math.abs(s.y - s.wy) >= 0.5) {
        s.wx = s.x
        s.wy = s.y
        el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`
      }
      const lit = now < s.litUntil
      if (lit !== s.wl) {
        s.wl = lit
        el.toggleAttribute('data-lit', lit)
      }
      if (Math.abs(s.alpha - s.wa) >= 0.02) {
        s.wa = s.alpha
        el.style.opacity = s.alpha.toFixed(2)
      }
    }
    // focus, with 250 ms of hysteresis
    if (cand !== S.cand) {
      S.cand = cand
      S.candAt = now
    } else if (S.cand !== S.focus && now - S.candAt >= FOCUS_HOLD_MS) setFocus(S.cand, now)
  },

  presence(out: ActPresence) {
    S.presN[0] = Math.round(rigYaw(S.rig) / DEG / 2) * 2
    S.presN[1] = Math.round(S.rig.p / DEG / 2) * 2
    S.presN[2] = Math.round(rigZoom(S.rig) * 10) / 10
    out.n = S.presN
  },

  exit() {
    if (!S.live) return
    S.live = false
    S.ctx = null
    popEnv(OWNER, 0.6)
    spy.active = false
    closeEyepiece(S.reduced)
    memory.has = true
    memory.y = S.rig.ty
    memory.p = S.rig.tp
    memory.z = Math.exp(S.rig.tz)
    setLookoutView({ focus: -1, announce: '' })
  },

  exitPose() {
    // where you stood, facing the tree. If that spot won't take a standing capsule (squeezed against the watch room's
    // wall), the framework would search outward from it toward the tree and could land on the stand's post, so step
    // back to the clear deck beside the stand instead, on the side you came from.
    let pos: THREE.Vector3 = S.fromFeet
    if (!findStandSpot(S.fromFeet, { radius: 0.5 })) {
      const [a, b] = LOOKOUT_GEO.sides
      pos = S.fromFeet.distanceToSquared(a) <= S.fromFeet.distanceToSquared(b) ? a : b
    }
    return { pos: S.exitFeet.copy(pos), yaw: yawToward(pos, 0, 0), pitch: 0 }
  },

  Hud: LookoutHud,
}

export default lookout
