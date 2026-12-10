/**
 * How people move through the lower snowfields: the foot trails off the main path (drawn by Trails.tsx),
 * shovelled berms along the path, feather flags marking the places worth walking to, two vignettes in the
 * forecourt before the lodge (the ski patrol's post, a map corner with benches and a snowman), a snowman
 * half built in the clearing opposite the forts, a trail map at the way in and a signpost where the forts
 * trail leaves the path.
 */
import * as THREE from 'three'
import { roughen } from '../../materials'
import { groundHeight } from '../../shape'
import { buildProp, type Part } from '../scatter'
import { TRAILS } from '../biomes/ski'
import { type Layer, makeBag, put } from './bag'
import { type SkiShape } from './colliders'
import { ball, box, C, cone, cyl, domeGeo, rod, torusGeo } from './parts'
import { frameAt, P, rand, rlLine, yawDown } from './layout'
import type { Trail } from './Trails'

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

/** A shovelled snow berm (~3 m along local X), lumpy. */
export const bermProp = lazy(() =>
  buildProp([
    { geo: domeGeo(10), color: '#f3f6fc', scale: [1.5, 0.36, 0.62] },
    { geo: domeGeo(8), color: '#eaf0f9', pos: [0.95, 0, 0.12], scale: [0.75, 0.27, 0.46], rot: [0, 0.4, 0] },
    { geo: domeGeo(8), color: '#eef3fb', pos: [-1.05, 0, -0.08], scale: [0.6, 0.22, 0.4], rot: [0, -0.3, 0] },
  ]),
)

/** A feather flag (white: tinted per instance) on a pole with a cross foot; the banner faces local ±X. */
export const featherFlagProp = lazy(() => {
  const W = '#ffffff'
  const parts: Part[] = [
    cyl(0.028, 3.6, C.steelDark, [0, 1.8, 0], [0, 0, 0], 5),
    box([0.7, 0.06, 0.07], C.steelDark, [0, 0.03, 0]),
    box([0.07, 0.06, 0.7], C.steelDark, [0, 0.03, 0]),
    // the banner: three panels curving back toward the pole at the top, with a pale stripe
    box([0.03, 0.82, 0.58], W, [0, 1.36, 0.31]),
    box([0.03, 0.8, 0.54], W, [0, 2.16, 0.3], [0.05, 0, 0]),
    box([0.03, 0.72, 0.44], W, [0, 2.9, 0.25], [0.16, 0, 0]),
    box([0.03, 0.34, 0.28], W, [0, 3.38, 0.13], [0.62, 0, 0]),
    box([0.034, 0.12, 0.5], '#f6f6f6', [0, 1.95, 0.3], [0.05, 0, 0]),
  ]
  return buildProp(parts)
})

/**
 * A snowman being built: the base and the middle rolled and stacked (scarf on, two coal buttons), the head
 * still lying where it was rolled to, the carrot, a bucket hat and two stick arms dropped on the snow.
 * Its front is local +Z; the head lies off to local +X.
 */
