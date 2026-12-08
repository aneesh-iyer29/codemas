/**
 * Lantern Woods kit: wrought-iron lantern posts and hanging lanterns, stone benches, book piles and giant book
 * stacks, loose pages, owl boxes, signposts, a little free-library box, ivy-wrapped pillars, cipher waystones,
 * the old split-rail fence by the railway, and the small set-pieces of the vignettes (reading nook, chess
 * stump, tea stump, telescope perch, lost umbrella, snail-mail box, the fox on its stump).
 */
import { Asm, type Built, C, type ColorFn, rand, shade, type V3 } from './asm'
import { PAL, stoneFn } from './flora'

const TAU = Math.PI * 2
export const LEATHERS = [PAL.maroon, PAL.navy, PAL.forest, PAL.leather, PAL.plum, '#8a3b2a', '#2d5c5c', '#5a4a2a']
export const AMBER_I = 3.2

// ---------------------------------------------------------------------------------------------------------
// Lanterns

/** The lantern itself (origin at its hook): iron cage, amber glass, a little snowy roof. */
function lanternAt(a: Asm, x: number, y: number, z: number, s = 1) {
  a.at([x, y, z], 0, () => {
    a.beam([0, 0, 0], [0, -0.2, 0], 0.012, PAL.iron, 4)
    a.torus(0.04, 0.01, TAU, PAL.iron, [0, -0.02, 0], [Math.PI / 2, 0, 0], [4, 8])
    a.cone(0.2, 0.17, PAL.iron, [0, -0.28, 0], Math.PI / 4, 4)
    a.box(0.24, 0.035, 0.24, PAL.iron, [0, -0.38, 0])
    a.box(0.18, 0.28, 0.18, PAL.amber, [0, -0.53, 0], 0, { glow: true, intensity: AMBER_I })
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) a.box(0.025, 0.3, 0.025, PAL.iron, [cx * 0.1, -0.53, cz * 0.1])
    a.box(0.22, 0.04, 0.22, PAL.iron, [0, -0.69, 0])
    a.cone(0.05, 0.07, PAL.iron, [0, -0.74, 0], [Math.PI, 0, 0], 4)
  }, s)
}

/** A wrought-iron lantern post (~3.1 m) with a scrolled arm and a hanging lantern. */
export function lanternPost(): Built {
  const a = new Asm()
  a.cyl(0.2, 0.24, 0.22, PAL.iron, [0, 0.08, 0], 0, 8)
  a.cyl(0.055, 0.075, 2.95, PAL.iron, [0, 1.55, 0], 0, 6)
  a.cyl(0.1, 0.1, 0.07, PAL.iron, [0, 1.0, 0], 0, 6)
  a.blob(0.08, PAL.iron, [0, 3.05, 0], 0, 0)
  a.tube([[0, 2.72, 0], [0.18, 2.98, 0], [0.48, 3.04, 0], [0.74, 2.95, 0]], [0.032, 0.03, 0.028, 0.026], PAL.iron, { seg: 5, steps: 3 })
  a.torus(0.11, 0.018, Math.PI * 1.5, PAL.iron, [0.16, 2.72, 0], [0, 0, 0.6], [4, 10])
  lanternAt(a, 0.74, 2.95, 0)
  return a.build()
}

/** A lantern on its own (origin at the hook), hung from branches; drawn with a swaying material. */
export function hangingLantern(): Built {
  const a = new Asm()
  a.beam([0, 0.9, 0], [0, 0, 0], 0.012, PAL.iron, 4)
  lanternAt(a, 0, 0, 0, 1.25)
  return a.build()
}

/** A tiny lantern on a stake for the hills (seen from afar as a warm point). */
export function farLantern(): Built {
  const a = new Asm()
  a.cyl(0.08, 0.1, 1.6, PAL.iron, [0, 0.8, 0], 0, 5)
  a.box(0.5, 0.6, 0.5, PAL.amber, [0, 1.9, 0], 0, { glow: true, intensity: 4 })
  a.cone(0.42, 0.3, PAL.iron, [0, 2.35, 0], Math.PI / 4, 4)
  return a.build()
}

