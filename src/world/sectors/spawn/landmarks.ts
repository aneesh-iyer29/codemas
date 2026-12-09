/**
 * Hollyberry Village's one-off landmarks, each merged into a single snowy mesh (+ bare + glow parts) with its own
 * collider boxes in the landmark's frame (front = +Z, ground at y = 0): the chapel, Santa's barn with the sleigh,
 * the crooked toy workshop, the Holly & Ivy inn, the giant wreath arch, the carousel base, the sledding hut, the
 * welcome tablet, the level crossing with its Christmas-tree wagon, the springs signpost, the duck-pond jetty and
 * the far church on the hill.
 */
import * as THREE from 'three'
import { Asm, type Built } from './asm'
import { chimney, door, icicles, lights, PAL, wallLantern, windowAt, wreath } from './buildings'
import { decoratedFir } from './props'

const P = PAL

export type LShape = { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number } | { kind: 'cyl'; x: number; y: number; z: number; r: number; hh: number }
export type LM = { built: Built; cols: LShape[] }
const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0): LShape => ({ kind: 'box', x, y, z, hx, hy, hz, ry })
const cyl = (x: number, y: number, z: number, r: number, hh: number): LShape => ({ kind: 'cyl', x, y, z, r, hh })

/** a custom extruded outline (in the xy plane) of depth d along z, centred on z = 0 */
function extrude(pts: [number, number][], d: number) {
  const s = new THREE.Shape()
  s.moveTo(pts[0][0], pts[0][1])
  for (const p of pts.slice(1)) s.lineTo(p[0], p[1])
  s.closePath()
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2)
}

/** a tall arched stained-glass window (glow) with lead lines, facing +Z at (x, y) on the wall z */
function stainedGlass(a: Asm, x: number, y: number, z: number, w: number, h: number, seed: number) {
  const C = ['#ff5a4a', '#5a9cff', '#ffd25a', '#6fd06a', '#d97aff']
  const rows = 4
  for (let i = 0; i < rows; i++) for (let j = 0; j < 2; j++) a.quad('glow', C[(i * 2 + j + seed) % 5], [x - w / 4 + (j * w) / 2, y - h / 2 + (i + 0.5) * (h / rows), z + 0.02], w / 2, h / rows, 0, 1.9)
  a.add('glow', semiDisc(), C[(seed + 3) % 5], [x, y + h / 2, z + 0.02], 0, [w / 2, w / 2, 1], 1.9)
  a.box('snow', '#3a3438', [x, y, z + 0.04], [0.05, h, 0.04])
  for (let i = 1; i < rows; i++) a.box('snow', '#3a3438', [x, y - h / 2 + i * (h / rows), z + 0.04], [w, 0.04, 0.04])
  a.box('snow', '#c9c1b0', [x, y - h / 2 - 0.08, z + 0.1], [w + 0.3, 0.14, 0.25])
  // stone surround
  a.box('snow', '#c9c1b0', [x - w / 2 - 0.1, y, z + 0.03], [0.16, h, 0.1])
  a.box('snow', '#c9c1b0', [x + w / 2 + 0.1, y, z + 0.03], [0.16, h, 0.1])
}
let _semi: THREE.BufferGeometry | null = null
const semiDisc = () => (_semi ??= new THREE.CircleGeometry(1, 8, 0, Math.PI))

// ---------------------------------------------------------------------------------------------------------

/** The chapel: stone nave with stained glass, a bell tower with a copper spire (16 m), apse, arched doors. */
export function chapel(): LM {
  const a = new Asm()
  const W = 8, L = 15, H = 5.4, pitch = 0.92
  const stone = '#dcd4c4', quoin = '#bfb6a4', slate = '#4f5866', copper = '#5f8f7c'
  // foundation and nave
  a.box('snow', '#a39b8c', [0, -0.4, 0], [W + 0.6, 1.2, L + 0.6])
  a.box('snow', stone, [0, H / 2 + 0.2, 0], [W, H, L])
  a.at([0, 0, 0], Math.PI / 2, () => a.roof({ w: L, d: W, y: H + 0.2, pitch, over: 0.5, color: slate, wall: stone, thick: 0.28 }))
  // buttresses and stained glass along both sides
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = -L / 2 + 1.2 + i * ((L - 2.4) / 4)
      a.box('snow', quoin, [s * (W / 2 + 0.25), 1.6, z], [0.5, 3.2, 0.7])
      a.box('snow', quoin, [s * (W / 2 + 0.15), 3.6, z], [0.3, 1.0, 0.6], [0, 0, s * 0.25])
    }
    for (let i = 0; i < 4; i++) {
      const z = -L / 2 + 1.2 + (i + 0.5) * ((L - 2.4) / 4)
      a.at([s * (W / 2), 0, z], s * Math.PI / 2, () => stainedGlass(a, 0, 2.9, 0, 1.0, 2.2, i + (s > 0 ? 0 : 2)))
    }
  }
  // apse at the back
  a.cyl('snow', stone, [0, H / 2 + 0.2, -L / 2], 3.2, 3.2, H, 12)
  a.cone('snow', slate, [0, H + 0.2 + 1.4, -L / 2], 3.7, 2.8, 12)
  for (const t of [-0.8, 0, 0.8]) a.at([Math.sin(t) * 3.2, 0, -L / 2 - Math.cos(t) * 3.2], Math.PI + t, () => stainedGlass(a, 0, 2.9, 0, 0.7, 1.8, 3))
  // bell tower at the front
  const T = 4.4, tz = L / 2 + 0.6, th = 10.2
  a.box('snow', stone, [0, th / 2, tz], [T, th, T])
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box('snow', quoin, [sx * T / 2, th / 2, tz + sz * T / 2], [0.4, th, 0.4])
  a.box('snow', quoin, [0, th + 0.15, tz], [T + 0.4, 0.3, T + 0.4])
  a.box('snow', quoin, [0, 6.6, tz], [T + 0.2, 0.25, T + 0.2])
  // belfry openings with the bell
  for (let k = 0; k < 4; k++) a.at([0, 0, tz], (k * Math.PI) / 2, () => {
    a.box('bare', '#2a2630', [0, 8.4, T / 2 + 0.01], [1.3, 2.0, 0.04])
    a.add('bare', semiDisc(), '#2a2630', [0, 9.4, T / 2 + 0.02], 0, [0.65, 0.65, 1])
    a.box('snow', quoin, [0, 7.35, T / 2 + 0.1], [1.6, 0.12, 0.25])
  })
  a.cone('snow', P.gold, [0, 8.6, tz], 0.6, 0.9, 10)
  a.sph('snow', P.gold, [0, 8.1, tz], 0.18, [6, 4])
  // copper spire with a gold star
  a.cone('snow', copper, [0, th + 0.3 + 2.6, tz], 3.0, 5.2, 4, Math.PI / 4)
  for (const s of [-1, 1]) for (const s2 of [-1, 1]) a.cone('snow', copper, [s * 1.9, th + 0.9, tz + s2 * 1.9], 0.35, 1.2, 4, Math.PI / 4)
  a.cyl('snow', P.gold, [0, th + 5.6, tz], 0.04, 0.04, 0.7, 4)
  for (let k = 0; k < 5; k++) a.cone('glow', '#ffd860', [Math.cos((k / 5) * Math.PI * 2 + Math.PI / 2) * 0.22, th + 6.2 + Math.sin((k / 5) * Math.PI * 2 + Math.PI / 2) * 0.22, tz], 0.13, 0.4, 4, [0, 0, (k / 5) * Math.PI * 2], 2.6)
  // round window and arched doors on the tower front
  const fz = tz + T / 2
  a.disc('glow', '#ffcf6a', [0, 5.3, fz + 0.03], 0.8, 14, [Math.PI / 2, 0, 0], 2.2)
  a.torus('snow', quoin, [0, 5.3, fz + 0.05], 0.85, 0.1, 0, [4, 16])
  a.box('snow', '#3a3438', [0, 5.3, fz + 0.06], [1.6, 0.06, 0.04])
  a.box('snow', '#3a3438', [0, 5.3, fz + 0.06], [0.06, 1.6, 0.04])
  a.box('snow', '#6b3f27', [0, 1.55, fz + 0.04], [1.8, 2.7, 0.08])
  a.add('snow', semiDisc(), '#6b3f27', [0, 2.9, fz + 0.04], 0, [0.9, 0.9, 1])
  a.box('snow', '#4a2a1a', [0, 1.55, fz + 0.09], [0.05, 2.7, 0.04])
  a.torus('snow', quoin, [0, 2.9, fz + 0.1], 1.0, 0.13, 0, [4, 12], Math.PI)
  for (const s of [-1, 1]) a.box('snow', quoin, [s * 1.0, 1.45, fz + 0.1], [0.26, 2.9, 0.2])
  wreath(a, [-0.45, 2.3, fz + 0.12], 0.26)
  wreath(a, [0.45, 2.3, fz + 0.12], 0.26)
  a.box('snow', '#a39b8c', [0, 0.12, fz + 0.8], [3.0, 0.24, 1.4])
  a.box('snow', '#a39b8c', [0, 0.3, fz + 0.35], [2.6, 0.2, 0.6])
  for (const s of [-1, 1]) wallLantern(a, s * 1.6, 2.4, fz)
  // a garland of lights over the door and along the eaves
  lights(a, [-1.4, 3.8, fz + 0.2], [1.4, 3.8, fz + 0.2], 10, 0.35)
  for (const s of [-1, 1]) lights(a, [s * (W / 2 + 0.45), H + 0.05, -L / 2 + 0.2], [s * (W / 2 + 0.45), H + 0.05, L / 2 - 0.5], 22, 0.1)
  for (const s of [-1, 1]) a.at([s * (W / 2 + 0.5), 0, 0], Math.PI / 2, () => icicles(a, -L / 2, L / 2 - 1, H + 0.0, 0, 18, s > 0 ? 6 : 7))
  return {
    built: a.build(),
    cols: [box(0, H / 2, 0, W / 2 + 0.5, H / 2 + 0.6, L / 2), box(0, th / 2, tz, T / 2 + 0.2, th / 2, T / 2 + 0.2), cyl(0, H / 2, -L / 2, 3.2, H / 2)],
  }
}

