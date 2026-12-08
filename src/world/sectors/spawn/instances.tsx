/**
 * Hollyberry Village's instanced families. Each family is one InstancedMesh per layer (snowy or bare solid, glow);
 * the small ones (hedges, lanterns, fences, bushes, clutter) are cut into a few bands along the sector (equal
 * numbers of items, sorted outward) and a band is hidden while the camera is farther than the family's `cull`
 * distance from its footprint. One useFrame for all of them, and only when the camera has moved.
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { glowMaterial, type Item, propMaterial, propMaterialBare } from '../scatter'
import { FAMILIES, type FamDef, type Fam, famProp } from './families'

type Chunk = { items: Item[]; x0: number; x1: number; z0: number; z1: number }

/** cut items into `n` bands of equal count along z (outward in this sector), each with its xz footprint */
function bands(items: Item[], n: number): Chunk[] {
  const sorted = [...items].sort((a, b) => a.z - b.z)
  const out: Chunk[] = []
  for (let k = 0; k < n; k++) {
    const list = sorted.slice(Math.floor((k * sorted.length) / n), Math.floor(((k + 1) * sorted.length) / n))
    if (!list.length) continue
    const c: Chunk = { items: list, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }
    for (const it of list) {
      c.x0 = Math.min(c.x0, it.x)
      c.x1 = Math.max(c.x1, it.x)
      c.z0 = Math.min(c.z0, it.z)
      c.z1 = Math.max(c.z1, it.z)
    }
    out.push(c)
  }
  return out
}

const _o = new THREE.Object3D()
const _c = new THREE.Color()
function write(mesh: THREE.InstancedMesh, items: Item[]) {
  let colored = false
  for (const it of items) if (it.color !== undefined) colored = true
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    _o.position.set(it.x, it.y, it.z)
    _o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)
    const s = it.s ?? 1
    _o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s)
    _o.updateMatrix()
    mesh.setMatrixAt(i, _o.matrix)
    if (colored) mesh.setColorAt(i, _c.set(it.color ?? '#ffffff'))
  }
  mesh.count = items.length
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
}

function Layer({ geometry, material, items, castShadow, receiveShadow, name }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: Item[]; castShadow: boolean; receiveShadow: boolean; name?: string }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    if (ref.current) write(ref.current, items)
  }, [items])
  return <instancedMesh ref={ref} name={name} args={[geometry, material, items.length]} castShadow={castShadow} receiveShadow={receiveShadow} />
}

/** Every non-merged family of the layout, culled in bands where the family asks for it. */
export function Families({ items }: { items: Partial<Record<Fam, Item[]>> }) {
  const list = useMemo(() => {
    const out: { f: Fam; def: FamDef; chunks: Chunk[] }[] = []
    for (const f of Object.keys(items) as Fam[]) {
      const def = FAMILIES[f] as FamDef
      const its = items[f]
      if (def.merge || !its?.length) continue
      const n = def.cull ? (its.length > 150 ? 4 : its.length > 55 ? 3 : its.length > 24 ? 2 : 1) : 1
      out.push({ f, def, chunks: bands(its, n) })
    }
    return out
  }, [items])
  // the culled bands: their groups (filled in by ref) and squared cull distances
  const culled = useMemo(() => {
    const out: { c: Chunk; lim: number; i: number }[] = []
    let i = 0
    for (const e of list)
      for (const c of e.chunks) {
        if (e.def.cull) out.push({ c, lim: e.def.cull * e.def.cull, i })
        i++
      }
    return out
  }, [list])
  const groups = useRef<(THREE.Group | null)[]>([])
  const last = useRef({ x: Infinity, z: Infinity })
  useFrame(({ camera }) => {
    const p = camera.position
    const l = last.current
    if ((p.x - l.x) ** 2 + (p.z - l.z) ** 2 < 1) return
    l.x = p.x
    l.z = p.z
    for (let k = 0; k < culled.length; k++) {
      const { c, lim, i } = culled[k]
      const g = groups.current[i]
      if (!g) continue
      const dx = p.x < c.x0 ? c.x0 - p.x : p.x > c.x1 ? p.x - c.x1 : 0
      const dz = p.z < c.z0 ? c.z0 - p.z : p.z > c.z1 ? p.z - c.z1 : 0
      g.visible = dx * dx + dz * dz < lim
    }
  })
  let i = 0
  return (
    <>
      {list.map(({ f, def, chunks }) => {
        const prop = famProp(f)
        const mat = def.mode === 'fold' ? propMaterial() : propMaterialBare()
        return (
          <group key={f} name={f}>
            {chunks.map((c) => {
              const k = i++
              return (
                <group key={k} ref={(g) => void (groups.current[k] = g)}>
                  {prop.solid && <Layer geometry={prop.solid} material={mat} items={c.items} castShadow={!!def.shadow} receiveShadow />}
                  {prop.glow && <Layer name={`${f}~glow`} geometry={prop.glow} material={glowMaterial()} items={c.items} castShadow={false} receiveShadow={false} />}
                </group>
              )
            })}
          </group>
        )
      })}
    </>
  )
}
