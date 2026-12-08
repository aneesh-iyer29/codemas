/**
 * Dev only: the framework's own 'test' activity, `__codemas.activity`, `__codemas.build()`, `__codemas.simTime()`,
 * `__codemas.onTick(cb)` and `?activity=<id>` (every other query key goes to params as a string). Nothing here ships:
 * the whole module body sits behind import.meta.env.DEV.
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
import type { ActivityDef, ActivityId, ActivityInput, ActivityModule, ExitReason } from './types'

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
      ctx.setHud({ detail: 'Framework check', chips: chips(), hint: { text: 'Drag or use the arrows to orbit · Space pauses', key: 'Tab', ring: true } })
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

/** The test def: pointer 'free' (the input-surface checks), or 'lock' to check the lock paths. */
function testDef(pointer: 'free' | 'lock'): ActivityDef<Record<string, string>> {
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
    touch: 'look',
    touchButtons: [{ id: 'act', label: 'Act' }],
    keys: ['Tab'],
    load: async () => ({ default: testModule() }),
  }
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  let offTest = registerActivity(testDef('free'))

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
        offTest = registerActivity(testDef(pointer))
        return pointer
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
    build: () => ({ ...BUILD }),
    /** Seconds of simulated frame time the player's tick has run (exact steps under ?fps=N). */
    simTime: () => simT,
    onTick,
  }

  // a hot update re-runs this module: drop the old registration and tick hooks first
  let offAuto: (() => void) | null = null
  import.meta.hot?.dispose(() => {
    offTest()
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
