/**
 * The Centre's small repeated props, each modelled in its own frame (y = 0 on the ground, +Z = front, i.e.
 * toward the tree once placed with faceIn) and baked into a Bake at the current transform.
 */
import { G, spiralY, type Bake, type Col, type Layer, type V3 } from './kit'

export const PAL = {
  timber: '#8a5a3a',
  timberDark: '#5c3a24',
  timberLight: '#b5855a',
  red: '#c8323c',
  ribbon: '#b81d2e',
  cream: '#f3e7cf',
  green: '#2f6b45',
  greenDark: '#1d4632',
  needle: '#21523d',
  needle2: '#2b6249',
  gold: '#ffd27a',
  brass: '#c9a23a',
  candle: '#fff0cc',
  snow: '#f6f8fc',
  iron: '#2e2e36',
  stone: '#aaa49f',
  stoneDark: '#7d7773',
  coal: '#26252b',
  carrot: '#f08a2a',
}

export const WRAP_COLS = ['#b3203a', '#1f6b4a', '#2b4f9e', '#f1ece1', '#7b2d8f', '#c46a1d', '#165a6e', '#d9a520', '#9e1b32', '#3c7d3c']
export const RIBBON_COLS = ['#f2d27a', '#f4e9d0', '#e8c766', '#c8213a', '#f3b5c4', '#e6e6ef']
export const BULB_COLS = ['#ffd27a', '#ffd27a', '#fff1d6', '#ff5a4a', '#5aff8a', '#6ab0ff', '#ffb347']

const pick = <T,>(a: T[], t: number) => a[Math.floor(t * a.length) % a.length]

/** a park bench (1.8 m, 0.9 m tall) facing +Z */
export function bench(b: Bake, seat: Col = PAL.timber) {
  for (const x of [-0.8, 0.8]) {
    b.box('snow', PAL.iron, [x, 0.22, 0.02], [0.07, 0.44, 0.44])
    b.box('snow', PAL.iron, [x, 0.62, 0.04], [0.07, 0.05, 0.46])
    b.box('snow', PAL.iron, [x, 0.66, -0.21], [0.07, 0.5, 0.06], [-0.12, 0, 0])
  }
  for (const z of [-0.12, 0.02, 0.16]) b.box('snow', seat, [0, 0.47, z], [1.8, 0.05, 0.12])
  b.box('snow', seat, [0, 0.69, -0.235], [1.8, 0.1, 0.04], [-0.14, 0, 0])
  b.box('snow', seat, [0, 0.85, -0.255], [1.8, 0.1, 0.04], [-0.14, 0, 0])
}

/** wrought-iron lantern post, 3.3 m, with a wreath (walkways inside r 70) */
export function lantern(b: Bake, glow: Col = '#ffcf80', wreath = true) {
  b.cyl('snow', PAL.iron, [0, 0.16, 0], 0.17, 0.32, 8)
  b.cyl('snow', PAL.iron, [0, 1.5, 0], 0.055, 2.4, 6)
  b.cyl('snow', PAL.iron, [0, 2.68, 0], 0.1, 0.1, 8)
  b.box('snow', PAL.iron, [0, 2.75, 0], [0.32, 0.04, 0.32])
  for (const [x, z] of [[0.135, 0.135], [-0.135, 0.135], [0.135, -0.135], [-0.135, -0.135]]) b.box('snow', PAL.iron, [x, 2.95, z], [0.03, 0.4, 0.03])
  b.box('glow', glow, [0, 2.95, 0], [0.22, 0.34, 0.22], undefined, 2.8)
  b.cone('snow', PAL.iron, [0, 3.24, 0], 0.25, 0.2, 4, [0, Math.PI / 4, 0])
  b.sph('snow', PAL.brass, [0, 3.36, 0], 0.045, 6)
  if (wreath) {
    b.tor('snow', PAL.green, [0, 1.95, 0.07], 0.2, 0.065, undefined, Math.PI * 2, 4, 9)
    b.box('bare', PAL.ribbon, [0, 2.12, 0.1], [0.14, 0.08, 0.04])
    b.box('bare', PAL.ribbon, [0.03, 1.98, 0.11], [0.04, 0.2, 0.02], [0, 0, 0.3])
    b.box('bare', PAL.ribbon, [-0.03, 1.98, 0.11], [0.04, 0.2, 0.02], [0, 0, -0.3])
  }
}