// ---------------------------------------------------------------------------------------------------------

/** Santa's barn: a big red gambrel barn, doors slid open on a warm interior with the sleigh; hayloft, cupola. */
export function barn(): LM {
  const a = new Asm()
  const W = 14, L = 20, H = 6.2
  const red = '#a8352b', redDk = '#8a2a22', trim = '#f4f1ea', roofC = '#4f3a30'
  a.box('snow', '#9a948a', [0, -0.45, 0], [W + 0.4, 1.1, L + 0.4])
  // walls as panels: back, sides, the front split round the door opening (5.2 wide, 4.6 tall)
  const DW = 5.2, DH = 4.6
  a.box('snow', red, [0, H / 2 + 0.1, -L / 2 + 0.15], [W, H, 0.3])
  for (const s of [-1, 1]) a.box('snow', red, [s * (W / 2 - 0.15), H / 2 + 0.1, 0], [0.3, H, L])
  for (const s of [-1, 1]) a.box('snow', red, [s * (DW / 2 + (W - DW) / 4), H / 2 + 0.1, L / 2 - 0.15], [(W - DW) / 2, H, 0.3])
  a.box('snow', red, [0, DH + 0.1 + (H - DH) / 2, L / 2 - 0.15], [DW, H - DH, 0.3])
  // board lines
  for (let i = -6; i <= 6; i++) if (Math.abs(i) > 2) a.box('snow', redDk, [i * 1.0, H / 2 + 0.1, L / 2 + 0.01], [0.05, H, 0.02])
  for (const s of [-1, 1]) for (let i = -9; i <= 9; i++) a.box('snow', redDk, [s * (W / 2 + 0.01), H / 2 + 0.1, i * 1.0], [0.02, H, 0.05])
  // white trim: corners, door frame with an X on each slid-open door
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box('snow', trim, [sx * W / 2, H / 2 + 0.1, sz * L / 2], [0.3, H, 0.3])
  a.box('snow', trim, [0, DH + 0.2, L / 2 + 0.05], [DW + 0.4, 0.25, 0.2])
  for (const s of [-1, 1]) a.box('snow', trim, [s * (DW / 2 + 0.1), DH / 2 + 0.1, L / 2 + 0.05], [0.22, DH, 0.2])
  for (const s of [-1, 1]) {
    a.push([s * (DW / 2 + DW / 4 + 0.2), 0, L / 2 + 0.25])
    a.box('snow', red, [0, DH / 2 + 0.1, 0], [DW / 2, DH, 0.14])
    a.box('snow', trim, [0, DH / 2 + 0.1, 0.08], [DW / 2, 0.16, 0.04])
    for (const k of [-1, 1]) a.bar('snow', trim, [-k * (DW / 4 - 0.1), 0.3, 0.09], [k * (DW / 4 - 0.1), DH - 0.1, 0.09], 0.16, 0.04)
    for (const sx of [-1, 1]) a.box('snow', trim, [sx * DW / 4, DH / 2 + 0.1, 0.08], [0.16, DH, 0.04])
    a.pop()
  }
  a.box('snow', P.iron, [0, DH + 0.45, L / 2 + 0.3], [W - 1.4, 0.1, 0.1])
  // gambrel roof: the barn's profile as an extruded outline (eaves at H, knee at 8.7, ridge at 10.6)
  const prof: [number, number][] = [[-W / 2 - 0.5, H - 0.35], [-W / 2 + 1.6, 8.9], [0, 10.7], [W / 2 - 1.6, 8.9], [W / 2 + 0.5, H - 0.35], [W / 2 - 0.2, H - 0.1], [W / 2 - 1.85, 8.55], [0, 10.25], [-W / 2 + 1.85, 8.55], [-W / 2 + 0.2, H - 0.1]]
  a.add('snow', extrude(prof, L + 1.0), roofC, [0, 0.1, 0])
  const gab: [number, number][] = [[-W / 2, H], [-W / 2 + 1.75, 8.6], [0, 10.3], [W / 2 - 1.75, 8.6], [W / 2, H]]
  a.add('snow', extrude(gab, L - 0.2), red, [0, 0.1, 0])
  // snow on the roof: thick slabs on each face
  for (const s of [-1, 1]) {
    a.bar('snow', '#f5f7fb', [s * (W / 2 + 0.3), H - 0.05, 0], [s * (W / 2 - 1.5), 9.1, 0], L + 1.0, 0.18)
    a.bar('snow', '#f5f7fb', [s * (W / 2 - 1.5), 9.15, 0], [0, 10.85, 0], L + 1.0, 0.2)
  }
  // hayloft door with hay and a hoist beam
  const fz = L / 2 + 0.06
  a.box('snow', trim, [0, 7.7, fz], [2.4, 2.2, 0.12])
  a.box('bare', '#3a2a20', [0, 7.6, fz + 0.02], [1.9, 1.8, 0.1])
  a.blob('snow', '#d9b45e', [0, 7.0, fz + 0.15], [0.9, 0.35, 0.3], 1)
  a.box('snow', P.timber, [0, 9.4, fz + 0.8], [0.25, 0.25, 1.8])
  a.beam('bare', '#a89070', [0, 9.3, fz + 1.6], [0, 8.2, fz + 1.6], 0.02, 3)
  // cupola and weathervane
  a.box('snow', trim, [0, 11.2, 0], [1.6, 1.4, 1.6])
  for (let k = 0; k < 4; k++) a.at([0, 0, 0], (k * Math.PI) / 2, () => a.box('bare', '#3a3438', [0, 11.25, 0.81], [1.0, 0.8, 0.02]))
  a.cone('snow', roofC, [0, 12.5, 0], 1.3, 1.2, 4, Math.PI / 4)
  a.cyl('snow', P.iron, [0, 13.4, 0], 0.03, 0.03, 1.2, 4)
  a.box('snow', P.iron, [0, 13.8, 0], [0.04, 0.3, 0.7])
  a.box('snow', P.iron, [0, 13.8, 0.35], [0.04, 0.12, 0.25])
  // the interior: straw floor, a warm back wall, lanterns, Santa's sleigh with a sack of presents
  a.box('bare', '#c9a35a', [0, 0.12, 0], [W - 0.7, 0.04, L - 0.7])
  a.quad('glow', '#ffb865', [0, 2.6, -L / 2 + 0.31], W - 1.2, 4.6, 0, 0.75)
  for (const s of [-1, 1]) a.box('glow', '#ffcf80', [s * 3, 4.2, -L / 2 + 0.6], [0.3, 0.4, 0.3], 0, 3)
  for (const s of [-1, 1]) a.quad('glow', '#ffb060', [s * (W / 2 - 0.31), 2.6, 0], L - 1.2, 4.6, s * -Math.PI / 2, 0.55)
  a.push([0, 0.15, 1.5])
  sleigh(a)
  a.pop()
  // hay bales stacked inside
  for (let i = 0; i < 3; i++) a.box('snow', '#d6b25e', [-W / 2 + 1.4, 0.45 + i * 0.6, -L / 2 + 2.5 + (i % 2) * 0.2], [1.6, 0.6, 1.0])
  // a wreath, lanterns and lights at the front
  wreath(a, [0, DH + 1.0, fz + 0.12], 0.7)
  for (const s of [-1, 1]) wallLantern(a, s * (DW / 2 + 0.9), 3.4, fz)
  for (const s of [-1, 1]) lights(a, [s * (W / 2 + 0.55), H - 0.4, fz + 0.4], [s * (W / 2 - 1.6), 8.95, fz + 0.4], 8, 0.04)
  lights(a, [-W / 2 + 1.6, 8.95, fz + 0.4], [0, 10.75, fz + 0.4], 7, 0.03)
  lights(a, [0, 10.75, fz + 0.4], [W / 2 - 1.6, 8.95, fz + 0.4], 7, 0.03)
  for (const s of [-1, 1]) a.at([s * (W / 2 + 0.5), 0, 0], Math.PI / 2, () => icicles(a, -L / 2, L / 2, H - 0.4, 0, 20, s > 0 ? 8 : 9))
  // the sleigh-bell sign board over the doors (the lettering is a Text)
  a.box('snow', P.timber, [0, DH + 0.95, fz + 0.32], [4.6, 0.85, 0.12])
  a.box('bare', '#2f5e46', [0, DH + 0.95, fz + 0.39], [4.3, 0.62, 0.03])
  for (let i = 0; i < 7; i++) a.sph('snow', P.gold, [-2.0 + i * 0.66, DH + 0.42, fz + 0.4], 0.11, [6, 4])
  a.beam('snow', '#7a2a22', [-2.2, DH + 0.5, fz + 0.4], [2.2, DH + 0.5, fz + 0.4], 0.03, 4)
  return {
    built: a.build(),
    cols: [
      box(0, H / 2, -L / 2 + 0.15, W / 2, H / 2 + 1, 0.3),
      box(-W / 2 + 0.15, H / 2, 0, 0.3, H / 2 + 1, L / 2),
      box(W / 2 - 0.15, H / 2, 0, 0.3, H / 2 + 1, L / 2),
      box(-(DW / 2 + (W - DW) / 4), H / 2, L / 2 - 0.1, (W - DW) / 4, H / 2 + 1, 0.4),
      box(DW / 2 + (W - DW) / 4, H / 2, L / 2 - 0.1, (W - DW) / 4, H / 2 + 1, 0.4),
      box(0, 0.8, 1.2, 1.3, 0.8, 2.4),
      box(-W / 2 + 1.4, 0.9, -L / 2 + 2.6, 0.9, 0.9, 0.7),
    ],
  }
}

