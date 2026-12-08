/**
 * Prop families of the Frost Kingdom, each built once from coloured primitives (a few variants each). Ice props
 * are drawn with mats.iceMat (glassy, self-lit), snowy ones with the shared propMaterial, glows unlit.
 * All have their base at y = 0 and face local +Z.
 */
import * as THREE from 'three'
import type { Prop } from '../scatter'
import { bag, block, box, column, cone, crystal, cyl, dome, extrude, icicles, lathe, lump, octa, plane, shard, sphere, torus } from './geo'
import { rng } from '../../shape'

export const PAL = {
  ice: '#a9dcf4',
  iceLite: '#d2effb',
  glacier: '#78c0e6',
  deep: '#2f7cc0',
  navy: '#1d5797',
  cyan: '#9eeaff',
  white: '#f0fbff',
  frost: '#eef6ff',
  silver: '#c8d4e0',
  steel: '#8c9db4',
  lilac: '#b8a8e8',
  royal: '#2a4ea8',
  gold: '#e8c25a',
  auroraG: '#7fffc0',
  violet: '#b48cff',
  flame: '#5fb8ff',
}
const PALE = ['#b9def3', '#a9d4ef', '#c6e6f7', '#9ccbea', '#cdeaf8', '#8fc3e6']

const lazy = <T,>(f: () => T) => {
  let v: T | undefined
  return () => (v ??= f())
}

// ---------------------------------------------------------------------------------------------------------
// Crystals and shards (ice material)

/** A cluster of hexagonal crystals leaning out of a common root, with a glowing seed at its heart. */
function crystalCluster(n: number, hMin: number, hMax: number, seed: number): Prop {
  const b = bag()
  const rand = rng(seed)
  for (let i = 0; i < n; i++) {
    const main = i === 0
    const a = (i / n) * Math.PI * 2 + rand() * 0.8
    const h = main ? hMax : hMin + rand() * (hMax - hMin) * 0.8
    const r = h * (0.13 + rand() * 0.05)
    const tilt = main ? rand() * 0.12 : 0.28 + rand() * 0.42
    const d = main ? 0 : r * (0.6 + rand() * 0.9)
    b.add(crystal(1, 1, 0.42, 0.9), main ? PAL.deep : PAL.navy, {
      pos: [Math.sin(a) * d, -0.15 * h, Math.cos(a) * d],
      rot: [Math.cos(a) * tilt, rand() * 1.2, -Math.sin(a) * tilt],
      scale: [r, h * 0.78, r],
      top: i % 3 === 0 ? PAL.white : PAL.cyan,
      flat: true,
    })
  }
  // a few small chips around the root
  for (let i = 0; i < 4; i++) {
    const a = rand() * Math.PI * 2, d = hMax * (0.25 + rand() * 0.2)
    b.add(crystal(1, 1, 0.5, 0.9), PAL.glacier, { pos: [Math.sin(a) * d, -0.05, Math.cos(a) * d], rot: [Math.cos(a) * 0.9, rand() * 2, -Math.sin(a) * 0.9], scale: [hMin * 0.09, hMin * 0.35, hMin * 0.09], top: PAL.white, flat: true })
  }
  b.add(octa(1, 0), PAL.cyan, { pos: [0, hMax * 0.16, 0], scale: [hMax * 0.08, hMax * 0.16, hMax * 0.08], glow: true, intensity: 2.4 })
  return b.prop()
}
export const crystalsA = lazy(() => crystalCluster(5, 0.5, 1.5, 11))
export const crystalsB = lazy(() => crystalCluster(7, 1.0, 3.0, 23))
export const crystalsC = lazy(() => crystalCluster(9, 1.6, 5.2, 37))

/** Jagged shards of ice pushing up through the snow (1–3 per variant). */
function shardGroup(seed: number, n: number): Prop {
  const b = bag()
  const rand = rng(seed)
  for (let i = 0; i < n; i++) {
    const h = i === 0 ? 1 : 0.45 + rand() * 0.45
    const a = rand() * Math.PI * 2
    const d = i === 0 ? 0 : 0.3 + rand() * 0.35
    const tilt = 0.12 + rand() * 0.45
    b.add(shard(seed + i), i === 0 ? PAL.glacier : PAL.ice, { pos: [Math.sin(a) * d, -0.08, Math.cos(a) * d], rot: [Math.cos(a) * tilt, rand() * 3, -Math.sin(a) * tilt], scale: [1, h, 1], top: PAL.white, flat: true })
  }
  return b.prop()
}
export const shards1 = lazy(() => shardGroup(3, 1))
export const shards3 = lazy(() => shardGroup(7, 3))
export const shards5 = lazy(() => shardGroup(19, 5))

// ---------------------------------------------------------------------------------------------------------
// Rime-frosted trees (snowy material: white, spiky, crystalline)