/** tall market pole (6.5 m) that carries the string lights; a lantern, a wreath and an optional pennant */
export function pole(b: Bake, pennant: Col | null = null) {
  b.cyl('snow', PAL.iron, [0, 0.2, 0], 0.22, 0.4, 8)
  b.cyl('snow', PAL.iron, [0, 0.55, 0], 0.13, 0.3, 6)
  b.cyl('snow', PAL.iron, [0, 3.3, 0], 0.075, 5.9, 6)
  b.cyl('snow', PAL.brass, [0, 2.0, 0], 0.1, 0.08, 6)
  b.cyl('snow', PAL.brass, [0, 6.15, 0], 0.11, 0.08, 6)
  b.sph('snow', PAL.brass, [0, 6.38, 0], 0.13, 6)
  // a lantern on a little bracket
  b.box('snow', PAL.iron, [0, 4.1, 0.28], [0.05, 0.05, 0.56])
  b.box('glow', '#ffcf80', [0, 3.82, 0.5], [0.2, 0.3, 0.2], undefined, 2.8)
  b.cone('snow', PAL.iron, [0, 4.06, 0.5], 0.21, 0.16, 4, [0, Math.PI / 4, 0])
  b.tor('snow', PAL.green, [0, 2.7, 0.09], 0.28, 0.08, undefined, Math.PI * 2, 4, 9)
  b.box('bare', PAL.ribbon, [0, 2.95, 0.15], [0.18, 0.1, 0.05])
  if (pennant) {
    b.box('snow', PAL.iron, [0.35, 5.6, 0], [0.7, 0.04, 0.04])
    b.box('bare', pennant, [0.4, 5.05, 0], [0.62, 1.0, 0.03])
    b.box('bare', PAL.cream, [0.4, 4.52, 0], [0.62, 0.06, 0.035])
  }
}

/** candy-cane bollard, 0.99 m (fine in the spawn sightline) */
export function caneBollard(b: Bake) {
  b.detail(() => {
    b.add('bare', G.cyl(7, 1, false, 8), spiralY('#d62a3a', '#fbf6ee', 0.22, 1), [0, 0.39, 0], undefined, [0.07, 0.78, 0.07])
    b.tor('bare', (x, y) => (Math.floor((Math.atan2(y, x) + 7) / 0.42) % 2 ? '#d62a3a' : '#fbf6ee'), [-0.14, 0.78, 0], 0.14, 0.07, undefined, Math.PI, 5, 8)
    b.cyl('bare', '#d62a3a', [-0.28, 0.74, 0], 0.07, 0.09, 7)
  })
}

/** a lantern made of snow blocks with a candle inside (0.95 m) */
export function snowLantern(b: Bake) {
  b.sph('snow', PAL.snow, [0, 0.22, 0], [0.34, 0.26, 0.34], 8)
  b.box('snow', '#eef2fa', [0, 0.56, 0], [0.36, 0.26, 0.36])
  b.box('glow', '#ffc46a', [0, 0.56, 0], [0.2, 0.15, 0.38], undefined, 2.4)
  b.box('glow', '#ffc46a', [0, 0.56, 0], [0.38, 0.15, 0.2], undefined, 2.4)
  b.sph('snow', PAL.snow, [0, 0.79, 0], [0.3, 0.16, 0.3], 8)
}

/** wrapped presents, 2–5 boxes, all under 0.9 m */
export function giftPile(b: Bake, n = 3, seed = 0) {
  const spots: V3[] = [[0, 0, 0], [0.55, 0, 0.2], [-0.45, 0, 0.3], [0.1, 0, -0.5], [-0.2, 0.45, 0.05]]
  b.detail(() => {
    for (let i = 0; i < Math.min(n, spots.length); i++) {
      const t = (seed * 0.618 + i * 0.37) % 1
      const w = 0.32 + ((seed + i * 3) % 5) * 0.08
      const h = i === 4 ? 0.3 : 0.26 + ((seed * 7 + i) % 4) * 0.1
      const [x, y0, z] = spots[i]
      const c = pick(WRAP_COLS, t)
      const rc = pick(RIBBON_COLS, (t * 3.1) % 1)
      const y = y0 + h / 2
      const ry = t * 1.2
      b.push([x, 0, z], ry)
      b.box('bare', c, [0, y, 0], [w, h, w * 0.9])
      b.box('bare', rc, [0, y, 0], [w + 0.02, h + 0.02, 0.06])
      b.box('bare', rc, [0, y, 0], [0.06, h + 0.02, w * 0.9 + 0.02])
      b.tor('bare', rc, [0.05, y + h / 2 + 0.04, 0], 0.06, 0.024, [0, 0, 0.6], Math.PI * 2, 3, 6)
      b.tor('bare', rc, [-0.05, y + h / 2 + 0.04, 0], 0.06, 0.024, [0, 0, -0.6], Math.PI * 2, 3, 6)
      b.pop()
    }
  })
}