/** Santa's sleigh (in the current frame, runners on y = 0, front +Z), with a sack of presents. */
export function sleigh(a: Asm) {
  const red = '#b3202a', gold = P.gold
  for (const s of [-1, 1]) {
    a.box('snow', gold, [s * 0.85, 0.06, 0], [0.08, 0.08, 3.4])
    a.torus('snow', gold, [s * 0.85, 0.55, 1.7], 0.5, 0.05, [0, Math.PI / 2, 0], [4, 10], Math.PI)
    for (const z of [-1.2, 0, 1.0]) a.box('snow', gold, [s * 0.85, 0.3, z], [0.06, 0.5, 0.06])
  }
  a.box('snow', red, [0, 0.95, -0.2], [1.8, 0.7, 2.6])
  a.box('snow', red, [0, 1.5, -1.3], [1.8, 1.2, 0.4])
  a.cyl('snow', red, [0, 1.15, 1.2], 0.55, 0.55, 1.8, 12, [0, 0, Math.PI / 2])
  a.box('snow', gold, [0, 1.32, -0.2], [1.85, 0.08, 2.65])
  a.box('snow', gold, [0, 2.12, -1.3], [1.85, 0.08, 0.45])
  a.box('bare', '#2f5e46', [0, 1.35, -0.6], [1.5, 0.12, 1.2])
  // the sack
  a.sph('bare', '#8a5a3a', [0, 1.75, -0.7], [0.6, 0.65, 0.55], [8, 6])
  const C = ['#c1272d', '#2f6e46', P.gold, '#2e5d9a']
  for (let i = 0; i < 4; i++) a.box('bare', C[i], [-0.3 + (i % 2) * 0.6, 2.3 + Math.floor(i / 2) * 0.2, -0.65 + (i % 3) * 0.1], [0.32, 0.3, 0.32], i * 0.5)
}

