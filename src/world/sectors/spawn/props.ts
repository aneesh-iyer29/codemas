/**
 * Hollyberry Village's small prop families (each drawn with one PropInstances): fences, lamps, the Grand
 * Avenue's low lights, hedges and bushes, snowmen, sleds, presents, trees, garden furniture, farm bits, the
 * snowball fort, and the critters. All face +Z, y = 0 is the ground. Built once, the first time they're asked for.
 */
import { Asm, G, rand } from './asm'
import { PAL, wreath } from './buildings'

const P = PAL

// ---------------------------------------------------------------------------------------------------------
// Fences, lamps, the avenue

/** White picket fence, 2 m along x (scale sx to stretch), 0.95 m tall (fine in the spawn sightline); one post per segment. */
export function picket() {
  const a = new Asm()
  a.post('snow', P.white, [1.0, -0.1, 0], [0.12, 1.06, 0.12])
  a.box('snow', P.white, [0, 0.32, -0.04], [2.0, 0.08, 0.04])
  a.box('snow', P.white, [0, 0.72, -0.04], [2.0, 0.08, 0.04])
  for (let i = 0; i < 6; i++) {
    const x = -0.86 + i * 0.336
    a.box('snow', P.white, [x, 0.42, 0], [0.1, 0.84, 0.03])
    a.gable('snow', P.white, [x, 0.84, 0], 0.1, 0.1, 0.03)
  }
  return a.build()
}

/** Split-rail farm fence, 3 m along x, 1.1 m tall. */
export function splitRail() {
  const a = new Asm()
  for (const s of [-1, 1]) a.post('snow', '#6e5a48', [s * 1.5, -0.2, 0], [0.16, 1.35, 0.16])
  for (const y of [0.45, 0.85]) a.box('snow', '#857059', [0, y, 0.06], [3.1, 0.11, 0.08], [0, 0, y > 0.6 ? 0.03 : -0.02])
  return a.build()
}

/** A dry-stone field wall, 4 m along x, with snow along the top. */
export function fieldWall() {
  const a = new Asm()
  const r = rand(77)
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 5; i++) {
      const x = -1.7 + i * 0.85 + (row % 2) * 0.4 + (r() - 0.5) * 0.1
      if (x > 1.9) continue
      a.blob('snow', r() > 0.5 ? '#8f8a80' : '#a39d92', [x, 0.2 + row * 0.32, 0], [0.42, 0.2, 0.32], 0, r() * 3)
    }
  a.box('snow', P.snow, [0, 1.0, 0], [3.9, 0.16, 0.5])
  return a.build()
}

/** Victorian lamp post with a lantern, a wreath and a red ribbon, 3.9 m. */
export function lampPost() {
  const a = new Asm()
  a.cyl('snow', P.iron, [0, 0.25, 0], 0.16, 0.24, 0.5, 8)
  a.cyl('snow', P.iron, [0, 2.0, 0], 0.06, 0.08, 3.2, 6)
  for (const y of [0.6, 1.0, 1.4, 1.8]) a.cyl('bare', P.berry, [0, y, 0], 0.085, 0.085, 0.1, 6, [0.25, 0, 0])
  a.cyl('snow', P.iron, [0, 3.6, 0], 0.12, 0.08, 0.12, 6)
  // lantern
  a.box('snow', P.iron, [0, 3.7, 0], [0.42, 0.06, 0.42])
  a.box('glow', '#ffd28a', [0, 3.98, 0], [0.3, 0.46, 0.3], 0, 3.0)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box('snow', P.iron, [sx * 0.17, 3.98, sz * 0.17], [0.04, 0.5, 0.04])
  a.cone('snow', P.iron, [0, 4.36, 0], 0.32, 0.3, 4, Math.PI / 4)
  a.sph('snow', P.iron, [0, 4.56, 0], 0.06, [5, 4])
  // a little wreath on the post with a red bow
  a.torus('snow', P.holly, [0, 2.45, 0.1], 0.24, 0.075, 0, [3, 9])
  for (const sx of [-1, 1]) a.box('bare', P.berry, [sx * 0.07, 2.2, 0.16], [0.12, 0.08, 0.03], [0, 0, sx * 0.4])
  return a.build()
}

/** Snölykta: a pyramid of snowballs with a candle glowing between them, 0.7 m (80 triangles). */
export function snowLantern() {
  const a = new Asm()
  const ring = (n: number, R: number, y: number, r: number, ph: number) => {
    for (let i = 0; i < n; i++) {
      const t = ph + (i / n) * Math.PI * 2
      a.lump('snow', '#eef2f8', [Math.cos(t) * R, y, Math.sin(t) * R], r, [0.3, t + 0.4, 0])
    }
  }
  ring(5, 0.27, 0.13, 0.19, 0)
  ring(3, 0.15, 0.37, 0.17, 0.6)
  a.lump('snow', '#eef2f8', [0, 0.58, 0], 0.15, [0, 0.4, 0])
  a.lump('glow', '#ffb85a', [0, 0.3, 0], 0.2, [0, 0.2, 0], 3.0)
  return a.build()
}

/** Candy-cane bollard, 0.99 m (fine in the spawn sightline). */
export function candyCane(h = 0.99) {
  const a = new Asm()
  const n = 7, shaft = h - 0.3
  for (let i = 0; i < n; i++) a.cyl('bare', i % 2 ? P.white : '#d4202f', [0, (i + 0.5) * (shaft / n), 0], 0.065, 0.065, shaft / n + 0.002, 6, [0.12, 0, 0])
  for (let i = 0; i < 6; i++) a.torus('bare', i % 2 ? P.white : '#d4202f', [0.15, shaft, 0], 0.15, 0.065, [0, 0, (i * Math.PI) / 6], [5, 2], Math.PI / 6 + 0.01)
  return a.build()
}

/** A giant candy cane for the village entrance, 6.5 m. */
export function giantCane() {
  const a = new Asm()
  const n = 12, shaft = 5.2
  for (let i = 0; i < n; i++) a.cyl('bare', i % 2 ? P.white : '#d4202f', [0, (i + 0.5) * (shaft / n), 0], 0.32, 0.32, shaft / n + 0.01, 12, [0.15, 0, 0])
  for (let i = 0; i < 8; i++) a.torus('bare', i % 2 ? P.white : '#d4202f', [0.75, shaft, 0], 0.75, 0.32, [0, 0, (i * Math.PI) / 8], [10, 4], Math.PI / 8 + 0.01)
  a.cyl('bare', '#d4202f', [1.5, shaft - 0.2, 0], 0.32, 0.32, 0.4, 12)
  a.sph('snow', P.snow, [1.5, shaft - 0.42, 0], [0.32, 0.12, 0.32], [10, 4])
  // a big bow and a ribbon round the shaft
  a.blob('bare', P.green, [0.25, 3.2, 0.2], [0.34, 0.24, 0.12])
  a.blob('bare', P.green, [-0.25, 3.2, 0.2], [0.34, 0.24, 0.12])
  a.cyl('bare', P.green, [0, 3.2, 0], 0.35, 0.35, 0.18, 12)
  // a snow drift at its foot
  a.dome('snow', P.snow, [0, 0, 0], [0.9, 0.3, 0.9])
  return a.build()
}

/** A ground light for the avenue: a dark puck with a glowing dome. */
export function groundLight() {
  const a = new Asm()
  a.cyl('bare', '#2b3a30', [0, 0.02, 0], 0.11, 0.13, 0.04, 6)
  a.cyl('bare', '#2b3a30', [0, 0.2, 0], 0.035, 0.05, 0.36, 6)
  a.sph('glow', '#ffe2a8', [0, 0.43, 0], 0.085, [7, 5])
  a.cone('bare', '#2b3a30', [0, 0.53, 0], 0.11, 0.07, 6)
  return a.build()
}

/** A low holly hedge, 2 m along x (scale sx), 0.86 m tall, with a few red berries (68 triangles). */
export function hedge(seed = 5) {
  const a = new Asm()
  const r = rand(seed)
  a.box('snow', P.hollyDk, [0, 0.33, 0], [2.0, 0.66, 0.68])
  a.blob('snow', P.holly, [-0.5, 0.66, 0], [0.62, 0.2, 0.4], 0, r() * 3)
  a.blob('snow', '#2a5f35', [0.5, 0.67, 0.02], [0.6, 0.19, 0.4], 0, r() * 3)
  a.lump('bare', P.berry, [-0.62, 0.5, 0.35], 0.07, r())
  a.lump('bare', P.berry, [0.35, 0.56, -0.35], 0.07, r())
  return a.build()
}

/** A round holly bush with berries, ~1 m. */
export function hollyBush(seed = 9) {
  const a = new Asm()
  const r = rand(seed)
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2
    a.blob('snow', i % 2 ? P.holly : '#2a5f35', [Math.cos(t) * 0.32, 0.38 + r() * 0.15, Math.sin(t) * 0.32], 0.36, 0, t)
  }
  a.blob('snow', P.holly, [0, 0.72, 0], 0.4)
  for (let i = 0; i < 10; i++) {
    const t = r() * Math.PI * 2
    a.sph('bare', P.berry, [Math.cos(t) * 0.6, 0.3 + r() * 0.6, Math.sin(t) * 0.6], 0.05, [4, 3])
  }
  return a.build()
}