/** A little lantern on a crook-topped stake (origin at its foot, the arm toward +x): it lines paths and trails. */
export function stakeLantern(): Built {
  const a = new Asm()
  a.cyl(0.018, 0.024, 0.78, PAL.iron, [0, 0.39, 0], 0, 5)
  a.tube([[0, 0.74, 0], [0.04, 0.84, 0], [0.14, 0.85, 0]], [0.014, 0.013, 0.012], PAL.iron, { seg: 4, steps: 2 })
  a.beam([0.14, 0.85, 0], [0.14, 0.79, 0], 0.006, PAL.iron, 3)
  a.cone(0.085, 0.06, PAL.iron, [0.14, 0.78, 0], Math.PI / 4, 4)
  a.box(0.1, 0.13, 0.1, PAL.amber, [0.14, 0.685, 0], 0, { glow: true, intensity: 3.2 })
  a.box(0.11, 0.018, 0.11, PAL.iron, [0.14, 0.615, 0])
  return a.build()
}

/**
 * Three big paper lanterns on tall poles, for the far slopes: a warm cluster of 2–3 m glows that still reads
 * as a twinkle of light from across the valley.
 */
export function farLanternCluster(): Built {
  const a = new Asm()
  const L: [number, number, number, number, string][] = [
    [0, 4.4, 0, 1.15, '#ffb347'],
    [2.6, 3.0, 0.9, 0.82, '#ffc56a'],
    [-2.1, 3.5, -1.1, 0.92, '#ff9f4a'],
  ]
  for (const [x, h, z, r, c] of L) {
    a.cyl(0.12, 0.17, h, PAL.woodDk, [x, h / 2, z], 0, 5)
    a.blob([r, r * 1.22, r], c, [x, h + r * 1.15, z], 0, 1, { glow: true, intensity: 4.6 })
    a.cone(r * 0.85, r * 0.55, PAL.iron, [x, h + r * 2.55, z], 0, 6)
  }
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Seating and books

/** A mossy stone bench. */
export function stoneBench(): Built {
  const a = new Asm()
  const st = stoneFn(PAL.stone, 0.55)
  a.box(1.9, 0.16, 0.56, st, [0, 0.52, 0])
  for (const x of [-0.68, 0.68]) a.box(0.3, 0.46, 0.46, stoneFn(PAL.stoneDk, 0.6), [x, 0.22, 0])
  a.box(1.9, 0.5, 0.14, st, [0, 0.95, -0.24], [-0.12, 0, 0])
  return a.build()
}

/** A book: cover boards (leather) around a block of cream pages, spine toward -x. Base on y = 0. */
export function bookAt(a: Asm, w: number, t: number, d: number, color: string, pos: V3, rot: V3 | number = 0, gilt = true) {
  a.at(pos, rot, () => {
    a.box(w, t * 0.16, d, color, [0, t * 0.08, 0])
    a.box(w, t * 0.16, d, color, [0, t * 0.92, 0])
    a.box(t * 0.14, t, d, color, [-w / 2 + t * 0.07, t / 2, 0])
    a.box(w * 0.96, t * 0.7, d * 0.94, PAL.cream, [w * 0.01, t / 2, 0])
    if (gilt) for (const k of [-0.3, 0.3]) a.box(t * 0.16, t * 0.12, d * 1.01, PAL.gold, [-w / 2 + t * 0.07, t * (0.5 + k), 0])
  })
}

/** A pile of books dropped by a reader (0.3–0.45 m books), one lying open on top. */
export function bookPile(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  let y = 0
  const n = 3 + Math.floor(r() * 3)
  for (let i = 0; i < n; i++) {
    const w = 0.34 + r() * 0.14, t = 0.06 + r() * 0.05, d = 0.25 + r() * 0.08
    bookAt(a, w, t, d, LEATHERS[Math.floor(r() * LEATHERS.length)], [(r() - 0.5) * 0.05, y, (r() - 0.5) * 0.05], (r() - 0.5) * 0.8, false)
    y += t
  }
  // an open book on top: two page fans
  a.at([0, y, 0], r() * TAU, () => {
    a.box(0.48, 0.02, 0.32, PAL.maroon, [0, 0.01, 0])
    a.box(0.22, 0.04, 0.3, PAL.parchment, [-0.115, 0.04, 0], [0, 0, 0.08])
    a.box(0.22, 0.04, 0.3, PAL.parchment, [0.115, 0.04, 0], [0, 0, -0.08])
    for (const x of [-0.16, -0.08, 0.08, 0.16]) a.box(0.06, 0.004, 0.2, '#6b5a48', [x, 0.067 - Math.abs(x) * 0.25, 0])
  })
  return a.build()
}

/** A giant whimsical stack of books (2–3.5 m books), slightly askew, with gilt spines. */
export function giantStack(seed: number, n: number): Built {
  const r = rand(seed)
  const a = new Asm()
  let y = -0.15
  let w0 = 3.4
  for (let i = 0; i < n; i++) {
    const w = w0 * (0.85 + r() * 0.15), t = 0.45 + r() * 0.35, d = w * (0.68 + r() * 0.1)
    bookAt(a, w, t, d, LEATHERS[Math.floor(r() * LEATHERS.length)], [(r() - 0.5) * 0.3, y, (r() - 0.5) * 0.3], (r() - 0.5) * 0.7)
    y += t
    w0 = w * 0.97
  }
  return a.build()
}

/** A few loose pages blown onto the snow. */
export function pages(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  for (let i = 0; i < 3; i++) {
    const x = (r() - 0.5) * 1.6, z = (r() - 0.5) * 1.6
    a.sheet(0.21, 0.3, i % 2 ? PAL.parchment : '#f5f0e2', [x, 0.04 + i * 0.01, z], [(r() - 0.5) * 0.25, r() * TAU, (r() - 0.5) * 0.25], { bare: true })
    for (let k = 0; k < 4; k++) a.sheet(0.15, 0.008, '#7a6a58', [x, 0.045 + i * 0.01, z - 0.09 + k * 0.05], [0, 0, 0], { bare: true })
  }
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Woodland furniture

/** A wooden owl box on a post, with a round entrance and a little roof. */
export function owlBox(): Built {
  const a = new Asm()
  a.cyl(0.07, 0.08, 2.4, PAL.woodDk, [0, 1.2, 0], 0, 6)
  a.box(0.46, 0.6, 0.42, PAL.wood, [0, 2.55, 0])
  a.cyl(0.09, 0.09, 0.02, '#1a120e', [0, 2.65, 0.215], [Math.PI / 2, 0, 0], 10)
  a.box(0.06, 0.02, 0.12, PAL.woodDk, [0, 2.46, 0.27])
  a.box(0.6, 0.05, 0.34, '#6a3a2a', [0, 2.96, 0.12], [0.55, 0, 0])
  a.box(0.6, 0.05, 0.34, '#6a3a2a', [0, 2.96, -0.12], [-0.55, 0, 0])
  return a.build()
}

/** A signpost with two arrow-shaped boards (painted lettering as dark strokes). */
export function signpost(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  a.cyl(0.08, 0.1, 2.6, PAL.woodDk, [0, 1.3, 0], 0, 6)
  a.cone(0.11, 0.18, PAL.woodDk, [0, 2.69, 0], 0, 6)
  for (let i = 0; i < 2; i++) {
    const y = 2.25 - i * 0.48
    const dir = i ? -1 : 1
    a.at([0, y, 0], (r() - 0.5) * 0.9 + (i ? 1.2 : 0), () => {
      a.box(1.1, 0.3, 0.06, PAL.woodLt, [dir * 0.5, 0, 0])
      a.box(0.22, 0.22, 0.06, PAL.woodLt, [dir * 1.07, 0, 0], [0, 0, Math.PI / 4])
      for (let k = 0; k < 4; k++) for (const s of [1, -1]) a.box(0.14 + ((k * 7) % 3) * 0.05, 0.035, 0.005, '#3a2a1e', [dir * (0.18 + k * 0.22), 0.02, s * 0.034])
    })
  }
  return a.build()
}

/** A little free-library box on a post: a tiny house with a glass door and books inside. */
export function freeLibrary(): Built {
  const a = new Asm()
  a.cyl(0.07, 0.08, 1.15, PAL.woodDk, [0, 0.575, 0], 0, 6)
  a.box(0.7, 0.06, 0.5, PAL.woodDk, [0, 1.17, 0])
  a.box(0.66, 0.62, 0.46, '#2f5a6a', [0, 1.5, 0])
  a.box(0.5, 0.48, 0.02, '#ffe0a8', [0, 1.5, 0.235], 0, { glow: true, intensity: 1.15 })
  for (let i = 0; i < 6; i++) a.box(0.05, 0.16, 0.12, LEATHERS[i % LEATHERS.length], [-0.18 + i * 0.07, 1.4, 0.15])
  a.box(0.78, 0.05, 0.36, '#a83a2c', [0, 1.9, 0.13], [0.6, 0, 0])
  a.box(0.78, 0.05, 0.36, '#a83a2c', [0, 1.9, -0.13], [-0.6, 0, 0])
  return a.build()
}

/** A broken fluted pillar wrapped in ivy. */
export function ivyPillar(seed: number, h: number): Built {
  const r = rand(seed)
  const a = new Asm()
  const fluted: ColorFn = (() => {
    const s = C(PAL.stoneLt), d = C(PAL.stone), m = C(PAL.moss)
    return (p, n, out) => {
      out.copy(Math.sin(Math.atan2(p.z, p.x) * 8) > 0.6 ? d : s)
      if (n.y < 0.5) out.lerp(m, Math.max(0, 0.45 - p.y * 0.12))
    }
  })()
  a.box(1.15, 0.4, 1.15, stoneFn(PAL.stone, 0.6), [0, 0.1, 0])
  a.cyl(0.4, 0.44, h, fluted, [0, 0.3 + h / 2, 0], 0, 12)
  // a broken, slanted top
  a.cyl(0.4, 0.4, 0.3, fluted, [0.04, 0.3 + h + 0.05, 0], [0.25, 0, 0.18], 12)
  // ivy spiralling up
  for (let i = 0; i < 14; i++) {
    const t = i / 14
    const ang = t * TAU * 1.6 + seed
    a.lump([0.2 + r() * 0.1, 0.24, 0.12], i % 3 ? '#2e5a36' : '#3f7444', [Math.cos(ang) * 0.43, 0.4 + t * h * 0.92, Math.sin(ang) * 0.43], [0, -ang, 0], 150 + (i % 4), 0, 0.2)
  }
  return a.build()
}

/** Pigpen/dot/bar cipher glyphs as thin glowing strokes on a stone face (in the face's local xy). */
export function glyphs(a: Asm, seed: number, w: number, h: number, z: number, color = PAL.mushTeal, intensity = 1.6, stroke = 0.045) {
  const r = rand(seed)
  const rows = Math.max(1, Math.floor(h / 0.42)), cols = Math.max(1, Math.floor(w / 0.42))
  const o = { glow: true, intensity }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const cx = -w / 2 + (j + 0.5) * (w / cols), cy = -h / 2 + (i + 0.5) * (h / rows)
      const s = Math.min(w / cols, h / rows) * 0.32
      const kind = Math.floor(r() * 6)
      const seg = (x0: number, y0: number, x1: number, y1: number) => {
        const L = Math.hypot(x1 - x0, y1 - y0)
        a.box(L + stroke, stroke, 0.02, color, [cx + (x0 + x1) / 2, cy + (y0 + y1) / 2, z], [0, 0, Math.atan2(y1 - y0, x1 - x0)], o)
      }
      if (kind === 0) {
        seg(-s, s, -s, -s)
        seg(-s, -s, s, -s)
      } else if (kind === 1) {
        seg(-s, s, -s, -s)
        seg(-s, -s, s, -s)
        seg(s, -s, s, s)
      } else if (kind === 2) {
        seg(-s, s, 0, -s)
        seg(0, -s, s, s)
      } else if (kind === 3) {
        seg(-s, s, s, s)
        seg(s, s, s, -s)
        seg(s, -s, -s, -s)
        a.box(stroke * 1.6, stroke * 1.6, 0.02, color, [cx - s * 0.1, cy, z], 0, o)
      } else if (kind === 4) {
        for (let k = 0; k < 3; k++) a.box(stroke * 1.7, stroke * 1.7, 0.02, color, [cx + (k - 1) * s * 0.8, cy + (k === 1 ? s * 0.5 : -s * 0.3), z], 0, o)
      } else {
        seg(-s, s, s, -s)
        seg(-s, -s, s, s)
      }
    }
}

/** A cipher waystone: a weathered standing stone with faintly glowing glyphs on its face. */
export function waystone(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  const h = 1.6 + r() * 0.7
  a.box(0.9, h, 0.42, stoneFn(PAL.stone, 0.55), [0, h / 2 - 0.15, 0], (r() - 0.5) * 0.1)
  a.box(0.82, 0.22, 0.36, stoneFn(PAL.stoneLt, 0.4), [0, h - 0.06, 0], [0, 0, (r() - 0.5) * 0.3])
  glyphs(a, seed, 0.62, h * 0.62, 0.222, PAL.mushTeal, 1.5, 0.04)
  a.lump([0.55, 0.25, 0.4], stoneFn(PAL.stoneDk, 0.8), [0.3, 0.02, 0.15], 0, 160 + seed, 1, 0.2)
  return a.build()
}

/** A run of weathered split-rail fence (6 m), posts every 3 m; one rail has fallen. */
export function fenceRun(seed: number): Built {
  const r = rand(seed)
  const a = new Asm()
  const wood = (k: number) => shade('#7a6a5a', 0.85 + k * 0.3)
  for (const x of [-3, 0, 3]) a.cyl(0.08, 0.1, 1.5, wood(r()), [x, 0.65, 0], [(r() - 0.5) * 0.1, 0, (r() - 0.5) * 0.1], 5)
  a.bar([-3.2, 1.15, 0], [3.2, 1.1, 0], 0.11, 0.09, wood(r()))
  if (r() < 0.6) a.bar([-3.2, 0.62, 0], [3.2, 0.66, 0], 0.11, 0.09, wood(r()))
  else a.bar([-0.2, 0.06, 0.25], [2.9, 0.62, 0.05], 0.11, 0.09, wood(r()))
  return a.build()
}

// ---------------------------------------------------------------------------------------------------------
// Vignettes (one-offs, each its own small prop)

/** A reading nook: a wingback armchair under a tree, a standard lamp glowing, books stacked beside it. */
export function readingNook(): Built {
  const a = new Asm()
  const fab = '#7a2a32', fabDk = '#5a1e26'
  a.box(1.2, 0.42, 1.0, fab, [0, 0.33, 0])
  a.box(0.95, 0.14, 0.8, '#8a3540', [0, 0.6, 0.06])
  a.box(1.2, 1.1, 0.24, fab, [0, 0.95, -0.42], [-0.08, 0, 0])
  for (const s of [-1, 1]) {
    a.box(0.2, 0.36, 1.0, fabDk, [s * 0.55, 0.68, 0])
    a.cyl(0.13, 0.13, 1.0, fab, [s * 0.55, 0.86, 0], [Math.PI / 2, 0, 0], 8)
    a.box(0.24, 0.5, 0.36, fab, [s * 0.52, 1.25, -0.38])
  }
  for (const [x, z] of [[-0.5, 0.4], [0.5, 0.4], [-0.5, -0.4], [0.5, -0.4]]) a.cyl(0.04, 0.03, 0.12, PAL.woodDk, [x, 0.06, z], 0, 5)
  // a tartan throw over one arm
  a.box(0.26, 0.04, 0.7, '#2f5a3a', [0.6, 1.01, 0.12])
  a.box(0.04, 0.4, 0.7, '#2f5a3a', [0.72, 0.82, 0.12])
  // standard lamp
  a.cyl(0.18, 0.2, 0.05, PAL.iron, [1.1, 0.03, -0.3], 0, 10)
  a.cyl(0.025, 0.025, 1.55, '#b8963a', [1.1, 0.8, -0.3], 0, 6)
  a.cyl(0.18, 0.3, 0.32, '#e8c890', [1.1, 1.62, -0.3], 0, 12)
  a.cyl(0.16, 0.26, 0.26, '#ffcf80', [1.1, 1.6, -0.3], 0, 12, { glow: true, intensity: 2.4 })
  // books by the chair
  bookAt(a, 0.38, 0.07, 0.26, PAL.navy, [-0.95, 0, 0.3], 0.3, false)
  bookAt(a, 0.36, 0.08, 0.25, PAL.maroon, [-0.95, 0.07, 0.3], -0.2, false)
  bookAt(a, 0.33, 0.06, 0.24, PAL.forest, [-0.95, 0.15, 0.3], 0.5, false)
  // a cup on the stack
  a.cyl(0.05, 0.04, 0.09, '#f2eee6', [-0.95, 0.255, 0.3], 0, 8)
  // a rug
  a.box(2.2, 0.02, 1.6, '#8a5a2a', [0.2, 0.01, 0.2], 0, { bare: true })
  a.box(1.9, 0.024, 1.3, '#b37a3a', [0.2, 0.012, 0.2], 0, { bare: true })
  return a.build()
}

/** A chessboard on a stump with two toadstool stools and a few pieces mid-game. */
export function chessStump(): Built {
  const a = new Asm()
  a.cyl(0.55, 0.62, 0.75, PAL.bark, [0, 0.37, 0], 0, 10)
  a.box(0.9, 0.04, 0.9, PAL.woodDk, [0, 0.77, 0])
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) a.box(0.1, 0.012, 0.1, (i + j) % 2 ? '#2a221e' : '#efe6d0', [-0.35 + i * 0.1, 0.795, -0.35 + j * 0.1], 0, { bare: true })
  const piece = (x: number, z: number, white: boolean, tall: number) => {
    const c = white ? '#f4efe4' : '#2a2422'
    a.cyl(0.03, 0.035, 0.02, c, [x, 0.81, z], 0, 6)
    a.cyl(0.015, 0.025, tall, c, [x, 0.82 + tall / 2, z], 0, 6)
    a.blob(0.025, c, [x, 0.83 + tall, z], 0, 0)
  }
  piece(-0.25, -0.25, true, 0.09)
  piece(0.05, -0.15, true, 0.05)
  piece(0.15, 0.05, false, 0.05)
  piece(-0.05, 0.25, false, 0.11)
  piece(0.25, 0.15, false, 0.07)
  piece(-0.15, 0.05, true, 0.07)
  for (const s of [-1, 1]) {
    a.cyl(0.08, 0.1, 0.42, PAL.stem, [0, 0.21, s * 0.95], 0, 6)
    a.dome([0.3, 0.16, 0.3], s > 0 ? PAL.mushRed : '#b8562e', [0, 0.41, s * 0.95], 0, 10)
  }
  return a.build()
}