/** a snowman (1.9 m): hat and scarf colours vary */
export function snowman(b: Bake, scarf: Col = PAL.red, hat: 'top' | 'knit' | 'none' = 'top', small = false) {
  const k = small ? 0.5 : 1
  b.push([0, 0, 0], 0, k)
  b.sph('snow', '#f4f6fb', [0, 0.44, 0], [0.54, 0.48, 0.54], 12)
  b.sph('snow', '#f4f6fb', [0, 1.1, 0], 0.37, 10)
  b.sph('snow', '#f4f6fb', [0, 1.58, 0], 0.27, 10)
  for (const y of [0.98, 1.12, 1.26]) b.sph('bare', PAL.coal, [0, y, 0.355 - Math.abs(y - 1.12) * 0.15], 0.04, 5)
  b.sph('bare', PAL.coal, [0.09, 1.64, 0.23], 0.035, 5)
  b.sph('bare', PAL.coal, [-0.09, 1.64, 0.23], 0.035, 5)
  b.cone('bare', PAL.carrot, [0, 1.57, 0.37], 0.045, 0.26, 6, [Math.PI / 2, 0, 0])
  b.tor('bare', scarf, [0, 1.37, 0], 0.25, 0.065, [Math.PI / 2, 0, 0], Math.PI * 2, 5, 12)
  b.box('bare', scarf, [0.14, 1.2, 0.2], [0.12, 0.34, 0.05], [0.2, 0, 0.15])
  b.cyl('bare', PAL.timberDark, [0.5, 1.25, 0], 0.025, 0.7, 4, [0, 0, 1.0])
  b.cyl('bare', PAL.timberDark, [-0.5, 1.2, 0], 0.025, 0.7, 4, [0, 0, -1.25])
  if (hat === 'top') {
    b.cyl('bare', '#1d1c22', [0, 1.83, 0], 0.3, 0.03, 12)
    b.cyl('bare', '#1d1c22', [0, 1.97, 0], 0.19, 0.27, 12)
    b.cyl('bare', scarf, [0, 1.88, 0], 0.195, 0.05, 12)
  } else if (hat === 'knit') {
    b.dome('bare', scarf, [0, 1.74, 0], [0.25, 0.26, 0.25], 10)
    b.sph('bare', PAL.cream, [0, 2.02, 0], 0.07, 6)
  }
  b.pop()
}

/** top of a fir's highest tier (unit scale); its star sits on this */
export const FIR_TIP = 3.115
/** total height of a fir at unit scale, star included */
export const FIR_H = 3.53

/**
 * A decorated fir in tiers with snow caps, baubles, twinkling lights and a star on a little gold finial.
 * About 3.5 m tall at scale 1 (FIR_H).
 */
export function fir(b: Bake, seed = 0, lights = true) {
  b.cyl('snow', '#5a3a26', [0, 0.3, 0], 0.17, 0.6, 6)
  const tiers = 4
  for (let k = 0; k < tiers; k++) {
    const r = 1.32 * (1 - k * 0.21)
    const h = r * 1.3
    const y = 0.5 + k * 0.66 + h / 2
    b.cone('snow', k % 2 ? PAL.needle2 : PAL.needle, [0, y, 0], r, h, 9, (k * 0.7 + seed) % 1)
    // the white cap's base is always inside the green tier, so it needs no base disc
    b.add('snow', G.coneOpen(9), '#f2f5fb', [0, y + h * 0.27, 0], (k * 0.7 + seed) % 1, [r * 0.5, h * 0.46, r * 0.5])
    const n = 4 - (k >> 1)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k * 1.1 + seed
      const rr = r * 0.84
      b.add('glow', G.oct(), pick(['#d8283a', '#f0c040', '#3c78d8', '#e8e8f0', '#c02a8a'], ((i + k * 3 + seed * 7) % 5) / 5), [Math.cos(a) * rr, y - h * 0.38, Math.sin(a) * rr], undefined, 0.11, 1.15)
      if (lights) b.bulb(pick(BULB_COLS, ((i * 5 + k + seed * 3) % 7) / 7), [Math.cos(a + 0.8) * rr * 0.8, y - h * 0.2, Math.sin(a + 0.8) * rr * 0.8], 0.06)
    }
  }
  // a gold finial on the tip carries the star, whose lower arms rest on the top tier
  b.cyl('bare', PAL.brass, [0, FIR_TIP + 0.02, 0], 0.035, 0.18, 5)
  b.add('glow', G.star(5, 0.45, 0.12), '#ffd36a', [0, FIR_TIP + 0.15, 0], undefined, 0.26, 3)
}