/** Low red winter bush (dogwood / poinsettia bed filler), 0.6 m. */
export function redBush(seed = 3) {
  const a = new Asm()
  const r = rand(seed)
  for (let i = 0; i < 5; i++) {
    const t = (i / 5) * Math.PI * 2
    a.blob('snow', i % 2 ? '#b8262f' : '#d43a3a', [Math.cos(t) * 0.25, 0.3, Math.sin(t) * 0.25], [0.3, 0.22, 0.3], 0, r() * 3)
  }
  a.blob('snow', P.holly, [0, 0.12, 0], [0.5, 0.14, 0.5])
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Snowmen, sleds, presents

const coal = '#26252a'
/** Snowmen: 0 classic with a top hat and red scarf (1.9 m), 1 bucket hat, broom and green scarf (1.6 m), 2 a little one (0.95 m). */
export function snowman(kind: 0 | 1 | 2) {
  const a = new Asm()
  const s = kind === 0 ? 1 : kind === 1 ? 0.86 : 0.5
  const W = '#f3f6fb'
  a.sph('snow', W, [0, 0.48 * s, 0], 0.56 * s, [9, 6])
  a.sph('snow', W, [0, 1.12 * s, 0], 0.42 * s, [9, 6])
  a.sph('snow', W, [0, 1.62 * s, 0], 0.3 * s, [9, 6])
  // face
  a.cone('bare', '#f08a24', [0, 1.6 * s, 0.38 * s], 0.05 * s, 0.26 * s, 6, [Math.PI / 2, 0, 0])
  for (const x of [-0.1, 0.1]) a.box('bare', coal, [x * s, 1.7 * s, 0.26 * s], [0.07 * s, 0.07 * s, 0.05 * s])
  for (let i = 0; i < 5; i++) {
    const t = -0.6 + i * 0.3
    a.box('bare', coal, [Math.sin(t) * 0.25 * s, (1.5 - Math.abs(t) * 0.05 - 0.02) * s - Math.cos(t) * 0.02 * s, Math.cos(t) * 0.25 * s + 0.02], [0.05 * s, 0.05 * s, 0.04 * s], t)
  }
  for (const y of [0.98, 1.16, 1.34]) a.box('bare', coal, [0, y * s, 0.42 * s], [0.08 * s, 0.08 * s, 0.05 * s])
  // scarf
  const scarf = kind === 1 ? P.green : P.berry
  a.torus('bare', scarf, [0, 1.4 * s, 0], 0.27 * s, 0.07 * s, [Math.PI / 2, 0, 0], [4, 10])
  a.box('bare', scarf, [0.14 * s, 1.2 * s, 0.3 * s], [0.12 * s, 0.4 * s, 0.05 * s], [0.25, 0, 0.15])
  // arms
  a.beam('bare', '#5a3d28', [0.35 * s, 1.18 * s, 0], [0.85 * s, 1.5 * s, 0.05], 0.025 * s, 4)
  a.beam('bare', '#5a3d28', [-0.35 * s, 1.18 * s, 0], [-0.8 * s, 1.35 * s, 0.1], 0.025 * s, 4)
  if (kind === 0) {
    a.cyl('bare', '#1d1c21', [0, 1.92 * s, 0], 0.32 * s, 0.32 * s, 0.03 * s, 10)
    a.cyl('bare', '#1d1c21', [0, 2.08 * s, 0], 0.2 * s, 0.2 * s, 0.32 * s, 10)
    a.cyl('bare', P.berry, [0, 1.98 * s, 0], 0.205 * s, 0.205 * s, 0.06 * s, 10)
    a.blob('bare', P.holly, [0.16 * s, 2.0 * s, 0.1 * s], 0.05 * s)
  } else if (kind === 1) {
    a.cyl('bare', '#7c8794', [0, 1.95 * s, 0], 0.17 * s, 0.22 * s, 0.26 * s, 9, [0.12, 0, -0.15])
    a.beam('bare', '#8a6a44', [-0.9 * s, 0, 0.2], [-0.75 * s, 1.5 * s, 0.15], 0.03, 4)
    a.cone('bare', '#c9a85a', [-0.92 * s, 0.18 * s, 0.2], 0.16 * s, 0.4 * s, 6)
  } else {
    a.cone('bare', P.berry, [0, 1.95 * s, 0], 0.27 * s, 0.4 * s, 8)
    a.sph('bare', P.white, [0, 2.18 * s, 0], 0.07 * s, [5, 4])
  }
  return a.build()
}

/** A wooden sled with red runners. */
export function sled() {
  const a = new Asm()
  for (const s of [-1, 1]) {
    a.box('bare', '#b8282c', [s * 0.3, 0.05, 0], [0.05, 0.05, 1.3])
    a.torus('bare', '#b8282c', [s * 0.3, 0.2, 0.65], 0.15, 0.025, [0, Math.PI / 2, 0], [3, 6], Math.PI)
    for (const z of [-0.45, 0, 0.45]) a.box('bare', '#8e1f22', [s * 0.3, 0.13, z], [0.04, 0.16, 0.04])
  }
  for (let i = 0; i < 5; i++) a.box('snow', P.woodLt, [0, 0.23, -0.5 + i * 0.25], [0.74, 0.04, 0.2])
  a.beam('bare', '#7a5a3a', [-0.3, 0.35, 0.8], [0.3, 0.35, 0.8], 0.012, 3)
  return a.build()
}

/** A pile of wrapped presents. */
export function giftPile(seed = 1) {
  const a = new Asm()
  const r = rand(seed)
  const C = [['#c1272d', P.gold], ['#2f6e46', '#e8e2d0'], ['#2e5d9a', '#f0f0f0'], [P.gold, '#c1272d'], ['#f2efe8', '#c1272d']]
  const boxes: [number, number, number, number][] = [[0, 0, 0, 0.55], [0.5, 0, 0.25, 0.42], [-0.45, 0, 0.3, 0.38], [0.12, 0.55, 0.05, 0.36], [-0.1, 0, -0.5, 0.34]]
  boxes.forEach(([x, y, z, s], i) => {
    const [c, rb] = C[(i + Math.floor(r() * 5)) % 5]
    const yaw = r() * 1.5
    a.at([x, y, z], yaw, () => {
      a.box('bare', c, [0, s / 2, 0], [s, s, s])
      a.box('bare', rb, [0, s / 2, 0], [s + 0.01, s + 0.01, s * 0.16])
      a.box('bare', rb, [0, s / 2, 0], [s * 0.16, s + 0.01, s + 0.01])
      a.blob('bare', rb, [s * 0.08, s + 0.04, 0], [s * 0.16, s * 0.08, s * 0.08])
      a.blob('bare', rb, [-s * 0.08, s + 0.04, 0], [s * 0.16, s * 0.08, s * 0.08])
    })
  })
  return a.build()
}

/** A garden of giant presents (all under 1 m): five big boxes with ribbons and bows. */
export function giantGifts() {
  const a = new Asm()
  const C = [['#c1272d', P.gold], ['#2f6e46', '#e8e2d0'], ['#2e5d9a', P.gold], [P.gold, '#c1272d'], ['#f2efe8', '#2f6e46']]
  const list: [number, number, number, number][] = [[0, 0, 0.92], [1.3, 0.6, 0.7], [-1.2, 0.4, 0.78], [0.3, -1.25, 0.66], [-0.9, -1.0, 0.58]].map(([x, z, s], i) => [x, z, s, i])
  for (const [x, z, s, i] of list) {
    const [c, rb] = C[i]
    a.at([x, 0, z], i * 0.7, () => {
      a.box('bare', c, [0, s / 2, 0], [s, s, s])
      a.box('bare', rb, [0, s / 2, 0], [s + 0.01, s + 0.01, s * 0.14])
      a.box('bare', rb, [0, s / 2, 0], [s * 0.14, s + 0.01, s + 0.01])
      a.torus('bare', rb, [s * 0.1, s + 0.04, 0], s * 0.1, s * 0.03, [0, 0, -0.5], [3, 8])
      a.torus('bare', rb, [-s * 0.1, s + 0.04, 0], s * 0.1, s * 0.03, [0, 0, 0.5], [3, 8])
    })
  }
  return a.build()
}

/** A wreath laid flat on the snow, 3 m across, with bulbs and a big bow (reads from the air). */
export function wreathBed() {
  const a = new Asm()
  a.torus('snow', P.holly, [0, 0.12, 0], 1.5, 0.42, [Math.PI / 2, 0, 0], [5, 20])
  for (let i = 0; i < 14; i++) {
    const t = (i / 14) * Math.PI * 2
    a.blob('snow', i % 2 ? '#2a5f35' : P.holly, [Math.cos(t) * 1.5, 0.3, Math.sin(t) * 1.5], [0.42, 0.22, 0.42], 0, t)
    a.blob('glow', P.bulbs[i % 4], [Math.cos(t + 0.2) * 1.62, 0.5, Math.sin(t + 0.2) * 1.62], 0.07, 0, 0, 2.8)
    a.sph('bare', P.berry, [Math.cos(t + 0.4) * 1.3, 0.45, Math.sin(t + 0.4) * 1.3], 0.07, [4, 3])
  }
  a.blob('bare', P.berry, [0.38, 0.4, 1.55], [0.42, 0.18, 0.3])
  a.blob('bare', P.berry, [-0.38, 0.4, 1.55], [0.42, 0.18, 0.3])
  a.box('bare', P.berry, [0.25, 0.08, 2.05], [0.18, 0.04, 0.8], [0, 0.4, 0])
  a.box('bare', P.berry, [-0.25, 0.08, 2.05], [0.18, 0.04, 0.8], [0, -0.4, 0])
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Trees

/** A big decorated fir (about 9 m at scale 1): drooping snowy tiers, glowing baubles, a spiral of lights, a star. */
export function decoratedFir(seed: number, lit = true) {
  const a = new Asm()
  const r = rand(seed)
  a.cyl('snow', '#5a3d2a', [0, 0.7, 0], 0.22, 0.3, 1.4, 6)
  const tiers = 5
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1)
    const R = 3.0 * (1 - t * 0.78)
    const y = 1.2 + i * 1.45
    a.cone('snow', i % 2 ? '#24533f' : '#2a5c47', [0, y + 1.1, 0], R, 2.4, 9, r() * 2)
    a.cone('snow', '#f2f5fa', [0, y + 1.55, 0], R * 0.82, 1.3, 9, r() * 2)
  }
  a.cone('snow', '#2a5c47', [0, 8.9, 0], 0.5, 1.3, 7)
  if (lit) {
    // baubles hung on the tier rims
    for (let i = 0; i < 18; i++) {
      const tier = i % tiers, t = tier / (tiers - 1)
      const R = 3.0 * (1 - t * 0.78) * 0.92
      const ang = r() * Math.PI * 2
      a.sph('glow', ['#ff4a3a', '#ffcf5a', '#5aa8ff', '#ff6ad0', '#ffffff'][i % 5], [Math.cos(ang) * R, 1.25 + tier * 1.45, Math.sin(ang) * R], 0.16, [6, 4], 0, 1.7)
    }
    // a spiral of tiny lights
    for (let i = 0; i < 28; i++) {
      const t = i / 28
      const ang = t * Math.PI * 7
      const y = 1.4 + t * 6.6
      const R = (3.1 - (y - 1.4) * 0.39) * 0.97
      a.blob('glow', '#ffe6a8', [Math.cos(ang) * R, y, Math.sin(ang) * R], 0.07, 0, 0, 3)
    }
    // star
    for (let k = 0; k < 5; k++) a.cone('glow', '#ffd860', [Math.cos((k / 5) * Math.PI * 2 + Math.PI / 2) * 0.22, 9.75 + Math.sin((k / 5) * Math.PI * 2 + Math.PI / 2) * 0.22, 0], 0.12, 0.42, 4, [0, 0, (k / 5) * Math.PI * 2], 2.6)
    a.sph('glow', '#ffe28a', [0, 9.75, 0], 0.17, [6, 4], 0, 2.8)
  }
  return a.build()
}