/** A three-sided open spike of hoarfrost, 1 m long, centred (scaled per use). */
const spike = lazy(() => new THREE.ConeGeometry(0.16, 1, 3, 1, true))

/** A conifer turned into a white spire of rime: stacked jagged cones with spikes of hoarfrost. */
export const rimeSpire = lazy(() => {
  const b = bag()
  const rand = rng(5)
  b.add(cyl(0.16, 0.28, 2.2, 6), '#9fb0c4', { pos: [0, 1.1, 0] })
  const tiers = 5
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1)
    const y = 1.3 + i * 1.45
    const r = 2.1 * (1 - t * 0.72)
    const h = 2.4 - t * 0.6
    b.add(cone(r, h, 7), '#c9dbee', { pos: [0, y + h / 2, 0], rot: [0, i * 0.7, 0], top: '#f7fbff', flat: true })
    const spikes = 7 - Math.floor(t * 3)
    for (let k = 0; k < spikes; k++) {
      const a = (k / spikes) * Math.PI * 2 + i * 0.9 + rand() * 0.3
      const L = r * (0.55 + rand() * 0.25)
      b.add(spike(), '#dfeaf6', { pos: [Math.sin(a) * r * 0.78, y + 0.25, Math.cos(a) * r * 0.78], rot: [Math.cos(a) * 1.9, 0, -Math.sin(a) * 1.9], scale: [1, L, 1], top: '#ffffff', flat: true })
    }
  }
  b.add(cone(0.32, 1.4, 5), '#f4f9ff', { pos: [0, 1.3 + tiers * 1.45 + 0.6, 0], flat: true })
  return b.prop()
})

/** A "snow ghost": a conifer buried in rime into a leaning, lumpy white column with a pointed crown. */
export const snowGhost = lazy(() => {
  const b = bag()
  const rand = rng(17)
  const blobs: [number, number, number, number, number][] = [
    // x, y, z, radius, detail
    [0, 1.0, 0, 1.25, 1],
    [0.12, 2.2, 0.04, 1.08, 1],
    [0.26, 3.35, 0.08, 0.9, 0],
    [0.42, 4.35, 0.12, 0.7, 0],
    [0.55, 5.2, 0.15, 0.48, 0],
    [-0.7, 1.7, 0.35, 0.62, 0],
    [0.8, 2.7, -0.25, 0.55, 0],
  ]
  blobs.forEach(([x, y, z, r, d], i) => b.add(lump(1, d, 0.26, 1.6, i + 3), i < 2 ? '#d3e2f1' : '#e6eff9', { pos: [x, y, z], scale: [r * 1.0, r * 1.45, r * 0.95], rot: [0, rand() * 3, 0], top: '#fbfdff', flat: d === 0 }))
  b.add(cone(0.34, 1.3, 5), '#f3f8ff', { pos: [0.62, 6.05, 0.17], rot: [0, 0, -0.12], flat: true })
  // bare twig tips poking out of the rime
  for (let i = 0; i < 4; i++) {
    const a = rand() * Math.PI * 2
    b.add(cone(0.05, 0.7, 4), '#7d8a9c', { pos: [Math.sin(a) * 1.0 + i * 0.1, 1.8 + i * 0.9, Math.cos(a) * 1.0], rot: [Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2] })
  }
  return b.prop()
})

/** A bare silver tree with hoarfrost crystals bristling at every branch tip. */
export const frostOak = lazy(() => {
  const b = bag()
  const rand = rng(29)
  const bark = '#aebdcf'
  b.add(cyl(0.22, 0.36, 3.2, 7), bark, { pos: [0, 1.6, 0], top: '#c9d5e3' })
  const tips: [number, number, number][] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.5
    const lean = 0.55 + rand() * 0.35
    const len = 2.1 + rand() * 1.1
    const y0 = 2.4 + rand() * 0.9
    const dx = Math.sin(a) * Math.sin(lean), dz = Math.cos(a) * Math.sin(lean), dy = Math.cos(lean)
    b.add(cyl(0.06, 0.13, len, 5), bark, { pos: [dx * len * 0.5, y0 + dy * len * 0.5, dz * len * 0.5], rot: [Math.cos(a) * lean, 0, -Math.sin(a) * lean], top: '#d3dde9' })
    const tx = dx * len, ty = y0 + dy * len, tz = dz * len
    tips.push([tx, ty, tz])
    // a twig fork
    const a2 = a + 0.7, l2 = len * 0.45
    b.add(cyl(0.035, 0.06, l2, 4), bark, { pos: [tx * 0.6 + Math.sin(a2) * l2 * 0.4, y0 + dy * len * 0.6 + l2 * 0.35, tz * 0.6 + Math.cos(a2) * l2 * 0.4], rot: [Math.cos(a2) * 0.9, 0, -Math.sin(a2) * 0.9] })
    tips.push([tx * 0.6 + Math.sin(a2) * l2 * 0.8, y0 + dy * len * 0.6 + l2 * 0.7, tz * 0.6 + Math.cos(a2) * l2 * 0.8])
  }
  tips.forEach(([x, y, z], i) => {
    for (let k = 0; k < 2; k++) {
      const a = rand() * Math.PI * 2, tilt = 0.35 + rand() * 0.6
      b.add(crystal(1, 1, 0.45, 0.85, 5), k ? PAL.glacier : PAL.deep, { pos: [x, y - 0.1, z], rot: [Math.cos(a) * tilt, rand() * 2, -Math.sin(a) * tilt], scale: [0.09, 0.45 + rand() * 0.35, 0.09], top: PAL.white, flat: true })
    }
    if (i % 3 === 0) b.add(octa(0.07), PAL.cyan, { pos: [x, y + 0.2, z], glow: true, intensity: 2 })
  })
  return b.prop()
})