/** wooden crate */
export function crate(b: Bake, s = 0.6, c: Col = PAL.timberLight) {
  b.detail(() => {
    b.box('snow', c, [0, s / 2, 0], [s, s * 0.85, s])
    b.box('snow', PAL.timber, [0, s * 0.5, s / 2 + 0.01], [s * 1.02, 0.08, 0.02])
    b.box('snow', PAL.timber, [0, s * 0.5, -s / 2 - 0.01], [s * 1.02, 0.08, 0.02])
  })
}

/** barrel with hoops */
export function barrel(b: Bake) {
  b.detail(() => {
    b.cyl('snow', '#9a6a44', [0, 0.38, 0], 0.3, 0.76, 10, undefined, 0.92)
    for (const y of [0.12, 0.64]) b.cyl('snow', PAL.iron, [0, y, 0], 0.305, 0.05, 10)
  })
}

/** a red wooden sled (1.3 m) lying flat or leaning (lean in radians about x) */
export function sled(b: Bake, c: Col = '#b8323a', lean = 0) {
  b.detail(() => {
    b.push([0, 0, 0], [lean, 0, 0])
    for (const x of [-0.24, 0.24]) {
      b.box('snow', '#3a3a42', [x, 0.04, 0], [0.04, 0.04, 1.2])
      b.tube('snow', '#3a3a42', [[x, 0.04, 0.58], [x, 0.1, 0.7], [x, 0.24, 0.72]], 0.025, 6, 4)
      b.box('snow', c, [x, 0.14, 0], [0.04, 0.16, 0.9])
    }
    for (const z of [-0.35, -0.12, 0.11, 0.34]) b.box('snow', c, [0, 0.24, z], [0.6, 0.04, 0.16])
    b.pop()
  })
}

/** a holly bush with red berries */
export function holly(b: Bake, s = 1) {
  b.push([0, 0, 0], 0, s)
  b.sph('snow', '#24563a', [0, 0.32, 0], [0.55, 0.42, 0.5], 9)
  b.sph('snow', '#2b6644', [0.32, 0.25, 0.1], [0.32, 0.28, 0.32], 7)
  b.detail(() => {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.7
      b.sph('bare', '#d01e36', [Math.cos(a) * 0.42, 0.32 + Math.sin(i * 2.3) * 0.12, Math.sin(a) * 0.38], 0.05, 4)
    }
  })
  b.pop()
}

/** a low trimmed holly hedge segment (0.85 m tall) of length len along x */
export function hedge(b: Bake, len: number) {
  b.box('snow', '#24563a', [0, 0.3, 0], [len, 0.6, 0.86])
  // a row of clipped, snow-capped cushions along the top
  const n = Math.max(2, Math.round(len / 0.8))
  const w = len / n
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + 0.5) * w
    b.sph('snow', ['#24563a', '#2a6343', '#2f6b45'][(i * 2) % 3], [x, 0.6, 0], [w * 0.64, 0.27, 0.47], 6)
  }
  const m = Math.max(2, Math.round(len * 2.2))
  b.detail(() => {
    for (let i = 0; i < m; i++) {
      const x = -len / 2 + ((i + 0.5) / m) * len
      b.add('bare', G.oct(), '#d01e36', [x, 0.28 + ((i * 37) % 5) * 0.06, 0.45], undefined, 0.055)
      b.add('bare', G.oct(), '#d01e36', [x + 0.15, 0.25 + ((i * 53) % 5) * 0.065, -0.45], undefined, 0.055)
    }
  })
}

