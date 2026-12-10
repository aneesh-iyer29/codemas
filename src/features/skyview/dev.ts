/**
 * Dev only: `__codemas.skyview` for shots and checks (skyview.md §12). Loaded from the entry's boot in dev builds;
 * nothing here ships.
 *
 * - `check()`: the running activity, night, the sky's draws and star counts, the portrait's source and size, and the
 *   running station's own state (stargaze: timeline time, skip, zoom, aim; lookout: zoom, aim, focus, labels on screen).
 * - `reveal(v)`: seconds (holds the reveal there), 'done' or 'play'.
 * - `aim(yawDeg, pitchDeg, zoom)`: yaw from the view's centre bearing (left positive); null keeps a value.
 * - `aimAt(id, zoom?)`: the lookout, aimed straight at a label (TARGETS id: 'castle', 'tree', 'spawn'…).
 * - `seats()`: every station's prompt, eye and stand spot (world), rounded, and the spyglass's.
 * - `meteor(u)`: hold a sample shooting star at a point of its flight (0..1.25; null lets the schedule run again).
 * - `check().nextMeteor`: seconds until the shared schedule's next shooting star starts.
 * - `beam(offsetDeg)`: hold the long beam along the camera's view, turned by offsetDeg (null: back on the clock).
 * - `wink(v)`: hold the wink at v (0 open, 1 closed) while it's on (`wink=1`); null lets it run.
 */
import type * as THREE from 'three'
import { activeId, featureOn } from '../../activity'
import { devAimAt, devAim as lookoutAim, lookoutState } from './lookout'
import { worldSec } from '../../lib/worldTime'
import { devBeam, headingOf } from './beam'
import { tickCount } from './frame'
import { devMeteor, nightSkyStats } from './NightSky'
import { METEOR_SLOT_S, slotMeteor } from './reveal'
import { beamState, liftNight, sky } from './skyState'
import { devAim as stargazeAim, devReveal, devWink, stargazeState } from './stargaze'
import { LOOKOUT_GEO, STATIONS, STATION_IDS } from './stations'

const r2 = (v: number) => Math.round(v * 100) / 100

/** Seconds until the next scheduled shooting star starts (the schedule is the same for everyone). */
function nextMeteor(): number | null {
  const ws = worldSec()
  for (let k = Math.floor(ws / METEOR_SLOT_S); k < Math.floor(ws / METEOR_SLOT_S) + 50; k++) {
    const m = slotMeteor(k)
    if (m && m.start > ws) return r2(m.start - ws)
  }
  return null
}
const v3 = (v: THREE.Vector3) => [r2(v.x), r2(v.y), r2(v.z)]

export function install() {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  w.__codemas = {
    ...w.__codemas,
    skyview: {
      check: () => ({
        activity: activeId(),
        on: featureOn('skyview'),
        // while the night lifts after a stargaze, what NightSky draws (sky.night stops at the value it ended on)
        night: r2(sky.active ? sky.night : sky.show ? liftNight(performance.now()) : 0),
        show: sky.show,
        reveal: { field: r2(sky.field), stars: r2(sky.stars), milky: r2(sky.milky) },
        portrait: sky.portrait ? { source: sky.portrait.source, name: sky.portrait.data.name, stars: sky.portrait.data.stars.length, lines: sky.portrait.data.lines.length } : null,
        ...nightSkyStats,
        meteors: nightSkyStats.meteors.map(r2),
        nextMeteor: nextMeteor(),
        beam: { mounted: beamState.mounted, yawDeg: Math.round((beamState.yaw * 180) / Math.PI) },
        wink: { on: sky.winkOn, now: r2(sky.wink) },
        // the parts on skyview's one frame hook
        ticks: tickCount(),
        lit: [...document.querySelectorAll('.sv-label[data-lit]')].length,
        stargaze: stargazeState(),
        lookout: lookoutState(),
        ambience: document.documentElement.dataset.ambience ?? null,
      }),
      reveal: (v: number | string) => devReveal(v === 'done' || v === 'play' ? v : Number(v)),
      aim: (yawDeg: number | null = null, pitchDeg: number | null = null, zoom: number | null = null) =>
        activeId() === 'lookout' ? lookoutAim(yawDeg, pitchDeg, zoom) : stargazeAim(yawDeg, pitchDeg, zoom),
      aimAt: (id: string, zoom: number | null = null) => devAimAt(id, zoom),
      meteor: (u: number | null = null) => {
        devMeteor.hold = u === null ? null : Number(u)
      },
      wink: (v: number | null = null) => devWink(v === null ? null : Number(v)),
      beam: (offsetDeg: number | null = null) => {
        const cam = (window as unknown as { __codemas: { camera: THREE.Camera } }).__codemas.camera
        const e = cam.matrixWorld.elements // the camera looks along its −Z column
        devBeam.hold = offsetDeg === null ? null : headingOf(-e[8], -e[10]) + (Number(offsetDeg) * Math.PI) / 180
      },
      seats: () => ({
        spyglass: { prompt: v3(LOOKOUT_GEO.pivot), radius: 2.2, eye: v3(LOOKOUT_GEO.eye), root: v3(LOOKOUT_GEO.standRoot), foot: v3(LOOKOUT_GEO.foot), sides: LOOKOUT_GEO.sides.map(v3) },
        ...Object.fromEntries(
          STATION_IDS.map((id) => {
            const g = STATIONS[id]
            return [id, { prompt: v3(g.prompt), radius: g.radius, eye: v3(g.eye), root: v3(g.root), exitFeet: v3(g.exitFeet) }]
          }),
        ),
      }),
    },
  }
}