/** A tea set on a mossy stump: teapot, two cups and saucers, a sugar bowl. */
export function teaStump(): Built {
  const a = new Asm()
  a.cyl(0.5, 0.58, 0.62, PAL.bark, [0, 0.3, 0], 0, 10)
  a.cyl(0.48, 0.48, 0.05, '#c49a6c', [0, 0.63, 0], 0, 10)
  a.lump([0.42, 0.14, 0.3], PAL.moss, [0.32, 0.6, 0.12], 0, 171, 1, 0.2)
  // teapot
  a.blob([0.14, 0.12, 0.14], '#f2ece0', [-0.08, 0.77, -0.05], 0, 1)
  a.cyl(0.05, 0.06, 0.04, '#f2ece0', [-0.08, 0.9, -0.05], 0, 8)
  a.blob(0.025, '#c9a23a', [-0.08, 0.93, -0.05], 0, 0)
  a.beam([0.04, 0.78, -0.05], [0.14, 0.86, -0.05], 0.018, '#f2ece0', 5)
  a.torus(0.05, 0.012, Math.PI * 1.2, '#f2ece0', [-0.21, 0.78, -0.05], [0, 0, Math.PI / 2], [4, 8])
  for (const [x, z] of [[0.15, 0.15], [-0.18, 0.2]]) {
    a.cyl(0.07, 0.07, 0.01, '#f2ece0', [x, 0.66, z], 0, 10)
    a.cyl(0.045, 0.035, 0.05, '#f2ece0', [x, 0.69, z], 0, 8)
    a.cyl(0.04, 0.04, 0.005, '#8a5a2a', [x, 0.712, z], 0, 8)
  }
  a.cyl(0.05, 0.04, 0.05, '#c86a5a', [0.18, 0.68, -0.18], 0, 8)
  return a.build()
}

