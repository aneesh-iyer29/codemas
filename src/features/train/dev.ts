/**
 * `__codemas.train` (train.md §12), dev builds only: entry.ts imports this behind `import.meta.env.DEV`, so nothing
 * here ships. The ride's own module loads only when a ride starts (or `state()` asks), never at boot.
 *
 * - `clock(t)` pins the rail clock at phase t of the 480 s period (frozen); `run()` lets it run again. Both break
 *   multiplayer sync by design.
 * - `at(stop)` puts you on that stop's platform (by its first door), facing the site.
 * - `board(to?)` opens the picker on the platform you stand on (or the nearest), choosing `to` if given.
 * - `ride(train, seat, view?)` seats you in a train at once.
 * - `choose(stop)` / `pick(stop)` choose a stop (aboard: to get off at; on the platform: the destination).
 * - `skip()`, `skipWait()`, `hop()` (the × now), `stay()`, `view()` and `list()` (trains, stops and next arrivals).
 * - `state()` resolves with the ride's phase, train, seat, view and choice.
 */
import * as THREE from 'three'
import { endActivity, startActivity, teleportPlayer } from '../../activity'
import { setRailClock, nextArrival, railNow, trainState, PERIOD, STOPS, TRAINS } from '../../world/rail/timetable'
import type { TrainState } from '../../world/rail/timetable'
import { playerPlatform } from './platforms'
import { intent } from './rideStore'
import { TRAIN_NAMES, stopIndex } from './rules'
import type { TrainParams } from './types'
import { PLATFORM_ANCHORS } from './anchors'
import { player } from '../../lib/runtime'

function nearestStop(): number {
  const on = playerPlatform()
  if (on >= 0) return on
  let best = 0, bestD = Infinity
  PLATFORM_ANCHORS.forEach((a, j) => {
    const d = Math.hypot(a.x - player.pos.x, a.z - player.pos.z)
    if (d < bestD) {
      bestD = d
      best = j
    }
  })
  return best
}

const w = window as unknown as { __codemas?: Record<string, unknown> }
const prev = (w.__codemas?.train ?? {}) as Record<string, unknown>
w.__codemas = {
  ...w.__codemas,
  train: {
    ...prev,
    clock(t: number) {
      const phase = ((Number(t) % PERIOD) + PERIOD) % PERIOD
      setRailClock((ws) => Math.floor(ws / PERIOD) * PERIOD + phase)
      return phase
    },
    run() {
      setRailClock(null)
    },
    at(stop: string | number) {
      const j = stopIndex(stop)
      if (j < 0) return false
      const s = STOPS[j].stands[0]
      return teleportPlayer(new THREE.Vector3(s[0], s[1], s[2]), s[3], { validate: true })
    },
    board(to?: string | number) {
      const params: TrainParams = { stop: STOPS[nearestStop()].id }
      if (to !== undefined) params.to = to
      return startActivity<TrainParams>('train', params)
    },
    ride(train: number, seat: number, view?: string) {
      const params: TrainParams = { stop: STOPS[nearestStop()].id, ride: train, seat }
      if (view) params.view = view
      return startActivity<TrainParams>('train', params)
    },
    choose(stop: string | number) {
      const j = stopIndex(stop)
      if (j >= 0) intent({ t: 'pick', j })
      return j
    },
    pick(stop: string | number) {
      const j = stopIndex(stop)
      if (j >= 0) intent({ t: 'pick', j })
      return j
    },
    skip: () => intent({ t: 'skip' }),
    skipWait: () => intent({ t: 'skipWait' }),
    stay: () => intent({ t: 'stay' }),
    view: () => intent({ t: 'view' }),
    hop: () => endActivity('button'),
    list() {
      const t = railNow()
      const st: TrainState = { k: 0, frontS: 0, speed: 0, stop: -1, nextStop: 0, etaNext: 0, dwellLeft: 0 }
      const trains = Array.from({ length: TRAINS }, (_, k) => {
        trainState(k, t, st)
        return { k, name: TRAIN_NAMES[k], at: st.stop >= 0 ? STOPS[st.stop].id : null, next: STOPS[st.nextStop].id, eta: +st.etaNext.toFixed(1), dwellLeft: +st.dwellLeft.toFixed(1), speed: +st.speed.toFixed(1) }
      })
      const stops = STOPS.map((s, j) => {
        const n = nextArrival(j, t)
        return { j, id: s.id, name: s.name, next: TRAIN_NAMES[n.k], inSec: +n.inSec.toFixed(1) }
      })
      return { t: +t.toFixed(2), trains, stops }
    },
    async state() {
      return (await import('./TrainActivity')).rideState()
    },
    /** The rider's look from the view's default, in degrees (left and up positive), clamped like a player's. */
    async look(yawDeg: number, pitchDeg = 0) {
      return (await import('./TrainActivity')).devLook(yawDeg, pitchDeg)
    },
  },
}