/** A young tree whose leaves are blue glass crystals (ice material + glowing tips). */
export const crystalTree = lazy(() => {
  const b = bag()
  const rand = rng(41)
  b.add(cyl(0.09, 0.16, 1.8, 6), '#7fa6c8', { pos: [0, 0.9, 0], top: '#a9cce6' })
  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2
    const d = 0.3 + rand() * 0.6
    const y = 1.6 + rand() * 1.3
    const tilt = 0.3 + rand() * 0.6
    const h = 0.6 + rand() * 0.7
    b.add(crystal(1, 1, 0.45, 0.85), PAL.deep, { pos: [Math.sin(a) * d, y, Math.cos(a) * d], rot: [Math.cos(a) * tilt, rand() * 2, -Math.sin(a) * tilt], scale: [0.14, h, 0.14], top: PAL.cyan, flat: true })
  }
  b.add(crystal(1, 1, 0.5, 0.85), PAL.deep, { pos: [0, 2.2, 0], scale: [0.18, 1.5, 0.18], top: PAL.white, flat: true })
  b.add(octa(0.2), PAL.cyan, { pos: [0, 2.6, 0], glow: true, intensity: 1.8 })
  return b.prop()
})

// ---------------------------------------------------------------------------------------------------------
// Snow shapes (snowy material)

/** A ridge of wind-carved snow along local Z: sharp crest, gentle windward face, steep lee face. */
function ridgeGeo(L: number, W: number, H: number, crest: number, seg = 6) {
  const pos: number[] = []
  const col: number[] = []
  const pts: [number, number, number][][] = []
  for (let i = 0; i <= seg; i++) {
    const t = i / seg
    const s = Math.sin(Math.PI * t)
    const h = H * Math.pow(s, 0.7), w = W * Math.pow(s, 0.5)
    const z = (t - 0.5) * L
    pts.push([
      [-w * 0.5, 0, z],
      [crest * w, h, z],
      [w * 0.5, 0, z],
    ])
  }
  // polished white on the windward face; the lee stays pale and clean, only a lilac breath at its foot
  const wBase = new THREE.Color('#eef4fc'), wCrest = new THREE.Color('#f8fbff'), lCrest = new THREE.Color('#e4f0fc'), lBase = new THREE.Color('#d8d0f4')
  const put = (c: THREE.Color) => col.push(c.r, c.g, c.b)
  for (let i = 0; i < seg; i++) {
    const a = pts[i], c = pts[i + 1]
    // windward (-X) face, then lee (+X) face
    pos.push(...a[0], ...a[1], ...c[0], ...c[0], ...a[1], ...c[1])
    for (const k of [wBase, wCrest, wBase, wBase, wCrest, wCrest]) put(k)
    pos.push(...a[1], ...a[2], ...c[1], ...c[1], ...a[2], ...c[2])
    for (const k of [lCrest, lBase, lCrest, lCrest, lBase, lBase]) put(k)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}
/** A patch of sastrugi: several parallel wind ridges (along local Z = the wind). */
function sastrugiPatch(seed: number, n: number): Prop {
  const rand = rng(seed)
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < n; i++) {
    const L = 2.2 + rand() * 3.4
    const g = ridgeGeo(L, 0.55 + rand() * 0.45, 0.16 + rand() * 0.22, 0.08)
    g.translate((i - (n - 1) / 2) * (0.9 + rand() * 0.5), -0.03, (rand() - 0.5) * 2.2)
    parts.push(g)
  }
  const b = bag()
  for (const g of parts) b.add(g, '#ffffff')
  // bag.add re-colours; restore the two-tone faces by building from raw parts instead
  const out = b.prop()
  if (out.solid) {
    const merged = out.solid
    let o = 0
    const col = merged.attributes.color as THREE.BufferAttribute
    for (const g of parts) {
      const c = g.attributes.color as THREE.BufferAttribute
      for (let i = 0; i < c.count; i++) col.setXYZ(o + i, c.getX(i), c.getY(i), c.getZ(i))
      o += c.count
    }
  }
  return out
}
export const sastrugiA = lazy(() => sastrugiPatch(5, 5))
export const sastrugiB = lazy(() => sastrugiPatch(9, 7))