/** An owl perch beside a little brass telescope on a tripod (the owl itself is a critter). */
export function telescopePerch(): Built {
  const a = new Asm()
  // perch: a T-post with a crossbar
  a.cyl(0.06, 0.08, 1.9, PAL.woodDk, [0, 0.95, 0], 0, 6)
  a.bar([-0.45, 1.9, 0], [0.45, 1.9, 0], 0.09, 0.09, PAL.wood)
  // telescope tripod
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * TAU
    a.beam([1.2 + Math.cos(ang) * 0.35, 0, 0.2 + Math.sin(ang) * 0.35], [1.2, 1.15, 0.2], 0.02, PAL.woodDk, 4)
  }
  a.at([1.2, 1.22, 0.2], [0.35, 0.6, 0], () => {
    a.cyl(0.05, 0.05, 0.75, '#c9a23a', [0, 0, 0.1], [Math.PI / 2, 0, 0], 8)
    a.cyl(0.065, 0.065, 0.12, '#a8842a', [0, 0, 0.46], [Math.PI / 2, 0, 0], 8)
    a.cyl(0.03, 0.03, 0.15, '#a8842a', [0, 0, -0.32], [Math.PI / 2, 0, 0], 6)
  })
  return a.build()
}

/** A lost umbrella (open, upturned in the snow) and a bowler hat. */
export function lostUmbrella(): Built {
  const a = new Asm()
  a.at([0, 0.35, 0], [2.3, 0.4, 0.3], () => {
    a.cone(0.75, 0.3, '#2a3a6a', [0, 0, 0], 0, 8)
    a.beam([0, 0.15, 0], [0, -0.75, 0], 0.015, '#3a3a3a', 4)
    a.torus(0.06, 0.014, Math.PI, '#5a3a26', [0.06, -0.75, 0], [0, 0, Math.PI], [4, 8])
  })
  a.cyl(0.13, 0.13, 0.18, '#26262a', [1.1, 0.13, 0.4], [0.15, 0, 0.2], 10)
  a.dome([0.13, 0.08, 0.13], '#26262a', [1.12, 0.22, 0.38], [0.15, 0, 0.2], 10)
  a.cyl(0.22, 0.22, 0.015, '#26262a', [1.08, 0.05, 0.41], [0.15, 0, 0.2], 12)
  a.cyl(0.135, 0.135, 0.04, '#6b2737', [1.1, 0.07, 0.4], [0.15, 0, 0.2], 10)
  return a.build()
}

