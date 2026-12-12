/**
 * Dev hooks (`__codemas.springs`, dev builds only, loaded by entry.ts):
 * - `ride(vent?)` starts a ride (onto the vent first if you're elsewhere); `glide({vx, vy, vz}?)` opens the parasol
 *   where you are; `drop(h?)` lifts you `h` m (default 40) and lets go, so the sector-7 catch opens it; `land()` is the
 *   Land button; `exit(reason?)` ends the activity (default 'dev').
 * - `phase(T?)` is the geyser's schedule now (or at T s into the cycle); `vent()` the vent as measured.
 * - `state()` is the flight now: phase, τ, the feet (the body's, and the flight's), the shared curve at τ and at the
 *   world clock's τ, velocity, the air below, steps, the canopy.
 * - `simulate(dt?, seconds?, s?, T0?)` flies a ride from rest at frame time dt through the same Substepper (launched at
 *   T0 s into the cycle: the push may end early under a falling column) and reports the apex and where it lands on
 *   flat ground at the vent's height (no steering).
 * - `soak(seat?)` sits you in a seat (an id like 'poi-lower-a', or an index: 3, 'poi-3'; default the nearest);
 *   `seats()` lists them with who holds each; `soakState()` is the soak's state (async: its chunk loads on the first
 *   soak); `monkeys()` the soakers, the visiting monkeys and the ground heights the World measured (null while it
 *   isn't mounted).
 * - `book()` is the visitors' book: where it lies, its prompt now and its card's state; `toBook(back?)` stands you
 *   `back` m (default 1.2) in front of the shrine's plinth, facing it.
 */
import * as THREE from 'three'
import { endActivity, startActivity, teleportPlayer, worldNow, worldSec } from '../../activity'
import type { ExitReason } from '../../activity'
import { player } from '../../lib/runtime'
import { groundHeight } from '../../world/shape'
import { SOAK_SEATS } from '../../world/sectors/springs/seats'
import type { GeyserParams, SoakParams } from './defs'
import { FlightSim } from './flight'
import { book } from './book'
import { asks, live, soakDev, soakLive } from './live'
import { remoteSitters, type Sitter } from './seating'
import { BOOK_SITE, GREAT } from './sites'
import { ascentY, geyserState, geyserT, GLIDE, PH, RIDE, rideHoldEnd, rideHoldEndAt } from './tuning'

const r3 = (v: number) => Math.round(v * 1000) / 1000

export function installDev(): () => void {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  const dev = (w.__codemas ??= {})
  const api = {
    ride: (vent: string | number = 'great') => startActivity<GeyserParams>('geyser', { vent }),
    glide: (o: { vx?: number; vy?: number; vz?: number } = {}) => startActivity<GeyserParams>('geyser', { phase: 'glide', ...o }),
    drop: (h = 40) => teleportPlayer(new THREE.Vector3(player.pos.x, player.pos.y - 1.6 + h, player.pos.z), player.yaw),
    land: () => {
      asks.land = true
    },
    exit: (reason: ExitReason = 'dev') => endActivity(reason),
    phase: (T?: number) => geyserState(T ?? geyserT(worldSec())),
    vent: () => ({ ...GREAT }),
    state: () => {
      const tauNow = (worldNow() - live.t0) / 1000
      return {
        on: live.on,
        mode: live.mode,
        ph: Object.keys(PH).find((k) => PH[k as keyof typeof PH] === live.ph),
        tau: r3(live.tau),
        tauNow: r3(tauNow),
        body: r3(player.pos.y - 1.6),
        feet: r3(live.y),
        base: r3(live.base),
        t2: r3(live.t2),
        curve: r3(live.base + ascentY(live.tau, live.s, live.t2)),
        curveNow: r3(live.base + ascentY(Math.max(0, tauNow), live.s, live.t2)),
        s: live.s,
        v: [r3(live.vx), r3(live.vy), r3(live.vz)],
        clear: Number.isFinite(live.clear) ? r3(live.clear) : null,
        steps: live.steps,
        open: r3(live.open),
        spray: r3(live.spray),
      }
    },
    soak: (seat?: string | number) => startActivity<SoakParams>('soak', seat === undefined ? {} : { seat }),
    seats: () => {
      const held = new Map(remoteSitters([] as Sitter[]).map((s) => [s.seat, s.id]))
      return SOAK_SEATS.map((s) => ({
        id: s.id,
        x: r3(s.x),
        z: r3(s.z),
        water: r3(s.water),
        yaw: r3(s.yaw),
        exit: [r3(s.exit.x), r3(s.exit.y), r3(s.exit.z)],
        by: soakLive.on && soakLive.seat === s.id ? 'you' : (held.get(s.id) ?? null),
      }))
    },
    soakState: async () => ({ ...soakLive, ...(soakLive.on ? (await import('./soak')).soakState() : {}) }),
    monkeys: () => soakDev.read?.() ?? null,
    book: () => ({ site: { ...BOOK_SITE }, prompt: book.prompt(), ...book.use.getState() }),
    toBook: (back = 1.2) => {
      const x = BOOK_SITE.x + Math.sin(BOOK_SITE.yaw) * back
      const z = BOOK_SITE.z + Math.cos(BOOK_SITE.yaw) * back
      teleportPlayer(new THREE.Vector3(x, groundHeight(x, z), z), BOOK_SITE.yaw)
    },
    simulate: (dt = 1 / 60, seconds = 25, s = 1, T0?: number) => {
      const sim = new FlightSim()
      const f = sim.f
      f.ph = PH.ride
      f.vs = RIDE.vs * s
      f.t2 = T0 === undefined ? rideHoldEnd(s) : rideHoldEndAt(s, T0)
      const inp = { sx: 0, sz: 0, sink: GLIDE.sink, clear: Infinity }
      let apex = { y: 0, t: 0 }
      let t = 0
      while (t < seconds) {
        inp.clear = f.ph === PH.ride ? Infinity : f.y
        sim.frame(dt, inp)
        t += dt
        if (f.y > apex.y) apex = { y: r3(f.y), t: r3(sim.steps / 120) }
        if (f.ph !== PH.ride && f.y <= 0) break
      }
      return { apex, landedAt: r3(sim.steps / 120), steps: sim.steps }
    },
  }
  dev.springs = { ...((dev.springs ?? {}) as Record<string, unknown>), ...api }
  return () => {
    if ((dev.springs as Record<string, unknown> | undefined)?.state === api.state) delete dev.springs
  }
}