/** A wind-sculpted drift with an overhanging cornice on its lee side (+X). */
export const drift = lazy(() => {
  const b = bag()
  b.add(dome(1, 10, 3), '#c9def3', { scale: [2.6, 0.5, 1.3], top: '#eef6fe' })
  b.add(dome(1, 8, 3), '#d3e5f6', { pos: [1.4, 0, 0.15], scale: [1.5, 0.66, 1.0], top: '#f6faff' })
  // the cornice lip, curling over the lee
  b.add(sphere(1, 8, 3), '#e6f1fd', { pos: [2.3, 0.52, 0.15], scale: [0.8, 0.12, 0.95], rot: [0, 0, -0.35] })
  return b.prop()
})
export const driftLong = lazy(() => {
  const b = bag()
  b.add(dome(1, 12, 4), '#c6dcf2', { scale: [5.6, 0.45, 1.5], top: '#eef6fe' })
  b.add(dome(1, 9, 4), '#d1e3f5', { pos: [2.2, 0, -0.3], scale: [2.0, 0.62, 1.1], top: '#f6faff' })
  b.add(dome(1, 9, 4), '#d1e3f5', { pos: [-2.6, 0, 0.3], scale: [1.6, 0.52, 0.95], top: '#f6faff' })
  return b.prop()
})

// ---------------------------------------------------------------------------------------------------------
// Little glowing things

/** A patch of crystal flowers: glass petals around a glowing heart (white, tinted per instance). */
function flowerPatch(seed: number, n: number): Prop {
  const b = bag()
  const rand = rng(seed)
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, d = i === 0 ? 0 : 0.25 + rand() * 0.9
    const x = Math.sin(a) * d, z = Math.cos(a) * d
    const h = 0.22 + rand() * 0.3
    b.add(cyl(0.012, 0.02, h, 3, true), '#b8e6dc', { pos: [x, h / 2, z] })
    // a glass star of a flower head (one flattened, twisted octahedron), its heart glowing
    b.add(octa(1, 0), '#e2f6ff', { pos: [x, h + 0.03, z], rot: [0.25, rand() * 3, 0.15], scale: [0.12, 0.05, 0.12], flat: true })
    b.add(octa(1, 0), '#ffffff', { pos: [x, h + 0.05, z], scale: 0.04, glow: true, intensity: 2.6 })
  }
  return b.prop()
}
export const flowers = lazy(() => flowerPatch(13, 6))
export const flowersBig = lazy(() => flowerPatch(31, 10))

/** A carved ice lantern with a glowing heart, on a small snow mound. */
export const lantern = lazy(() => {
  const b = bag()
  b.add(dome(1, 10, 4), '#e6f0fa', { scale: [0.55, 0.18, 0.55] })
  b.add(block(0.5, 0.1, 0.5), PAL.ice, { pos: [0, 0.08, 0] })
  for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) b.add(block(0.09, 0.5, 0.09), PAL.glacier, { pos: [x, 0.16, z], top: PAL.iceLite })
  b.add(block(0.56, 0.08, 0.56), PAL.ice, { pos: [0, 0.66, 0] })
  b.add(cone(0.26, 0.26, 4), PAL.iceLite, { pos: [0, 0.87, 0], rot: [0, Math.PI / 4, 0], flat: true })
  b.add(block(0.32, 0.4, 0.32), '#bfeaff', { pos: [0, 0.2, 0], glow: true, intensity: 1.35 })
  b.add(octa(0.07), '#ffffff', { pos: [0, 0.42, 0], glow: true, intensity: 3 })
  return b.prop()
})
/** A tall lantern post of ice (paths, the skating lane). */
export const lanternPost = lazy(() => {
  const b = bag()
  b.add(column(0.18, 1.6, 6, 0.75), PAL.glacier, { top: PAL.iceLite, flat: true })
  b.add(column(0.3, 0.12, 6), PAL.ice, { pos: [0, 1.6, 0], flat: true })
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2
    b.add(block(0.05, 0.42, 0.05), PAL.glacier, { pos: [Math.sin(a) * 0.22, 1.72, Math.cos(a) * 0.22] })
  }
  b.add(cone(0.34, 0.4, 6), PAL.iceLite, { pos: [0, 2.34, 0], flat: true })
  b.add(octa(0.06), PAL.cyan, { pos: [0, 2.62, 0], glow: true, intensity: 2.5 })
  b.add(cyl(0.18, 0.18, 0.38, 6), '#c4ecff', { pos: [0, 1.92, 0], glow: true, intensity: 1.5 })
  return b.prop()
})