// ---------------------------------------------------------------------------------------------------------

/** The toy workshop: a crooked two-storey timber house, a big chimney, glowing windows and a conveyor hatch. */
export function workshop(): LM {
  const a = new Asm()
  const W = 12, D = 9, H1 = 3.4, H2 = 3.0
  const green = '#356b4a', plaster = '#f1e6cf', timber = '#5a3b26'
  a.box('snow', P.stoneDk, [0, -0.4, 0], [W + 0.4, 1.1, D + 0.4])
  a.box('snow', green, [0, H1 / 2 + 0.15, 0], [W, H1, D])
  for (let i = -5; i <= 5; i++) a.box('snow', '#2b5a3d', [i * 1.1, H1 / 2 + 0.15, D / 2 + 0.01], [0.05, H1, 0.02])
  // the crooked upper floor, leaning well over (its walls reach down inside the ground floor so the low side never
  // opens a gap), and the roof leaning back the other way on top of it
  a.push([0.2, H1 + 0.15, 0], [0, 0.05, -0.12])
  a.box('snow', timber, [0, 0.1, 0], [W + 0.6, 0.22, D + 0.6])
  a.box('snow', plaster, [0, 0.2 + H2 / 2 - 0.45, 0], [W + 0.4, H2 + 0.9, D + 0.4])
  for (const sz of [-1, 1]) {
    for (let i = 0; i <= 8; i++) a.box('snow', timber, [-(W + 0.4) / 2 + (i * (W + 0.4)) / 8, 0.2 + H2 / 2, sz * (D / 2 + 0.21)], [0.16, H2, 0.05])
    a.bar('snow', timber, [-(W + 0.4) / 2, 0.3, sz * (D / 2 + 0.21)], [-(W + 0.4) / 2 + (W + 0.4) / 8, H2, sz * (D / 2 + 0.21)], 0.14, 0.05)
    a.bar('snow', timber, [(W + 0.4) / 2, 0.3, sz * (D / 2 + 0.21)], [(W + 0.4) / 2 - (W + 0.4) / 8, H2, sz * (D / 2 + 0.21)], 0.14, 0.05)
  }
  for (const x of [-3.9, -1.3, 1.3, 3.9]) windowAt(a, x, 0.2 + H2 * 0.5, D / 2 + 0.2, { w: 0.9, h: 1.1, frame: timber, k: 2.4 })
  for (const x of [-2.6, 2.6]) a.at([0, 0, -D / 2 - 0.2], Math.PI, () => windowAt(a, x, 0.2 + H2 * 0.5, 0, { w: 0.9, h: 1.1, frame: timber, k: 2.4 }))
  a.push([0, 0.2 + H2, 0], [0, -0.02, 0.07])
  a.box('snow', plaster, [0, -0.3, 0], [W + 0.4, 0.62, D + 0.4])
  const rise = a.roof({ w: W + 0.4, d: D + 0.4, y: 0, pitch: 0.85, over: 0.55, color: '#7a2f28', wall: plaster, thick: 0.3 })
  // the gables: a round window glowing in one, a painted wreath and star on the other
  a.disc('glow', '#ffcf6a', [-(W + 0.4) / 2 - 0.02, 1.4, 0], 0.62, 12, [0, 0, Math.PI / 2], 2.2)
  a.torus('snow', timber, [-(W + 0.4) / 2 - 0.03, 1.4, 0], 0.66, 0.08, [0, Math.PI / 2, 0], [4, 14])
  a.at([(W + 0.4) / 2 + 0.03, 1.25, 0], Math.PI / 2, () => {
    wreath(a, [0, 0, 0.02], 0.62)
    for (let k = 0; k < 5; k++) a.cone('bare', P.gold, [Math.cos((k / 5) * Math.PI * 2 + Math.PI / 2) * 0.16, 0.02 + Math.sin((k / 5) * Math.PI * 2 + Math.PI / 2) * 0.16, 0.04], 0.09, 0.3, 4, [0, 0, (k / 5) * Math.PI * 2], 1)
  })
  a.pop()
  a.pop()
  // the big brick chimney, kinked halfway up its stack
  const cx = -W / 2 + 1.6, cy = H1 + H2 + rise
  a.box('snow', P.brick, [cx, cy / 2 + 0.6, -1.2], [2.2, cy + 1.2, 2.2])
  a.box('snow', P.brickDk, [cx, cy + 1.25, -1.2], [2.45, 0.3, 2.45])
  a.at([cx, cy + 1.3, -1.2], [0.06, 0, -0.16], () => chimney(a, 0, 0, 0, 3.6, P.brick, 1.8))
  // ground-floor workshop windows (big, warm) and the door
  windowAt(a, 2.4, 1.7, D / 2, { w: 2.6, h: 1.5, frame: P.gold, k: 2.5 })
  windowAt(a, -4.0, 1.7, D / 2, { w: 1.6, h: 1.4, frame: P.gold, k: 2.5 })
  // toy silhouettes in the big window
  for (let i = 0; i < 4; i++) a.box('bare', ['#c1272d', '#2e5d9a', P.gold, '#2f6e46'][i], [1.5 + i * 0.6, 1.15, D / 2 - 0.15], [0.32, 0.32 + (i % 2) * 0.2, 0.2])
  door(a, -1.3, D / 2, '#b3202a', { w: 1.3, h: 2.3 })
  // the conveyor hatch on the +x side, with a sloping roller belt down to a cart of presents
  const hx = W / 2
  a.box('snow', timber, [hx + 0.05, 2.6, 1.0], [0.2, 1.5, 1.8])
  a.box('glow', '#ffb865', [hx + 0.02, 2.55, 1.0], [0.1, 1.2, 1.5], 0, 1.4)
  a.push([hx + 0.2, 2.15, 1.0])
  const len = 5.2, drop = 1.45
  for (const s of [-1, 1]) a.bar('snow', '#6a6c74', [0, 0, s * 0.7], [len, -drop, s * 0.7], 0.12, 0.18)
  for (let i = 0; i <= 12; i++) a.cyl('snow', '#9aa0a8', [(i / 12) * len, -(i / 12) * drop + 0.08, 0], 0.07, 0.07, 1.3, 6, [Math.PI / 2, 0, 0])
  for (const [x, y] of [[1.5, -0.42], [3.7, -1.03]] as const) for (const s of [-1, 1]) a.post('snow', '#55575e', [x, -2.15, s * 0.7], [0.1, 2.15 + y - 0.1, 0.1])
  a.pop()
  // a gift chute bin at the end
  a.box('snow', '#8a5e3a', [hx + 6.3, 0.45, 1.0], [1.6, 0.9, 2.0])
  for (let i = 0; i < 5; i++) a.box('bare', ['#c1272d', '#2f6e46', P.gold, '#2e5d9a', '#f2efe8'][i], [hx + 5.8 + (i % 3) * 0.45, 1.05 + Math.floor(i / 3) * 0.3, 0.5 + (i % 2) * 0.8], [0.4, 0.38, 0.4], i)
  // lights and icicles along the ground-floor eave, candy canes by the door
  lights(a, [-W / 2, H1 + 0.05, D / 2 + 0.45], [W / 2, H1 + 0.05, D / 2 + 0.45], 18, 0.14)
  icicles(a, -W / 2, W / 2, H1 + 0.0, D / 2 + 0.5, 14, 5)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) a.cyl('bare', i % 2 ? '#f4f1ea' : '#d4202f', [-1.3 + s * 1.15, 0.15 + i * 0.25, D / 2 + 0.6], 0.07, 0.07, 0.25, 6)
    a.torus('bare', '#d4202f', [-1.3 + s * 1.15 + 0.14, 1.65, D / 2 + 0.6], 0.14, 0.07, 0, [5, 6], Math.PI)
  }
  // the sign board above the door (lettering is a Text)
  a.box('snow', '#7a5236', [-0.6, H1 - 0.3, D / 2 + 0.3], [6.6, 1.02, 0.12])
  a.box('bare', '#2f5e46', [-0.6, H1 - 0.3, D / 2 + 0.37], [6.3, 0.82, 0.03])
  return {
    built: a.build(),
    cols: [box(0, 3.5, 0, W / 2 + 0.3, 3.5, D / 2 + 0.3), box(-W / 2 + 1.6, 6, -1.2, 1.1, 6, 1.1), box(hx + 6.3, 0.6, 1.0, 0.8, 0.6, 1.0), box(hx + 3, 1.0, 1.0, 2.8, 1.0, 0.8)],
  }
}

