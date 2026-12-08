/**
 * Dev only: the framework's own 'test' activity, `__codemas.activity`, `__codemas.env`, `__codemas.time`,
 * `__codemas.build()`, `__codemas.simTime()`, `__codemas.onTick(cb)` and `?activity=<id>` (every other query key goes to
 * params as a string). Nothing here ships: the whole module body sits behind import.meta.env.DEV.
 */
import { createElement } from 'react'
import * as THREE from 'three'
import { BUILD } from '../lib/devflags'
import { player } from '../lib/runtime'
import { useGame } from '../lib/store'
import { HudSlot } from '../ui/activity/HudSlot'
import { aim } from './camera'
import { onTick, playerBound } from './driver'
import { canvasGestures } from './gestures'
import { input, scriptInput, scriptState } from './input'
import { promptAudit } from './prompts'
import { activityDefs, registerActivity } from './registry'
import { findStandSpot } from './standSpot'
import { endActivity, startActivity, useActivity } from './store'
import { fadeTeleport, warmPrograms } from './transitions'
import { forEachRemote, injectRemote, presenceStats, registerPresenceView, remoteList, removeRemote, ACT_FADE } from './presence'
import { encodeState } from '../lib/backend'
import { onWorldClockJump, setWorldDev, worldNow, worldSec, worldSkew } from '../lib/worldTime'
import { envNow, envStack, popEnv, pushEnv, registerSnowShelter, type EnvPatch, type SnowShelter } from './env'
import { railNow } from '../world/rail/timetable'
import { makePartMatrices, makeRig, partAnchors, solveAvatar } from '../world/Avatar'
import { DEFAULT_AVATAR, type Avatar, type PlayerState } from '../lib/types'
import type { ActivityDef, ActivityId, ActivityInput, ActivityModule, AvatarPose, ExitReason, TouchLayout } from './types'

/** The test's remote view: `act.ph` picks a pose by index, `act.n` = [lean, crouch, headYaw], `act.s` 1 hides the hat. */
const TEST_POSES: AvatarPose[] = ['stand', 'walk', 'sit', 'ski', 'sled', 'float', 'soak', 'feet', 'ride', 'glide', 'fold', 'lean', 'recline']

/** The test's own Hud: one card through HudSlot, so the slot hosts and the module Hud path get exercised. */
const TestHud = () =>
  createElement(HudSlot, {
    name: 'card',
    children: createElement('div', { className: 'lg lg-thick lg-sheen lg-capsule', 'data-qa': 'act-test-card', style: { padding: '10px 16px', textAlign: 'center' } }, 'HudSlot card'),
  })