/** A small decorated tree for gardens and porches (2.3 m) with glowing baubles and a star. */
export function smallTree(seed = 2) {
  const a = new Asm()
  const r = rand(seed)
  a.cyl('snow', '#5a3d2a', [0, 0.2, 0], 0.08, 0.1, 0.4, 5)
  for (let i = 0; i < 3; i++) {
    const R = 0.85 - i * 0.24
    a.cone('snow', '#2a5c47', [0, 0.75 + i * 0.5, 0], R, 1.0, 8, r())
  }
  for (let i = 0; i < 9; i++) {
    const tier = i % 3, ang = r() * Math.PI * 2
    const R = (0.85 - tier * 0.24) * 0.85
    a.sph('glow', ['#ff4a3a', '#ffcf5a', '#5aa8ff'][i % 3], [Math.cos(ang) * R, 0.32 + tier * 0.5, Math.sin(ang) * R], 0.07, [5, 4], 0, 2.0)
  }
  a.sph('glow', '#ffe28a', [0, 2.12, 0], 0.11, [5, 4], 0, 3)
  return a.build()
}

/** An unlit snowy fir (the decorated fir's shape without baubles) for groves and garden backs. */
export function snowFir(seed: number) {
  return decoratedFir(seed, false)
}

/** A cheap fir for the tree-farm rows on the backdrop hills: three snowy tiers and a few glowing baubles. */
export function farmFir(seed = 1) {
  const a = new Asm()
  const r = rand(seed)
  a.cyl('snow', '#5a3d2a', [0, 0.4, 0], 0.12, 0.16, 0.8, 5)
  for (let i = 0; i < 3; i++) {
    const R = 1.5 - i * 0.42
    a.cone('snow', i % 2 ? '#24533f' : '#2a5c47', [0, 1.4 + i * 1.0, 0], R, 1.9, 7, r() * 2)
  }
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * Math.PI * 2 + r()
    a.blob('glow', ['#ff4a3a', '#ffcf5a', '#5aa8ff', '#ffffff'][i], [Math.cos(t) * (1.1 - (i % 2) * 0.35), 0.75 + (i % 2) * 1.0, Math.sin(t) * (1.1 - (i % 2) * 0.35)], 0.13, 0, 0, 2.4)
  }
  a.blob('glow', '#ffe28a', [0, 4.4, 0], 0.18, 0, 0, 2.8)
  return a.build()
}

/**
 * A silver birch in winter: white trunk with dark marks, bare branches reaching up into a sparse crown of
 * grey-violet twig clusters with snow lying on top of them (7 m).
 */
export function birch(seed = 4) {
  const a = new Asm()
  const r = rand(seed)
  a.cyl('snow', '#ece8e2', [0, 3.0, 0], 0.1, 0.19, 6.0, 6)
  for (let i = 0; i < 5; i++) a.box('bare', '#2f2b2a', [0, 0.7 + i * 1.0, 0.15 - i * 0.015], [0.15, 0.06, 0.05], [0, r() * 6, 0])
  const tones = ['#7b6f78', '#8d8089', '#6c626b']
  for (let i = 0; i < 6; i++) {
    const y = 2.6 + i * 0.55, ang = i * 2.4 + r() * 0.7, len = 1.25 - i * 0.12
    const ex = Math.cos(ang) * len, ez = Math.sin(ang) * len, ey = y + 1.0
    a.beam('bare', '#4a4044', [0, y, 0], [ex, ey, ez], 0.035, 3)
    // a twiggy cluster at the branch tip, snow on top
    a.blob('bare', tones[i % 3], [ex * 1.1, ey + 0.1, ez * 1.1], [0.62 - i * 0.04, 0.5 - i * 0.03, 0.58 - i * 0.04], 0, ang)
    if (i % 2 === 0) a.lump('snow', '#f3f5fa', [ex * 1.1, ey + 0.42 - i * 0.02, ez * 1.1], [0.42 - i * 0.03, 0.12, 0.38 - i * 0.03], ang)
  }
  a.blob('bare', tones[1], [0.05, 6.3, 0], [0.42, 0.55, 0.42], 0, 1)
  a.lump('snow', '#f3f5fa', [0.05, 6.72, 0], [0.3, 0.1, 0.3])
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Garden and street furniture

export function mailbox() {
  const a = new Asm()
  a.post('snow', P.timber, [0, 0, 0], [0.1, 1.05, 0.1])
  a.box('snow', '#b7282c', [0, 1.18, 0.05], [0.3, 0.28, 0.5])
  a.cyl('snow', '#b7282c', [0, 1.32, 0.05], 0.15, 0.15, 0.5, 8, [Math.PI / 2, 0, 0])
  a.box('bare', P.gold, [0.17, 1.3, 0.1], [0.02, 0.25, 0.05])
  a.box('bare', P.gold, [0.17, 1.42, 0.17], [0.02, 0.08, 0.14])
  return a.build()
}

/** A park bench, 0.9 m tall, 1.8 m long. */
export function bench() {
  const a = new Asm()
  for (const s of [-1, 1]) {
    a.box('snow', P.iron, [s * 0.75, 0.22, 0.05], [0.06, 0.44, 0.5])
    a.box('snow', P.iron, [s * 0.75, 0.62, -0.22], [0.06, 0.5, 0.06], [-0.2, 0, 0])
  }
  for (let i = 0; i < 3; i++) a.box('snow', '#8a5a36', [0, 0.46, -0.12 + i * 0.15], [1.8, 0.05, 0.12])
  for (let i = 0; i < 2; i++) a.box('snow', '#8a5a36', [0, 0.65 + i * 0.17, -0.26 - i * 0.03], [1.8, 0.12, 0.04], [-0.2, 0, 0])
  return a.build()
}

/** A stack of split logs between two stakes, end grain showing on the front (2.4 m long, 1.4 m tall). */
export function woodpile() {
  const a = new Asm()
  a.box('snow', '#77553b', [0, 0.58, -0.02], [2.3, 1.16, 0.9])
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 5 - (row === 2 ? 1 : 0); i++) a.disc('bare', (i + row) % 2 ? '#d8b98a' : '#c4a072', [-0.9 + i * 0.45 + (row % 2) * 0.22, 0.2 + row * 0.38, 0.435], 0.19, 6, [Math.PI / 2, 0, i])
  for (const x of [-0.5, 0.5]) a.cyl('snow', '#8a6446', [x, 1.26, 0.02], 0.17, 0.17, 0.95, 6, [Math.PI / 2, 0, 0])
  a.post('snow', P.timberDk, [-1.22, 0, 0.45], [0.1, 1.45, 0.1])
  a.post('snow', P.timberDk, [1.22, 0, 0.45], [0.1, 1.45, 0.1])
  return a.build()
}

/** A holly-covered garden arch over a little picket gate, 2.7 m. */
export function gardenArch() {
  const a = new Asm()
  for (const s of [-1, 1]) a.post('snow', P.white, [s * 0.9, 0, 0], [0.14, 2.0, 0.14])
  a.torus('snow', P.white, [0, 2.0, 0], 0.9, 0.06, 0, [4, 12], Math.PI)
  for (let i = 0; i <= 12; i++) {
    const t = (i / 12) * Math.PI
    a.blob('snow', i % 2 ? P.holly : '#2a5f35', [Math.cos(t) * 0.9, 2.0 + Math.sin(t) * 0.9, 0], 0.2, 0, t)
    if (i % 2 === 0) a.blob('glow', P.bulbs[(i / 2) % 4], [Math.cos(t) * 0.95, 2.0 + Math.sin(t) * 0.95, 0.15], 0.05, 0, 0, 2.6)
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) a.blob('snow', P.holly, [s * 0.92, 0.4 + i * 0.45, 0.04], 0.16, 0, i)
  // gate leaves
  for (const s of [-1, 1]) {
    a.box('snow', P.white, [s * 0.42, 0.35, 0], [0.76, 0.07, 0.04])
    a.box('snow', P.white, [s * 0.42, 0.75, 0], [0.76, 0.07, 0.04])
    for (let i = 0; i < 4; i++) a.box('snow', P.white, [s * (0.12 + i * 0.2), 0.5, 0.02], [0.07, 0.9, 0.03])
  }
  a.at([0, 2.95, 0.1], 0, () => wreath(a, [0, 0, 0], 0.22))
  return a.build()
}

/** A finger-post sign with painted arrow boards (no lettering), 2.6 m. */
export function signpost() {
  const a = new Asm()
  a.post('snow', P.timber, [0, 0, 0], [0.12, 2.6, 0.12])
  const boards: [number, number, string][] = [[2.25, 0.4, '#2f5e46'], [1.9, -0.9, '#9e3030'], [1.55, 2.1, '#2e4a7a']]
  for (const [y, yaw, c] of boards) {
    a.at([0, y, 0], yaw, () => {
      a.box('snow', P.white, [0.55, 0, 0], [1.0, 0.24, 0.05])
      a.gable('snow', P.white, [1.05, 0, 0], 0.24, 0.18, 0.05, [0, 0, -Math.PI / 2])
      a.box('bare', c, [0.55, 0, 0.03], [0.85, 0.12, 0.02])
    })
  }
  a.cone('snow', P.snow, [0, 2.7, 0], 0.12, 0.2, 5)
  return a.build()
}

export function barrel() {
  const a = new Asm()
  a.cyl('snow', '#8a5e3a', [0, 0.45, 0], 0.32, 0.32, 0.9, 10)
  a.cyl('snow', '#9a6c45', [0, 0.45, 0], 0.36, 0.36, 0.5, 10)
  for (const y of [0.12, 0.45, 0.78]) a.cyl('snow', '#3a3a3e', [0, y, 0], 0.355, 0.355, 0.05, 10)
  return a.build()
}

/** A wooden hand cart loaded with presents. */
export function handCart() {
  const a = new Asm()
  a.box('snow', '#9a6c45', [0, 0.65, 0], [1.1, 0.12, 1.6])
  for (const s of [-1, 1]) a.box('snow', '#8a5e3a', [s * 0.55, 0.85, 0], [0.06, 0.4, 1.6])
  a.box('snow', '#8a5e3a', [0, 0.85, -0.8], [1.1, 0.4, 0.06])
  for (const s of [-1, 1]) {
    a.torus('snow', '#5a3d2a', [s * 0.64, 0.42, 0.1], 0.38, 0.05, [0, Math.PI / 2, 0], [4, 12])
    a.beam('snow', '#5a3d2a', [s * 0.64, 0.42, -0.28], [s * 0.64, 0.42, 0.48], 0.03, 4)
    a.beam('snow', '#8a5e3a', [s * 0.45, 0.7, 0.8], [s * 0.45, 0.85, 1.7], 0.035, 5)
  }
  const C = ['#c1272d', '#2f6e46', P.gold, '#2e5d9a']
  for (let i = 0; i < 4; i++) a.at([-0.25 + (i % 2) * 0.5, 0.71, -0.4 + Math.floor(i / 2) * 0.6], i * 0.4, () => {
    a.box('bare', C[i], [0, 0.22, 0], [0.42, 0.44, 0.42])
    a.box('bare', P.white, [0, 0.22, 0], [0.43, 0.45, 0.07])
  })
  return a.build()
}