/** Blue-flame brazier: silver bowl on a carved ice pedestal (the flame is its own flickering prop). */
export const brazier = lazy(() => {
  const b = bag()
  b.add(column(0.36, 0.2, 6), PAL.ice, { flat: true })
  b.add(column(0.2, 0.75, 6, 0.8), PAL.glacier, { pos: [0, 0.2, 0], top: PAL.iceLite, flat: true })
  b.add(lathe('bowl', [[0.08, 0], [0.42, 0.08], [0.55, 0.3], [0.5, 0.33], [0.38, 0.12], [0, 0.1]], 12), PAL.silver, { pos: [0, 0.92, 0] })
  b.add(torus(0.53, 0.035, 5, 16), '#e9eef5', { pos: [0, 1.24, 0], rot: [Math.PI / 2, 0, 0] })
  b.add(cyl(0.4, 0.4, 0.06, 10), '#bfe8ff', { pos: [0, 1.08, 0], glow: true, intensity: 2 })
  return b.prop()
})
export const BRAZIER_FLAME_Y = 1.08
/** A flame, base at y = 0, ~1 m tall (drawn with mats.flameMat). */
export const flame = lazy(() => {
  const b = bag()
  b.add(sphere(1, 8, 6), '#9fdcff', { pos: [0, 0.18, 0], scale: [0.3, 0.26, 0.3], glow: true, intensity: 2.6 })
  b.add(cone(1, 1, 7), '#3f8fff', { pos: [0, 0.6, 0], scale: [0.28, 0.85, 0.28], glow: true, intensity: 2.4, top: '#1f52d0' })
  b.add(cone(1, 1, 6), '#e6f6ff', { pos: [0, 0.42, 0], scale: [0.14, 0.55, 0.14], glow: true, intensity: 3.4 })
  return b.prop()
})

// ---------------------------------------------------------------------------------------------------------
// Royal things (snowy material)

/** A frozen royal banner on a silver pole: blue cloth with silver trim and a snowflake, icicles at the hem. */
export const banner = lazy(() => {
  const b = bag()
  b.add(cyl(0.06, 0.08, 4.6, 6), PAL.silver, { pos: [0, 2.3, 0], top: '#eef3f8' })
  b.add(cone(0.1, 0.4, 6), '#eef3f8', { pos: [0, 4.8, 0] })
  b.add(octa(0.09), PAL.cyan, { pos: [0, 5.08, 0], glow: true, intensity: 2.2 })
  b.add(cyl(0.035, 0.035, 1.4, 5), PAL.silver, { pos: [0.62, 4.35, 0], rot: [0, 0, Math.PI / 2] })
  // the cloth: slightly bowed (three panels), hanging stiff with frost
  const w = 1.15, h = 2.3
  for (let i = 0; i < 3; i++) {
    const x = 0.62 + (i - 1) * (w / 3)
    b.add(box(w / 3 + 0.01, h, 0.05), PAL.royal, { pos: [x, 4.32 - h / 2, Math.cos((i - 1) * 1.1) * 0.06 - 0.03], rot: [0.04, (i - 1) * 0.18, 0], top: '#3a62c4' })
  }
  b.add(box(w + 0.06, 0.12, 0.08), '#e4ecf5', { pos: [0.62, 4.3, 0] })
  b.add(box(0.07, h - 0.1, 0.07), '#e4ecf5', { pos: [0.62 - w / 2, 4.32 - h / 2, 0.02] })
  b.add(box(0.07, h - 0.1, 0.07), '#e4ecf5', { pos: [0.62 + w / 2, 4.32 - h / 2, 0.02] })
  // a swallowtail hem
  b.add(extrude('hem', [[-w / 2, 0], [w / 2, 0], [w / 2, -0.45], [0, -0.12], [-w / 2, -0.45]], 0.05), PAL.royal, { pos: [0.62, 4.32 - h, 0] })
  // the snowflake emblem
  for (let k = 0; k < 3; k++) b.add(box(0.07, 0.62, 0.03), '#f2f6fb', { pos: [0.62, 3.25, 0.05], rot: [0, 0, (k * Math.PI) / 3] })
  b.add(octa(0.1), '#ffffff', { pos: [0.62, 3.25, 0.06] })
  icicles(b, [0.62 - w / 2, 4.32 - h - 0.1, 0.02], [0.62 + w / 2, 4.32 - h - 0.1, 0.02], 6, 0.32, 3, PAL.iceLite, 0.04)
  return b.prop()
})

