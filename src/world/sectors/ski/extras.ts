/**
 * The resort's base area around the lodge and the foot of the runs: the race finish corral (finish arch,
 * timing hut, ad boards, rope lines), ad boards along the ski-jump out-run, the snowmaking pump house, ski
 * patrol snowmobiles by the first-aid hut, a snowman family, a snowball-fight battlefield (two forts and
 * their ammunition), a fire-pit circle and carving tracks on the groomed runs.
 */
import { groundHeight } from '../../shape'
import { buildProp, type Part, scatterWedge } from '../scatter'
import { fenceWall, type SkiShape } from './colliders'
import { groomAt, JUMP, LIFT, RUNS, SUMMIT } from '../biomes/ski'
import { type Layer, makeBag, postBays, put } from './bag'
import { ball, both, box, C, cone, cyl, rod } from './parts'
import { frameAt, minGround, P, rand, yawDown } from './layout'

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

// ---------------------------------------------------------------------------------------------------------
// Props

/** A race finish arch: two padded pillars and a chequered beam, facing +Z. */
export const finishArchProp = lazy(() => {
  const parts: Part[] = []
  const half = 6.5
  for (const s of [-1, 1]) {
    parts.push(box([1.0, 4.6, 1.0], C.red, [s * half, 2.3, 0]))
    parts.push(box([1.06, 0.3, 1.06], C.white, [s * half, 1.2, 0]))
    parts.push(box([1.06, 0.3, 1.06], C.white, [s * half, 3.2, 0]))
  }
  parts.push(box([half * 2 + 1.0, 1.1, 0.9], C.red, [0, 5.1, 0]))
  for (let i = 0; i < 26; i++)
    for (let j = 0; j < 2; j++) parts.push(box([0.5, 0.42, 0.04], (i + j) % 2 ? C.black : C.white, [-6.25 + i * 0.5, 4.88 + j * 0.42, 0.47]))
  parts.push(box([half * 2 + 1.1, 0.12, 0.95], C.snow, [0, 5.7, 0]))
  return buildProp(parts)
})

/** A sponsor board: a low padded banner on two feet (white face: tinted per instance), facing +Z. */
export const adBoardProp = lazy(() =>
  buildProp([
    box([3.0, 0.9, 0.12], C.white, [0, 0.62, 0]),
    box([3.04, 0.12, 0.16], C.steelDark, [0, 1.1, 0]),
    box([2.2, 0.26, 0.02], '#ffffff', [-0.2, 0.66, 0.07]),
    ...both((s) => [box([0.08, 0.4, 0.5], C.steelDark, [s * 1.3, 0.2, -0.1])]),
  ]),
)

/** A ski-patrol snowmobile, nose toward +Z. */
export const snowmobileProp = lazy(() =>
  buildProp([
    box([0.9, 0.4, 2.2], C.rubber, [0, 0.25, -0.3]),
    box([1.0, 0.5, 1.6], C.red, [0, 0.62, 0.35]),
    box([0.86, 0.26, 1.1], C.black, [0, 0.95, -0.45]),
    box([0.9, 0.42, 0.06], C.glass, [0, 1.12, 0.62], [-0.5, 0, 0]),
    box([0.7, 0.05, 0.06], C.steelDark, [0, 1.02, 0.42]),
    ...both((s) => [box([0.12, 0.05, 1.1], C.steelDark, [s * 0.45, 0.04, 1.15]), rod([s * 0.4, 0.42, 0.85], [s * 0.45, 0.08, 1.05], 0.03, C.steelDark, 4)]),
    box([0.5, 0.18, 0.04], C.white, [0, 0.62, 1.16]),
    box([0.16, 0.42, 0.03], C.red, [0, 0.62, 1.18]),
    box([0.2, 0.12, 0.12], '#ffd28f', [0, 0.78, 1.15], [0, 0, 0], { glow: true, intensity: 2 }),
  ]),
)