/** A red snail-mail post box on a post, with a snail climbing it. */
export function snailMail(): Built {
  const a = new Asm()
  a.cyl(0.06, 0.07, 1.05, PAL.woodDk, [0, 0.52, 0], 0, 6)
  a.box(0.36, 0.3, 0.55, '#b3202a', [0, 1.2, 0])
  a.cyl(0.18, 0.18, 0.55, '#b3202a', [0, 1.35, 0], [Math.PI / 2, 0, 0], 10)
  a.box(0.03, 0.2, 0.05, '#c9a23a', [0.19, 1.32, 0.18])
  a.box(0.03, 0.06, 0.12, '#c9a23a', [0.19, 1.43, 0.18])
  // the snail
  a.torus(0.06, 0.03, TAU, '#c98a4a', [0.2, 1.12, -0.12], [0, Math.PI / 2, 0], [5, 10])
  a.cyl(0.02, 0.03, 0.18, '#d8c8a0', [0.2, 1.06, -0.06], [Math.PI / 2, 0, 0], 5)
  return a.build()
}

/** A fox curled asleep on a mossy stump, tail wrapped round its nose. */
export function foxStump(): Built {
  const a = new Asm()
  a.cyl(0.62, 0.7, 0.55, PAL.bark, [0, 0.27, 0], 0, 10)
  a.cyl(0.6, 0.6, 0.05, '#c49a6c', [0, 0.56, 0], 0, 10)
  a.lump([0.45, 0.12, 0.3], PAL.moss, [-0.25, 0.55, 0.3], 0, 172, 1, 0.2)
  const fox = '#c8642a'
  a.tube([[0.25, 0.75, -0.05], [0.05, 0.78, -0.25], [-0.2, 0.76, -0.12], [-0.25, 0.74, 0.12]], [0.17, 0.2, 0.18, 0.15], fox, { seg: 8, steps: 3, capStart: true })
  // head tucked in, ears up
  a.blob([0.13, 0.11, 0.15], fox, [-0.18, 0.78, 0.25], 0.5, 1)
  a.cone(0.05, 0.1, '#3a2418', [-0.24, 0.9, 0.22], [0, 0, 0.3], 4)
  a.cone(0.05, 0.1, '#3a2418', [-0.12, 0.9, 0.2], [0, 0, -0.3], 4)
  a.cone(0.05, 0.12, '#f2e8dc', [-0.06, 0.74, 0.36], [Math.PI / 2, 0, 0], 5)
  // the tail curled round, white tip
  a.tube([[0.28, 0.74, 0.0], [0.3, 0.72, 0.25], [0.1, 0.72, 0.38], [-0.08, 0.73, 0.36]], [0.11, 0.13, 0.11, 0.07], fox, { seg: 7, steps: 3 })
  a.blob([0.08, 0.07, 0.08], '#f4efe8', [-0.1, 0.73, 0.36], 0, 1)
  return a.build()
}