/** a bare birch wrapped in warm fairy lights, ~3.3 m (fine in the plaza) */
export function lightTree(b: Bake, seed = 0) {
  const bark = (x: number, y: number, z: number) =>
    Math.floor(y * 6.5 + seed) % 3 === 0 && Math.sin(Math.atan2(z, x) * 2 + y * 9 + seed) > 0.1 ? '#4a4648' : '#ece8e0'
  b.add('snow', G.cyl(7, 0.6, false, 12), bark, [0, 1.15, 0], undefined, [0.14, 2.3, 0.14])
  b.add('snow', G.cyl(5, 0.3, false, 4), bark, [0, 2.65, 0], undefined, [0.085, 0.7, 0.085])
  const warm = ['#ffe9b0', '#ffd27a', '#fff4d6', '#ffc46a']
  let k = 0
  const lit = (p: V3) => b.bulb(warm[k++ % 4], p, 0.05, 2.4)
  const n = 6
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed * 1.7
    const y0 = 1.2 + (i % 3) * 0.38
    const L = 1.15 - (i % 3) * 0.16
    const ca = Math.cos(a), sa = Math.sin(a)
    const p0: V3 = [ca * 0.08, y0, sa * 0.08]
    const p1: V3 = [ca * L * 0.5, y0 + L * 0.55, sa * L * 0.5]
    const p2: V3 = [ca * L, y0 + L * 0.95, sa * L]
    b.tube('snow', '#ddd8cf', [p0, p1, p2], 0.032, 5, 4)
    // a fork off the middle of each branch
    const fa = a + (i % 2 ? 0.6 : -0.6)
    const f2: V3 = [p1[0] + Math.cos(fa) * 0.45, p1[1] + 0.42, p1[2] + Math.sin(fa) * 0.45]
    b.tube('snow', '#ddd8cf', [p1, [(p1[0] + f2[0]) / 2, p1[1] + 0.24, (p1[2] + f2[2]) / 2], f2], 0.022, 4, 3)
    lit([ca * L * 0.3, y0 + L * 0.32, sa * L * 0.3])
    lit(p1)
    lit([ca * L * 0.78, y0 + L * 0.8, sa * L * 0.78])
    lit(p2)
    lit(f2)
  }
  // a spiral of lights up the trunk
  for (let i = 0; i < 9; i++) {
    const a = i * 1.9 + seed
    const y = 0.5 + i * 0.3
    const r = 0.15 - i * 0.008
    lit([Math.cos(a) * r, y, Math.sin(a) * r])
  }
  lit([0, 3.02, 0])
}

/** a soft snowbank */
export function snowbank(b: Bake, len = 2, h = 0.5) {
  b.sph('snow', PAL.snow, [0, 0, 0], [len / 2, h, 0.6 + len * 0.12], 10)
  b.sph('snow', PAL.snow, [len * 0.32, 0, 0.1], [len * 0.28, h * 0.8, 0.5], 8)
}

/** a glowing ground light, flush with the snow */
export function groundLight(b: Bake, c: Col = '#ffd27a') {
  b.detail(() => b.cyl('snow', PAL.iron, [0, 0.03, 0], 0.16, 0.06, 8))
  b.dome('glow', c, [0, 0.05, 0], [0.11, 0.07, 0.11], 8)
}

/** a lit bollard, 0.9 m */
export function litBollard(b: Bake, c: Col = '#ffd27a') {
  b.cyl('snow', PAL.iron, [0, 0.05, 0], 0.17, 0.1, 8)
  b.cyl('snow', '#3a3a44', [0, 0.42, 0], 0.11, 0.66, 8)
  b.cyl('glow', c, [0, 0.8, 0], 0.095, 0.12, 8, undefined, 1, 2.6)
  b.cyl('snow', PAL.brass, [0, 0.88, 0], 0.13, 0.04, 8)
}

/** a café table with two stools and mugs */
export function cafeTable(b: Bake, seed = 0) {
  b.cyl('snow', PAL.iron, [0, 0.03, 0], 0.28, 0.06, 8)
  b.cyl('snow', PAL.iron, [0, 0.38, 0], 0.04, 0.72, 6)
  b.cyl('snow', PAL.timber, [0, 0.76, 0], 0.46, 0.05, 12)
  b.detail(() => {
    for (const a of [0, Math.PI]) {
      const x = Math.cos(a + seed) * 0.75, z = Math.sin(a + seed) * 0.75
      b.cyl('snow', PAL.timber, [x, 0.46, z], 0.2, 0.05, 10)
      b.cyl('snow', PAL.iron, [x, 0.22, z], 0.03, 0.44, 5)
    }
    b.cyl('bare', '#c8323c', [0.15, 0.84, 0.08], 0.05, 0.11, 8)
    b.cyl('bare', '#f3e7cf', [-0.17, 0.84, -0.05], 0.05, 0.11, 8)
    b.cyl('bare', '#5a3220', [0.15, 0.895, 0.08], 0.042, 0.005, 8)
  })
}

/** a wreath (in the XY plane, facing +Z) with a bow */
export function wreath(b: Bake, pos: V3, r = 0.35, L: Layer = 'snow') {
  b.tor(L, PAL.green, pos, r, r * 0.3, undefined, Math.PI * 2, 5, 14)
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3
    b.sph('bare', '#d01e36', [pos[0] + Math.cos(a) * r, pos[1] + Math.sin(a) * r, pos[2] + r * 0.25], r * 0.11, 4)
  }
  b.box('bare', PAL.ribbon, [pos[0], pos[1] - r, pos[2] + r * 0.3], [r * 0.5, r * 0.28, r * 0.12])
}