/** A bench carved from one block of ice. */
export const bench = lazy(() => {
  const b = bag()
  b.add(block(0.32, 0.42, 0.5), PAL.glacier, { pos: [-0.75, 0, 0], top: PAL.ice, flat: true })
  b.add(block(0.32, 0.42, 0.5), PAL.glacier, { pos: [0.75, 0, 0], top: PAL.ice, flat: true })
  b.add(block(2.0, 0.14, 0.6), PAL.ice, { pos: [0, 0.42, 0], top: PAL.iceLite, flat: true })
  b.add(block(2.0, 0.55, 0.12), PAL.ice, { pos: [0, 0.56, -0.26], rot: [-0.12, 0, 0], top: PAL.iceLite, flat: true })
  for (const x of [-1.0, 1.0]) b.add(sphere(0.12, 8, 6), PAL.iceLite, { pos: [x, 0.6, 0.18] })
  return b.prop()
})

/** Old walls of stacked ice blocks: an intact run, a broken run, a lone pier. */
function iceWall(seed: number, len: number, courses: number, broken: number): Prop {
  const b = bag()
  const rand = rng(seed)
  const ch = 0.62
  for (let k = 0; k < courses; k++) {
    const n = Math.round(len / 1.15)
    const bl = len / n
    const off = k % 2 ? bl / 2 : 0
    for (let i = 0; i < n + (k % 2); i++) {
      const x0 = -len / 2 + i * bl - off
      const a = Math.max(-len / 2, x0), c = Math.min(len / 2, x0 + bl)
      if (c - a < 0.3) continue
      const keep = 1 - broken * (k / courses) * (0.4 + Math.abs((a + c) / len) * 1.4)
      if (rand() > keep) continue
      b.add(box(c - a - 0.05, ch - 0.05, 0.85), PALE[Math.floor(rand() * PALE.length)], { pos: [(a + c) / 2, ch * (k + 0.5), (rand() - 0.5) * 0.06], rot: [0, (rand() - 0.5) * 0.04, 0], flat: true })
    }
  }
  if (broken > 0)
    for (let i = 0; i < 3; i++) b.add(box(0.9, 0.55, 0.8), PALE[i % PALE.length], { pos: [(rand() - 0.5) * len, 0.22, 0.9 + rand() * 0.6], rot: [rand() * 0.5, rand() * 2, rand() * 0.6], flat: true })
  return b.prop()
}
export const wallRun = lazy(() => iceWall(3, 4.6, 3, 0))
export const wallBroken = lazy(() => iceWall(8, 4.6, 3, 0.8))
export const wallPier = lazy(() => {
  const b = bag()
  b.add(block(1.3, 2.6, 1.3), PAL.ice, { top: PAL.iceLite, flat: true })
  b.add(block(1.55, 0.3, 1.55), PAL.glacier, { pos: [0, 2.6, 0], flat: true })
  b.add(crystal(1, 1, 0.5, 0.9), PAL.deep, { pos: [0, 2.85, 0], scale: [0.35, 0.9, 0.35], top: PAL.cyan, flat: true })
  return b.prop()
})