// ---------------------------------------------------------------------------------------------------------

/** The Holly & Ivy inn: three storeys of timber frame, dormers, two chimneys, a holly sign and lanterns. */
export function inn(): LM {
  const a = new Asm()
  const W = 13, D = 9.5, H = 7.6
  const plaster = '#f4ecdc', timber = '#3e2a1c'
  a.box('snow', P.stoneDk, [0, -0.35, 0], [W + 0.4, 1.2, D + 0.4])
  a.box('snow', '#9c8f80', [0, 1.6, 0], [W, 3.0, D])
  a.box('snow', plaster, [0, 3.1 + (H - 3.1) / 2, 0], [W + 0.4, H - 3.1, D + 0.4])
  for (const sz of [-1, 1]) {
    const z = sz * (D / 2 + 0.21)
    for (let i = 0; i <= 10; i++) a.box('snow', timber, [-(W + 0.4) / 2 + (i * (W + 0.4)) / 10, 3.1 + (H - 3.1) / 2, z], [0.18, H - 3.1, 0.05])
    a.box('snow', timber, [0, 5.3, z], [W + 0.4, 0.2, 0.06])
    a.box('snow', timber, [0, 3.15, z], [W + 0.5, 0.25, 0.08])
  }
  for (const sx of [-1, 1]) for (let i = 0; i <= 6; i++) a.box('snow', timber, [sx * ((W + 0.4) / 2 + 0.01), 3.1 + (H - 3.1) / 2, -(D + 0.4) / 2 + (i * (D + 0.4)) / 6], [0.05, H - 3.1, 0.18])
  const rise = a.roof({ w: W + 0.4, d: D + 0.4, y: H, pitch: 0.8, over: 0.55, color: '#55402f', wall: plaster, thick: 0.28 })
  chimney(a, -W / 2 + 1.5, -1.0, H, H + rise + 1.1, P.brickDk, 1.0)
  chimney(a, W / 2 - 1.5, -1.0, H, H + rise + 1.1, P.brickDk, 1.0)
  // dormers
  for (const x of [-3.2, 3.2]) {
    const dz = 1.9, dy = H + ((D + 0.4) / 2 - dz) * Math.tan(0.8)
    a.box('snow', plaster, [x, dy + 0.4, dz + 0.4], [1.8, 1.6, 2.0])
    a.at([x, dy + 1.2, dz + 0.4], Math.PI / 2, () => a.roof({ w: 2.0, d: 1.8, y: 0, pitch: 0.75, over: 0.2, color: '#55402f', wall: plaster, thick: 0.14, snowK: 0.7 }))
    windowAt(a, x, dy + 0.5, dz + 1.42, { w: 0.85, h: 0.9, frame: timber })
  }
  // windows: ground floor bay + windows, two upper floors
  windowAt(a, 3.6, 1.6, D / 2, { w: 2.4, h: 1.5, frame: timber, k: 2.4 })
  windowAt(a, -3.6, 1.6, D / 2, { w: 2.4, h: 1.5, frame: timber, k: 2.4 })
  for (const x of [-5.0, -2.5, 0, 2.5, 5.0]) for (const y of [4.2, 6.4]) windowAt(a, x, y, D / 2 + 0.2, { w: 0.85, h: 1.05, frame: timber, box: y < 5 && x !== 0 })
  for (const x of [-3.5, 0, 3.5]) a.at([0, 0, -D / 2 - 0.2], Math.PI, () => windowAt(a, x, 5.2, 0, { w: 0.85, h: 1.05, frame: timber }))
  for (const s of [-1, 1]) a.at([s * (W / 2 + 0.2), 0, 0], s * Math.PI / 2, () => {
    windowAt(a, -2, 5.2, 0, { w: 0.85, h: 1.05, frame: timber })
    windowAt(a, 2, 5.2, 0, { w: 0.85, h: 1.05, frame: timber })
    windowAt(a, 0, H + 1.4, 0, { w: 0.8, h: 0.9, frame: timber })
  })
  door(a, 0, D / 2, '#7a2a22', { w: 1.6, h: 2.4, fan: true })
  // porch roof over the door
  a.box('snow', '#55402f', [0, 3.0, D / 2 + 0.8], [3.2, 0.14, 1.7], [0.28, 0, 0])
  for (const s of [-1, 1]) a.post('snow', timber, [s * 1.4, 0, D / 2 + 1.5], [0.16, 2.85, 0.16])
  for (const s of [-1, 1]) wallLantern(a, s * 1.25, 2.3, D / 2)
  // the hanging holly sign on a bracket at the corner
  a.push([W / 2 - 0.4, 3.9, D / 2 + 0.3])
  a.box('snow', P.iron, [0, 0.6, 0.6], [0.06, 0.06, 1.3])
  a.box('snow', P.timber, [0, 0, 1.0], [0.1, 1.1, 1.1])
  a.box('bare', '#f1e6cf', [0, 0, 1.0], [0.12, 0.92, 0.92])
  for (const z of [0.07, -0.07]) a.at([0, 0, 1.0], Math.PI / 2, () => {
    for (const [lx, ly, r] of [[-0.15, 0.08, 0.6], [0.15, 0.08, -0.6], [0, -0.12, 0]] as const) a.box('bare', P.holly, [lx, ly, z], [0.36, 0.16, 0.03], [0, 0, r])
    for (const [lx, ly] of [[-0.04, 0.02], [0.05, 0.03], [0, 0.11]] as const) a.sph('bare', P.berry, [lx, ly, z * 1.4], 0.06, [5, 4])
  })
  a.pop()
  // garland and lights along the eaves
  lights(a, [-W / 2 - 0.5, H - 0.4, D / 2 + 0.55], [W / 2 + 0.5, H - 0.4, D / 2 + 0.55], 24, 0.16)
  lights(a, [-W / 2, 3.25, D / 2 + 0.32], [W / 2, 3.25, D / 2 + 0.32], 20, 0.12)
  icicles(a, -W / 2, W / 2, H - 0.45, D / 2 + 0.6, 16, 6)
  // benches and a barrel table outside
  for (const s of [-1, 1]) {
    a.box('snow', '#8a5a36', [s * 4.2, 0.45, D / 2 + 1.4], [1.8, 0.08, 0.45])
    for (const k of [-0.8, 0.8]) a.box('snow', '#5a3b26', [s * 4.2 + k, 0.22, D / 2 + 1.4], [0.08, 0.44, 0.4])
  }
  // (the porch is open between its two posts)
  return { built: a.build(), cols: [box(0, 4.5, 0, W / 2 + 0.3, 4.5, D / 2 + 0.3), box(-1.4, 1.4, D / 2 + 1.5, 0.08, 1.4, 0.08), box(1.4, 1.4, D / 2 + 1.5, 0.08, 1.4, 0.08)] }
}

