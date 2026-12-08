/**
 * The Hot Springs POI (7 o'clock): an onsen garden under a cliff of snow-capped basalt columns. A waterfall
 * pours off the cliff's lip into the upper rock pool, which spills over two small falls into a cream
 * travertine pool and the big lower pool; snow monkeys soak in them and in their own pool by the cracked
 * boulders, rubber ducks drift about. On the left a raised cedar veranda holds a roofed soaking tub, a
 * washing corner, paper lanterns and the changing hut, with the two-storey ryokan behind it; on the right a
 * fenced scalding "blood pond" and an egg stall boiling onsen tamago. A boardwalk under lantern strings leads
 * in from the paved plaza and its red gate; bamboo groves, maples, snowy pines and boulders ring the pad.
 * Statics are merged into a handful of meshes; the steam is part of the sector's (see springs/poi.ts).
 *
 * POI-local frame: +Z toward the tree (the arrival side), +X toward the 8 o'clock side, ground at y = 0.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { clockPos } from '../../lib/config'
import { makePineGeometry } from '../Forest'
import { pineAtlas } from '../textures'
import { buildProp, glowMaterial, type Item, PropInstances, propMaterial, propMaterialBare } from '../sectors/scatter'
import {
  bambooFenceProp,
  bambooProp,
  basinProp,
  benchProp,
  duckProp,
  fernProp,
  jizoProp,
  lanternProp,
  lavaGeo,
  mapleProp,
  mergeAll,
  monkeyProp,
  mossProp,
  paveMaterial,
  SIGN,
  signFace,
  signMaterial,
  signProp,
  spoutProp,
  SPRING_TIME,
  stepStoneProp,
  toriiProp,
  towelRackProp,
  umbrellaProp,
  warmMaterial,
  washKitProp,
  waterMaterial,
  woodpileProp,
} from '../sectors/springs/kit'
import { POI_HOUR, POI_RYOKAN, POI_SPILLS, POI_STALL, stallToPoi } from '../sectors/springs/poi'
import { cliffColliders, cliffColumns, cliffGeo, courtyard, CRACK_COLS, garden, HUT, LEDGE_TOP, LEDGE_X, LEDGE_Z, mergeProps, placed, rockParts, ROCKS, RYOKAN, ryokanParts, stallParts, timber, waterGeos } from '../sectors/springs/poiParts'
import { FONT_DISPLAY, type HidingSpot, NameSign } from './kit'


/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'waterfall', label: 'Behind the waterfall, on the basalt ledge', x: LEDGE_X, y: LEDGE_TOP, z: LEDGE_Z },
  { id: 'boulder-crack', label: 'In the crack between the big boulders', x: 11.8, y: 0, z: -5.75 },
  { id: 'towel-rack', label: 'Under the towel rack', x: -6.8, y: 0, z: 4.2 },
]

// ---------------------------------------------------------------------------------------------------------
// Placements

const item = (x: number, z: number, ry = 0, s = 1, y = 0): Item => ({ x, y, z, ry, s })

/** POI-local point of a ryokan-local one. */
function ryokanToPoi(x: number, z: number): [number, number] {
  const c = Math.cos(POI_RYOKAN.ry), s = Math.sin(POI_RYOKAN.ry)
  return [POI_RYOKAN.x + x * c + z * s, POI_RYOKAN.z - x * s + z * c]
}
const RY_LANTERN_L = ryokanToPoi(-2.3, RYOKAN.D / 2 + 3.0)
const RY_LANTERN_R = ryokanToPoi(2.3, RYOKAN.D / 2 + 3.0)
const RY_ENGAWA = ryokanToPoi(0, RYOKAN.D / 2 + 1.3)
const RY_PLAQUE = ryokanToPoi(0, RYOKAN.D / 2 + 0.17)
const STALL_LANTERN = stallToPoi(-2.4, 3.0)
const STALL_PARASOL = stallToPoi(2.4, 2.9)
const STALL_BODY = stallToPoi(0.3, 0)
const STALL_BOARD = stallToPoi(0.3, 1.25)