/** A bird feeder: a post with a little roofed tray. */
export function birdFeeder() {
  const a = new Asm()
  a.post('snow', P.timber, [0, 0, 0], [0.09, 1.5, 0.09])
  a.box('snow', P.woodLt, [0, 1.52, 0], [0.55, 0.05, 0.45])
  for (const s of [-1, 1]) a.box('snow', P.woodLt, [s * 0.22, 1.62, 0], [0.04, 0.2, 0.04])
  for (const s of [-1, 1]) a.box('snow', P.red, [0, 1.82, s * 0.14], [0.65, 0.04, 0.34], [s * 0.6, 0, 0])
  a.blob('bare', '#c8a46a', [0, 1.57, 0], [0.18, 0.04, 0.14])
  return a.build()
}

/** The village well: a round stone well with a little shingled roof, a winch and a bucket. */
export function well() {
  const a = new Asm()
  a.cyl('snow', '#9a948a', [0, 0.45, 0], 1.0, 1.05, 0.9, 12)
  a.cyl('bare', '#26303a', [0, 0.91, 0], 0.82, 0.82, 0.02, 12)
  a.torus('snow', '#b0aa9e', [0, 0.92, 0], 0.92, 0.12, [Math.PI / 2, 0, 0], [4, 14])
  for (const s of [-1, 1]) a.post('snow', P.timber, [s * 0.95, 0.85, 0], [0.14, 1.6, 0.14])
  a.beam('snow', P.timberDk, [-1.0, 2.0, 0], [1.0, 2.0, 0], 0.07, 6)
  a.roof({ w: 2.2, d: 1.6, y: 2.4, pitch: 0.7, over: 0.25, color: P.roofRed, wall: P.timber, thick: 0.12, snowK: 0.7 })
  a.beam('bare', '#a89070', [0.2, 2.0, 0], [0.2, 1.3, 0], 0.012, 3)
  a.cyl('snow', '#7a5a3a', [0.2, 1.2, 0], 0.16, 0.13, 0.25, 8)
  a.box('snow', P.timberDk, [1.12, 2.0, 0.15], [0.05, 0.05, 0.35])
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Farm and sledding bits

export function hayBale() {
  const a = new Asm()
  a.cyl('snow', '#d6b25e', [0, 0.6, 0], 0.6, 0.6, 1.2, 10, [0, 0, Math.PI / 2])
  a.cyl('bare', '#c49d4c', [0.61, 0.6, 0], 0.5, 0.5, 0.02, 10, [0, 0, Math.PI / 2])
  a.cyl('bare', '#c49d4c', [-0.61, 0.6, 0], 0.5, 0.5, 0.02, 10, [0, 0, Math.PI / 2])
  return a.build()
}

/** A hay rack: a wooden V-crib full of hay on legs, 1.6 m. */
export function hayRack() {
  const a = new Asm()
  for (const s of [-1, 1]) {
    a.post('snow', P.timber, [s * 1.2, 0, 0], [0.12, 1.3, 0.12])
    for (let i = 0; i < 6; i++) a.bar('snow', P.woodLt, [-1.1 + i * 0.44, 0.7, s * 0.05], [-1.1 + i * 0.44, 1.5, s * 0.5], 0.06, 0.06)
    a.box('snow', P.timber, [0, 1.5, s * 0.5], [2.5, 0.08, 0.08])
  }
  a.box('snow', P.timber, [0, 0.7, 0], [2.5, 0.1, 0.2])
  a.blob('snow', '#d2b064', [0, 1.3, 0], [1.2, 0.35, 0.45], 1)
  return a.build()
}

/** A pyramid of snowballs (ammunition for the fort battle). */
export function snowballs() {
  const a = new Asm()
  let n = 0
  for (let layer = 0; layer < 3; layer++) {
    const k = 3 - layer
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k - i; j++) {
        a.blob('snow', '#f3f6fb', [(i - (k - 1) / 2) * 0.24 + j * 0.12 - ((k - i - 1) * 0.12) / 2, 0.11 + layer * 0.19, (j - (k - 1) / 3) * 0.21], 0.12, 0, n++)
      }
  }
  return a.build()
}

/** A snow-fort wall: an arc of packed snow blocks with crenellations (0.95 m) and its team's flag on a stick. */
export function fortWall(team: string = P.berry) {
  const a = new Asm()
  const r = rand(31)
  const n = 9
  for (let i = 0; i < n; i++) {
    const t = -0.7 + (i / (n - 1)) * 1.4
    const x = Math.sin(t) * 3.2, z = Math.cos(t) * 3.2 - 3.2
    a.at([x, 0, z], t, () => {
      a.box('bare', '#b9c7d9', [0, 0.04, 0.02], [0.84, 0.08, 0.66])
      a.box('snow', '#eef2f8', [0, 0.32, 0], [0.78, 0.56, 0.6], [0, 0, (r() - 0.5) * 0.06])
      if (i % 2 === 0) a.box('snow', '#e8edf5', [0, 0.78, 0], [0.62, 0.34, 0.55], [0, (r() - 0.5) * 0.2, 0])
    })
  }
  // the team flag (red or green) and a bunting of the team colour along the wall top
  a.beam('bare', '#6b4a33', [0, 0, -0.1], [0, 2.0, -0.1], 0.03, 4)
  a.add('bare', G.prism(), team, [0.04, 1.72, -0.1], [0, 0, -Math.PI / 2], [0.42, 0.62, 0.025])
  for (const t of [-0.55, 0.55]) a.box('bare', team, [Math.sin(t) * 3.2, 0.62, Math.cos(t) * 3.2 - 3.2 + 0.31], [0.5, 0.14, 0.02], t)
  return a.build()
}

export function crate() {
  const a = new Asm()
  a.box('snow', '#b48a5c', [0, 0.4, 0], [0.8, 0.8, 0.8])
  for (const s of [-1, 1]) {
    a.box('snow', '#8a6440', [0, 0.4, s * 0.41], [0.82, 0.12, 0.03])
    a.box('snow', '#8a6440', [0, 0.4, s * 0.41], [0.12, 0.82, 0.03])
    a.box('snow', '#8a6440', [s * 0.41, 0.4, 0], [0.03, 0.82, 0.12])
  }
  return a.build()
}

/** One snowball (thrown, in mid-air: for the frozen snowball fight). */
export function snowball() {
  const a = new Asm()
  a.blob('snow', '#f3f6fb', [0, 0, 0], 0.12, 1)
  return a.build()
}

/** An inner tube for the sledding hill: 0 red, 1 blue, 2 white (tint it per instance). */
export function tube(v: 0 | 1 | 2) {
  const a = new Asm()
  a.torus('bare', v === 2 ? '#ffffff' : v ? '#2f6fd0' : '#d0343a', [0, 0.2, 0], 0.5, 0.2, [Math.PI / 2, 0, 0], [6, 14])
  return a.build()
}

/** Warm steam vents by the Hot Springs border: a ring of dark, crusted stones round a damp patch. */
export function steamVent() {
  const a = new Asm()
  a.disc('bare', '#7f7a62', [0, 0.04, 0], 1.1, 10)
  a.disc('bare', '#c9b77a', [0, 0.05, 0], 0.5, 8)
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * Math.PI * 2
    a.blob('bare', i % 2 ? '#4a4646' : '#5c5450', [Math.cos(t) * 0.95, 0.12, Math.sin(t) * 0.95], [0.3, 0.2, 0.26], 0, t)
  }
  return a.build()
}

/** A nutcracker soldier statue (2.1 m) to guard doors and the entrance. */
export function nutcracker() {
  const a = new Asm()
  a.box('snow', '#2b2a30', [0, 0.1, 0], [0.7, 0.2, 0.5])
  for (const s of [-1, 1]) {
    a.cyl('bare', '#f2efe8', [s * 0.13, 0.55, 0], 0.11, 0.12, 0.7, 7)
    a.cyl('bare', '#1d1c21', [s * 0.13, 0.28, 0.03], 0.13, 0.13, 0.3, 7)
  }
  a.cyl('bare', '#c1272d', [0, 1.2, 0], 0.27, 0.25, 0.75, 10)
  a.cyl('bare', '#1d1c21', [0, 0.92, 0], 0.27, 0.27, 0.08, 10)
  for (let i = 0; i < 3; i++) a.box('bare', P.gold, [0, 1.0 + i * 0.2, 0.26], [0.32, 0.04, 0.02])
  for (const s of [-1, 1]) a.cyl('bare', '#c1272d', [s * 0.35, 1.25, 0], 0.08, 0.09, 0.6, 6)
  a.sph('bare', '#f1c9a5', [0, 1.75, 0], 0.22, [8, 6])
  a.box('bare', '#f2efe8', [0, 1.62, 0.18], [0.24, 0.12, 0.08])
  for (const s of [-1, 1]) a.sph('bare', '#1d1c21', [s * 0.08, 1.8, 0.2], 0.025, [4, 3])
  a.cyl('bare', '#1d1c21', [0, 2.12, 0], 0.22, 0.2, 0.5, 10)
  a.box('bare', P.gold, [0, 2.0, 0.21], [0.16, 0.16, 0.02])
  a.cone('bare', P.white, [0, 2.45, 0], 0.07, 0.2, 5)
  return a.build()
}

/** A lantern string: 10 m of wire along x sagging between its ends, with warm bulbs (stretch with sx). */
export function festoon() {
  const a = new Asm()
  const n = 14
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n
    a.beam('bare', '#2a2a2e', [-5 + t0 * 10, -Math.sin(t0 * Math.PI) * 0.7, 0], [-5 + t1 * 10, -Math.sin(t1 * Math.PI) * 0.7, 0], 0.012, 3)
  }
  for (let i = 1; i < n; i++) {
    const t = i / n
    a.sph('glow', ['#ffcf6a', '#ff6a5a', '#7cc8ff', '#8dff9a'][i % 4], [-5 + t * 10, -Math.sin(t * Math.PI) * 0.7 - 0.12, 0], 0.08, [5, 4], 0, 2.8)
  }
  return a.build()
}