function testModule(): ActivityModule<Record<string, string>> {
  let tabs = 0
  let taps = 0
  let gestures = 0
  let angle = 0
  let yaw0 = 0
  /** Its own paused sheet is up (Space raised it): it freezes, and Enter (input.confirmPressed) or [Resume] lifts it. */
  let sheet = false
  let off: (() => void) | null = null
  const feet = new THREE.Vector3()
  const eye = new THREE.Vector3()
  const target = new THREE.Vector3()
  let ctxRef: Parameters<ActivityModule['enter']>[0] | null = null
  const chips = () => [
    { id: 'tab', text: `Tab ${tabs}` },
    { id: 'tap', text: `Tap ${taps}`, tone: taps ? ('green' as const) : ('plain' as const) },
    { id: 'gesture', text: `Gesture ${gestures}` },
  ]
  return {
    enter(ctx) {
      ctxRef = ctx
      tabs = taps = gestures = 0
      sheet = false
      feet.copy(player.pos).setY(player.pos.y - 1.6)
      yaw0 = player.yaw
      angle = yaw0
      off = canvasGestures.on(() => {
        gestures++
        ctxRef?.setHud({ chips: chips() })
      })
      ctx.setHud({ detail: 'Framework check', chips: chips(), hint: { text: 'Drag or use the arrows to orbit · Space pauses', key: 'Tab', ring: true }, ring: true })
      // a 1 s fade on enter: out 300, hold 200, in 500
      return ctx.transition({ out: 300, hold: 200, in: 500, color: '#0b0d14' })
    },
    update(ctx, dt, i: Readonly<ActivityInput>) {
      // its own sheet (it keeps updating while that's up): frozen until Enter, [Resume] (pause(false)) or Esc
      if (sheet) {
        if (i.confirmPressed) {
          sheet = false
          ctx.setHud({ paused: null })
        }
        return
      }
      let changed = false
      if (i.pressed.Tab) {
        tabs++
        changed = true
      }
      if (i.tap) {
        taps++
        changed = true
      }
      if (changed) ctx.setHud({ chips: chips() })
      if (i.primaryPressed) {
        sheet = true
        ctx.setHud({ paused: { title: 'Test paused', body: 'The paused sheet, opened by the activity.' } })
        return
      }
      angle -= i.lookDX + dt * 0.15
      ctx.setRing((performance.now() / 4000) % 1)
    },
    pause(paused) {
      // [Resume] on its own sheet clears it and says so here
      if (!paused) sheet = false
    },
    pose(out) {
      out.pos.set(feet.x, feet.y + 1.6, feet.z)
      out.yaw = yaw0
      out.pitch = 0
      out.pose = 'stand'
    },
    camera(out) {
      eye.set(feet.x + Math.sin(angle) * 6, feet.y + 3, feet.z + Math.cos(angle) * 6)
      target.set(feet.x, feet.y + 1.2, feet.z)
      aim(out, eye, target)
      out.showSelf = true
      return true
    },
    exit() {
      off?.()
      off = null
      ctxRef = null
    },
    exitPose() {
      // 3 m ahead of where it started, facing the same way
      return { pos: new THREE.Vector3(feet.x - Math.sin(yaw0) * 3, feet.y, feet.z - Math.cos(yaw0) * 3), yaw: yaw0 }
    },
    Hud: TestHud,
  }
}

