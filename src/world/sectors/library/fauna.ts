/**
 * Lantern Woods critters (geometry only; LibrarySector animates them): tawny owls whose heads turn slowly,
 * red deer whose heads dip to graze (the neck pivots at the shoulder), red squirrels, an owl gliding over the
 * canopy, and the golden glow motes that drift over the ravine like fireflies.
 */
import * as THREE from 'three'
import { Asm, type Built, C, type ColorFn } from './asm'

const owlBrown = '#7a5a3c', owlDk = '#4e3a28', owlCream = '#e8dcc4'

/** An owl's body (origin at its feet): plump, cream-breasted, folded wings, tail, talons. */
export function owlBody(): Built {
  const a = new Asm()
  const breast: ColorFn = (() => {
    const b = C(owlBrown), c = C(owlCream), d = C(owlDk)
    return (p, n, out) => {
      out.copy(b)
      if (n.z > 0.35) out.lerp(c, 0.75)
      if (Math.sin(p.y * 40) > 0.6 && n.z > 0.2) out.lerp(d, 0.35)
    }
  })()
  a.blob([0.2, 0.27, 0.18], breast, [0, 0.28, 0], 0, 1, { bare: true })
  for (const s of [-1, 1]) a.blob([0.07, 0.22, 0.15], owlDk, [s * 0.17, 0.27, -0.02], [0.1, 0, s * 0.12], 1, { bare: true })
  a.box(0.14, 0.18, 0.04, owlDk, [0, 0.1, -0.15], [0.5, 0, 0], { bare: true })
  for (const s of [-1, 1]) a.box(0.05, 0.03, 0.08, '#d8a03a', [s * 0.07, 0.015, 0.06], 0, { bare: true })
  return a.build()
}

/** An owl's head (origin at the neck pivot): round, ear tufts, pale facial disc, glowing amber eyes. */
export function owlHead(): Built {
  const a = new Asm()
  a.blob([0.16, 0.14, 0.15], owlBrown, [0, 0.1, 0], 0, 1, { bare: true })
  for (const s of [-1, 1]) {
    a.cone(0.04, 0.09, owlDk, [s * 0.09, 0.24, -0.01], [0, 0, -s * 0.35], 4, { bare: true })
    a.blob([0.065, 0.07, 0.03], owlCream, [s * 0.06, 0.1, 0.12], 0, 1, { bare: true })
    a.blob(0.028, '#ffb02e', [s * 0.06, 0.11, 0.145], 0, 0, { glow: true, intensity: 1.6 })
  }
  a.cone(0.022, 0.06, '#c8963a', [0, 0.06, 0.15], [Math.PI / 2 + 0.3, 0, 0], 4, { bare: true })
  return a.build()
}

/** An owl gliding with its wings spread (origin at its centre). */
export function owlGlide(): Built {
  const a = new Asm()
  a.blob([0.2, 0.17, 0.32], owlBrown, [0, 0, 0], 0, 1, { bare: true })
  a.blob([0.15, 0.13, 0.14], owlBrown, [0, 0.05, 0.3], 0, 1, { bare: true })
  for (const s of [-1, 1]) {
    a.blob([0.62, 0.035, 0.2], owlDk, [s * 0.62, 0.04, 0.02], [0, s * 0.12, s * 0.1], 1, { bare: true })
    a.blob([0.3, 0.03, 0.15], owlCream, [s * 0.4, 0.0, 0.05], [0, s * 0.1, s * 0.1], 1, { bare: true })
  }
  a.box(0.18, 0.03, 0.22, owlDk, [0, 0, -0.35], 0, { bare: true })
  return a.build()
}

const deerTan = '#8a6243', deerDk = '#5e4130', deerPale = '#e9dccb'