const LANTERNS: Item[] = [
  item(-4.6, 31.5),
  item(4.6, 31.5),
  item(-6.4, -5.2, 0.4),
  item(6.6, -1.4, 1.1),
  item(-6.3, 9.7, 2),
  item(6.5, 9.7, 0.7),
  item(-8.4, 17),
  item(8.6, 18.5, 1.3),
  item(RY_LANTERN_L[0], RY_LANTERN_L[1], 0.3),
  item(RY_LANTERN_R[0], RY_LANTERN_R[1], 0.3),
  item(STALL_LANTERN[0], STALL_LANTERN[1], 0.2),
  item(19.2, -6.6, 0.9),
]
const BENCHES: Item[] = [item(-2.7, 9.3, Math.PI, 1, 0.3), item(2.7, 9.3, Math.PI, 1, 0.3), item(-8.2, 12.5, Math.PI / 2 + 0.3), item(17.6, 1.6, -Math.PI / 2 - 0.35)]
const JIZO: Item[] = [item(6.2, 13.2, 0.1, 0.95), item(7.0, 13.4, -0.05, 1.05), item(7.8, 13.2, 0.2, 0.9)]
const KITS: Item[] = [item(-16.4, -8.9, 0.2, 1, 0.45), item(-14.5, -8.9, -0.1, 1, 0.45), item(-12.6, -8.8, 0.1, 1, 0.45), item(-4.4, 1.8, 2.4), item(7.0, 6.6, 4.0)]
const SCREENS: Item[] = [item(-17.5, -10.3, 0, 1, 0.45), item(-14.5, -10.3, 0, 1, 0.45), item(-11.5, -10.3, 0, 1, 0.45)]
/** The blood pond's fence: bamboo panels round its far side (the near side stays open to look in). */
const POND: [number, number] = [23.5, -2.8]
const POND_FENCE: Item[] = [-80, -30, 20, 70].map((deg) => {
  const t = (deg * Math.PI) / 180
  return item(POND[0] + Math.cos(t) * 4.1, POND[1] + Math.sin(t) * 4.1, Math.atan2(-Math.cos(t), -Math.sin(t)), 1, -0.05)
})
const SIGNS: { x: number; z: number; ry: number; cell: number }[] = [
  { x: 14.9, z: 0.3, ry: -0.5, cell: SIGN.HOT_WATER },
  { x: 19.0, z: -0.6, ry: -Math.PI / 2 + 0.45, cell: SIGN.DANGER },
]
const STONES: Item[] = [
  [-3.2, -6.0],
  [-4.3, -6.9],
  [5.2, -3.2],
  [6.2, -4.5],
  [11.6, -1.3],
  [12.1, -2.5],
  [-7.6, 8.0],
  [-8.4, 9.3],
  [8.2, 10.4],
  [9.2, 9.4],
].map(([x, z], i) => item(x, z, i * 1.3, 0.9))

/** Monkeys: soaking ones bob at their pool's water line; three sit on rocks and the cliff, watching. */
type Monkey = { x: number; y: number; z: number; ry: number; soak: boolean }
function monkeys(): Monkey[] {
  const jamb = cliffColumns()
    .filter((c) => c.row === 0)
    .reduce((a, b) => (Math.abs(b.x - 2.84) < Math.abs(a.x - 2.84) ? b : a))
  return [
    { x: -1.6, y: 1.6 - 0.36, z: -8.4, ry: 0.3, soak: true },
    { x: 1.9, y: 1.6 - 0.36, z: -7.3, ry: -0.6, soak: true },
    { x: -2.6, y: 0.95 - 0.36, z: -1.8, ry: 0.9, soak: true },
    { x: 9.6, y: 0.34 - 0.36, z: 3.2, ry: 1.9, soak: true },
    { x: 11.5, y: 0.34 - 0.36, z: 4.3, ry: -2.4, soak: true },
    { x: 10.4, y: 0.34 - 0.36, z: 2.2, ry: 3.0, soak: true },
    { x: 3.4, y: 0.32 - 0.36, z: 5.2, ry: 2.6, soak: true },
    { x: 12.4, y: 4.18, z: -6.3, ry: 0.2, soak: false },
    { x: jamb.x, y: jamb.h, z: jamb.z, ry: 0.4, soak: false },
    { x: 7.5, y: 0.92, z: 6.4, ry: -2.2, soak: false },
  ]
}
const DUCKS = 3