export const snowKitProp = lazy(() => {
  const lump = roughen(new THREE.IcosahedronGeometry(1, 2), 0.07, 2.2, 17)
  const parts: Part[] = [
    { geo: lump, color: '#f4f7fd', pos: [0, 0.5, 0], scale: [0.66, 0.62, 0.66] },
    { geo: lump, color: '#f7f9fe', pos: [0.03, 1.42, 0.02], scale: [0.45, 0.42, 0.45], rot: [0.4, 1.1, 0] },
    { geo: lump, color: '#f1f5fc', pos: [1.55, 0.24, 0.75], scale: [0.31, 0.29, 0.31], rot: [1.2, 0, 0.5] },
    // a skirt of snow pushed up round the base
    { geo: domeGeo(10), color: '#e9eef8', pos: [0, -0.02, 0], scale: [0.95, 0.16, 0.9] },
    // the scarf round the neck, waiting for the head, its tail hanging down the front; two coal buttons
    { geo: torusGeo(0.26, 14), color: C.red, pos: [0.03, 1.72, 0.02], rot: [Math.PI / 2, 0, 0], scale: [0.33, 0.33, 0.4] },
    box([0.12, 0.4, 0.035], C.red, [0.2, 1.5, 0.475], [-0.3, 0, 0.08]),
    ball(0.055, '#2b2d36', [0.02, 1.52, 0.49]),
    ball(0.055, '#2b2d36', [0.02, 1.31, 0.49]),
    cone(0.045, 0.24, C.orange, [1.95, 0.05, 0.28], [0, 0.6, Math.PI / 2], 6),
    cyl(0.17, 0.28, C.blue, [2.25, 0.16, 0.95], [Math.PI / 2, 0, 0.5], 9, 0.78),
    rod([-1.2, 0.03, 0.55], [-0.55, 0.05, 1.05], 0.022, C.woodDark, 4),
    rod([-0.9, 0.03, 0.85], [-0.78, 0.04, 1.12], 0.016, C.woodDark, 4),
    rod([0.45, 0.03, -1.15], [1.15, 0.05, -0.75], 0.022, C.woodDark, 4),
    rod([0.85, 0.04, -0.98], [0.98, 0.04, -1.25], 0.016, C.woodDark, 4),
  ]
  return buildProp(parts)
})

