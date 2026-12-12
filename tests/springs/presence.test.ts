/**
 * How other players' geyser flights look (src/features/springs/presence.ts; springs.md §6.1–6.2): a remote rider climbs
 * where the rider's own sim is, from the packet's `t0` alone (the curve and the push's end), at a burst and for a late
 * launch; the pose by phase; the lean into a turn; odd packets.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { cycleAt, geyserView, holdEndOf, leanOf, strengthOf } from '../../src/features/springs/presence'
import { blankFlight, FlightSim, PH } from '../../src/features/springs/flight'
import { GREAT, SKIN } from '../../src/features/springs/sites'
import { setWorldDev, WORLD_EPOCH_MS, worldNow } from '../../src/lib/worldTime'
import type { RemotePose } from '../../src/activity'
import type { Remote } from '../../src/lib/runtime'

/** A burst: a world moment whose geyser cycle reads 0 (whole 24 s cycles after the world's epoch). */
const BURST = WORLD_EPOCH_MS + 24_000 * 50_000
/** Pins the world clock at `ms` (epoch ms, whole). */
const pinAt = (ms: number) => setWorldDev(new Date(Math.round(ms)).toISOString(), true)

const remote = (act: Record<string, unknown>, vel = new THREE.Vector3()) => ({ state: { act }, vel }) as unknown as Readonly<Remote>
const pose = (): RemotePose => ({ pos: new THREE.Vector3(0, 50, 0), yaw: 0, pose: 'walk', lean: 0 }) as unknown as RemotePose

test('a remote rider climbs where the rider is: the same curve and push end from t0, at a burst and for a late launch', () => {
  try {
    for (const [s, T0] of [
      [1, 0],
      [0.85, 5.9],
    ]) {
      const t0 = BURST + T0 * 1000
      pinAt(t0)
      assert.equal(worldNow(), t0)
      assert.ok(Math.abs(cycleAt(t0) - T0) < 1e-6, `the launch's cycle time ${cycleAt(t0)} against ${T0}`)
      // the rider's own sim, on the world clock from t0
      const sim = new FlightSim()
      Object.assign(sim.f, blankFlight(), { ph: PH.ride, vs: 20 * s, t2: holdEndOf(s, t0), baseY: GREAT.floor + SKIN })
      sim.f.y = sim.f.baseY
      for (let k = 1; k <= 300 && sim.f.ph === PH.ride; k++) {
        const tau = k / 100
        sim.frame(1 / 100, { sx: 0, sz: 0, sink: 2, clear: Infinity }, tau)
        if (sim.f.ph !== PH.ride || k % 10) continue
        // a remote copy of that rider, drawn at the same moment
        pinAt(t0 + tau * 1000)
        const out = pose()
        geyserView.pose(remote({ k: 'geyser', ph: PH.ride, s: 0, t0, n: [Math.round(s * 100)] }), out, 1 / 60)
        assert.equal(out.pose, 'ride')
        assert.ok(Math.abs(out.pos.y - 1.6 - sim.f.y) <= 20 / 120 + 2e-3, `s ${s} T0 ${T0} τ ${tau}: remote feet ${(out.pos.y - 1.6).toFixed(3)} against the rider's ${sim.f.y.toFixed(3)}`)
      }
      assert.notEqual(sim.f.ph, PH.ride, 'the ride reached its apex')
    }
  } finally {
    setWorldDev(null)
  }
})

test('poses by phase: rising rides, the glide holds the parasol up, fold and Land tuck it; a ride is badged', () => {
  for (const [ph, want] of [
    [PH.ride, 'ride'],
    [PH.hop, 'ride'],
    [PH.glide, 'glide'],
    [PH.fold, 'fold'],
    [PH.land, 'fold'],
  ] as const) {
    const out = pose()
    geyserView.pose(remote({ k: 'geyser', ph }), out, 1 / 60)
    assert.equal(out.pose, want, `ph ${ph}`)
  }
  assert.equal(geyserView.badge?.(remote({ k: 'geyser', ph: PH.ride })), 'Riding the geyser')
  assert.equal(geyserView.badge?.(remote({ k: 'geyser', ph: PH.glide })), null)
})

test('odd packets: no t0 or an unknown vent leaves the dead-reckoned height; strength falls back to full', () => {
  const out = pose()
  geyserView.pose(remote({ k: 'geyser', ph: PH.ride, s: 0 }), out, 1 / 60)
  assert.equal(out.pos.y, 50)
  geyserView.pose(remote({ k: 'geyser', ph: PH.ride, s: 7, t0: worldNow() - 500 }), out, 1 / 60)
  assert.equal(out.pos.y, 50)
  for (const n of [undefined, [], [NaN], [0], [300], [-85]]) assert.equal(strengthOf(n), 1, JSON.stringify(n))
  assert.equal(strengthOf([85]), 0.85)
})

test('the lean: into the turn by sideways speed, 0.8 at full glide speed (8.5 m/s), clamped', () => {
  // facing −z (yaw 0): +x is to the right
  assert.ok(Math.abs(leanOf(8.5, 0, 0) - 0.8) < 1e-9)
  assert.ok(Math.abs(leanOf(-4.25, 0, 0) + 0.4) < 1e-9)
  assert.equal(leanOf(0, -8.5, 0), 0)
  assert.equal(leanOf(40, 0, 0), 1)
  // facing +x (yaw −π/2): +z is to the right
  assert.ok(Math.abs(leanOf(0, 8.5, -Math.PI / 2) - 0.8) < 1e-9)
})