/** The snowmaking pump house: a concrete block with pipes, a valve and a warning stripe, facing +Z. */
export const pumpHouseProp = lazy(() => {
  const parts: Part[] = [
    box([4.6, 3.0, 3.6], C.concrete, [0, 1.4, 0]),
    box([4.9, 0.25, 3.9], C.steelDark, [0, 2.95, 0]),
    box([4.95, 0.3, 3.95], C.snow, [0, 3.15, 0]),
    box([1.1, 2.0, 0.06], C.steel, [-1.0, 1.0, 1.82]),
    box([4.62, 0.25, 3.62], C.yellow, [0, 0.4, 0]),
    box([1.0, 0.5, 0.05], '#ffc777', [1.1, 2.0, 1.82], [0, 0, 0], { glow: true, intensity: 1.8 }),
  ]
  for (let i = 0; i < 3; i++) parts.push(cyl(0.22, 4.4, i % 2 ? C.yellow : C.steelLight, [2.6 + i * 0.1, 0.24 + i * 0.44, -0.6 + i * 0.4], [Math.PI / 2, 0, 0], 8))
  parts.push(cyl(0.18, 2.4, C.steelLight, [-2.6, 1.2, -0.8], [0, 0, 0], 8))
  parts.push(cyl(0.3, 0.1, C.red, [-2.6, 1.6, -0.5], [Math.PI / 2, 0, 0], 10))
  return buildProp(parts)
})

/** A snow fort: a curved wall of snow blocks with a pyramid of snowballs behind it, facing +Z. */
export const fortProp = lazy(() => {
  const parts: Part[] = []
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 7 - row; i++) {
      const a = -0.75 + (i + row * 0.5) * 0.25
      parts.push(box([0.75, 0.42, 0.45], row % 2 ? '#e3eaf6' : '#edf2fa', [Math.sin(a) * 3.2, 0.21 + row * 0.42, Math.cos(a) * 3.2 - 3.2], [0, a, 0]))
    }
  for (let i = 0; i < 6; i++) parts.push(ball(0.17, C.snow, [-0.5 + (i % 3) * 0.34, 0.17 + Math.floor(i / 3) * 0.26, -1.0 + Math.floor(i / 3) * 0.1], [0, 0, 0], 1))
  parts.push(cyl(0.03, 2.2, C.woodDark, [1.2, 1.1, -0.6], [0, 0, 0], 4))
  parts.push(box([0.03, 0.5, 0.7], C.blue, [1.2, 1.95, -0.25]))
  return buildProp(parts)
})

/** Scattered snowballs (and splats) between the forts. */
export const snowballsProp = lazy(() => {
  const parts: Part[] = []
  const rr = rand(4411)
  for (let i = 0; i < 9; i++) parts.push(ball(rr.range(0.1, 0.16), C.snow, [rr.range(-2.5, 2.5), 0.08, rr.range(-2.5, 2.5)], [0, 0, 0], 1))
  for (let i = 0; i < 4; i++) parts.push(box([0.5, 0.03, 0.5], '#e9eff9', [rr.range(-2, 2), 0.01, rr.range(-2, 2)], [0, rr.range(0, 3), 0]))
  return buildProp(parts)
})

/** A fire pit ringed with stones, logs to sit on, glowing embers. */
export const firePitProp = lazy(() => {
  const parts: Part[] = []
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    parts.push(ball([0.28, 0.2, 0.24], i % 2 ? C.rock : C.rockDark, [Math.cos(a) * 0.95, 0.1, Math.sin(a) * 0.95], [0, a, 0], 0))
  }
  parts.push(cyl(0.8, 0.06, '#3a2a22', [0, 0.04, 0], [0, 0, 0], 10))
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4
    parts.push(cyl(0.08, 1.0, '#6b4329', [Math.cos(a) * 0.3, 0.22, Math.sin(a) * 0.3], [Math.PI / 2 - 0.5, a, 0], 6))
  }
  parts.push(cone(0.42, 0.75, '#ff8a2a', [0, 0.5, 0], [0, 0, 0], 6, { glow: true, intensity: 3 }))
  parts.push(cone(0.22, 0.55, '#ffd36b', [0.06, 0.48, 0.04], [0, 0.5, 0], 5, { glow: true, intensity: 3.4 }))
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    parts.push(cyl(0.22, 1.9, '#7a4a2c', [Math.cos(a) * 2.6, 0.22, Math.sin(a) * 2.6], [Math.PI / 2, -a + Math.PI / 2, 0], 8))
  }
  return buildProp(parts)
})