/** A carol singers' stand: a lantern on a pole and a songbook lectern. */
export function carolStand() {
  const a = new Asm()
  a.post('snow', P.iron, [0, 0, 0], [0.06, 1.15, 0.06])
  a.box('snow', P.timber, [0, 1.2, 0.05], [0.5, 0.04, 0.38], [-0.45, 0, 0])
  a.box('bare', '#f4ecd8', [0, 1.24, 0.06], [0.42, 0.02, 0.3], [-0.45, 0, 0])
  a.post('snow', P.iron, [0.6, 0, 0], [0.05, 1.8, 0.05])
  a.box('snow', P.iron, [0.6, 1.82, 0], [0.24, 0.05, 0.24])
  a.box('glow', '#ffc370', [0.6, 1.99, 0], [0.16, 0.26, 0.16], 0, 3)
  a.cone('snow', P.iron, [0.6, 2.2, 0], 0.18, 0.16, 4, Math.PI / 4)
  return a.build()
}

/** A horse in a red harness with gold bells and a green blanket, standing (for the sleigh carriage). */
export function horse() {
  const a = new Asm()
  const coat = '#f1ece2', dark = '#a59b8c'
  a.sph('bare', coat, [0, 1.3, 0], [0.42, 0.46, 0.95], [10, 7])
  for (const [x, z] of [[-0.22, 0.6], [0.22, 0.6], [-0.22, -0.6], [0.22, -0.6]] as const) {
    a.cyl('bare', coat, [x, 0.62, z], 0.07, 0.1, 1.05, 6)
    a.cyl('bare', '#3a2a20', [x, 0.07, z], 0.09, 0.09, 0.14, 6)
  }
  a.beam('bare', coat, [0, 1.5, 0.66], [0, 2.1, 1.0], 0.2, 7)
  a.sph('bare', coat, [0, 2.12, 1.22], [0.17, 0.2, 0.38], [8, 6], [0.5, 0, 0])
  a.box('bare', dark, [0, 1.95, 0.8], [0.07, 0.5, 0.42], [0.65, 0, 0])
  for (const s of [-1, 1]) a.cone('bare', coat, [s * 0.08, 2.4, 1.1], 0.04, 0.14, 4)
  a.beam('bare', dark, [0, 1.42, -0.9], [0, 0.72, -1.12], 0.08, 5)
  a.box('bare', '#2f5e46', [0, 1.7, -0.1], [0.9, 0.06, 0.95])
  a.box('bare', '#b3202a', [0, 1.45, 0.62], [0.88, 0.16, 0.16])
  a.torus('bare', '#b3202a', [0, 1.62, 0.72], 0.34, 0.06, [Math.PI / 2 - 0.5, 0, 0], [4, 12])
  for (let i = 0; i < 5; i++) a.sph('bare', P.gold, [Math.cos(0.4 + i * 0.58) * 0.36, 1.6 - Math.sin(0.4 + i * 0.58) * 0.2, 0.82], 0.05, [5, 4])
  return a.build()
}

/** one villager in a winter coat (in the current frame), h = height to the top of the hat */
function person(a: Asm, coat: string, hat: string, h: number, pose: 'book' | 'throw' | 'wave' | 'skate' | 'carry' | 'sack', scarf?: string) {
  const k = h / 1.65
  const skin = '#f1c9a5'
  a.push([0, 0, 0], 0, k)
  if (scarf) {
    a.torus('bare', scarf, [0, 1.16, 0], 0.15, 0.05, [Math.PI / 2, 0, 0], [3, 8])
    a.box('bare', scarf, [0.08, 0.98, 0.15], [0.09, 0.3, 0.04], [0.2, 0, 0.1])
  }
  for (const s of [-1, 1]) a.cyl('bare', '#2a2a30', [s * 0.09, 0.11, 0.02], 0.07, 0.08, 0.22, 6)
  a.cyl('bare', coat, [0, 0.64, 0], 0.17, 0.29, 0.86, 9)
  a.sph('bare', coat, [0, 1.06, 0], [0.2, 0.12, 0.17], [8, 5])
  a.cyl('bare', hat, [0, 1.13, 0], 0.12, 0.13, 0.08, 8)
  a.sph('bare', skin, [0, 1.3, 0], 0.14, [8, 6])
  a.sph('bare', '#e98a7a', [0, 1.27, 0.12], [0.07, 0.03, 0.03], [5, 3])
  a.cone('bare', hat, [0, 1.5, -0.01], 0.15, 0.3, 8)
  a.sph('bare', P.white, [0, 1.66, -0.01], 0.05, [5, 4])
  if (pose === 'book') {
    for (const s of [-1, 1]) a.beam('bare', coat, [s * 0.2, 1.02, 0], [s * 0.1, 0.92, 0.24], 0.05, 5)
    a.box('bare', '#7a2a22', [0, 0.97, 0.27], [0.28, 0.2, 0.03], [-0.7, 0, 0])
    a.box('bare', '#f4ecd8', [0, 0.98, 0.285], [0.25, 0.17, 0.02], [-0.7, 0, 0])
  } else if (pose === 'throw') {
    a.beam('bare', coat, [0.2, 1.04, 0], [0.32, 1.42, -0.12], 0.05, 5)
    a.blob('snow', '#f3f6fb', [0.33, 1.5, -0.14], 0.07)
    a.beam('bare', coat, [-0.2, 1.02, 0], [-0.26, 0.85, 0.2], 0.05, 5)
  } else if (pose === 'carry') {
    // carrying a parcel in both arms
    for (const s of [-1, 1]) a.beam('bare', coat, [s * 0.2, 1.02, 0], [s * 0.14, 0.86, 0.26], 0.05, 5)
    a.box('bare', '#c1272d', [0, 0.9, 0.3], [0.34, 0.26, 0.26])
    a.box('bare', P.gold, [0, 0.9, 0.3], [0.35, 0.27, 0.05])
  } else if (pose === 'sack') {
    // a sack of letters over the shoulder
    a.beam('bare', coat, [0.2, 1.04, 0], [0.24, 1.3, -0.12], 0.05, 5)
    a.sph('bare', '#9a7a52', [0.22, 1.12, -0.3], [0.24, 0.3, 0.2], [6, 5], [0.3, 0, 0.2])
    a.beam('bare', coat, [-0.2, 1.02, 0], [-0.24, 0.72, 0.08], 0.05, 5)
  } else if (pose === 'skate') {
    for (const s of [-1, 1]) a.beam('bare', coat, [s * 0.2, 1.04, 0], [s * 0.55, 0.92, -0.05], 0.05, 5)
    for (const s of [-1, 1]) a.box('bare', '#c9ced6', [s * 0.09, 0.005, 0.04], [0.025, 0.03, 0.34])
  } else {
    a.beam('bare', coat, [0.2, 1.04, 0], [0.38, 1.4, 0.05], 0.05, 5)
    a.beam('bare', coat, [-0.2, 1.02, 0], [-0.24, 0.7, 0.06], 0.05, 5)
  }
  a.pop()
}

/** A child skating, arms out for balance (0.95 m: fine in the spawn sightline). */
export function skater(coat = '#c1272d', hat = '#f4f1ea') {
  const a = new Asm()
  a.at([0, 0.03, 0], 0, () => person(a, coat, hat, 0.92, 'skate'))
  return a.build()
}

/** Three carol singers with songbooks, standing in a little arc (1.5–1.65 m). */
export function carollers() {
  const a = new Asm()
  const list: [number, number, number, string, string, number][] = [
    [-0.75, 0.1, 0.3, '#b3202a', '#2f5e46', 1.52],
    [0, -0.18, 0, '#2e4a7a', '#c41e3a', 1.66],
    [0.75, 0.1, -0.3, '#2f5e46', '#e8b04a', 1.46],
  ]
  for (const [x, z, yaw, coat, hat, h] of list) a.at([x, 0, z], yaw, () => person(a, coat, hat, h, 'book'))
  return a.build()
}

/** Two children in the middle of a snowball fight (0.98 m tall: fine in the spawn sightline); `team` gives them matching scarves and hats. */
export function kids(team?: string) {
  const a = new Asm()
  a.at([-0.45, 0, 0], 0.2, () => person(a, '#c1272d', team ?? '#2f6e46', 0.97, 'throw', team))
  a.at([0.5, 0, 0.3], -0.3, () => person(a, '#2e5d9a', team ?? '#e8b04a', 0.9, team ? 'throw' : 'wave', team))
  return a.build()
}

/**
 * A villager (1.6–1.75 m) for the little scenes along the lanes: 0 the postman with his sack, 1 a mother
 * carrying a present, 2 a father with a wave, 3 a woodcutter (green coat), 4 a child (1 m) waving.
 */
export function villager(kind: 0 | 1 | 2 | 3 | 4) {
  const a = new Asm()
  if (kind === 0) {
    person(a, '#2e4a7a', '#2e4a7a', 1.72, 'sack', '#c1272d')
    a.cyl('bare', '#1f2f50', [0, 1.6, 0], 0.16, 0.16, 0.05, 8)
  } else if (kind === 1) person(a, '#8e2a3a', '#f4f1ea', 1.62, 'carry', '#e8b04a')
  else if (kind === 2) person(a, '#3b5a40', '#c1272d', 1.76, 'wave', '#f4f1ea')
  else if (kind === 3) {
    person(a, '#5a6e3a', '#7a2a22', 1.74, 'wave', '#c9a85a')
    a.beam('bare', '#6b4a33', [0.4, 1.4, 0.05], [0.55, 0.6, 0.1], 0.03, 4)
    a.box('bare', '#9aa3ad', [0.42, 1.42, 0.05], [0.04, 0.16, 0.2])
  } else person(a, '#e8b04a', '#2e5d9a', 1.0, 'wave', '#c1272d')
  return a.build()
}