/** Little ice sculptures dotted about: a sitting bear, an owl on a plinth, a snowflake medallion, a hare. */
export const sculptBear = lazy(() => {
  const b = bag()
  b.add(block(1.4, 0.5, 1.4), PAL.glacier, { top: PAL.ice, flat: true })
  b.add(sphere(1, 10, 8), PAL.ice, { pos: [0, 1.2, 0], scale: [0.72, 0.85, 0.65], top: PAL.iceLite })
  b.add(sphere(1, 10, 8), PAL.ice, { pos: [0, 2.15, 0.12], scale: 0.42, top: PAL.iceLite })
  b.add(sphere(1, 8, 6), PAL.ice, { pos: [0, 2.05, 0.5], scale: [0.18, 0.15, 0.2] })
  for (const x of [-0.3, 0.3]) b.add(sphere(1, 8, 6), PAL.ice, { pos: [x, 2.5, 0.05], scale: 0.12 })
  for (const x of [-0.42, 0.42]) b.add(sphere(1, 8, 6), PAL.ice, { pos: [x, 0.75, 0.4], scale: [0.2, 0.22, 0.36] })
  return b.prop()
})
export const sculptOwl = lazy(() => {
  const b = bag()
  b.add(column(0.45, 1.1, 6), PAL.glacier, { top: PAL.ice, flat: true })
  b.add(sphere(1, 10, 8), PAL.ice, { pos: [0, 1.65, 0], scale: [0.38, 0.55, 0.36], top: PAL.iceLite })
  b.add(sphere(1, 10, 8), PAL.ice, { pos: [0, 2.28, 0.02], scale: 0.3, top: PAL.iceLite })
  for (const x of [-0.16, 0.16]) b.add(cone(0.07, 0.22, 4), PAL.ice, { pos: [x, 2.58, 0], flat: true })
  for (const x of [-0.11, 0.11]) b.add(sphere(0.07, 6, 5), PAL.cyan, { pos: [x, 2.32, 0.26], glow: true, intensity: 1.6 })
  return b.prop()
})
export const sculptStar = lazy(() => {
  const b = bag()
  b.add(column(0.5, 0.9, 6), PAL.glacier, { top: PAL.ice, flat: true })
  for (let k = 0; k < 3; k++) b.add(box(0.16, 2.0, 0.16), PAL.ice, { pos: [0, 2.0, 0], rot: [0, 0, (k * Math.PI) / 3], top: PAL.iceLite, flat: true })
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2
    b.add(box(0.1, 0.5, 0.1), PAL.ice, { pos: [Math.sin(a) * 0.62, 2.0 + Math.cos(a) * 0.62, 0], rot: [0, 0, -a + 0.6], flat: true })
    b.add(box(0.1, 0.5, 0.1), PAL.ice, { pos: [Math.sin(a) * 0.62, 2.0 + Math.cos(a) * 0.62, 0], rot: [0, 0, -a - 0.6], flat: true })
  }
  b.add(octa(0.16), PAL.cyan, { pos: [0, 2.0, 0], glow: true, intensity: 2 })
  return b.prop()
})
export const sculptHare = lazy(() => {
  const b = bag()
  b.add(block(0.9, 0.35, 0.9), PAL.glacier, { top: PAL.ice, flat: true })
  b.add(sphere(1, 10, 8), PAL.ice, { pos: [0, 0.75, -0.05], scale: [0.36, 0.42, 0.45], top: PAL.iceLite })
  b.add(sphere(1, 10, 8), PAL.ice, { pos: [0, 1.22, 0.22], scale: 0.22 })
  for (const x of [-0.08, 0.08]) b.add(sphere(1, 6, 5), PAL.ice, { pos: [x, 1.62, 0.16], scale: [0.06, 0.26, 0.04], rot: [-0.25, 0, x * 2] })
  return b.prop()
})

// ---------------------------------------------------------------------------------------------------------
// Terrain dressing (ice material)

/** A hexagonal ice column for the terrace faces, 1 m across and 1 m tall (scaled per instance; open bottom). */
export const hexColumn = lazy(() => {
  const b = bag()
  b.add(hexBody(), PAL.navy, { top: PAL.glacier, flat: true })
  b.add(hexTop(), '#9fd6f2', { pos: [0, 1, 0] })
  return b.prop()
})
/** A flat hexagonal flagstone of ice (the royal road), 1.1 m across. */
export const flagstone = lazy(() => {
  const b = bag()
  b.add(hexBody(), '#9cc8e4', { scale: [0.53, 0.1, 0.53], top: '#d8eefa', flat: true })
  b.add(hexTop(), '#ffffff', { pos: [0, 0.1, 0], scale: [0.53, 1, 0.53] })
  return b.prop()
})
function hexBody() {
  return cachedGeo('hexBody', () => {
    const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true)
    g.translate(0, 0.5, 0)
    return g
  })
}
function hexTop() {
  return cachedGeo('hexTop', () => {
    const g = new THREE.CircleGeometry(0.5, 6)
    g.rotateX(-Math.PI / 2)
    g.rotateY(Math.PI / 2)
    return g
  })
}
const geoCache = new Map<string, THREE.BufferGeometry>()
function cachedGeo(key: string, f: () => THREE.BufferGeometry) {
  let g = geoCache.get(key)
  if (!g) geoCache.set(key, (g = f()))
  return g
}

/** A frozen waterfall: a bundle of icicle columns hanging from a lip (base at y = 0, ~1 m tall). */
export const icefall = lazy(() => {
  const b = bag()
  const rand = rng(53)
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.12 + (rand() - 0.5) * 0.05
    const len = 0.55 + rand() * 0.45
    b.add(cone(1, 1, 6), PAL.ice, { pos: [x, 1 - len / 2, (rand() - 0.5) * 0.08], rot: [Math.PI, rand() * 3, 0], scale: [0.07 + rand() * 0.05, len, 0.07], top: PAL.white })
  }
  b.add(block(1.2, 0.22, 0.3), PAL.iceLite, { pos: [0, 0.9, 0], flat: true })
  b.add(dome(1, 10, 4), PAL.ice, { scale: [0.65, 0.18, 0.35] })
  return b.prop()
})

