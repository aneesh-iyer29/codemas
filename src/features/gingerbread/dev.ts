/**
 * Dev only: `__codemas.gingerbread` for shots and checks (build-gingerbread change 11). Loaded from the entry's boot in
 * dev builds; nothing here ships.
 *
 * - `state()`: the running activity, the station, the editor's status, sheet, tool, kind, piece count, sugar,
 *   selection, loading and failed, and the view (turn and tilt in degrees, distance in metres).
 * - `load(n | house)`: puts demo house n (1-based) or a house body on the table as a draft (in build mode).
 * - `export()`: the house on the table, as its JSON.
 * - `view(spinDeg, tiltDeg, dist)`: holds the table's turn, the tilt and the distance (null keeps one).
 * - `place(kind, surface, u, v, extra?)`: adds a piece where a hit at (u, v) metres on `surface` would, and returns
 *   the rules' answer.
 * - `undo()`, `redo()`, `bake(name)`: as the HUD does them (bake resolves to the editor's result).
 * - `seats()`: each station's turntable and stand spot (world), rounded.
 * - `lane()`: what stands on each lane plot (PLOTS order; null: empty), with why, and whether the feed has loaded.
 */
import { activeId } from '../../activity'
import { loadHouse, redo, undo } from './buildActions'
import { DEG, stationWorld, view } from './buildState'
import { gameEditor } from './editor'
import { laneFeed } from './laneGame'
import { STATIONS } from './plots'
import { serializeHouse, sugarOf, type HouseBody } from './format'

const r2 = (v: number) => Math.round(v * 100) / 100

export function install() {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  w.__codemas = {
    ...w.__codemas,
    gingerbread: {
      state: () => {
        const s = gameEditor().getState()
        return {
          activity: activeId(),
          station: view.station,
          status: s.status,
          sheet: s.sheet,
          tool: s.tool,
          kind: s.kind,
          extra: s.extra,
          pieces: s.house.pieces.length,
          sugar: sugarOf(s.house),
          selected: s.selected,
          loading: s.loading,
          failed: s.failed,
          baked: s.baked?.rev ?? null,
          name: s.name,
          view: { spin: r2(view.spin / DEG), tilt: r2(view.tilt / DEG), dist: r2(view.dist), drag: view.drag },
        }
      },
      load: async (what: number | HouseBody) => {
        if (activeId() !== 'build') return 'not in build mode'
        let house: HouseBody | undefined
        if (typeof what === 'number') house = (await import('./demo')).SAMPLES[what - 1]?.body
        else house = what
        if (!house) return 'no such house'
        return (await loadHouse(house)) ? 'loaded' : 'not signed in'
      },
      export: () => serializeHouse(gameEditor().getState().house),
      view: (spinDeg: number | null = null, tiltDeg: number | null = null, dist: number | null = null) => {
        if (spinDeg !== null) view.spin = spinDeg * DEG
        if (tiltDeg !== null) view.tilt = tiltDeg * DEG
        if (dist !== null) view.dist = dist
        view.spinVel = view.idleSpin = 0
        view.lastInput = performance.now()
      },
      place: (kind: number, surface: number, u: number, v: number, extra?: number) => {
        const s = gameEditor().getState()
        s.setKind(kind, extra)
        return s.place({ surface, u, v, t: 1 })
      },
      undo,
      redo,
      bake: (name: string) => gameEditor().getState().bake(name),
      seats: () =>
        STATIONS.map((_, i) => {
          const st = stationWorld(i + 1)
          return {
            station: i + 1,
            table: [r2(st.tx), r2(st.top), r2(st.tz)],
            stand: [r2(st.sx), r2(st.floor), r2(st.sz)],
            yaw: r2(st.yaw),
          }
        }),
      lane: () => {
        const f = laneFeed()
        const plots = f.rows().map((r) => (r ? { owner: r.owner, name: r.name, reason: r.reason, hearts: r.hearts, hearted: r.hearted } : null))
        return { loaded: f.loaded(), plots }
      },
    },
  }
}