/** A doghouse with a little wreath. */
export function doghouse() {
  const a = new Asm()
  a.box('snow', '#b8562f', [0, 0.5, 0], [1.1, 1.0, 1.3])
  a.roof({ w: 1.3, d: 1.1, y: 1.0, pitch: 0.75, over: 0.18, color: P.roofRed, wall: '#b8562f', thick: 0.1, snowK: 0.6 })
  a.box('bare', '#2a2420', [0, 0.38, 0.651], [0.5, 0.62, 0.02])
  a.at([0, 1.25, 0.6], 0, () => wreath(a, [0, 0, 0], 0.13))
  a.cyl('bare', '#8a9098', [0.7, 0.06, 0.6], 0.16, 0.13, 0.12, 8)
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Critters (bare: no snow on fur and feathers)

/** Reindeer body without the head (the head is animated separately); `pose` 1 = grazing stance. */
export function reindeerBody() {
  const a = new Asm()
  const fur = '#8a6446', dark = '#5a3f2c', belly = '#d9c7aa'
  a.sph('bare', fur, [0, 1.05, 0], [0.36, 0.4, 0.8], [10, 7])
  a.sph('bare', belly, [0, 0.9, 0.05], [0.3, 0.26, 0.6], [8, 5])
  a.sph('bare', '#e9e2d4', [0, 1.15, 0.62], [0.3, 0.34, 0.26], [8, 5])
  a.sph('bare', '#f2ede4', [0, 1.2, -0.78], [0.1, 0.12, 0.08], [5, 4])
  for (const [x, z] of [[-0.18, 0.5], [0.18, 0.5], [-0.18, -0.5], [0.18, -0.5]] as const) {
    a.cyl('bare', fur, [x, 0.55, z], 0.06, 0.08, 0.9, 6)
    a.cyl('bare', dark, [x, 0.06, z], 0.07, 0.07, 0.12, 6)
  }
  // neck up to where the head attaches
  a.beam('bare', fur, [0, 1.2, 0.55], [0, 1.6, 0.8], 0.15, 7)
  return a.build()
}
/** Reindeer head with antlers; the origin is the top of the neck, the muzzle points +Z. */
export function reindeerHead(red = false) {
  const a = new Asm()
  const fur = '#7c5a3e'
  a.sph('bare', fur, [0, 0.05, 0.12], [0.16, 0.17, 0.26], [8, 6])
  a.sph('bare', '#5a3f2c', [0, -0.02, 0.36], [0.11, 0.11, 0.13], [6, 5])
  a.sph('bare', red ? '#ff3030' : '#1d1a1a', [0, 0.0, 0.48], 0.05, [5, 4])
  for (const s of [-1, 1]) {
    a.sph('bare', '#141212', [s * 0.12, 0.1, 0.24], 0.025, [4, 3])
    a.cone('bare', fur, [s * 0.15, 0.2, 0.0], 0.05, 0.16, 4, [0, 0, s * -1.2])
    const b: [number, number, number] = [s * 0.08, 0.2, 0.02]
    const m: [number, number, number] = [s * 0.3, 0.55, -0.12]
    const t: [number, number, number] = [s * 0.42, 0.85, 0.02]
    a.beam('bare', '#d8c7a6', b, m, 0.025, 4)
    a.beam('bare', '#d8c7a6', m, t, 0.02, 4)
    a.beam('bare', '#d8c7a6', m, [s * 0.18, 0.75, 0.1], 0.018, 3)
    a.beam('bare', '#d8c7a6', [s * 0.36, 0.7, -0.05], [s * 0.55, 0.82, -0.18], 0.016, 3)
  }
  return a.build()
}

/** A robin: brown back, red breast, ~0.16 m. */
export function robin() {
  const a = new Asm()
  a.sph('bare', '#7a5a42', [0, 0.08, 0], [0.06, 0.06, 0.08], [6, 5])
  a.sph('bare', '#e0592a', [0, 0.07, 0.045], [0.05, 0.05, 0.04], [6, 4])
  a.sph('bare', '#7a5a42', [0, 0.14, 0.05], 0.04, [6, 4])
  a.cone('bare', '#3a2a20', [0, 0.14, 0.1], 0.012, 0.03, 4, [Math.PI / 2, 0, 0])
  a.box('bare', '#5a4232', [0, 0.09, -0.1], [0.05, 0.015, 0.08], [-0.3, 0, 0])
  return a.build()
}

/** A duck: white with an orange bill. */
export function duck(brown = false) {
  const a = new Asm()
  const body = brown ? '#8a6a4a' : '#f3f1ec'
  a.sph('bare', body, [0, 0.16, 0], [0.16, 0.13, 0.26], [8, 6])
  a.sph('bare', brown ? '#2f5a3a' : body, [0, 0.33, 0.17], 0.09, [6, 5])
  a.cone('bare', '#f09a2a', [0, 0.32, 0.29], 0.035, 0.1, 5, [Math.PI / 2, 0, 0])
  a.cone('bare', body, [0, 0.22, -0.26], 0.06, 0.14, 5, [-Math.PI / 2 - 0.5, 0, 0])
  return a.build()
}

/** A tabby cat sitting, tail curled. */
export function cat() {
  const a = new Asm()
  const fur = '#d2873a'
  a.sph('bare', fur, [0, 0.13, 0], [0.11, 0.14, 0.13], [7, 5])
  a.sph('bare', fur, [0, 0.3, 0.04], 0.085, [7, 5])
  for (const s of [-1, 1]) a.cone('bare', fur, [s * 0.05, 0.39, 0.03], 0.03, 0.07, 4)
  a.sph('bare', '#f4ead8', [0, 0.27, 0.11], [0.04, 0.03, 0.02], [5, 4])
  a.torus('bare', fur, [0.06, 0.04, -0.06], 0.12, 0.025, [Math.PI / 2, 0, 0], [3, 8], Math.PI)
  return a.build()
}

/** A dog sitting (the tail wags separately). */
export function dog() {
  const a = new Asm()
  const fur = '#c8a070', dark = '#6a4a30'
  a.sph('bare', fur, [0, 0.32, 0], [0.18, 0.24, 0.26], [8, 6])
  a.sph('bare', fur, [0, 0.62, 0.12], 0.15, [8, 6])
  a.sph('bare', fur, [0, 0.58, 0.26], [0.08, 0.07, 0.1], [6, 4])
  a.sph('bare', '#1d1a1a', [0, 0.6, 0.35], 0.03, [4, 3])
  for (const s of [-1, 1]) {
    a.sph('bare', dark, [s * 0.13, 0.62, 0.08], [0.04, 0.1, 0.06], [5, 4], [0, 0, s * 0.3])
    a.cyl('bare', fur, [s * 0.09, 0.15, 0.16], 0.04, 0.05, 0.3, 5)
  }
  a.torus('bare', P.berry, [0, 0.5, 0.1], 0.1, 0.02, [Math.PI / 2 - 0.4, 0, 0], [3, 10])
  return a.build()
}

/** A bird for the sky: dark body with two wings (air). */
export function skyBird() {
  const a = new Asm()
  a.sph('bare', '#3a3436', [0, 0, 0], [0.12, 0.1, 0.3], [6, 4])
  for (const s of [-1, 1]) a.box('bare', '#2e2a2c', [s * 0.42, 0.05, 0], [0.75, 0.03, 0.22], [0, 0, s * 0.35])
  return a.build()
}

/** A smoke puff: three lumps, flat-shaded by its material (opaque, soft colour). */
export function puff() {
  const a = new Asm()
  a.blob('bare', '#f1eeea', [0, 0, 0], 0.62, 0, 0.3)
  a.blob('bare', '#e9e6e4', [0.42, 0.22, 0.1], 0.44, 0, 1.1)
  a.blob('bare', '#ece9e7', [-0.36, 0.16, -0.18], 0.4, 0, 2.2)
  return a.build()
}

/** A present moving along the workshop's conveyor. */
export function present() {
  const a = new Asm()
  a.box('bare', '#ffffff', [0, 0.22, 0], [0.44, 0.44, 0.44])
  a.box('bare', P.gold, [0, 0.22, 0], [0.45, 0.45, 0.08])
  a.box('bare', P.gold, [0, 0.22, 0], [0.08, 0.45, 0.45])
  return a.build()
}

/** A sled with a rider in a red coat and a bobble hat, for the toboggan run (air: moves on its own). */
export function sledder() {
  const a = new Asm()
  for (const s of [-1, 1]) a.box('bare', '#b8282c', [s * 0.28, 0.05, 0], [0.05, 0.05, 1.2])
  a.box('bare', P.woodLt, [0, 0.2, 0], [0.7, 0.06, 1.1])
  a.sph('bare', '#c62a2a', [0, 0.55, -0.1], [0.24, 0.32, 0.26], [8, 6])
  a.sph('bare', '#f1c9a5', [0, 0.95, -0.05], 0.15, [7, 5])
  a.cone('bare', '#2f6e46', [0, 1.12, -0.05], 0.15, 0.26, 7)
  a.sph('bare', P.white, [0, 1.27, -0.05], 0.05, [4, 3])
  a.box('bare', '#2f6e46', [0, 0.8, 0.12], [0.34, 0.08, 0.06])
  for (const s of [-1, 1]) a.cyl('bare', '#2b3a5a', [s * 0.13, 0.32, 0.35], 0.07, 0.07, 0.5, 5, [Math.PI / 2 - 0.2, 0, 0])
  return a.build()
}

/** The carousel's rotating top: canopy, centre pole, horses on poles, lights (the base is a landmark). */
export function carouselTop() {
  const a = new Asm()
  a.cyl('snow', P.gold, [0, 2.4, 0], 0.22, 0.22, 4.4, 10)
  // canopy: striped cone
  const n = 12
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    a.add('bare', G.wedge((Math.PI * 2) / 12), i % 2 ? '#f4f1ea' : '#c1272d', [0, 4.2, 0], t, [4.1, 1.5, 4.1])
  }
  a.cyl('bare', '#c1272d', [0, 4.05, 0], 4.15, 4.15, 0.35, 24)
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2
    a.blob('glow', i % 2 ? '#ffe28a' : '#ff8a6a', [Math.cos(t) * 4.2, 3.85, Math.sin(t) * 4.2], 0.08, 0, 0, 2.8)
  }
  a.cone('snow', P.gold, [0, 6.0, 0], 0.18, 0.5, 6)
  a.sph('glow', '#ffe28a', [0, 6.3, 0], 0.16, [6, 4], 0, 2.8)
  // horses
  const horse = ['#f4f1ea', '#c9a46a', '#f4f1ea', '#8a5a3a', '#f4f1ea', '#c9a46a']
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2
    const x = Math.cos(t) * 2.9, z = Math.sin(t) * 2.9
    a.beam('snow', P.gold, [x, 0.6, z], [x, 3.95, z], 0.04, 5)
    a.at([x, 1.25 + (i % 2) * 0.35, z], -t, () => {
      a.sph('bare', horse[i], [0, 0, 0], [0.22, 0.24, 0.55], [7, 5])
      a.beam('bare', horse[i], [0, 0.1, 0.4], [0, 0.55, 0.62], 0.1, 5)
      a.sph('bare', horse[i], [0, 0.6, 0.75], [0.1, 0.12, 0.2], [6, 4])
      a.box('bare', '#c1272d', [0, 0.2, 0], [0.46, 0.06, 0.4])
      for (const [lx, lz, rx] of [[-0.12, 0.35, 0.5], [0.12, 0.35, 0.8], [-0.12, -0.35, -0.6], [0.12, -0.35, -0.4]] as const) a.cyl('bare', horse[i], [lx, -0.3, lz], 0.035, 0.04, 0.5, 4, [rx, 0, 0])
      a.box('bare', '#3a2a20', [0, 0.45, 0.55], [0.04, 0.3, 0.12])
    })
  }
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Candy Lane at the entrance, the snowman contest, the igloo camp