// ---------------------------------------------------------------------------------------------------------

export const extrasData = lazy((): Layer => {
  const b = makeBag()
  const colliders: SkiShape[] = []
  const face = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)
  const AD = [C.blue, C.red, C.orange, C.teal, C.yellow, C.purple, C.green, C.pink]
  let adi = 0
  const ad = (x: number, z: number, ry: number) => put(b, 'adboard', { x, y: groundHeight(x, z) - 0.06, z, ry, color: AD[adi++ % AD.length] })

  // --- the race finish near the foot of the blue run, just above the apron: every way down the run goes through the
  // arch, and its funnel stands above where the apron starts carrying skiers across to the Glide home arch (zones.ts,
  // below r 407), so nobody is carried into a fence ---
  {
    const blue = RUNS[0]
    const r = 408, p = P(r, blue.lat(r))
    const yaw = yawDown(p.x, p.z)
    put(b, 'finisharch', { x: p.x, y: minGround(p.x, p.z, 7) - 0.1, z: p.z, ry: yaw })
    const f = frameAt(p.x, p.z, yaw)
    for (const s of [-1, 1]) {
      const [x, z] = f(s * 6.5, 0)
      colliders.push({ kind: 'box', x, y: groundHeight(x, z) + 2.3, z, hx: 0.5, hy: 2.3, hz: 0.5, ry: yaw })
      // ad boards and rope lines funnel into the arch
      for (let k = 0; k < 3; k++) {
        const [ax, az] = f(s * (7.6 + k * 0.4), -3 - k * 3.2)
        ad(ax, az, yaw - s * (Math.PI / 2 - 0.12))
      }
      const [w0x, w0z] = f(s * 7.42, -1.55), [w1x, w1z] = f(s * 8.6, -10.9)
      colliders.push(fenceWall(w0x, w0z, w1x, w1z, groundHeight, 1.25, 0.12))
      const rope: [number, number][] = [f(s * 7.2, 2), f(s * 11, 9), f(s * 13, 16)]
      postBays(b, 'bunting', rope, 5, groundHeight)
    }
    const [hx, hz] = f(-11, 4)
    put(b, 'hut', { x: hx, y: minGround(hx, hz, 2.5) - 0.2, z: hz, ry: yaw + Math.PI / 2, s: 0.6 })
    colliders.push({ kind: 'box', x: hx, y: groundHeight(hx, hz) + 1.5, z: hz, hx: 1.7, hy: 1.5, hz: 2.3, ry: yaw + Math.PI / 2 })
    const [bx, bz] = f(10.5, 5)
    put(b, 'bench', { x: bx, y: groundHeight(bx, bz) - 0.05, z: bz, ry: yaw - Math.PI / 2 })
    const [rx, rz] = f(12, 1)
    put(b, 'skirack', { x: rx, y: groundHeight(rx, rz) - 0.05, z: rz, ry: yaw - Math.PI / 2 })
  }

  // --- ad boards lining the ski-jump out-run ---
  for (const s of [-1, 1]) {
    for (let r = 344; r <= 376; r += 3.4) {
      const p = P(r, r * JUMP.off + s * 15)
      const c = P(r, r * JUMP.off)
      ad(p.x, p.z, face(p.x, p.z, c.x, c.z))
    }
    const a = P(342.4, 342.4 * JUMP.off + s * 15), m = P(359, 359 * JUMP.off + s * 15), c = P(376.4, 376.4 * JUMP.off + s * 15)
    colliders.push(fenceWall(a.x, a.z, m.x, m.z, groundHeight, 1.25, 0.12), fenceWall(m.x, m.z, c.x, c.z, groundHeight, 1.25, 0.12))
  }

  // --- the snowmaking pump house by the foot of the red run (outside its far edge, clear of the apron's skiers),
  // with a pipe stack and a hydrant ---
  {
    const p = P(374, 66)
    const yaw = face(p.x, p.z, 330, 0)
    put(b, 'pumphouse', { x: p.x, y: minGround(p.x, p.z, 3) - 0.15, z: p.z, ry: yaw })
    colliders.push({ kind: 'box', x: p.x, y: p.y + 1.5, z: p.z, hx: 2.4, hy: 1.6, hz: 1.9, ry: yaw })
    const [hx, hz] = frameAt(p.x, p.z, yaw)(-3.4, 2.2)
    put(b, 'hydrant', { x: hx, y: groundHeight(hx, hz) - 0.1, z: hz, ry: yaw })
  }

  // --- ski patrol snowmobiles and a toboggan by the first-aid hut ---
  {
    const p = P(358, 62)
    const yaw = face(p.x, p.z, 330, 0)
    put(b, 'snowmobile', { x: p.x, y: groundHeight(p.x, p.z) - 0.05, z: p.z, ry: yaw })
    const q = P(361, 58.5)
    put(b, 'snowmobile', { x: q.x, y: groundHeight(q.x, q.z) - 0.05, z: q.z, ry: yaw + 0.3 })
    const t = P(354, 66)
    put(b, 'akja', { x: t.x, y: groundHeight(t.x, t.z) - 0.05, z: t.z, ry: yaw + 1.2 })
  }

  // --- a snowman family near the lodge approach (6 m in from where they stood, off the railway's bed) ---
  for (const [r, lat, s, ry] of [
    [270, 20, 1.0, -1.6],
    [271.5, 22.6, 0.72, -1.9],
    [269, 23.4, 0.5, -1.3],
  ] as [number, number, number, number][]) {
    const p = P(r, lat)
    put(b, 'snowman', { x: p.x, y: p.y - 0.12 * s, z: p.z, s, ry })
    if (s > 0.7) colliders.push({ kind: 'cyl', x: p.x, y: p.y + 1.2 * s, z: p.z, r: 0.7 * s, hh: 1.2 * s })
  }

  // --- the snowball fight: two forts facing each other, ammunition between ---
  {
    const a = P(190, -34), c = P(204, -18)
    put(b, 'fort', { x: a.x, y: a.y - 0.1, z: a.z, ry: face(a.x, a.z, c.x, c.z) })
    put(b, 'fort', { x: c.x, y: c.y - 0.1, z: c.z, ry: face(c.x, c.z, a.x, a.z) })
    const m = P(197, -26)
    put(b, 'snowballs', { x: m.x, y: m.y, z: m.z, ry: 0.3 })
  }

  // --- the fire-pit circle between the knolls on the woods side, and a picnic table ---
  {
    const p = P(152, 21)
    put(b, 'firepit', { x: p.x, y: p.y - 0.05, z: p.z })
    const q = P(162, 11)
    put(b, 'picnic', { x: q.x, y: q.y - 0.05, z: q.z, ry: 1.2 })
  }

  // --- park office shed beside the half-pipe's top end, facing the park, and its boards (the pipe's foot is its
  // outrun; the railway's keep-out is 7 m off) ---
  {
    const p = P(267, 60)
    const yaw = face(p.x, p.z, 260, 40)
    put(b, 'hut', { x: p.x, y: minGround(p.x, p.z, 3) - 0.3, z: p.z, ry: yaw, s: 0.7 })
    colliders.push({ kind: 'box', x: p.x, y: p.y + 1.6, z: p.z, hx: 2.5, hy: 1.6, hz: 1.8, ry: yaw })
    const cols = [C.pink, C.orange, C.teal]
    for (let i = 0; i < 3; i++) {
      const [x, z] = frameAt(p.x, p.z, yaw)(-3.4 + i * 0.7, 2.4)
      put(b, 'board', { x, y: groundHeight(x, z) - 0.25, z, ry: yaw + 0.1 * i, color: cols[i] })
    }
  }

  // --- carving tracks on the groomed runs (and the apron) ---
  const tr = scatterWedge(3, 4431, 60, {
    r0: 368,
    r1: 546,
    edge: 0.94,
    spacing: 14,
    density: (x, z, r, off) => {
      if (Math.abs(z - LIFT.z) < 7 || Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 20) return 0
      return groomAt(x, z, r, off) > 0.6 ? 0.9 : 0
    },
  })
  for (const s of tr) {
    const yaw = yawDown(s.x, s.z) + (s.t - 0.5) * 0.5
    put(b, 'tracks', { x: s.x, y: s.y + 0.06, z: s.z, s: 0.9 + 0.5 * s.u, ry: yaw })
  }
  return { bag: b, colliders }
})