/** a fire barrel (brazier) with glowing coals and flames */
export function brazier(b: Bake) {
  b.cyl('snow', '#3c3a40', [0, 0.42, 0], 0.32, 0.84, 10, undefined, 1.05)
  b.cyl('glow', '#ff7a2a', [0, 0.86, 0], 0.27, 0.06, 10, undefined, 1, 2.4)
  b.cone('glow', '#ffb347', [0, 1.06, 0], 0.2, 0.42, 6, undefined, 2.8)
  b.cone('glow', '#ff6a2a', [0.08, 0.98, 0.05], 0.12, 0.3, 5, undefined, 2.6)
}

/**
 * A hoop of lights over a walkway (4.9 m): two iron posts at x = ±2.3 and a striped arch (colours c1/c2,
 * the land's colours) strung with bulbs, a star on top.
 */
export function lightArch(b: Bake, c1: Col, c2: Col, seed = 0) {
  const pts: V3[] = []
  for (let i = 0; i <= 16; i++) {
    const t = (i / 16) * Math.PI
    pts.push([Math.cos(t) * 2.3, 2.5 + Math.sin(t) * 2.0, 0])
  }
  for (const s of [-1, 1]) {
    b.cyl('snow', PAL.iron, [s * 2.3, 1.25, 0], 0.055, 2.5, 6)
    b.cyl('snow', PAL.iron, [s * 2.3, 0.08, 0], 0.14, 0.16, 8)
  }
  b.tube('bare', (x, y) => (Math.floor((Math.atan2(y - 2.5, x) + 7) / 0.27) % 2 ? c1 : c2), pts, 0.075, 32, 5)
  for (let i = 0; i < 13; i++) {
    const t = ((i + 0.5) / 13) * Math.PI
    b.bulb(BULB_COLS[(i * 2 + seed) % BULB_COLS.length], [Math.cos(t) * 2.3, 2.5 + Math.sin(t) * 2.0 - 0.11, 0], 0.07, 2.6)
  }
  b.add('glow', G.star(5, 0.45, 0.08), '#ffd36a', [0, 4.7, 0], undefined, 0.2, 2.8)
}

/** a toy-sized railway crossing sign (0.95 m) with a red lamp */
export function crossbuck(b: Bake) {
  b.detail(() => {
    b.cyl('snow', '#f4f1ea', [0, 0.42, 0], 0.025, 0.84, 5)
    for (const r of [0.62, -0.62]) {
      b.box('bare', '#c0302a', [0, 0.78, 0.03], [0.44, 0.08, 0.02], [0, 0, r])
      b.box('bare', '#f4f1ea', [0, 0.78, 0.042], [0.4, 0.045, 0.01], [0, 0, r])
    }
    b.box('snow', '#2b2b30', [0, 0.52, 0.03], [0.16, 0.08, 0.05])
  })
  b.sph('glow', '#ff4030', [0, 0.52, 0.06], 0.03, 6, undefined, 2.6)
}

/** a timber planter of red and white poinsettias (0.58 m) */
export function poinsettias(b: Bake, len = 1.6) {
  b.box('snow', PAL.timber, [0, 0.21, 0], [len, 0.42, 0.52])
  b.box('snow', PAL.timberDark, [0, 0.4, 0], [len + 0.08, 0.05, 0.6])
  b.box('bare', '#3a2a22', [0, 0.43, 0], [len - 0.08, 0.02, 0.44])
  const n = Math.max(2, Math.round(len / 0.42))
  b.detail(() => {
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + ((i + 0.5) / n) * len
      const z = (i % 2 ? 0.06 : -0.06)
      b.add('bare', G.star(5, 0.42, 0.03), '#1f5a36', [x, 0.47, z], [-Math.PI / 2, 0, i], 0.24)
      b.add('bare', G.star(6, 0.38, 0.03), i % 4 === 3 ? '#f4efe6' : '#c8102e', [x, 0.51, z], [-Math.PI / 2, 0, i * 0.7 + 0.3], 0.18)
      b.add('bare', G.star(6, 0.38, 0.03), i % 4 === 3 ? '#ffffff' : '#e0283c', [x, 0.535, z], [-Math.PI / 2, 0, i * 0.7 + 0.8], 0.11)
      b.sph('bare', '#f0c040', [x, 0.555, z], 0.03, 4)
    }
  })
}