// ---------------------------------------------------------------------------------------------------------

/** The giant wreath arch: a 9.6 m holly wreath standing on stone feet, open at the bottom to walk through. */
export function wreathArch(): LM {
  const a = new Asm()
  const R = 4.6, r = 0.85, gap = 0.62 // half-angle of the opening at the bottom (rad)
  const cy = R * Math.cos(gap) + 0.35
  const arc = Math.PI * 2 - gap * 2
  // the ring: start at the bottom-right end and sweep round the top
  a.torus('snow', '#24563a', [0, cy, 0], R, r, [0, 0, -Math.PI / 2 + gap], [6, 40], arc)
  // holly clusters, berries, baubles and bulbs round it
  const n = 34
  for (let i = 0; i <= n; i++) {
    const t = -Math.PI / 2 + gap + (i / n) * arc
    const x = Math.cos(t) * R, y = cy + Math.sin(t) * R
    a.blob('snow', i % 2 ? P.holly : '#2a5f35', [x, y, 0.3], [0.55, 0.45, 0.4], 0, t)
    a.blob('snow', i % 2 ? '#2a5f35' : P.holly, [x * 1.05, y + Math.sin(t) * 0.2, -0.3], [0.5, 0.42, 0.4], 0, t + 1)
    if (i % 3 === 0) a.sph('bare', P.berry, [x * 0.86, cy + Math.sin(t) * R * 0.86, 0.6], 0.14, [6, 4])
    if (i % 4 === 1) a.sph('snow', P.gold, [x * 1.12, cy + Math.sin(t) * R * 1.12, 0.45], 0.28, [8, 6])
    a.blob('glow', P.bulbs[i % 4], [x * 1.16, cy + Math.sin(t) * R * 1.16, 0.62], 0.1, 0, 0, 2.8)
    a.blob('glow', P.bulbs[(i + 2) % 4], [x * 0.8, cy + Math.sin(t) * R * 0.8, 0.62], 0.08, 0, 0, 2.8)
  }
  // the big red bow at the top
  const by = cy + R + 0.5
  for (const s of [-1, 1]) {
    a.torus('bare', '#c41e3a', [s * 0.75, by + 0.15, 0.7], 0.65, 0.22, [0, 0, s * 0.35], [6, 14])
    a.box('bare', '#c41e3a', [s * 0.55, by - 1.1, 0.7], [0.4, 1.9, 0.12], [0, 0, s * 0.3])
  }
  a.sph('bare', '#a8162f', [0, by, 0.75], [0.42, 0.36, 0.3], [8, 6])
  // pine cones
  for (const t of [0.4, 1.2, 1.9, 2.7]) a.cone('snow', '#6b4a33', [Math.cos(t + 0.3) * R, cy + Math.sin(t + 0.3) * R, 0.7], 0.16, 0.42, 6, [Math.PI / 2, 0, 0])
  // stone feet with snow
  for (const s of [-1, 1]) {
    const fx = s * Math.sin(gap) * R
    a.box('snow', '#a49d90', [fx, 0.45, 0], [1.6, 0.9, 1.9])
    a.box('snow', '#8f897d', [fx, 0.12, 0], [1.9, 0.24, 2.2])
  }
  const fx = Math.sin(gap) * R
  return { built: a.build(), cols: [box(-fx, 1.5, 0, 0.9, 1.5, 1.0), box(fx, 1.5, 0, 0.9, 1.5, 1.0)] }
}

/** The carousel's base: a round platform with steps and a skirt of lights (the top turns, see props). */
export function carouselBase(): LM {
  const a = new Asm()
  a.cyl('snow', '#7a2a2a', [0, 0.25, 0], 4.3, 4.4, 0.5, 24)
  a.cyl('snow', P.gold, [0, 0.52, 0], 4.32, 4.32, 0.06, 24)
  a.cyl('snow', '#c9a46a', [0, 0.58, 0], 4.2, 4.2, 0.06, 24)
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2
    a.blob('glow', i % 2 ? '#ffe28a' : '#ff8a6a', [Math.cos(t) * 4.42, 0.32, Math.sin(t) * 4.42], 0.07, 0, 0, 2.6)
  }
  for (let i = 0; i < 3; i++) a.box('snow', '#9a948a', [0, 0.1 + i * 0.12, 4.6 + 0.35 - i * 0.3], [1.8, 0.2, 0.6])
  return { built: a.build(), cols: [cyl(0, 0.3, 0, 4.4, 0.3), cyl(0, 2.5, 0, 0.3, 2.5)] }
}