/** The test def: pointer 'free' (the input-surface checks), or 'lock' to check the lock paths; touch 'look' by default. */
function testDef(pointer: 'free' | 'lock', touch: TouchLayout): ActivityDef<Record<string, string>> {
  return {
    id: 'test',
    feature: 'framework',
    title: 'Test activity',
    exitLabel: 'Leave the test',
    badge: 'Testing',
    movement: 'pose',
    pointer,
    presence: 'event',
    policy: { menu: 'pause', map: 'pause', modal: 'pause', hidden: 'pause', unlock: 'pause' },
    touch,
    touchButtons: [{ id: 'act', label: 'Act' }],
    keys: ['Tab'],
    load: async () => ({ default: testModule() }),
  }
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  let testPointerMode: 'free' | 'lock' = 'free'
  let testTouchMode: TouchLayout = 'look'
  let offTest = registerActivity(testDef(testPointerMode, testTouchMode))
  const offView = registerPresenceView('test', {
    pose(r, out) {
      const a = r.state.act
      if (!a) return
      if (a.ph !== undefined) out.pose = TEST_POSES[Math.round(a.ph)] ?? 'stand'
      if (a.n) {
        out.lean = a.n[0] ?? 0
        out.crouch = a.n[1] ?? 0
        out.headYaw = a.n[2] ?? 0
      }
      out.hide = a.s === 1
    },
  })
  const COATS = ['#c8324a', '#2f6b4f', '#3a5fb8', '#e0a030', '#7a3fa0', '#2a8f9a', '#d9643a', '#556070']
  const HATS: Avatar['hatStyle'][] = ['beanie', 'santa', 'earmuffs']
  /** A demo bot's state: `p` is the eye point (feet + 1.6). */
  const bot = (id: string, x: number, y: number, z: number, yaw = 0, extra: Partial<PlayerState> = {}): PlayerState => {
    const n = Number(id.replace(/\D/g, '')) || 0
    return {
      id: id.startsWith('bot:') || id.startsWith('ghost:') ? id : `bot:${id}`,
      username: extra.username ?? `Bot ${n || id}`,
      avatar: { ...DEFAULT_AVATAR, coat: COATS[n % COATS.length], hatStyle: HATS[n % HATS.length] },
      p: [x, y, z],
      yaw,
      moving: false,
      t: worldNow(),
      act: null,
      ...extra,
    }
  }

  const w = window as unknown as { __codemas?: Record<string, unknown> }
  let simT = 0
  const offSim = onTick((dt) => {
    simT += dt
  })
  w.__codemas = {
    ...w.__codemas,
    activity: {
      start: (id: ActivityId, params: unknown = {}) => startActivity(id, params),
      end: (reason: ExitReason = 'dev') => endActivity(reason),
      state: () => {
        const s = useActivity.getState()
        return { current: s.current, hud: s.hud, prompt: useGame.getState().prompt, input: { ...input } }
      },
      list: () => activityDefs().map((d) => d.id),
      input: (patch?: Partial<ActivityInput> | null) => {
        if (patch === undefined) return scriptState()
        scriptInput(patch)
        return scriptState()
      },
      hud: () => useActivity.getState().hud,
      promptAudit,
      /** Re-registers the test activity with this pointer mode (takes effect on its next start). */
      testPointer: (pointer: 'free' | 'lock') => {
        offTest()
        testPointerMode = pointer
        offTest = registerActivity(testDef(testPointerMode, testTouchMode))
        return pointer
      },
      /** Re-registers the test activity with this touch layout (takes effect on its next start). */
      testTouch: (layout: TouchLayout) => {
        offTest()
        testTouchMode = layout
        offTest = registerActivity(testDef(testPointerMode, testTouchMode))
        return layout
      },
      // framework checks: a stand spot near a point (feet, or null), a validated fade-teleport, the program warm-up
      standSpot: (x: number, y: number, z: number, radius?: number) => findStandSpot(new THREE.Vector3(x, y, z), { radius })?.toArray() ?? null,
      fadeTeleport: (x: number, y: number, z: number, yaw = player.yaw, ms?: number) => fadeTeleport(new THREE.Vector3(x, y, z), yaw, { ms }),
      warm: async () => {
        const gl = (window as unknown as { __codemas?: { gl?: THREE.WebGLRenderer } }).__codemas?.gl
        const before = gl?.info.programs?.length ?? null
        const t = performance.now()
        await warmPrograms()
        return { before, after: gl?.info.programs?.length ?? null, ms: Math.round(performance.now() - t) }
      },
    },
    /** Presence checks: demo bots, the remotes' resolved poses, and what this tab sends. */
    presence: {
      bot,
      inject: (s: PlayerState) => injectRemote(s),
      remove: (id: string) => removeRemote(id),
      /** Removes every bot and ghost. */
      clear: () => {
        const ids: string[] = []
        forEachRemote((id, _p, r) => r.bot && ids.push(id))
        ids.forEach(removeRemote)
        return ids.length
      },
      list: () =>
        remoteList().map((rt) => ({
          id: rt.id,
          pose: rt.pose.pose,
          pos: rt.pose.pos.toArray().map((v) => +v.toFixed(2)),
          yaw: +rt.pose.yaw.toFixed(3),
          fade: +rt.fade.toFixed(3),
          dist: +Math.sqrt(rt.d2).toFixed(1),
          bot: rt.r.bot,
          act: rt.r.state.act?.k ?? null,
          name: rt.r.state.username,
        })),
      /**
       * This tab's presence traffic (default: the last 5 s) and the send planner's view: packets sent and received a
       * second, the current intervals, who's moving, the project estimate against PRESENCE_BUDGET, and the last
       * packet's wire JSON and size.
       */
      stats: (windowMs?: number) => {
        const { last, ...s } = presenceStats(windowMs)
        const wire = last ? JSON.stringify(encodeState(last)) : null
        return { ...s, bytes: wire?.length ?? null, wire }
      },
      /** A packet's JSON and size for a state (default: a walker here with velocity and an activity). */
      encode: (s?: PlayerState) => {
        const st =
          s ??
          bot('bot:00000000-0000-4000-8000-000000000000', player.pos.x, player.pos.y, player.pos.z, player.yaw, {
            id: '8d5a1f3e-1c2b-4f6a-9e7d-2a1b3c4d5e6f',
            pitch: player.pitch,
            vel: [8.73, -0.4, -3.21],
            act: { k: 'train', ph: 2, s: 3, t0: worldNow() },
            tp: 3,
          })
        const wire = JSON.stringify(encodeState(st))
        return { bytes: wire.length, wire }
      },
      fade: ACT_FADE,
    },
    /**
     * The avatar's contact points as the rig solves them (Avatar.tsx's header): per pose (default: all), relative to
     * the root and facing −Z, in metres: the seat, the feet (between the sole middles), the hands and the head's centre.
     */
    avatar: {
      anchors: (pose?: AvatarPose, crouch = 0, lean = 0) => {
        const rig = makeRig()
        const m = makePartMatrices()
        const a = { handL: new THREE.Vector3(), handR: new THREE.Vector3(), feet: new THREE.Vector3(), seat: new THREE.Vector3() }
        const head = new THREE.Vector3()
        const cm = (v: THREE.Vector3) => v.toArray().map((n) => Math.round(n * 100) / 100 || 0)
        const out: Record<string, Record<string, number[]>> = {}
        for (const p of pose ? [pose] : TEST_POSES) {
          rig.pose = p
          rig.crouch = crouch
          rig.lean = lean
          partAnchors(solveAvatar(rig, m), a)
          head.set(0, 0.18, 0).applyMatrix4(m.head)
          out[p] = { seat: cm(a.seat), feet: cm(a.feet), handL: cm(a.handL), handR: cm(a.handR), head: cm(head) }
        }
        return out
      },
    },
    /**
     * The env stack: `push(owner, patch, blendSec?)`, `pop(owner, blendSec?)`, `stack()`, `now()` (the resolved values),
     * `shelter(id, box)` (returns its unregister), `clear()` pops every patch.
     */
    env: {
      push: (owner: string, patch: EnvPatch, blendSec?: number) => pushEnv(owner, patch, blendSec),
      pop: (owner: string, blendSec?: number) => popEnv(owner, blendSec),
      stack: envStack,
      now: () => ({ ...envNow, fogColor: '#' + envNow.fogColor.getHexString(), background: '#' + envNow.background.getHexString() }),
      shelter: (id: string, box: SnowShelter) => registerSnowShelter(id, box),
      clear: () => {
        for (const e of envStack()) popEnv(e.owner)
      },
    },
    /**
     * The world clock: `now()` (epoch ms), `sec()` (since 2026-12-01Z), `rail()` (this frame's rail sample), `skew()`,
     * `set(v, freeze?)` (like ?wt= and &wtfreeze=1: seconds to offset, an ISO date to run on from, null for the real
     * clock; `freeze` holds it there), `jumps(cb)`.
     */
    time: {
      now: worldNow,
      sec: worldSec,
      rail: railNow,
      skew: worldSkew,
      set: (v: string | number | null, freeze = false) => {
        setWorldDev(v, freeze)
        return new Date(worldNow()).toISOString()
      },
      jumps: onWorldClockJump,
    },
    build: () => ({ ...BUILD }),
    /** Seconds of simulated frame time the player's tick has run (exact steps under ?fps=N). */
    simTime: () => simT,
    onTick,
  }

  // a hot update re-runs this module: drop the old registration and tick hooks first
  let offAuto: (() => void) | null = null
  import.meta.hot?.dispose(() => {
    offTest()
    offView()
    offSim()
    offAuto?.()
  })

  // ?activity=<id>: start once the world is ready and the player exists; other query keys become string params
  const q = new URLSearchParams(location.search)
  const autostart = q.get('activity') as ActivityId | null
  if (autostart) {
    const params: Record<string, string> = {}
    q.forEach((v, k) => {
      if (k !== 'activity') params[k] = v
    })
    let tries = 0
    offAuto = onTick(() => {
      const g = useGame.getState()
      if (!g.worldReady || g.phase !== 'ready' || !playerBound()) return
      // a few frames in, so the first camera pose has settled
      if (++tries < 10) return
      offAuto?.()
      offAuto = null
      void startActivity(autostart, params).then((ok) => {
        if (!ok) console.warn(`[codemas] ?activity=${autostart} did not start`)
      })
    })
  }
}