/** a little garden lamp on a curly iron post (2.3 m), for the footpaths */
export function pathLamp(b: Bake, glow: Col = '#ffcf80') {
  b.cyl('snow', PAL.iron, [0, 0.08, 0], 0.13, 0.16, 6)
  b.cyl('snow', PAL.iron, [0, 1.1, 0], 0.04, 2.0, 5)
  b.tube('snow', PAL.iron, [[0, 1.85, 0], [0.12, 2.05, 0], [0.3, 2.1, 0], [0.4, 2.0, 0]], 0.025, 8, 4)
  b.box('snow', PAL.iron, [0.42, 1.95, 0], [0.18, 0.03, 0.18])
  b.box('glow', glow, [0.42, 1.82, 0], [0.14, 0.2, 0.14], undefined, 2.7)
  b.cone('snow', PAL.iron, [0.42, 1.98, 0], 0.16, 0.12, 4, [0, Math.PI / 4, 0])
  b.tor('snow', PAL.green, [0, 1.3, 0.05], 0.14, 0.05, undefined, Math.PI * 2, 4, 9)
  b.box('bare', PAL.ribbon, [0, 1.42, 0.08], [0.1, 0.06, 0.03])
}

/**
 * A wooden signpost (2.4 m) with arrow boards pointing to the lands either way along a footpath. `arrows` =
 * [colour, yaw of the arrow (0 = pointing +X), height]; each board carries a small emblem disc in a light tone.
 */
export function signpost(b: Bake, arrows: [Col, number, number][]) {
  b.cyl('snow', PAL.timberDark, [0, 1.15, 0], 0.07, 2.3, 6)
  b.cone('snow', PAL.timberDark, [0, 2.38, 0], 0.1, 0.16, 4, [0, Math.PI / 4, 0])
  b.sph('snow', PAL.snow, [0, 0.05, 0], [0.32, 0.12, 0.3], 6)
  for (const [c, yaw, y] of arrows) {
    b.push([0, y, 0], yaw)
    b.box('bare', c, [0.48, 0, 0], [0.82, 0.22, 0.05])
    // a triangular prism turned so one corner points along +X and its thickness runs along Z
    b.add('bare', G.cyl(3), c, [0.98, 0, 0], [Math.PI / 2, Math.PI / 2, 0], [0.17, 0.05, 0.17])
    b.box('bare', '#f4ecd6', [0.36, 0, 0.03], [0.34, 0.07, 0.01])
    b.box('bare', '#f4ecd6', [0.36, 0, -0.03], [0.34, 0.07, 0.01])
    b.pop()
  }
}

/** a bird feeder on a post (2.1 m): a little roofed tray of seed; robins perch on its rim under the roof */
export function birdFeeder(b: Bake) {
  b.cyl('snow', PAL.timberDark, [0, 0.72, 0], 0.045, 1.44, 5)
  b.box('snow', PAL.timber, [0, 1.46, 0], [0.5, 0.05, 0.5])
  for (const [x, z] of [[0.23, 0], [-0.23, 0], [0, 0.23], [0, -0.23]] as const) b.box('snow', PAL.timber, [x, 1.5, z], [x ? 0.04 : 0.5, 0.06, z ? 0.04 : 0.5])
  b.box('bare', '#c9a26a', [0, 1.5, 0], [0.42, 0.03, 0.42])
  for (const [x, z] of [[0.2, 0.2], [-0.2, -0.2]] as const) b.cyl('snow', PAL.timberDark, [x, 1.72, z], 0.015, 0.46, 3)
  for (const s of [-1, 1]) b.box('snow', '#9e3030', [s * 0.17, 1.98, 0], [0.42, 0.04, 0.62], [0, 0, -s * 0.62])
  b.tor('snow', PAL.green, [0, 1.12, 0.05], 0.1, 0.035, undefined, Math.PI * 2, 4, 8)
}
/** where a robin can stand on a bird feeder: the middle of its front and back rims, under the ridge */
export const FEEDER_PERCHES: V3[] = [[0.05, 1.53, 0.23], [-0.05, 1.53, -0.23]]

/** a pyramid of snowballs (0.5 m), ammunition for a snowball fight */
export function snowballPile(b: Bake, n = 3) {
  b.detail(() => {
    let k = 0
    for (let row = 0; row < n; row++)
      for (let i = 0; i < n - row; i++) {
        b.sph('snow', '#f4f6fb', [-0.13 * (n - 1) + i * 0.26 + row * 0.13, 0.11 + row * 0.19, ((k++ * 37) % 5) * 0.012], 0.12, 6)
      }
  })
}