/** Three sugared gumdrops (≤ 0.5 m; the snow fold dusts their tops with sugar). */
export function gumdrops(seed = 3) {
  const a = new Asm()
  const r = rand(seed)
  const cols = ['#d0343a', '#3f9a5a', '#e8b04a', '#8e4fc0', '#ef7f2a']
  for (let i = 0; i < 3; i++) {
    const t = i * 2.1 + r() * 0.5, d = i ? 0.62 : 0
    const s = i ? 0.22 + r() * 0.05 : 0.3
    a.dome('snow', cols[(i + seed) % cols.length], [Math.cos(t) * d, 0, Math.sin(t) * d], [s, s * 1.55, s], [9, 4])
  }
  return a.build()
}

/** A peppermint stepping stone: a white disc with red pinwheel stripes, flush with the snow. */
export function peppermint() {
  const a = new Asm()
  a.cyl('bare', '#f7f4ee', [0, 0.03, 0], 0.55, 0.57, 0.06, 16)
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2
    a.box('bare', '#d0343a', [Math.cos(t) * 0.27, 0.062, -Math.sin(t) * 0.27], [0.46, 0.012, 0.12], t + 0.35)
  }
  a.cyl('bare', '#d0343a', [0, 0.064, 0], 0.08, 0.08, 0.012, 10)
  return a.build()
}

/** A giant swirl lollipop on a white stick (2.9 m) with a ribbon bow. */
export function lollipop(kind: 0 | 1 = 0) {
  const a = new Asm()
  const c = kind ? ['#e8457a', '#fff6fa', '#5cc6e8'] : ['#d0343a', '#fffaf2', '#3f9a5a']
  a.cyl('bare', '#f4f1ea', [0, 1.15, 0], 0.045, 0.05, 2.3, 6)
  a.cyl('snow', c[0], [0, 2.78, 0], 0.62, 0.62, 0.14, 18, [Math.PI / 2, 0, 0])
  for (const z of [-0.072, 0.072]) {
    a.torus('bare', c[1], [0, 2.78, z], 0.45, 0.05, 0, [3, 16])
    a.torus('bare', c[2], [0, 2.78, z], 0.27, 0.05, 0, [3, 12])
  }
  a.sph('bare', c[1], [0, 2.78, 0], [0.11, 0.11, 0.09], [8, 5])
  for (const s of [-1, 1]) a.box('bare', '#c1272d', [s * 0.12, 2.1, 0.03], [0.2, 0.11, 0.04], [0, 0, s * 0.5])
  a.box('bare', '#c1272d', [0, 2.1, 0.04], [0.07, 0.08, 0.05])
  return a.build()
}

/** A contest pennant: a striped pole with a little triangular flag (1.9 m). */
export function pennant(seed = 1) {
  const a = new Asm()
  const cols = ['#d0343a', '#2f6e46', '#e8b04a', '#2e5d9a']
  a.cyl('bare', '#f4f1ea', [0, 0.95, 0], 0.035, 0.04, 1.9, 6)
  for (let i = 0; i < 4; i++) a.cyl('bare', '#c1272d', [0, 0.25 + i * 0.42, 0], 0.042, 0.042, 0.12, 6)
  a.add('bare', G.prism(), cols[seed % 4], [0.04, 1.62, 0], [0, 0, -Math.PI / 2], [0.36, 0.5, 0.02])
  a.sph('bare', '#e8b04a', [0, 1.93, 0], 0.05, [6, 4])
  return a.build()
}

/** An igloo of snow blocks with its entrance tunnel facing +Z: block courses and joints, a blue shadow at its foot, a warm-lit door. */
export function igloo() {
  const a = new Asm()
  a.disc('bare', '#b6c6da', [0, 0.02, 0.25], [2.35, 1, 2.6], 16)
  a.dome('bare', '#f3f7fb', [0, -0.05, 0], [1.85, 1.6, 1.85], [14, 6])
  const courses: [number, number][] = [[0.42, 1.8], [0.86, 1.6], [1.25, 1.17]]
  for (const [y, rr] of courses) a.torus('bare', '#c3d4e6', [0, y, 0], rr, 0.03, [Math.PI / 2, 0, 0], [3, 18])
  // vertical joints between the blocks, staggered course to course
  const joints: [number, number, number, number][] = [[0.2, 1.84, 9, 0], [0.64, 1.72, 8, 0.2], [1.06, 1.42, 7, 0.1], [1.42, 0.86, 5, 0.3]]
  for (const [y, rr, n, ph] of joints)
    for (let i = 0; i < n; i++) {
      const t = ph + (i / n) * Math.PI * 2
      if (Math.abs(Math.sin(t) - 1) < 0.15 && y < 0.9) continue // the tunnel
      a.box('bare', '#c3d4e6', [Math.cos(t) * rr, y, Math.sin(t) * rr], [0.03, 0.34, 0.03], [0, -t, 0])
    }
  a.cyl('bare', '#eef4fa', [0, 0, 1.85], 0.66, 0.66, 1.2, 10, [Math.PI / 2, 0, 0])
  a.disc('bare', '#5a4030', [0, 0.27, 2.455], [0.46, 1, 0.48], 10, [Math.PI / 2, 0, 0])
  a.disc('glow', '#ffb060', [0, 0.25, 2.47], [0.36, 1, 0.38], 10, [Math.PI / 2, 0, 0], 1.7)
  return a.build()
}

/** A campfire: a ring of stones, crossed logs and a glowing flame. */
export function campfire() {
  const a = new Asm()
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2
    a.blob('bare', i % 2 ? '#6e6a66' : '#85807a', [Math.cos(t) * 0.62, 0.08, Math.sin(t) * 0.62], [0.2, 0.15, 0.18], 0, t)
  }
  for (let i = 0; i < 3; i++) {
    const t = (i / 3) * Math.PI * 2
    a.beam('bare', '#5a3a22', [Math.cos(t) * 0.5, 0.06, Math.sin(t) * 0.5], [Math.cos(t) * 0.05, 0.42, Math.sin(t) * 0.05], 0.06, 5)
  }
  a.cone('glow', '#ff9a3c', [0, 0.38, 0], 0.26, 0.62, 7)
  a.cone('glow', '#ffd36a', [0.04, 0.3, 0.02], 0.15, 0.4, 6)
  return a.build()
}

/** A giant Advent wreath laid on the snow (4.4 m across): evergreen ring, berries, four tall candles (≤ 1 m), lit. */
export function adventWreath() {
  const a = new Asm()
  const r = rand(21)
  a.torus('snow', P.hollyDk, [0, 0.22, 0], 1.95, 0.42, [Math.PI / 2, 0, 0], [5, 20])
  for (let i = 0; i < 14; i++) {
    const t = (i / 14) * Math.PI * 2 + r() * 0.2
    a.blob('snow', i % 2 ? P.holly : '#2a5f35', [Math.cos(t) * 1.95, 0.42, Math.sin(t) * 1.95], [0.42, 0.24, 0.42], 0, t)
    if (i % 2) a.box('bare', P.berry, [Math.cos(t + 0.2) * 2.15, 0.5, Math.sin(t + 0.2) * 2.15], [0.12, 0.12, 0.12], t)
  }
  const cols = ['#6b3fa0', '#6b3fa0', '#d77fb0', '#6b3fa0']
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * Math.PI * 2 + Math.PI / 4
    const x = Math.cos(t) * 1.95, z = Math.sin(t) * 1.95
    a.cyl('bare', cols[i], [x, 0.6, z], 0.13, 0.13, 0.5, 8)
    a.cyl('bare', '#f4efe2', [x, 0.87, z], 0.1, 0.12, 0.04, 8)
    a.cone('glow', '#ffcf6a', [x, 0.935, z], 0.045, 0.09, 5)
  }
  a.blob('bare', P.berry, [0, 0.55, -2.2], [0.3, 0.2, 0.12])
  return a.build()
}

/** A telegraph pole along the railway: a tall post, a crossbar with insulators. */
export function telegraphPole() {
  const a = new Asm()
  a.cyl('snow', '#6b5642', [0, 3.3, 0], 0.09, 0.12, 6.6, 6)
  a.box('snow', '#6b5642', [0, 6.1, 0], [1.4, 0.1, 0.1])
  for (const x of [-0.6, -0.2, 0.2, 0.6]) a.cyl('bare', '#dfe6ea', [x, 6.24, 0], 0.035, 0.045, 0.16, 5)
  return a.build()
}

/**
 * A little gingerbread house (0.9 m): iced eaves with drips and an iced ridge, gumdrops along the ridge,
 * candy-cane door posts and piped icing round the sugar windows.
 */