/** The sledding hut at the top of the hill: a little timber hut, a pennant, a sled rack and a start gate. */
export function sledHut(): LM {
  const a = new Asm()
  a.box('snow', P.stoneDk, [0, -0.4, 0], [3.6, 1.0, 3.2])
  a.box('snow', '#8a5a36', [0, 1.3, 0], [3.4, 2.4, 3.0])
  for (let i = 0; i < 6; i++) a.box('snow', '#6e4528', [0, 0.35 + i * 0.4, 1.51], [3.4, 0.04, 0.02])
  a.roof({ w: 3.4, d: 3.0, y: 2.5, pitch: 0.8, over: 0.35, color: '#9e3030', wall: '#8a5a36', thick: 0.16 })
  windowAt(a, 0.8, 1.5, 1.5, { w: 0.8, h: 0.7, frame: P.white })
  door(a, -0.8, 1.5, P.green, { w: 0.8, h: 1.9 })
  chimney(a, 1.0, -0.6, 2.5, 4.4, P.stoneDk, 0.5)
  // pennant pole
  a.beam('snow', P.white, [1.9, 0, 1.2], [1.9, 5.5, 1.2], 0.05, 5)
  a.box('bare', '#c41e3a', [2.5, 5.1, 1.2], [1.2, 0.6, 0.02])
  // sled rack
  a.post('snow', P.timber, [-2.4, 0, -1.2], [0.1, 1.4, 0.1])
  a.post('snow', P.timber, [-2.4, 0, 1.2], [0.1, 1.4, 0.1])
  a.box('snow', P.timber, [-2.4, 1.3, 0], [0.1, 0.1, 2.5])
  for (let i = 0; i < 3; i++) a.box('bare', ['#b8282c', '#2f6e46', '#2e5d9a'][i], [-2.55, 0.75, -0.8 + i * 0.8], [0.05, 1.2, 0.6], [0, 0, 0.15])
  // start gate: two posts with a striped banner (faces down the run, +Z)
  for (const s of [-1, 1]) a.post('snow', '#d4202f', [s * 2.2, 0, 4.4], [0.16, 2.6, 0.16])
  for (let i = 0; i < 6; i++) a.box('bare', i % 2 ? P.white : '#d4202f', [-1.85 + i * 0.74, 2.3, 4.4], [0.74, 0.5, 0.04])
  lights(a, [-1.8, 2.65, 1.85], [1.8, 2.65, 1.85], 8, 0.1)
  return { built: a.build(), cols: [box(0, 1.5, 0, 1.8, 1.5, 1.6), box(-2.4, 0.7, 0, 0.25, 0.7, 1.3)] }
}

/** The welcome tablet at the avenue's start (all under 1 m): a stone plinth with a board and holly. */
export function welcomeTablet(): LM {
  const a = new Asm()
  a.box('snow', '#a49d90', [0, 0.18, 0], [4.4, 0.36, 0.9])
  a.box('snow', '#7a5236', [0, 0.62, 0], [4.0, 0.56, 0.18])
  a.box('bare', '#2f5e46', [0, 0.62, 0.1], [3.7, 0.42, 0.02])
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) a.blob('snow', i % 2 ? P.holly : '#2a5f35', [s * (2.3 + (i % 2) * 0.2), 0.45 + (i % 3) * 0.12, 0.2 - i * 0.12], 0.25, 0, i)
    a.sph('bare', P.berry, [s * 2.25, 0.82, 0.32], 0.07, [5, 4])
    a.sph('bare', P.berry, [s * 2.4, 0.78, 0.36], 0.06, [5, 4])
  }
  for (let i = 0; i < 9; i++) a.blob('glow', P.bulbs[i % 4], [-1.9 + i * 0.475, 0.94, 0.05], 0.05, 0, 0, 2.6)
  return { built: a.build(), cols: [box(0, 0.45, 0, 2.2, 0.45, 0.45)] }
}

/**
 * The level crossing toward the Rail Valley: a short spur of track along the border with buffer stops, a goods
 * wagon loaded with Christmas trees, crossbuck signs, a raised barrier arm and a stretch of railway fence.
 * Frame: the track runs along z (from -36 to +36), the village lane crosses it at z = 0 along x.
 */
export function crossing(): LM {
  const a = new Asm()
  const half = 36
  // ballast, sleepers and rails
  a.box('snow', '#7c7268', [0, 0.06, 0], [3.0, 0.24, half * 2])
  for (let z = -half + 0.4; z < half; z += 0.75) a.box('snow', '#5a4636', [0, 0.2, z], [2.5, 0.14, 0.26])
  for (const s of [-1, 1]) {
    a.box('snow', '#5c5c62', [s * 0.72, 0.32, 0], [0.08, 0.14, half * 2])
    a.box('snow', '#9a9aa2', [s * 0.72, 0.4, 0], [0.1, 0.03, half * 2])
  }
  // the crossing deck
  a.box('snow', '#8a6a4a', [0, 0.36, 0], [4.0, 0.08, 3.6])
  // buffer stops at both ends
  for (const e of [-1, 1]) {
    a.push([0, 0, e * (half - 0.6)])
    a.box('snow', '#b3202a', [0, 0.9, 0], [2.2, 0.35, 0.4])
    for (const s of [-1, 1]) a.bar('snow', '#3a3a40', [s * 0.72, 0.4, -e * 1.4], [s * 0.72, 1.0, 0], 0.16, 0.16)
    for (const s of [-1, 1]) a.cyl('snow', '#2a2a30', [s * 0.72, 0.9, -e * 0.3], 0.16, 0.16, 0.3, 8, [Math.PI / 2, 0, 0])
    a.pop()
  }
  // crossbuck signs on both sides of the lane
  for (const s of [-1, 1]) {
    a.push([s * 3.2, 0, s * -2.6])
    a.post('snow', P.white, [0, 0, 0], [0.12, 3.0, 0.12])
    for (const r of [0.6, -0.6]) {
      a.box('snow', P.white, [0, 2.6, 0.08], [1.5, 0.24, 0.04], [0, 0, r])
      a.box('bare', '#c41e3a', [0, 2.6, 0.1], [1.4, 0.08, 0.02], [0, 0, r])
    }
    a.box('snow', '#2a2a30', [0, 1.9, 0.08], [0.6, 0.25, 0.1])
    a.sph('glow', '#ff4a3a', [-0.2, 1.9, 0.16], 0.09, [6, 4], 0, 2.4)
    a.sph('glow', '#ff4a3a', [0.2, 1.9, 0.16], 0.09, [6, 4], 0, 1.0)
    a.pop()
  }
  // a barrier arm, raised
  a.push([-3.0, 0, 2.6])
  a.box('snow', '#3a3a40', [0, 0.6, 0], [0.5, 1.2, 0.5])
  for (let i = 0; i < 6; i++) a.box('bare', i % 2 ? P.white : '#c41e3a', [0, 1.3 + i * 0.75, 0], [0.14, 0.75, 0.14], [0, 0, 0.12])
  a.pop()
  // the goods wagon with Christmas trees, on the far half of the spur
  a.push([0, 0.46, -18])
  for (const z of [-2.6, 2.6]) for (const s of [-1, 1]) {
    a.cyl('snow', '#2a2a30', [s * 0.72, 0.42, z], 0.42, 0.42, 0.14, 12, [0, 0, Math.PI / 2])
  }
  a.box('snow', '#5a4636', [0, 0.95, 0], [2.4, 0.3, 8.2])
  for (const s of [-1, 1]) a.box('snow', '#8e3a2e', [s * 1.15, 1.45, 0], [0.12, 0.8, 8.2])
  for (let i = 0; i < 6; i++)
    for (const s of [-1, 1]) {
      a.push([s * 0.45, 1.2, -3.2 + i * 1.28], [Math.PI / 2 - 0.2, 0, s * 0.15])
      a.cone('snow', '#2a5c47', [0, 1.1, 0], 0.55, 2.2, 7)
      a.cyl('snow', '#5a3d2a', [0, -0.2, 0], 0.07, 0.07, 0.5, 5)
      a.pop()
    }
  a.box('snow', '#3a3a40', [0, 0.95, 4.4], [1.8, 0.3, 0.6])
  a.pop()
  // railway fence along the far side (toward the valley)
  for (let z = -half; z <= half; z += 3) a.post('snow', '#6e5a48', [-3.4, -0.1, z], [0.14, 1.35, 0.14])
  for (const y of [0.55, 1.0]) a.box('snow', '#857059', [-3.4, y, 0], [0.06, 0.1, half * 2])
  return {
    built: a.build(),
    // (the other crossbuck's post stands inside the barrier's base)
    cols: [
      box(0, 1.6, -18, 1.3, 1.4, 4.2),
      box(0, 0.8, half - 0.6, 1.2, 0.8, 0.4),
      box(0, 0.8, -half + 0.6, 1.2, 0.8, 0.4),
      box(-3.4, 0.7, 0, 0.15, 0.7, half),
      box(3.2, 1.45, -2.6, 0.06, 1.45, 0.06),
      box(-3.0, 0.55, 2.6, 0.23, 0.55, 0.23),
    ],
  }
}

