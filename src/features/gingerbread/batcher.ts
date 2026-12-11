/**
 * Draws the pieces of any number of houses (gingerbread.md §9.2): one InstancedMesh per template for every copy, so a
 * lane of seven houses costs 13 solid draws and 1 glow draw (lamp bulbs) whatever they hold. A piece's colour reaches
 * its accent vertices through the instance colour (sectors/bakery/mats.ts).
 *
 * Lines never come here (buildLine merges them into a shell), and doors, windows and chimneys only for a house whose
 * shell leaves them out (`skipFixtures` false: the editor's shell). The templates are shared and never disposed here.
 */
import * as THREE from 'three'
import { candy, plain } from '../../world/sectors/bakery/mats'
import type { HouseBody } from './format'
import { isFixture, isLineKind, keyKind, pieceFinish, pieceTint, templateKey, templatePre, type PieceGeo } from './pieces'
import { pieceMatrix } from './surfaces'

export interface BatchEntry {
  house: HouseBody
  /** House space to the batcher group's space, or null for none. */
  matrix: THREE.Matrix4 | null
  /** The house's shell already has its doors, windows, chimneys and lines (buildHouse with fixtures). */
  skipFixtures: boolean
}

export interface BatchMaterials {
  candy: THREE.Material
  plain: THREE.Material
  glow: THREE.Material
}

interface Slot {
  solid: THREE.InstancedMesh
  glow: THREE.InstancedMesh | null
}

let _glow: THREE.MeshBasicMaterial | null = null
/** Unlit HDR vertex colours, as scatter.tsx's glowMaterial (which node tests can't import). */
export function glowFallback(): THREE.MeshBasicMaterial {
  return (_glow ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
}

const M = new Float64Array(16)
const _a = new THREE.Matrix4()
const _pre = new THREE.Matrix4()
const _col = new THREE.Color()

export class PieceBatcher {
  readonly group = new THREE.Group()
  private readonly slots = new Map<number, Slot>()
  private lod: 0 | 1 | 'hidden' = 0
  private readonly mats: BatchMaterials
  private readonly lod0: Map<number, PieceGeo>
  private readonly lod1: Map<number, PieceGeo>

  constructor(lod0: Map<number, PieceGeo>, lod1: Map<number, PieceGeo>, mats: Partial<BatchMaterials> = {}) {
    this.lod0 = lod0
    this.lod1 = lod1
    this.mats = { candy: mats.candy ?? candy(), plain: mats.plain ?? plain(), glow: mats.glow ?? glowFallback() }
    this.group.name = 'gingerbread-pieces'
  }

  /** The template a piece draws with here, or -1 when it doesn't draw here. */
  private keyOf(k: number, s: number, extra: number, skipFixtures: boolean): number {
    if (isLineKind(k) || (skipFixtures && isFixture(k))) return -1
    const key = templateKey(k, s, extra)
    return this.lod0.has(key) ? key : -1
  }

  /** Draws these houses' pieces from now on (instead of the last set's). */
  set(entries: readonly BatchEntry[]): void {
    const need = new Map<number, number>()
    for (const e of entries)
      for (const p of e.house.pieces) {
        const key = this.keyOf(p[0], p[1], p[6] ?? 0, e.skipFixtures)
        if (key >= 0) need.set(key, (need.get(key) ?? 0) + 1)
      }
    for (const [key, n] of need) this.ensure(key, n)
    const fill = new Map<number, number>()
    for (const e of entries) {
      const sh = e.house.shell
      for (const p of e.house.pieces) {
        const k = p[0]
        const key = this.keyOf(k, p[1], p[6] ?? 0, e.skipFixtures)
        const slot = key >= 0 ? this.slots.get(key) : undefined
        if (!slot || !pieceMatrix(sh, p, M)) continue
        _a.fromArray(M)
        const pre = templatePre(k, p[1])
        if (pre) _a.multiply(_pre.fromArray(pre))
        if (e.matrix) _a.premultiply(e.matrix)
        const i = fill.get(key) ?? 0
        const t = pieceTint(k, p[5])
        slot.solid.setMatrixAt(i, _a)
        slot.solid.setColorAt(i, _col.setRGB(t[0], t[1], t[2]))
        slot.glow?.setMatrixAt(i, _a)
        fill.set(key, i + 1)
      }
    }
    for (const [key, slot] of this.slots) {
      const n = fill.get(key) ?? 0
      for (const mesh of this.meshes(slot)) {
        mesh.count = n
        mesh.visible = n > 0 && this.lod !== 'hidden'
        if (!n) continue
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        mesh.computeBoundingSphere()
      }
    }
  }

  /** LOD0 near, LOD1 (about a third of the triangles) far, or nothing. */
  setLod(l: 0 | 1 | 'hidden'): void {
    if (l === this.lod) return
    this.lod = l
    for (const [key, slot] of this.slots) {
      const g = l === 'hidden' ? null : (l === 1 ? this.lod1 : this.lod0).get(key)
      if (g) {
        slot.solid.geometry = g.solid
        if (slot.glow && g.glow) slot.glow.geometry = g.glow
      }
      for (const mesh of this.meshes(slot)) {
        mesh.visible = l !== 'hidden' && mesh.count > 0
        if (g && mesh.count) mesh.computeBoundingSphere()
      }
    }
  }

  /** Instances drawn, by template (tests and the census). */
  counts(): Map<number, number> {
    const out = new Map<number, number>()
    for (const [key, slot] of this.slots) if (slot.solid.count) out.set(key, slot.solid.count)
    return out
  }

  dispose(): void {
    for (const slot of this.slots.values()) this.drop(slot)
    this.slots.clear()
    this.group.removeFromParent()
  }

  private meshes(slot: Slot): THREE.InstancedMesh[] {
    return slot.glow ? [slot.solid, slot.glow] : [slot.solid]
  }

  /** Room for n copies of a template (capacity grows by powers of two). */
  private ensure(key: number, n: number): void {
    const have = this.slots.get(key)
    if (have && have.solid.instanceMatrix.count >= n) return
    const geo = (this.lod === 1 ? this.lod1 : this.lod0).get(key)
    if (!geo) return
    let cap = 8
    while (cap < n) cap *= 2
    if (have) this.drop(have)
    const solid = new THREE.InstancedMesh(geo.solid, pieceFinish(keyKind(key)) === 'candy' ? this.mats.candy : this.mats.plain, cap)
    solid.name = `gb-piece-${key}`
    solid.count = 0
    const glow = geo.glow ? new THREE.InstancedMesh(geo.glow, this.mats.glow, cap) : null
    if (glow) {
      glow.name = `gb-piece-${key}~glow`
      glow.count = 0
      this.group.add(glow)
    }
    this.group.add(solid)
    this.slots.set(key, { solid, glow })
  }

  private drop(slot: Slot): void {
    for (const mesh of this.meshes(slot)) {
      mesh.removeFromParent()
      mesh.dispose()
    }
  }
}