/** A glacial erratic: a faceted boulder of old blue ice, half sunk in the snow. */
export const iceBoulder = lazy(() => {
  const b = bag()
  b.add(lump(1, 1, 0.24, 1.3, 21), PAL.navy, { pos: [0, 0.35, 0], scale: [1.25, 0.95, 1.0], rot: [0.3, 0.4, 0.1], top: PAL.glacier, flat: true })
  b.add(lump(1, 0, 0.2, 1.6, 23), PAL.deep, { pos: [0.95, 0.15, 0.45], scale: [0.6, 0.5, 0.55], top: PAL.ice, flat: true })
  b.add(dome(1, 9, 3), '#e2eefa', { pos: [-0.1, 1.05, 0], scale: [0.75, 0.22, 0.6] })
  return b.prop()
})
/** Frost ferns: feathery blades of hoarfrost fanning out of the snow (ground cover). */
export const frostFern = lazy(() => {
  const b = bag()
  const rand = rng(71)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.4
    const d = 0.15 + rand() * 0.45
    const h = 0.28 + rand() * 0.3
    b.add(octa(1, 0), i % 3 ? '#e4f4ff' : '#bfe6fb', { pos: [Math.sin(a) * d, h * 0.5, Math.cos(a) * d], rot: [Math.cos(a) * 0.7, a, -Math.sin(a) * 0.7], scale: [0.025, h, 0.11], flat: true })
  }
  return b.prop()
})
/** Glass mushrooms with glowing gills, in a little ring (they grow under the rime trees). */
export const iceShroom = lazy(() => {
  const b = bag()
  const rand = rng(83)
  for (let i = 0; i < 4; i++) {
    const a = rand() * Math.PI * 2, d = i ? 0.25 + rand() * 0.35 : 0
    const h = i ? 0.18 + rand() * 0.16 : 0.42
    const r = i ? 0.1 + rand() * 0.06 : 0.22
    const x = Math.sin(a) * d, z = Math.cos(a) * d
    b.add(cyl(r * 0.25, r * 0.32, h, 5, true), '#dff3ff', { pos: [x, h / 2, z] })
    b.add(dome(r, 9, 3), '#cbeaff', { pos: [x, h, z], scale: [1, 0.6, 1], top: '#f4fbff' })
    b.add(cyl(r * 0.95, r * 0.95, 0.02, 9), '#ffffff', { pos: [x, h - 0.005, z], glow: true, intensity: 2.2 })
  }
  return b.prop()
})
/** The kingdom's gateposts: a tall hexagonal ice obelisk crowned with a great crystal. */
export const gatepost = lazy(() => {
  const b = bag()
  b.add(column(1.05, 0.45, 6), PAL.deep, { top: PAL.glacier, flat: true })
  b.add(column(0.8, 0.3, 6), PAL.glacier, { pos: [0, 0.45, 0], flat: true })
  b.add(column(0.62, 4.0, 6, 0.82), PAL.navy, { pos: [0, 0.75, 0], top: PAL.glacier, flat: true })
  b.add(column(0.78, 0.32, 6), PAL.ice, { pos: [0, 4.75, 0], flat: true })
  b.add(crystal(1, 1, 0.5, 0.9), PAL.deep, { pos: [0, 5.0, 0], scale: [0.42, 1.7, 0.42], top: PAL.white, flat: true })
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4
    b.add(crystal(1, 1, 0.5, 0.9), PAL.navy, { pos: [Math.sin(a) * 0.3, 4.95, Math.cos(a) * 0.3], rot: [Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55], scale: [0.2, 0.9, 0.2], top: PAL.cyan, flat: true })
  }
  b.add(octa(1), PAL.cyan, { pos: [0, 5.75, 0], scale: [0.2, 0.45, 0.2], glow: true, intensity: 2.6 })
  icicles(b, [-0.72, 4.74, 0.45], [0.72, 4.74, 0.45], 5, 0.4, 5, PAL.iceLite, 0.05)
  icicles(b, [-0.72, 4.74, -0.45], [0.72, 4.74, -0.45], 5, 0.4, 6, PAL.iceLite, 0.05)
  return b.prop()
})

/** Pink-grey granite scree (the border toward Rushmore). */
export const scree = lazy(() => {
  const b = bag()
  const rand = rng(61)
  for (let i = 0; i < 5; i++) {
    const a = rand() * Math.PI * 2, d = i ? 0.6 + rand() * 0.8 : 0
    const s = i ? 0.25 + rand() * 0.25 : 0.55
    b.add(lump(1, i ? 0 : 1, 0.3, 1.8, i + 11), i % 2 ? '#a99297' : '#b8a2a6', { pos: [Math.sin(a) * d, s * 0.35, Math.cos(a) * d], scale: [s * 1.2, s * 0.8, s], rot: [0, rand() * 3, 0], top: '#c9b8bb', flat: true })
  }
  return b.prop()
})

export { PALE, plane }
