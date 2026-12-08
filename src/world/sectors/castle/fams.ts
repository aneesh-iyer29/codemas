/**
 * The registry of the Frost Kingdom's prop families: which prop, which material, how far it is drawn, whether it
 * casts a shadow — and whether it is `merge`d into the landmark meshes instead of being instanced (few, placed
 * by hand, never culled: one draw call fewer each).
 */
import * as THREE from 'three'
import type { Item, Prop } from '../scatter'
import * as P from './props'
import { pillarProp } from './landmarks'
import { bag, block, lump } from './geo'

export type Mat = 'ice' | 'clear' | 'snow' | 'bare'
export type FamDef = { prop: () => Prop; mat: Mat; cull?: number; cell?: number; shadow?: boolean; pulse?: boolean; merge?: boolean }

let _pillar: Prop | null = null
let _serac: Prop | null = null
const pillar = () => (_pillar ??= pillarProp())
export const serac = () =>
  (_serac ??= (() => {
    const b = bag()
    b.add(block(1, 1, 1), P.PAL.navy, { scale: [1.0, 1.5, 0.85], rot: [0.08, 0, -0.06], top: P.PAL.iceLite, flat: true })
    b.add(block(1, 1, 1), P.PAL.deep, { pos: [0.45, 0, 0.3], scale: [0.6, 1.0, 0.55], rot: [-0.1, 0.5, 0.12], top: P.PAL.white, flat: true })
    b.add(lump(1, 0, 0.2, 1.5, 9), P.PAL.glacier, { pos: [-0.3, 1.45, 0], scale: [0.55, 0.35, 0.5], top: P.PAL.white, flat: true })
    return b.prop()
  })())

export const FAMS: Record<string, FamDef> = {
  // ice, scattered
  crystalsA: { prop: P.crystalsA, mat: 'ice', cull: 230, cell: 220, pulse: true },
  crystalsB: { prop: P.crystalsB, mat: 'ice', pulse: true },
  crystalsC: { prop: P.crystalsC, mat: 'ice', shadow: true, pulse: true },
  shards1: { prop: P.shards1, mat: 'ice', cull: 200, cell: 220 },
  shards3: { prop: P.shards3, mat: 'ice', cull: 220, cell: 220 },
  shards5: { prop: P.shards5, mat: 'ice', cull: 230, cell: 320 },
  crystalTree: { prop: P.crystalTree, mat: 'ice', pulse: true },
  flowers: { prop: P.flowers, mat: 'ice', cull: 170, cell: 200, pulse: true },
  flowersBig: { prop: P.flowersBig, mat: 'ice', cull: 200, cell: 320, pulse: true },
  frostFern: { prop: P.frostFern, mat: 'ice', cull: 160, cell: 200 },
  iceShroom: { prop: P.iceShroom, mat: 'ice', cull: 170, cell: 220, pulse: true },
  iceBoulder: { prop: P.iceBoulder, mat: 'ice', shadow: true },
  lantern: { prop: P.lantern, mat: 'ice', cull: 260, cell: 220 },
  // the terraces and the royal road
  column: { prop: P.hexColumn, mat: 'ice', shadow: true },
  flagstone: { prop: P.flagstone, mat: 'clear', cull: 210, cell: 160 },
  // placed by hand: merged into the landmark meshes
  icefall: { prop: P.icefall, mat: 'ice', merge: true },
  pillar: { prop: pillar, mat: 'ice', merge: true },
  gatepost: { prop: P.gatepost, mat: 'ice', merge: true },
  wallRun: { prop: P.wallRun, mat: 'ice', merge: true },
  wallBroken: { prop: P.wallBroken, mat: 'ice', merge: true },
  wallPier: { prop: P.wallPier, mat: 'ice', merge: true },
  sculptBear: { prop: P.sculptBear, mat: 'ice', merge: true },
  sculptOwl: { prop: P.sculptOwl, mat: 'ice', merge: true },
  sculptStar: { prop: P.sculptStar, mat: 'ice', merge: true },
  sculptHare: { prop: P.sculptHare, mat: 'ice', merge: true },
  lanternPost: { prop: P.lanternPost, mat: 'ice', merge: true },
  brazier: { prop: P.brazier, mat: 'ice', merge: true },
  bench: { prop: P.bench, mat: 'ice', merge: true },
  banner: { prop: P.banner, mat: 'snow', merge: true },
  // rime trees and snow
  rimeSpire: { prop: P.rimeSpire, mat: 'snow', shadow: true },
  snowGhost: { prop: P.snowGhost, mat: 'snow', shadow: true },
  frostOak: { prop: P.frostOak, mat: 'ice', shadow: true, pulse: true },
  sastrugiA: { prop: P.sastrugiA, mat: 'bare', cull: 220, cell: 220 },
  sastrugiB: { prop: P.sastrugiB, mat: 'bare', cull: 240, cell: 320 },
  drift: { prop: P.drift, mat: 'bare', cull: 260, cell: 240 },
  driftLong: { prop: P.driftLong, mat: 'bare' },
  scree: { prop: P.scree, mat: 'snow', cull: 240, cell: 320 },
}

const _o = new THREE.Object3D()
const _t = new THREE.Color()
/** The world matrix of an instance item (as InstancedProps would draw it). */
export function itemMatrix(it: Item) {
  _o.position.set(it.x, it.y, it.z)
  _o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
  const s = it.s ?? 1
  _o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)
  _o.updateMatrix()
  return _o.matrix
}
export const itemTint = (it: Item) => (it.color === undefined ? undefined : _t.set(it.color))