/** A deer's body without its head and neck (origin at the hooves). */
export function deerBody(): Built {
  const a = new Asm()
  const coat: ColorFn = (() => {
    const t = C(deerTan), p2 = C(deerPale), d = C(deerDk)
    return (p, n, out) => {
      out.copy(t)
      if (n.y < -0.4) out.lerp(p2, 0.6)
      if (n.y > 0.7) out.lerp(d, 0.25)
      if (p.z < -0.55 && n.z < -0.4) out.lerp(p2, 0.7)
    }
  })()
  a.blob([0.3, 0.32, 0.62], coat, [0, 1.0, 0], 0, 1, { bare: true })
  for (const [x, z] of [[0.16, 0.42], [-0.16, 0.42], [0.16, -0.45], [-0.16, -0.45]]) {
    a.cyl(0.05, 0.035, 0.86, deerTan, [x, 0.5, z], 0, 5, { bare: true })
    a.cyl(0.035, 0.03, 0.08, '#2a221e', [x, 0.04, z], 0, 5, { bare: true })
  }
  a.blob([0.06, 0.1, 0.05], deerPale, [0, 1.1, -0.62], [0.4, 0, 0], 0, { bare: true })
  return a.build()
}

/** A deer's neck and head (origin at the shoulder pivot); antlers for a stag. */
export function deerHead(stag: boolean): Built {
  const a = new Asm()
  a.tube([[0, 0, 0], [0, 0.32, 0.18], [0, 0.55, 0.32]], [0.15, 0.12, 0.1], deerTan, { seg: 7, steps: 2 }, { bare: true })
  a.blob([0.11, 0.12, 0.2], deerTan, [0, 0.62, 0.45], [0.3, 0, 0], 1, { bare: true })
  a.blob([0.06, 0.06, 0.08], '#2a221e', [0, 0.55, 0.63], 0, 0, { bare: true })
  for (const s of [-1, 1]) {
    a.blob([0.04, 0.1, 0.03], deerTan, [s * 0.12, 0.76, 0.38], [0, 0, -s * 0.8], 0, { bare: true })
    a.blob(0.018, '#1a1412', [s * 0.08, 0.68, 0.52], 0, 0, { bare: true })
  }
  if (stag) {
    for (const s of [-1, 1]) {
      const b: [number, number, number] = [s * 0.06, 0.74, 0.4]
      const m: [number, number, number] = [s * 0.22, 1.0, 0.32]
      const t: [number, number, number] = [s * 0.3, 1.25, 0.2]
      a.beam(b, m, 0.022, '#d8c8a8', 4, { bare: true })
      a.beam(m, t, 0.018, '#d8c8a8', 4, { bare: true })
      a.beam(m, [s * 0.2, 1.12, 0.55], 0.015, '#d8c8a8', 4, { bare: true })
      a.beam(t, [s * 0.42, 1.38, 0.28], 0.013, '#d8c8a8', 4, { bare: true })
      a.beam(t, [s * 0.24, 1.42, 0.05], 0.013, '#d8c8a8', 4, { bare: true })
    }
  }
  return a.build()
}

/** A red squirrel sitting up, its bushy tail curled over its back (origin at its feet). */
export function squirrel(): Built {
  const a = new Asm()
  const fur = '#a4502a'
  a.blob([0.07, 0.1, 0.07], fur, [0, 0.1, 0], [0.3, 0, 0], 1, { bare: true })
  a.blob([0.055, 0.05, 0.06], fur, [0, 0.21, 0.04], 0, 1, { bare: true })
  for (const s of [-1, 1]) a.cone(0.015, 0.04, fur, [s * 0.03, 0.27, 0.03], 0, 4, { bare: true })
  a.blob([0.035, 0.05, 0.03], '#efe0c8', [0, 0.11, 0.055], 0, 0, { bare: true })
  a.tube([[0, 0.05, -0.06], [0, 0.1, -0.16], [0, 0.24, -0.15], [0, 0.3, -0.06]], [0.04, 0.06, 0.065, 0.05], fur, { seg: 6, steps: 2 }, { bare: true })
  return a.build()
}

/** A glow mote: a tiny bright golden speck (blooms). */
export function moteGeo() {
  const g = new THREE.IcosahedronGeometry(0.09, 0)
  return g
}