const [WX, WZ] = clockPos(POI_HOUR)

let _pineMat: THREE.Material | null = null

export function HotSprings() {
  const built = useMemo(() => {
    const t = timber()
    const ry = ryokanParts()
    const body = mergeProps([t.body, placed(ry.body, POI_RYOKAN.x, POI_RYOKAN.z, POI_RYOKAN.ry), placed(stallParts(), POI_STALL.x, POI_STALL.z, POI_STALL.ry)])
    const roof = mergeProps([t.roof, placed(ry.roof, POI_RYOKAN.x, POI_RYOKAN.z, POI_RYOKAN.ry)])
    const w = waterGeos(POI_SPILLS)
    const faces = mergeAll(SIGNS.map((s) => signFace(s.cell, s.x + Math.sin(s.ry) * 0.04, 1.25, s.z + Math.cos(s.ry) * 0.04, s.ry)))
    return {
      rocks: buildProp(rockParts()).solid!,
      cliff: cliffGeo(),
      body,
      roof: roof.solid!,
      water: w.water,
      rims: w.rims,
      pave: courtyard(),
      faces,
      garden: garden(),
      monkeys: monkeys(),
      lava: { solid: lavaGeo(), glow: null },
      pine: makePineGeometry(7),
    }
  }, [])
  const pineMat = (_pineMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, map: pineAtlas(), roughness: 0.92 }))
  const pines = useRef<THREE.InstancedMesh>(null)
  const monkeyMesh = useRef<THREE.InstancedMesh>(null)
  const duckMesh = useRef<THREE.InstancedMesh>(null)
  const detail = useRef<THREE.Group>(null)
  const _o = useMemo(() => new THREE.Object3D(), [])

  // the one animation loop: spring time, near-only detail, the monkeys and ducks (only within 250 m)
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    SPRING_TIME.value = t
    const d2 = (camera.position.x - WX) ** 2 + (camera.position.z - WZ) ** 2
    if (detail.current) detail.current.visible = d2 < 130 * 130
    const pm = pines.current
    if (pm && !pm.userData.ready) {
      built.garden.pines.forEach((p, i) => {
        _o.position.set(p.x, p.y, p.z)
        _o.rotation.set(0, p.ry ?? 0, 0)
        _o.scale.setScalar(p.s ?? 1)
        _o.updateMatrix()
        pm.setMatrixAt(i, _o.matrix)
      })
      pm.instanceMatrix.needsUpdate = true
      pm.computeBoundingSphere()
      pm.userData.ready = true
    }
    if (d2 > 250 * 250) return
    const m = monkeyMesh.current
    if (m) {
      built.monkeys.forEach((k, i) => {
        _o.position.set(k.x, k.y + (k.soak ? 0.03 * Math.sin(t * 1.2 + i * 1.7) : 0), k.z)
        _o.rotation.set(0, k.ry + (k.soak ? 0.25 : 0.5) * Math.sin(t * (k.soak ? 0.35 : 0.22) + i * 2.3), 0)
        _o.scale.setScalar(1)
        _o.updateMatrix()
        m.setMatrixAt(i, _o.matrix)
      })
      m.instanceMatrix.needsUpdate = true
    }
    const dm = duckMesh.current
    if (dm) {
      for (let i = 0; i < DUCKS; i++) {
        const a = t * 0.07 + (i / DUCKS) * Math.PI * 2
        _o.position.set(1.2 + Math.cos(a) * (2.6 + 0.5 * Math.sin(i * 2.1)), 0.32 + 0.015 * Math.sin(t * 2 + i), 4.6 + Math.sin(a) * 1.5)
        _o.rotation.set(0, -a + 0.2 * Math.sin(t * 0.8 + i), 0)
        _o.scale.setScalar(1.3)
        _o.updateMatrix()
        dm.setMatrixAt(i, _o.matrix)
      }
      dm.instanceMatrix.needsUpdate = true
    }
  })

  const g = built.garden

  return (
    <group name="hot-springs">
      {/* merged statics */}
      <mesh name="springs-cliff" geometry={built.cliff} material={propMaterialBare()} castShadow receiveShadow />
      <mesh name="springs-rocks" geometry={built.rocks} material={propMaterial()} castShadow receiveShadow />
      <mesh name="springs-timber" geometry={built.body.solid!} material={propMaterialBare()} castShadow receiveShadow />
      <mesh name="springs-timber~glow" geometry={built.body.glow!} material={glowMaterial()} />
      <mesh name="springs-roofs" geometry={built.roof} material={propMaterial()} castShadow receiveShadow />
      <mesh name="springs-pools" geometry={built.water} material={waterMaterial()} receiveShadow />
      <mesh name="springs-rims" geometry={built.rims} material={warmMaterial()} castShadow receiveShadow />
      <mesh name="springs-courtyard" geometry={built.pave} material={paveMaterial()} receiveShadow />
      <mesh name="springs-sign-faces" geometry={built.faces} material={signMaterial()} />

      {/* big silhouettes: the gate, lanterns, trees, boulders */}
      <PropInstances name="springs-gate" prop={toriiProp()} items={[item(0, 28.2, 0, 1, -0.05)]} castShadow />
      <PropInstances name="springs-lanterns" prop={lanternProp()} items={LANTERNS} castShadow />
      <PropInstances name="springs-maples" prop={mapleProp(0)} items={g.maples[0]} castShadow />
      <PropInstances name="springs-maples-orange" prop={mapleProp(1)} items={g.maples[1]} castShadow />
      {g.bamboo.map((list, i) => (
        <PropInstances key={i} name={`springs-bamboo-${i}`} prop={bambooProp(i)} items={list} castShadow />
      ))}
      <PropInstances name="springs-boulders" prop={built.lava} items={g.boulders} castShadow />
      <instancedMesh name="springs-pines" ref={pines} args={[built.pine, pineMat, g.pines.length]} castShadow receiveShadow />
      <PropInstances name="springs-pond-fence" prop={bambooFenceProp()} items={POND_FENCE} />
      <PropInstances name="springs-screens" prop={bambooFenceProp()} items={SCREENS} />
      <PropInstances name="springs-benches" prop={benchProp()} items={BENCHES} snow={false} />
      <PropInstances name="springs-towel-rack" prop={towelRackProp()} items={[item(-6.8, 4.2, 0, 1, -0.02)]} snow={false} />
      <PropInstances name="springs-parasols" prop={umbrellaProp()} items={[item(-8.6, 13.6, 0.4, 1, -0.05), item(STALL_PARASOL[0], STALL_PARASOL[1], 1.1, 1, -0.05)]} snow={false} />
      <PropInstances name="springs-signs" prop={signProp()} items={SIGNS.map((s) => item(s.x, s.z, s.ry, 1, -0.05))} />
      <instancedMesh name="springs-monkeys" ref={monkeyMesh} args={[monkeyProp().solid!, propMaterialBare(), built.monkeys.length]} frustumCulled={false} />
      <instancedMesh name="springs-ducks" ref={duckMesh} args={[duckProp().solid!, propMaterialBare(), DUCKS]} frustumCulled={false} />

      {/* small things, shown only near */}
      <group ref={detail}>
        <PropInstances name="springs-wash-kits" prop={washKitProp()} items={KITS} snow={false} />
        <PropInstances name="springs-jizo" prop={jizoProp()} items={JIZO} />
        <PropInstances name="springs-stones" prop={stepStoneProp()} items={STONES} snow={false} />
        <PropInstances name="springs-ferns" prop={fernProp()} items={g.ferns} />
        <PropInstances name="springs-moss" prop={mossProp()} items={g.moss} />
        <PropInstances name="springs-spout" prop={spoutProp()} items={[item(12.9, 1.6, -0.9)]} snow={false} />
        <PropInstances name="springs-basin" prop={basinProp()} items={[item(-6.0, 25.0, 0.5)]} />
        <PropInstances name="springs-woodpile" prop={woodpileProp()} items={[item(-21.6, 2.4, Math.PI / 2)]} />
      </group>

      <Text font={FONT_DISPLAY} fontSize={0.22} color="#f3ead6" position={[HUT.x + 0.9, HUT.y + 2.35, HUT.z + 1.79]} anchorY="middle">
        Changing
      </Text>
      <Text font={FONT_DISPLAY} fontSize={0.34} color="#f6e6c4" position={[RY_PLAQUE[0], 3.4, RY_PLAQUE[1]]} rotation={[0, POI_RYOKAN.ry, 0]} anchorY="middle">
        Ryokan
      </Text>
      <Text font={FONT_DISPLAY} fontSize={0.26} color="#f6e6c4" position={[STALL_BOARD[0], 2.62, STALL_BOARD[1]]} rotation={[-0.12, POI_STALL.ry, 0, 'YXZ']} anchorY="middle">
        Onsen Tamago
      </Text>
      <pointLight position={[-13.5, 2.7, -4]} color="#ffc48a" intensity={16} distance={15} decay={2} />

      <RigidBody type="fixed" colliders={false}>
        {ROCKS.map((r, i) => (r.col === false ? null : <CuboidCollider key={`r${i}`} args={r.col ?? [r.s[0] * 0.78, r.s[1] * 0.78, r.s[2] * 0.78]} position={r.p} />))}
        {CRACK_COLS.map((b, i) => (
          <CuboidCollider key={`k${i}`} args={b.half} position={b.p} />
        ))}
        {cliffColliders().map((b, i) => (
          <CuboidCollider key={`c${i}`} args={b.half} position={b.pos} rotation={[0, b.yaw, 0]} />
        ))}
        {/* pool floors step up toward the falls: wade in from the front */}
        <CuboidCollider args={[4.3, 0.325, 3.15]} position={[-1.2, 0.325, -2.75]} />
        <CuboidCollider args={[3.9, 0.65, 2.95]} position={[0, 0.65, -8.55]} />
        {/* decks and railings */}
        <CuboidCollider args={[2, 0.15, 5.75]} position={[0, 0.15, 16.75]} />
        <CuboidCollider args={[5.2, 0.15, 1.35]} position={[0, 0.15, 9.85]} />
        <CuboidCollider args={[5, 0.225, 8.1]} position={[-14, 0.225, -1.9]} />
        <CuboidCollider args={[0.08, 0.5, 5.55]} position={[-2.05, 0.8, 16.75]} />
        <CuboidCollider args={[0.08, 0.5, 5.55]} position={[2.05, 0.8, 16.75]} />
        <CuboidCollider args={[1.55, 0.5, 0.08]} position={[-3.6, 0.8, 11.15]} />
        <CuboidCollider args={[1.55, 0.5, 0.08]} position={[3.6, 0.8, 11.15]} />
        <CuboidCollider args={[0.08, 0.5, 6.1]} position={[-18.95, 0.95, 0]} />
        <CuboidCollider args={[0.08, 0.5, 0.5]} position={[-18.95, 0.95, -9.4]} />
        <CuboidCollider args={[3.25, 0.5, 0.08]} position={[-15.65, 0.95, 6.15]} />
        {/* the pavilion's posts, the hut, the tub, the screens */}
        {[-17.6, -10.4].flatMap((x) => [-9.2, -1.0].map((z) => <CuboidCollider key={`p${x}${z}`} args={[0.12, 1.5, 0.12]} position={[x, 1.95, z]} />))}
        <CuboidCollider args={[2.25, 1.4, 1.75]} position={[HUT.x, HUT.y + 1.4, HUT.z]} />
        <CylinderCollider args={[0.4, 1.35]} position={[-13, 0.85, -5]} />
        <CuboidCollider args={[4.5, 1.0, 0.12]} position={[-14.5, 1.45, -10.3]} />
        {/* the towel rack's posts (the gift fits between them) */}
        <CylinderCollider args={[0.78, 0.07]} position={[-7.65, 0.78, 4.2]} />
        <CylinderCollider args={[0.78, 0.07]} position={[-5.95, 0.78, 4.2]} />
        {/* the ryokan (house and engawa) and the egg stall */}
        <CuboidCollider args={[6.4, 2.2, 4.9]} position={[POI_RYOKAN.x, 2.2, POI_RYOKAN.z]} rotation={[0, POI_RYOKAN.ry, 0]} />
        <CuboidCollider args={[6.4, 0.33, 1.0]} position={[RY_ENGAWA[0], 0.33, RY_ENGAWA[1]]} rotation={[0, POI_RYOKAN.ry, 0]} />
        <CuboidCollider args={[1.8, 1.25, 1.05]} position={[STALL_BODY[0], 1.25, STALL_BODY[1]]} rotation={[0, POI_STALL.ry, 0]} />
        {/* gate posts, lantern-string posts, lanterns, trees, boulders, fences */}
        <CylinderCollider args={[3, 0.34]} position={[-3.3, 3, 28.2]} />
        <CylinderCollider args={[3, 0.34]} position={[3.3, 3, 28.2]} />
        {[12.6, 17.2, 21.8].flatMap((z) => [-2.6, 2.6].map((x) => <CylinderCollider key={`s${x}${z}`} args={[1.5, 0.09]} position={[x, 1.5, z]} />))}
        {LANTERNS.map((l, i) => (
          <CylinderCollider key={`l${i}`} args={[1, 0.42]} position={[l.x, 1, l.z]} />
        ))}
        {[...g.maples[0], ...g.maples[1]].map((m, i) => (
          <CylinderCollider key={`m${i}`} args={[1.6, 0.34]} position={[m.x, 1.5, m.z]} />
        ))}
        {g.bamboo.flat().map((b, i) => (
          <CylinderCollider key={`b${i}`} args={[2.5, 0.85]} position={[b.x, 2.4, b.z]} />
        ))}
        {g.pines.map((p, i) => (
          <CylinderCollider key={`t${i}`} args={[3 * (p.s ?? 1), 0.6 * (p.s ?? 1)]} position={[p.x, 3 * (p.s ?? 1), p.z]} />
        ))}
        {g.boulders.map((b, i) => (
          <CylinderCollider key={`o${i}`} args={[0.5 * (b.sy ?? 1), 0.85 * (b.s ?? 1)]} position={[b.x, 0.3 * (b.sy ?? 1), b.z]} />
        ))}
        {POND_FENCE.map((f, i) => (
          <CuboidCollider key={`f${i}`} args={[1.5, 0.95, 0.1]} position={[f.x, 0.95, f.z]} rotation={[0, f.ry ?? 0, 0]} />
        ))}
        {BENCHES.map((b, i) => (
          <CuboidCollider key={`n${i}`} args={[0.95, 0.3, 0.24]} position={[b.x, b.y + 0.3, b.z]} rotation={[0, b.ry ?? 0, 0]} />
        ))}
        {SIGNS.map((s, i) => (
          <CylinderCollider key={`g${i}`} args={[0.8, 0.12]} position={[s.x, 0.8, s.z]} />
        ))}
        <CylinderCollider args={[1.15, 0.3]} position={[-8.6, 1.15, 13.6]} />
        <CylinderCollider args={[1.15, 0.3]} position={[STALL_PARASOL[0], 1.15, STALL_PARASOL[1]]} />
        <CuboidCollider args={[1.2, 0.75, 0.6]} position={[-21.6, 0.75, 2.4]} rotation={[0, Math.PI / 2, 0]} />
        <NameSign text="Hot Springs" position={[6.8, 0, 24.5]} width={4} />
      </RigidBody>
    </group>
  )
}