export function gingerbread(seed = 1) {
  const a = new Asm()
  const gums = ['#d0343a', '#3f9a5a', '#e8b04a', '#8e4fc0']
  const ice = '#fbf7f0'
  a.box('bare', '#b8743a', [0, 0.25, 0], [0.8, 0.5, 0.62])
  a.gable('bare', '#b8743a', [0, 0.5, 0], 0.8, 0.26, 0.62)
  for (const s of [-1, 1]) {
    a.box('bare', ice, [s * 0.24, 0.66, 0], [0.5, 0.05, 0.74], [0, 0, s * -0.58])
    // icing along the eave, with drips
    a.box('bare', ice, [s * 0.45, 0.5, 0], [0.05, 0.05, 0.76])
    for (const z of [-0.24, 0, 0.24]) a.box('bare', ice, [s * 0.465, 0.45, z], [0.03, 0.08, 0.04])
  }
  // the iced ridge and gumdrops along it
  a.box('bare', ice, [0, 0.8, 0], [0.07, 0.05, 0.76])
  for (let i = 0; i < 3; i++) a.dome('bare', gums[(seed + i) % 4], [0, 0.82, -0.24 + i * 0.24], [0.06, 0.08, 0.06], [6, 2])
  // door with candy-cane posts
  a.box('bare', ice, [0, 0.12, 0.315], [0.22, 0.3, 0.02])
  a.box('bare', '#7a4a22', [0, 0.11, 0.322], [0.15, 0.22, 0.02])
  for (const x of [-0.16, 0.16]) {
    a.box('bare', ice, [x, 0.17, 0.33], [0.04, 0.34, 0.04])
    for (const y of [0.08, 0.2, 0.32]) a.box('bare', '#d4202f', [x, y, 0.33], [0.045, 0.04, 0.045])
  }
  // sugar windows with piped frames
  for (const x of [-0.27, 0.27]) {
    a.box('bare', ice, [x, 0.3, 0.312], [0.17, 0.17, 0.02])
    a.box('bare', '#ffe9a8', [x, 0.3, 0.318], [0.12, 0.12, 0.02])
  }
  for (const x of [-0.38, 0.38]) a.box('bare', ice, [x, 0.25, 0.3], [0.04, 0.5, 0.04])
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Bits for the little scenes along the lanes and round the farms

/** A sawhorse with a log on it and a bow saw resting in the cut, sawdust and offcuts below (1.1 m). */
export function sawhorse() {
  const a = new Asm()
  for (const x of [-0.55, 0.55])
    for (const s of [-1, 1]) a.bar('snow', P.woodLt, [x, 0, s * 0.32], [x, 0.78, -s * 0.05], 0.07, 0.07)
  a.box('snow', P.wood, [0, 0.74, 0], [1.4, 0.08, 0.1])
  a.cyl('snow', '#8a6446', [0.1, 0.92, 0], 0.17, 0.17, 1.8, 6, [0, 0, Math.PI / 2])
  a.disc('bare', '#d8b98a', [1.0, 0.92, 0], 0.16, 6, [0, 0, -Math.PI / 2])
  // the bow saw
  a.torus('bare', '#a5552e', [0.35, 1.1, 0.02], 0.32, 0.025, [0, 0, 0.2], [3, 8], Math.PI)
  a.box('bare', '#c7ccd2', [0.35, 1.05, 0.02], [0.66, 0.05, 0.01], [0, 0, 0.2])
  a.disc('bare', '#e3c99a', [0.2, 0.03, 0.1], [0.5, 1, 0.35], 7)
  a.cyl('snow', '#8a6446', [-0.6, 0.12, 0.45], 0.12, 0.12, 0.3, 6, [Math.PI / 2, 0, 0.6])
  return a.build()
}

/** A chopping block: a broad stump with an axe in it, split logs round it and a basket of kindling (0.8 m). */
export function choppingBlock() {
  const a = new Asm()
  a.cyl('snow', '#7a5a3e', [0, 0.28, 0], 0.36, 0.42, 0.56, 7)
  a.disc('bare', '#d8b98a', [0, 0.565, 0], 0.34, 7)
  a.beam('bare', '#9a7350', [0.05, 0.55, 0], [0.38, 1.0, 0.25], 0.03, 4)
  a.box('bare', '#a9b0b8', [0.02, 0.6, -0.02], [0.05, 0.16, 0.24], [0.5, 0.6, 0])
  for (let i = 0; i < 5; i++) {
    const t = 0.6 + i * 1.1
    a.box('snow', i % 2 ? '#a07a55' : '#8a6446', [Math.cos(t) * 0.75, 0.08, Math.sin(t) * 0.75], [0.14, 0.14, 0.42], [0.1, t, 0.4])
  }
  a.cyl('snow', '#8a6a44', [-0.75, 0.2, -0.45], 0.24, 0.2, 0.4, 7)
  return a.build()
}

/** A roast-chestnut brazier: an iron bowl of glowing coals on three legs, a scoop and a sack beside it (1 m). */
export function brazier() {
  const a = new Asm()
  for (let i = 0; i < 3; i++) {
    const t = (i / 3) * Math.PI * 2
    a.beam('bare', P.iron, [Math.cos(t) * 0.36, 0, Math.sin(t) * 0.36], [Math.cos(t) * 0.2, 0.72, Math.sin(t) * 0.2], 0.03, 4)
  }
  a.cyl('bare', P.iron, [0, 0.8, 0], 0.36, 0.24, 0.24, 9)
  a.disc('glow', '#ff8a3a', [0, 0.9, 0], 0.32, 9, 0, 2.6)
  for (let i = 0; i < 5; i++) a.lump('glow', '#ffc35a', [Math.cos(i * 1.3) * 0.15, 0.94, Math.sin(i * 1.3) * 0.15], 0.06, i, 3.0)
  a.sph('bare', '#9a7a52', [0.55, 0.28, 0.1], [0.24, 0.3, 0.22], [6, 5])
  a.disc('bare', '#5a3a26', [0.55, 0.58, 0.1], 0.14, 6)
  return a.build()
}

/** A red pillar post box with a crown and a letter slot (1.35 m). */
export function postbox() {
  const a = new Asm()
  a.cyl('snow', '#2a2b30', [0, 0.06, 0], 0.3, 0.32, 0.12, 9)
  a.cyl('snow', '#c41e2a', [0, 0.62, 0], 0.26, 0.27, 1.0, 9)
  a.cyl('snow', '#c41e2a', [0, 1.16, 0], 0.32, 0.3, 0.08, 9)
  a.dome('snow', '#c41e2a', [0, 1.2, 0], [0.3, 0.14, 0.3], [9, 2])
  a.box('bare', '#1a1a1e', [0, 0.98, 0.25], [0.28, 0.04, 0.04])
  a.box('bare', P.gold, [0, 0.76, 0.265], [0.12, 0.12, 0.01])
  return a.build()
}

/** A rack of three sleds leaning on a rail, red, green and natural wood (1.2 m). */
export function sledRack() {
  const a = new Asm()
  for (const x of [-1.1, 1.1]) a.post('snow', P.timber, [x, 0, -0.35], [0.1, 1.1, 0.1])
  a.box('snow', P.timber, [0, 1.0, -0.35], [2.4, 0.08, 0.08])
  const cols = ['#b8282c', '#2f6e46', P.woodLt]
  for (let i = 0; i < 3; i++)
    a.at([-0.7 + i * 0.7, 0.62, -0.05], [-1.15, 0, 0], () => {
      for (const s of [-1, 1]) a.box('bare', cols[i] === P.woodLt ? '#7a5a3a' : cols[i], [s * 0.26, -0.05, 0], [0.04, 0.05, 1.2])
      for (let k = 0; k < 4; k++) a.box('snow', cols[i], [0, 0.03, -0.42 + k * 0.28], [0.58, 0.035, 0.2])
    })
  return a.build()
}

/** A field hedgerow, 4 m along x: a dark, lumpy hawthorn-and-holly bank (1.3 m) with snow on top. */
export function hedgerow(seed = 2) {
  const a = new Asm()
  const r = rand(seed)
  a.box('snow', '#2d4a35', [0, 0.5, 0], [4.0, 1.0, 1.1])
  a.blob('snow', '#33553a', [-1.0, 1.0, 0.05], [1.25, 0.38, 0.62], 0, r() * 3)
  a.blob('snow', '#3a5a3c', [1.05, 0.96, -0.05], [1.2, 0.34, 0.6], 0, r() * 3)
  a.lump('bare', P.berry, [0.3, 0.8, 0.56], 0.08, r())
  return a.build()
}

/** A haystack in a field: a thatched cone of hay on a timber base with a cap of snow (3 m). */
export function haystack() {
  const a = new Asm()
  a.cyl('snow', '#c9a35a', [0, 0.85, 0], 1.25, 1.45, 1.7, 9)
  a.cone('snow', '#d2b064', [0, 2.15, 0], 1.32, 1.0, 9)
  a.cone('snow', '#f4f6fa', [0, 2.5, 0], 0.72, 0.5, 9)
  a.beam('bare', P.timberDk, [0, 2.4, 0], [0, 3.05, 0], 0.05, 4)
  return a.build()
}

/** A scarecrow in a snowy field, in a patched coat with a red scarf and a straw hat (1.9 m). */
export function scarecrow() {
  const a = new Asm()
  a.post('snow', P.timber, [0, 0, 0], [0.1, 1.85, 0.1])
  a.box('snow', P.timber, [0, 1.4, 0], [1.5, 0.08, 0.08])
  a.cyl('bare', '#5a6e3a', [0, 1.15, 0], 0.22, 0.3, 0.7, 7)
  for (const s of [-1, 1]) a.cyl('bare', '#5a6e3a', [s * 0.45, 1.4, 0], 0.1, 0.12, 0.6, 6, [0, 0, Math.PI / 2])
  a.box('bare', '#a3502e', [0.12, 1.1, 0.25], [0.16, 0.16, 0.04])
  a.sph('bare', '#e3c27a', [0, 1.72, 0], 0.17, [6, 5])
  a.cyl('bare', '#c9a35a', [0, 1.88, 0], 0.32, 0.32, 0.03, 8)
  a.cyl('bare', '#c9a35a', [0, 1.96, 0], 0.13, 0.15, 0.14, 7)
  a.torus('bare', P.berry, [0, 1.52, 0], 0.15, 0.05, [Math.PI / 2, 0, 0], [3, 8])
  a.box('bare', P.berry, [0.1, 1.36, 0.16], [0.09, 0.28, 0.04], [0.2, 0, 0.1])
  for (const s of [-1, 1]) a.cone('bare', '#e3c27a', [s * 0.8, 1.4, 0], 0.07, 0.2, 5, [0, 0, s * Math.PI / 2])
  return a.build()
}

/** A low painted signboard on two stakes with a duck on it (0.95 m: fine in the spawn sightline). */
export function duckSign() {
  const a = new Asm()
  for (const x of [-0.42, 0.42]) a.post('snow', P.timber, [x, 0, 0], [0.08, 0.8, 0.08])
  a.box('snow', P.white, [0, 0.66, 0.05], [1.1, 0.42, 0.05])
  a.box('bare', '#2e5d82', [0, 0.66, 0.08], [0.98, 0.32, 0.02])
  a.sph('bare', P.white, [-0.05, 0.62, 0.1], [0.17, 0.09, 0.02], [7, 4])
  a.sph('bare', P.white, [0.12, 0.72, 0.1], 0.065, [6, 4])
  a.cone('bare', '#f09a2a', [0.21, 0.71, 0.1], 0.025, 0.08, 4, [0, 0, -Math.PI / 2])
  for (let i = 0; i < 3; i++) a.box('bare', '#bfe0f2', [-0.3 + i * 0.25, 0.53, 0.1], [0.16, 0.02, 0.01])
  return a.build()
}

/** A hand cart carrying a freshly cut fir home, its trunk sticking out the back (1.6 m). */
export function treeCart() {
  const a = new Asm()
  a.box('snow', '#9a6c45', [0, 0.6, 0], [1.0, 0.1, 1.5])
  for (const s of [-1, 1]) {
    a.box('snow', '#8a5e3a', [s * 0.5, 0.75, 0], [0.06, 0.22, 1.5])
    a.torus('snow', '#5a3d2a', [s * 0.6, 0.4, 0.1], 0.36, 0.05, [0, Math.PI / 2, 0], [4, 10])
    a.beam('snow', '#8a5e3a', [s * 0.42, 0.65, 0.75], [s * 0.42, 0.8, 1.55], 0.035, 5)
  }
  a.at([0, 0.95, 0.1], [Math.PI / 2 - 0.12, 0, 0], () => {
    a.cyl('snow', '#5a3d2a', [0, -0.25, 0], 0.07, 0.08, 0.6, 5)
    for (let i = 0; i < 3; i++) a.cone('snow', i % 2 ? '#24533f' : '#2a5c47', [0, 0.35 + i * 0.5, 0], 0.55 - i * 0.14, 0.75, 7, i)
  })
  a.box('bare', '#c1272d', [0, 0.95, -0.1], [0.9, 0.05, 0.06])
  return a.build()
}
