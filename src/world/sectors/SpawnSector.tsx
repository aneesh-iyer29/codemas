/**
 * The spawn sector (6 o'clock), "Hollyberry Village": the cozy Christmas village round the spawn town, in world
 * coordinates. A Grand Avenue of low lights, hedges and parterres along the spawn→tree sightline (all under 1 m),
 * cottages with glowing windows and smoking chimneys lining it, the chapel and the frozen duck pond, the Holly & Ivy
 * inn, the Christmas market and Market Row round the plaza, the wreath arch and the carousel green behind it, the toy
 * workshop, Santa's barn and the reindeer paddock, the sledding hill, the level crossing toward the Rail Valley,
 * steam vents toward the Hot Springs, and farms, a tree farm and a church on the hills behind.
 *
 * Layout: spawn/layout.ts (deterministic placement), families: spawn/families.ts, drawn by spawn/instances.tsx (one
 * InstancedMesh per layer; the small props in a few distance-culled bands). The landmarks, the buildings and the
 * families with only a handful of items are merged in world space into four static meshes: the snowy landmarks and
 * buildings (casting shadows), the other snowy one-offs, every bare part, every glow.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Text } from '@react-three/drei'
import { FONT_BODY, FONT_DISPLAY } from '../places/kit'
import { glowMaterial, propMaterial, propMaterialBare, StaticColliders } from './scatter'
import { Critters } from './spawn/critters'
import { FAMILIES, type FamDef, type Fam, famProp } from './spawn/families'
import { iceGeometry, laneGeometry } from './spawn/ground'
import { Families } from './spawn/instances'
import { type Layout, villageLayout } from './spawn/layout'

export const HOUR = 6

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _e = new THREE.Euler()
const _c = new THREE.Color()
const _y = new THREE.Vector3(0, 1, 0)

/**
 * Merge into world space: the landmark pieces and the 'shadow' families (snowy, casting shadows), the 'plain'
 * families' snowy solids, every bare part, every glow. Instance colours are baked into the vertex colours.
 */
function mergeStatic(L: Layout) {
  const shadow: THREE.BufferGeometry[] = []
  const plain: THREE.BufferGeometry[] = []
  const bare: THREE.BufferGeometry[] = []
  const glow: THREE.BufferGeometry[] = []
  const place = (g: THREE.BufferGeometry | null, out: THREE.BufferGeometry[], color?: THREE.ColorRepresentation) => {
    if (!g) return
    const c = g.clone().applyMatrix4(_m)
    const col = c.getAttribute('color')
    if (color && col) {
      _c.set(color)
      for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * _c.r, col.getY(i) * _c.g, col.getZ(i) * _c.b)
    }
    out.push(c)
  }
  for (const p of L.pieces) {
    _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(_y, p.yaw), _s.setScalar(p.s))
    place(p.built.snow, shadow)
    place(p.built.bare, bare)
    place(p.built.glow, glow)
  }
  for (const f of Object.keys(L.items) as Fam[]) {
    const def = FAMILIES[f] as FamDef
    if (!def.merge) continue
    const prop = famProp(f)
    const solid = def.mode === 'bare' ? bare : def.merge === 'shadow' ? shadow : plain
    for (const it of L.items[f]!) {
      const sc = it.s ?? 1
      _m.compose(_p.set(it.x, it.y, it.z), _q.setFromEuler(_e.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)), _s.set(it.sx ?? sc, it.sy ?? sc, it.sz ?? sc))
      place(prop.solid, solid, it.color)
      place(prop.glow, glow)
    }
  }
  const merge = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null
    const g = list.length === 1 ? list[0] : mergeGeometries(list, false)
    g.computeBoundingSphere()
    return g
  }
  return { shadow: merge(shadow), plain: merge(plain), bare: merge(bare), glow: merge(glow) }
}

export function SpawnSector() {
  const L = useMemo(() => villageLayout(), [])
  const merged = useMemo(() => mergeStatic(L), [L])
  const ground = useMemo(() => ({ lanes: laneGeometry(L.lanes, L.discs), ice: iceGeometry(L.ice) }), [L])
  const mats = useMemo(
    () => ({
      lane: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      ice: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.05, envMapIntensity: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    }),
    [],
  )
  return (
    <group>
      <Families items={L.items} />
      {merged.shadow && <mesh name="landmarks" geometry={merged.shadow} material={propMaterial()} castShadow receiveShadow />}
      {merged.plain && <mesh name="one-offs" geometry={merged.plain} material={propMaterial()} receiveShadow />}
      {merged.bare && <mesh name="landmarks-bare" geometry={merged.bare} material={propMaterialBare()} receiveShadow />}
      {merged.glow && <mesh name="landmarks~glow" geometry={merged.glow} material={glowMaterial()} />}
      <mesh name="lanes" geometry={ground.lanes} material={mats.lane} receiveShadow />
      <mesh name="ice" geometry={ground.ice} material={mats.ice} receiveShadow />
      {/* lettering mounted on the sign boards (named air-: it sits on a board face, not on the ground) */}
      <group name="air-signs">
        {L.signs.map((s, i) => (
          <Text key={i} font={s.font === 'display' ? FONT_DISPLAY : FONT_BODY} fontSize={s.size} color={s.color} outlineWidth={s.outline ? s.outline[0] : 0} outlineColor={s.outline ? s.outline[1] : '#000000'} position={[s.x, s.y, s.z]} rotation={[0, s.ry, 0]} anchorX="center" anchorY="middle" textAlign="center" maxWidth={s.maxWidth} letterSpacing={0.02}>
            {s.text}
          </Text>
        ))}
      </group>
      <StaticColliders shapes={L.shapes} />
      <Critters data={L.critters} />
    </group>
  )
}