export const pathsData = lazy((): Layer & { trails: Trail[] } => {
  const b = makeBag()
  const colliders: SkiShape[] = []
  const trails: Trail[] = []
  const g = groundHeight
  const at = (key: string, x: number, z: number, ry: number, extra: { s?: number; sink?: number; color?: string } = {}) => put(b, key, { x, y: g(x, z) - (extra.sink ?? 0.05), z, ry, s: extra.s, color: extra.color })
  const flag = (r: number, lat: number, color: string, ry = 0) => {
    const p = P(r, lat)
    at('featherflag', p.x, p.z, yawDown(p.x, p.z) + Math.PI / 2 + ry, { sink: 0.04, color })
  }

  // --- foot trails (their routes: the biome's TRAILS, which the trees keep clear of), with boot prints, and
  // boot prints all along the main path (its trodden colour is the ground's own), from r 104: inside it the ribbon
  // lay over the Centre's 3 o'clock walkway and the ring path's red edge ---
  for (const t of TRAILS) trails.push({ pts: t.pts, w: t.w, tint: t.tint, boots: 1 })
  trails.push({ pts: rlLine([[104, 0], [306, 0]]), w: 3.4, tint: 0, boots: 1 })

  // --- shovelled berms along both edges of the path, broken where the trails and the arch meet it ---
  const gaps: [number, number][] = [[104, 112], [113, 120], [165, 173], [175, 182], [195, 203], [236, 244], [300, 999]]
  const br = rand(3511)
  for (const s of [-1, 1])
    for (let r = 122; r < 300; r += 3.3) {
      if (gaps.some(([a, c]) => r > a - 1.6 && r < c + 1.6) || br.next() < 0.18) continue
      const p = P(r + br.range(-0.4, 0.4), s * (2.75 + br.range(-0.15, 0.25)))
      put(b, 'berm', { x: p.x, y: p.y - 0.06, z: p.z, ry: br.range(-0.08, 0.08), s: br.range(0.8, 1.15) })
    }

  // --- feather flags: colour where the trails lead ---
  flag(296, -5.6, C.orange)
  flag(296, 5.6, C.blue, 0.4)
  flag(183, 18.5, C.orange, 0.2)
  flag(186, 21, C.teal, -0.3)
  flag(239, -14.5, C.green)
  flag(176.5, -14, C.purple, 0.5)
  flag(200.5, -19.5, C.red, -0.2)

  // --- the ski patrol's post in the forecourt: crossed skis planted in the snow, the akja, a rescue box (6 m out
  // from where it stood, off the railway's bed) ---
  {
    const c = P(293, -10.5)
    const yaw = Math.atan2(-c.x + 292, -c.z) // facing the path
    const f = frameAt(c.x, c.z, yaw)
    const items: [number, number, string, number, string?][] = [
      [0, 0, 'crossedskis', 0],
      [1.7, -0.5, 'akja', 0.4],
      [-1.9, -0.3, 'toboggan', -0.2],
      [-0.4, 1.9, 'bench', Math.PI],
      [3.2, 0.9, 'signpost', 0.6],
    ]
    for (const [lx, lz, key, dy, color] of items) {
      const [x, z] = f(lx, lz)
      at(key, x, z, yaw + dy, { color })
    }
    flag(289.5, -13.5, C.red)
  }
  // --- a map corner across the path: the trail map, two benches, a snowman keeping watch ---
  {
    const c = P(268, 10)
    const yaw = Math.atan2(268 - c.x, -c.z)
    const f = frameAt(c.x, c.z, yaw)
    for (const [lx, lz, key, dy] of [
      [0, 0, 'mapboard', 0],
      [-2.6, 1.2, 'bench', 0.25],
      [2.7, 1.3, 'bench', -0.25],
    ] as [number, number, string, number][]) {
      const [x, z] = f(lx, lz)
      at(key, x, z, yaw + dy)
    }
    const [sx, sz] = f(4.6, -1.6)
    put(b, 'snowman', { x: sx, y: g(sx, sz) - 0.12, z: sz, s: 0.85, ry: yaw - 0.5 })
    colliders.push({ kind: 'cyl', x: sx, y: g(sx, sz) + 1.0, z: sz, r: 0.6, hh: 1.0 })
  }

  // --- the clearing opposite the forts: a snowman half built, facing whoever stands at the clearing's edge;
  // the furrow its head was rolled along (the snow it picked up leaves a trodden groove) and the children's
  // boot prints from their sled ---
  {
    const c = P(194, 38)
    const S = (dx: number, dz: number): [number, number] => [c.x + dx, c.z + dz]
    put(b, 'snowkit', { x: c.x, y: g(c.x, c.z) - 0.04, z: c.z, ry: -1.55 })
    colliders.push({ kind: 'cyl', x: c.x, y: g(c.x, c.z) + 0.95, z: c.z, r: 0.66, hh: 0.95 })
    // the head lies at local (1.55, 0.75): world offset (-0.72, 1.57) at this yaw; it was rolled from the far
    // side of the clearing, round behind the snowman
    trails.push({ pts: [S(1.71, -6.66), S(2.31, -3.96), S(2.01, -1.16), S(1.11, 1.14), S(-0.72, 1.57)], w: 0.55, tint: 0.7, boots: 0 })
    trails.push({ pts: [S(0.2, 4), S(-1.1, 3.2), S(-2.3, 2.1), S(-2, 0.8), S(-1.1, -0.6)], w: 0.8, tint: 0.3, boots: 1 })
    const [sx, sz] = S(0.3, 4.6)
    at('sled', sx, sz, 0.5, { sink: 0.02 })
  }
  // --- at the way in, before the arch: the trail map, turned to the people arriving from the clearing ---
  {
    const p = P(110, 7.2)
    at('mapboard', p.x, p.z, Math.atan2(100 - p.x, -p.z), { sink: 0.08 })
  }
  // --- where the forts trail leaves the path: a signpost, and a pile of snowballs someone made ready ---
  {
    const p = P(196.2, -4.6)
    at('signpost', p.x, p.z, yawDown(p.x, p.z) + Math.PI / 2 + 0.25, { sink: 0.15 })
    const q = P(202.2, -6.4)
    at('snowballs', q.x, q.z, 0.7, { sink: 0.02, s: 0.55 })
  }

  return { bag: b, colliders, trails }
})