/** The signpost toward the Hot Springs: a carved post with an arrow board, a towel rack and a steaming tub. */
export function springsSign(): LM {
  const a = new Asm()
  a.post('snow', '#6b4a33', [0, 0, 0], [0.22, 3.0, 0.22])
  a.box('snow', '#8a5e3a', [0.9, 2.3, 0], [2.4, 0.6, 0.12])
  a.gable('snow', '#8a5e3a', [2.25, 2.3, 0], 0.9, 0.5, 0.12, [0, 0, -Math.PI / 2])
  a.box('bare', '#e8dcc4', [0.9, 2.3, 0.07], [2.2, 0.45, 0.02])
  a.box('bare', '#e8dcc4', [0.9, 2.3, -0.07], [2.2, 0.45, 0.02])
  a.cone('snow', P.snow, [0, 3.1, 0], 0.2, 0.25, 6)
  // a towel rack and a wooden tub
  a.post('snow', '#6b4a33', [-1.4, 0, 0.8], [0.08, 1.2, 0.08])
  a.post('snow', '#6b4a33', [-1.4, 0, -0.8], [0.08, 1.2, 0.08])
  a.box('snow', '#6b4a33', [-1.4, 1.15, 0], [0.06, 0.06, 1.7])
  a.box('bare', '#e9e2d6', [-1.4, 0.85, 0.35], [0.05, 0.6, 0.5])
  a.box('bare', '#c95a4a', [-1.4, 0.85, -0.35], [0.05, 0.6, 0.5])
  a.cyl('snow', '#8a5e3a', [1.4, 0.35, 1.2], 0.6, 0.55, 0.7, 12)
  a.disc('bare', '#7ab0b8', [1.4, 0.66, 1.2], 0.52, 12)
  return { built: a.build(), cols: [box(0.3, 1.5, 0, 0.4, 1.5, 0.2), cyl(1.4, 0.35, 1.2, 0.6, 0.35)] }
}

/** A little jetty into the duck pond with a lantern post and a duck house on a stilt. */
export function jetty(): LM {
  const a = new Asm()
  for (let i = 0; i < 9; i++) a.box('snow', '#8a6446', [0, 0.32, i * 0.55], [1.6, 0.08, 0.5])
  for (const z of [0, 2.2, 4.4]) for (const s of [-1, 1]) a.post('snow', '#5a3d2a', [s * 0.75, -0.6, z], [0.14, 1.0, 0.14])
  a.post('snow', P.iron, [0.75, 0.3, 4.4], [0.06, 1.5, 0.06])
  a.box('glow', '#ffcf80', [0.75, 1.95, 4.4], [0.18, 0.26, 0.18], 0, 3)
  a.cone('snow', P.iron, [0.75, 2.15, 4.4], 0.17, 0.14, 4, Math.PI / 4)
  // duck house on its stilt, on the side away from the ducks' hole, its ramp down to the ice
  a.post('snow', '#5a3d2a', [2.6, -0.5, 2.6], [0.12, 1.4, 0.12])
  a.box('snow', '#f4f1ea', [2.6, 1.15, 2.6], [0.9, 0.6, 0.7])
  a.box('snow', '#2f5e46', [2.6, 1.55, 2.6], [1.05, 0.08, 0.85], [0, 0, 0.5])
  a.box('snow', '#2f5e46', [2.6, 1.55, 2.6], [1.05, 0.08, 0.85], [0, 0, -0.5])
  a.box('bare', '#2a2420', [2.6, 1.08, 2.96], [0.3, 0.3, 0.02])
  a.bar('snow', '#8a6446', [2.6, 0.2, 3.6], [2.6, 0.85, 2.95], 0.25, 0.04)
  return { built: a.build(), cols: [box(0, 0.2, 2.2, 0.8, 0.16, 2.45), cyl(0.75, 1.05, 4.4, 0.09, 0.75), box(2.6, 0.95, 2.6, 0.5, 0.75, 0.42)] }
}

/** The far church on the backdrop hill: a white church with a tall spire and glowing windows (scale ~1.6). */
export function farChurch(): LM {
  const a = new Asm()
  a.box('snow', '#a39b8c', [0, -0.4, 0], [7.4, 1.2, 13.4])
  a.box('snow', '#f2ede2', [0, 2.6, 0], [7, 5.2, 13])
  a.at([0, 0, 0], Math.PI / 2, () => a.roof({ w: 13, d: 7, y: 5.2, pitch: 0.85, over: 0.4, color: '#4f5866', wall: '#f2ede2' }))
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) a.at([s * 3.52, 0, -4.5 + i * 3], s * Math.PI / 2, () => a.quad('glow', '#ffd28a', [0, 2.8, 0.02], 0.9, 2.0, 0, 2.2))
  a.box('snow', '#f2ede2', [0, 5.5, 7.6], [3.4, 11, 3.4])
  a.cone('snow', '#4f5866', [0, 14.6, 7.6], 2.4, 7.4, 4, Math.PI / 4)
  a.quad('glow', '#ffd28a', [0, 8.6, 9.32], 1.0, 1.4, 0, 2.2)
  a.quad('glow', '#ffcf6a', [0, 2.0, 9.32], 1.4, 2.4, 0, 1.6)
  a.sph('glow', '#ffe28a', [0, 18.6, 7.6], 0.4, [6, 4], 0, 2.6)
  return { built: a.build(), cols: [] }
}

/** The market's own big tree, decorated (11 m). */
export function marketTree(): LM {
  const b = decoratedFir(71)
  return { built: b, cols: [cyl(0, 2, 0, 0.6, 2)] }
}