/**
 * A model-railway cottage (0.45–0.9 m) for the toy village beside the track: walls, a snowy gable roof running
 * front to back (+Z is the front, toward the tree), glowing windows, a door and a chimney. `seed` varies it.
 */
export function miniHouse(b: Bake, seed: number) {
  const walls = ['#f1e6d0', '#c8504a', '#5f8a6a', '#7f9ac0', '#e6c27a', '#f4f1ea'][seed % 6]
  const roof = ['#8a3a32', '#5c3a24', '#2f5a44', '#6a2a3a'][(seed >> 1) % 4]
  const w = 0.42 + (seed % 3) * 0.08, d = 0.5 + ((seed >> 2) % 3) * 0.1, h = 0.32 + (seed % 2) * 0.12
  const pitch = 0.62, half = w / 2 + 0.05, slab = half / Math.cos(pitch), rise = half * Math.tan(pitch)
  const attic = (w / 2) * Math.tan(pitch)
  b.box('snow', walls, [0, h / 2, 0], [w, h, d])
  // the attic: a triangular prism under the roof, then the two roof slabs
  b.add('snow', G.cyl(3), walls, [0, h + attic / 3, 0], [-Math.PI / 2, 0, 0], [w * 0.577, d, attic / 1.5])
  for (const s of [-1, 1]) b.box('snow', roof, [(s * half) / 2, h + rise / 2 + 0.02, 0], [slab, 0.035, d + 0.1], [0, 0, -s * pitch])
  // lit windows all round, so the village looks lived-in from the promenade and from the train alike
  for (const s of [-1, 1]) {
    b.box('glow', '#ffd890', [s * w * 0.27, h * 0.56, d / 2 + 0.004], [0.07, 0.08, 0.01], undefined, 2.2)
    b.box('glow', '#ffd890', [s * w * 0.27, h * 0.56, -d / 2 - 0.004], [0.07, 0.08, 0.01], undefined, 2.2)
    b.box('glow', '#ffd890', [s * (w / 2 + 0.004), h * 0.56, 0], [0.01, 0.08, 0.07], undefined, 2.2)
    b.box('glow', '#ffd890', [0, h + attic * 0.32, s * (d / 2 + 0.004)], [0.06, 0.06, 0.01], undefined, 2.2)
  }
  b.box('snow', '#5c3a24', [0, h * 0.27, d / 2 + 0.004], [0.08, h * 0.5, 0.012])
  b.box('snow', '#8a5a4a', [half * 0.42, h + rise * 0.85, -d * 0.2], [0.07, 0.2, 0.07])
}

/** a little bottle-brush fir (0.35–0.65 m) for the toy village */
export function bottleBrush(b: Bake, s = 1) {
  b.cyl('snow', '#5a3a26', [0, 0.04 * s, 0], 0.025 * s, 0.08 * s, 4)
  b.cone('snow', PAL.needle2, [0, 0.27 * s, 0], 0.15 * s, 0.4 * s, 7)
  b.cone('snow', PAL.needle, [0, 0.43 * s, 0], 0.1 * s, 0.26 * s, 6)
}

/** a toy church with a steeple (1.3 m) */
export function miniChurch(b: Bake) {
  const walls = '#f1ece2', roof = '#4a3a52'
  b.box('snow', walls, [0, 0.25, 0], [0.5, 0.5, 0.9])
  b.add('snow', G.cyl(3), walls, [0, 0.56, 0], [-Math.PI / 2, 0, 0], [0.29, 0.9, 0.119])
  for (const s of [-1, 1]) b.box('snow', roof, [s * 0.15, 0.62, 0], [0.36, 0.035, 1.0], [0, 0, -s * 0.62])
  b.box('snow', walls, [0, 0.45, 0.52], [0.26, 0.9, 0.26])
  b.cone('snow', roof, [0, 1.07, 0.52], 0.2, 0.36, 4, [0, Math.PI / 4, 0])
  b.add('glow', G.star(5, 0.45, 0.03), '#ffd36a', [0, 1.3, 0.52], undefined, 0.06, 2.6)
  for (const z of [-0.25, 0.05]) for (const s of [-1, 1]) b.box('glow', '#ffcf80', [s * 0.255, 0.3, z], [0.01, 0.14, 0.07], undefined, 2.2)
  b.box('glow', '#ffcf80', [0, 0.68, 0.655], [0.07, 0.09, 0.01], undefined, 2.2)
  b.box('snow', '#5c3a24', [0, 0.12, 0.655], [0.1, 0.22, 0.012])
}