/** Board heights of the lettered fingerpost (the sector lays one line of Text on each). */
export const FINGER_BOARDS = [2.6, 2.18, 1.76, 1.34]
/**
 * A tall fingerpost with four stacked boards facing +z; `dirs` gives each board's arrow: 1 right, -1 left,
 * 0 straight on (pointed both ends).
 */
export function fingerpost(dirs: number[]): Built {
  const a = new Asm()
  a.cyl(0.11, 0.13, 3.2, PAL.woodDk, [0, 1.6, 0], 0, 6)
  a.cone(0.15, 0.24, PAL.woodDk, [0, 3.32, 0], 0, 6)
  a.cyl(0.2, 0.24, 0.2, PAL.stoneDk, [0, 0.06, 0], 0, 8)
  FINGER_BOARDS.forEach((y, i) => {
    const d = dirs[i] ?? 0
    const cx = d * 0.18
    a.box(2.25, 0.34, 0.07, PAL.woodLt, [cx, y, 0.06])
    a.box(2.33, 0.4, 0.05, PAL.woodDk, [cx, y, 0.02])
    for (const s of d === 0 ? [-1, 1] : [d]) a.box(0.28, 0.28, 0.07, PAL.woodLt, [cx + s * 1.12, y, 0.06], [0, 0, Math.PI / 4])
  })
  return a.build()
}
