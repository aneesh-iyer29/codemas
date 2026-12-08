import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { FONT_BODY, FONT_DISPLAY, type HidingSpot } from './kit'
import { glowMaterial, InstancedProps, StaticColliders, type Item } from '../sectors/scatter'
import { candy, frost, plain, pour, pourMatte, pourTime, puff } from '../sectors/bakery/mats'
import { butterflyProp, gingerProp, mouseProp, puffGeo, songbirdProp } from '../sectors/bakery/props'
import * as P from '../sectors/bakery/poi'

/**
 * The Gingerbread Bakery: the hall with its cold brick oven, the round tower, the glowing bakehouse, and the
 * plaza in front (hot-cocoa fountain, café tables, a waving gingerbread chef), all built in
 * src/world/sectors/bakery/poi.ts as a handful of merged props. Small things inside and round the plaza are
 * drawn only within ~120 m.
 */

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'oven', label: 'Inside the cold brick oven', x: 0, y: 0.95, z: -5.1 },
  { id: 'flour-barrel', label: 'On the flour in the wide open barrel', x: 3.05, y: 0.85, z: -5.15 },
  { id: 'counter', label: 'At the end of the pastry counter', x: -1.05, y: 0.05, z: -3.1 },
]

const CAFE_COLORS = ['#ff6fa8', '#2fb3a0', '#ffbf1f']
const BIRD_COLORS = ['#ff9fc0', '#8fd3ff', '#ffe27a', '#b8f0d8', '#d9b8ff']
const FLY_COLORS = ['#ff6fa8', '#ffd23f', '#7fd3ff', '#9b6bff', '#2fd18a']
const N_SMOKE = 7
const N_MICE = 3
/** Songbird perches: x, y, z, yaw. */
const PERCH: [number, number, number, number][] = [
  [-3.85, P.RIDGE + 0.48, -2, 0.4],
  [0.55, P.RIDGE + 0.48, -2, 2.6],
  [3.85, P.RIDGE + 0.48, -2, -0.9],
  [P.SIGN.x + 1.2, 2.86, P.SIGN.z, 0.2],
  [P.CAFE[0][0], 3.15, P.CAFE[0][1], 1.0],
]
const N_FLIES = 5
/** Gingerbread folk out and about: two children (one round the fountain, one between the stalls) and a porter. */
const KID_COLORS = ['#ff6fa8', '#2fb3a0']
const KID_SCALE = [0.72, 0.8]

let cache: ReturnType<typeof makeBakery> | null = null
function makeBakery() {
  return {
    shell: P.shell(),
    roof: P.roof(),
    candy: P.candyTrim(),
    plaza: P.plaza(),
    fountain: P.fountain(),
    inside: P.inside(),
    garden: P.garden(),
    cafe: P.cafeSet(),
    arm: P.chefArm(),
    sails: P.millSails(),
    porter: P.porter(),
    colliders: P.colliders(),
    cafeItems: P.CAFE.map(([x, z, ry], i): Item => ({ x, y: 0, z, ry, color: CAFE_COLORS[i % CAFE_COLORS.length] })),
    glass: new THREE.MeshStandardMaterial({ color: '#f4fbff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false }),
  }
}

/** Where a sugar mouse is at time t (POI frame). */
function mouseAt(i: number, t: number, out: THREE.Vector3) {
  if (i === 0) {
    const a = t * 0.48
    return out.set(P.FOUNTAIN.x + Math.cos(a) * 3.15, 0, P.FOUNTAIN.z + Math.sin(a) * 3.15)
  }
  if (i === 1) {
    const a = 1 - t * 0.62
    return out.set(P.CAFE[0][0] + Math.cos(a) * 2.05, 0, P.CAFE[0][1] + Math.sin(a) * 2.05)
  }
  return out.set(Math.sin(t * 0.33) * 4.2, 0, 2.95)
}
/** The two to-and-fro walks: from (ax, az) to (bx, bz) over T s, looking at (lax, laz) at a and (lbx, lbz) at b. */
const WALKS = [
  [-7.0, 26.0, 5.4, 26.2, 34, P.STALLS[1][0], P.STALLS[1][1], P.STALLS[0][0], P.STALLS[0][1]],
  [8.1, 3.95, 0.7, 3.15, 22, P.SLEIGH.x, P.SLEIGH.z, 0, 2],
]
/** walkerAt's answer besides the position: which way the walker faces, and how briskly it's moving (0..1). */
const gait = { yaw: 0, pace: 0 }
const ease = (k: number) => k * k * (3 - 2 * k)
/**
 * Where gingerbread walker i is at time t (into out; its facing and pace into `gait`).
 * 0 circles the fountain; 1 strolls between the sweet stalls; 2 carries boxes from the sleigh to the door.
 * The two to-and-fro walkers pause at each end, turned toward what they came for.
 */
function walkerAt(i: number, t: number, out: THREE.Vector3) {
  if (i === 0) {
    const a = t * 0.26
    out.set(P.FOUNTAIN.x + Math.cos(a) * 3.75, 0, P.FOUNTAIN.z + Math.sin(a) * 3.75)
    gait.yaw = Math.atan2(-Math.sin(a), Math.cos(a))
    gait.pace = 1
    return
  }
  const w = WALKS[i - 1]
  const ax = w[0], az = w[1], bx = w[2], bz = w[3], T = w[4]
  const u = (((t + i * 7) / T) % 1 + 1) % 1
  if (u < 0.42 || (u >= 0.5 && u < 0.92)) {
    const back = u >= 0.5
    const k = back ? (u - 0.5) / 0.42 : u / 0.42
    const f = back ? 1 - ease(k) : ease(k)
    out.set(ax + (bx - ax) * f, 0, az + (bz - az) * f)
    const d = back ? -1 : 1
    gait.yaw = Math.atan2((bx - ax) * d, (bz - az) * d)
    gait.pace = Math.min(1, 6 * k * (1 - k))
    return
  }
  const atB = u < 0.5
  out.set(atB ? bx : ax, 0, atB ? bz : az)
  gait.yaw = atB ? Math.atan2(w[7] - bx, w[8] - bz) : Math.atan2(w[5] - ax, w[6] - az)
  gait.pace = 0
}
/** Where a butterfly is at time t, round the candy garden. */
function flyAt(i: number, t: number, out: THREE.Vector3) {
  const f = i * 1.3
  return out.set(
    P.GARDEN.x + Math.cos(t * 0.45 + f) * 2.6 + Math.sin(t * 1.3 + f) * 0.6,
    1.05 + Math.sin(t * 0.9 + f * 2) * 0.5 + Math.sin(t * 5 + f) * 0.12,
    P.GARDEN.z + Math.sin(t * 0.37 + f * 1.4) * 2.2,
  )
}

export function Bakery() {
  const B = useMemo(() => (cache ??= makeBakery()), [])
  const root = useRef<THREE.Group>(null)
  const near = useRef<THREE.Group>(null)
  const arm = useRef<THREE.Mesh>(null)
  const smoke = useRef<THREE.InstancedMesh>(null)
  const mice = useRef<THREE.InstancedMesh>(null)
  const birds = useRef<THREE.InstancedMesh>(null)
  const flies = useRef<THREE.InstancedMesh>(null)
  const kids = useRef<THREE.InstancedMesh>(null)
  const porter = useRef<THREE.InstancedMesh>(null)
  const sails = useRef<THREE.Mesh>(null)
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), w: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Color() }), [])

  /** `close`: the camera is near enough to see the small things (the 'bakery-near' group is shown). */
  const animate = (t: number, close: boolean) => {
    const { o, a, b } = tmp
    // oven smoke rising from the bakehouse chimney
    const sm = smoke.current
    if (sm) {
      for (let i = 0; i < N_SMOKE; i++) {
        const p = (t * 0.16 + i / N_SMOKE) % 1
        const s = (0.35 + p * 1.25) * Math.min(1, p / 0.08) * (p > 0.8 ? (1 - p) / 0.2 : 1)
        o.position.set(P.OVEN_SMOKE[0] + p * 2.4 + Math.sin(t * 0.7 + i) * 0.25, P.OVEN_SMOKE[1] + p * 5.5, P.OVEN_SMOKE[2] + p * 0.9)
        o.rotation.set(0, i, 0)
        o.scale.setScalar(Math.max(0.001, s))
        o.updateMatrix()
        sm.setMatrixAt(i, o.matrix)
      }
      sm.instanceMatrix.needsUpdate = true
    }
    if (arm.current) arm.current.rotation.z = -(0.5 + Math.sin(t * 3.2) * (0.24 + 0.12 * Math.sin(t * 0.4)))
    if (sails.current) sails.current.rotation.z = t * 0.5
    // everything below lives in the 'bakery-near' group: hidden (and left still) when the camera is far
    if (!close) return
    // gingerbread folk: a bob and a waddle in step with their pace
    for (let i = 0; i < 3; i++) {
      const im = i < 2 ? kids.current : porter.current
      if (!im) continue
      walkerAt(i, t, a)
      const step = t * 8.5 + i * 1.9
      o.position.set(a.x, Math.abs(Math.sin(step)) * 0.06 * gait.pace, a.z)
      o.rotation.set(0, gait.yaw, Math.sin(step) * 0.09 * gait.pace)
      o.scale.setScalar(i < 2 ? KID_SCALE[i] : 0.95)
      o.updateMatrix()
      im.setMatrixAt(i < 2 ? i : 0, o.matrix)
      im.instanceMatrix.needsUpdate = true
    }
    const mm = mice.current
    if (mm) {
      for (let i = 0; i < N_MICE; i++) {
        mouseAt(i, t, a)
        mouseAt(i, t + 0.05, b)
        o.position.set(a.x, Math.abs(Math.sin(t * 17 + i)) * 0.015, a.z)
        o.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z), 0)
        o.scale.setScalar(1.1)
        o.updateMatrix()
        mm.setMatrixAt(i, o.matrix)
      }
      mm.instanceMatrix.needsUpdate = true
    }
    const bd = birds.current
    if (bd) {
      for (let i = 0; i < PERCH.length; i++) {
        const p = PERCH[i]
        const hop = Math.max(0, Math.sin(t * 2.6 + i * 1.7) - 0.86) * 0.9
        o.position.set(p[0], p[1] + hop, p[2])
        o.rotation.set(0, p[3] + Math.sin(t * 0.6 + i * 2.1) * 0.7 + (Math.sin(t * 0.23 + i) > 0.7 ? 1.4 : 0), 0)
        o.scale.setScalar(1)
        o.updateMatrix()
        bd.setMatrixAt(i, o.matrix)
      }
      bd.instanceMatrix.needsUpdate = true
    }
    const fl = flies.current
    if (fl) {
      for (let i = 0; i < N_FLIES; i++) {
        flyAt(i, t, a)
        flyAt(i, t + 0.05, b)
        o.position.copy(a)
        o.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z), 0)
        o.scale.set(0.35 + 0.65 * Math.abs(Math.sin(t * 13 + i * 1.3)), 1, 1)
        o.updateMatrix()
        fl.setMatrixAt(i, o.matrix)
      }
      fl.instanceMatrix.needsUpdate = true
    }
  }

  useLayoutEffect(() => {
    birds.current && BIRD_COLORS.forEach((c, i) => birds.current!.setColorAt(i, tmp.c.set(c)))
    flies.current && FLY_COLORS.forEach((c, i) => flies.current!.setColorAt(i, tmp.c.set(c)))
    kids.current && KID_COLORS.forEach((c, i) => kids.current!.setColorAt(i, tmp.c.set(c)))
    porter.current?.setColorAt(0, tmp.c.set('#ffbf1f'))
    for (const im of [kids.current, porter.current]) if (im?.instanceColor) im.instanceColor.needsUpdate = true
    if (birds.current?.instanceColor) birds.current.instanceColor.needsUpdate = true
    if (flies.current?.instanceColor) flies.current.instanceColor.needsUpdate = true
    animate(0, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    pourTime.value = t
    if (!root.current) return
    root.current.getWorldPosition(tmp.w)
    const d2 = tmp.w.distanceToSquared(camera.position)
    const close = d2 < 120 * 120
    if (near.current) near.current.visible = close
    if (d2 < 260 * 260) animate(t, close)
  })

  return (
    <group ref={root} name="bakery">
      <mesh name="bakery-shell" geometry={B.shell.solid!} material={frost()} castShadow receiveShadow />
      {B.shell.glow && <mesh name="bakery-shell~glow" geometry={B.shell.glow} material={glowMaterial()} />}
      <mesh name="bakery-roof" geometry={B.roof.solid!} material={plain()} castShadow receiveShadow />
      <mesh name="bakery-candy" geometry={B.candy.solid!} material={candy()} castShadow receiveShadow />
      {B.candy.glow && <mesh name="bakery-candy~glow" geometry={B.candy.glow} material={glowMaterial()} />}
      <mesh name="bakery-plaza" geometry={B.plaza.solid!} material={plain()} receiveShadow />
      <mesh name="fountain" geometry={B.fountain.base.solid!} material={candy()} castShadow receiveShadow />
      <mesh name="fountain-cocoa" geometry={B.fountain.flow} material={pour()} receiveShadow />
      <mesh name="fountain-pools" geometry={B.fountain.pools} material={pourMatte()} receiveShadow />
      <group name="chef" position={[P.CHEF.x, 0, P.CHEF.z]} rotation={[0, P.CHEF.ry, 0]}>
        <mesh ref={arm} name="chef-arm" geometry={B.arm.solid!} material={frost()} position={P.CHEF_SHOULDER} castShadow />
      </group>
      <instancedMesh ref={smoke} name="air-smoke" args={[puffGeo(), puff(), N_SMOKE]} frustumCulled={false} />
      <mesh ref={sails} name="mill-sails" geometry={B.sails.solid!} material={plain()} position={P.MILL_HUB} castShadow />

      {/* the facade board and the name sign out by the path */}
      <Text font={FONT_DISPLAY} fontSize={0.3} color="#fff4dc" outlineWidth={0.012} outlineColor="#3a2414" position={[0, 3.68, 2.275]} anchorX="center" anchorY="middle" maxWidth={2.95}>
        Gingerbread Bakery
      </Text>
      {/* one line each (the board is 4.9 m wide, 1.1 m tall): the name over the tagline, never wrapping onto it */}
      <Text font={FONT_DISPLAY} fontSize={0.4} color="#fff4dc" outlineWidth={0.018} outlineColor="#4a2414" position={[P.SIGN.x, 2.37, P.SIGN.z + 0.115]} anchorX="center" anchorY="middle" whiteSpace="nowrap">
        Gingerbread Bakery
      </Text>
      <Text font={FONT_BODY} fontSize={0.19} color="#ffe6c8" position={[P.SIGN.x, 1.93, P.SIGN.z + 0.115]} anchorX="center" anchorY="middle" whiteSpace="nowrap">
        Fresh from the oven, every day
      </Text>

      <group ref={near} name="bakery-near">
        <mesh name="bakery-inside" geometry={B.inside.prop.solid!} material={plain()} receiveShadow />
        {B.inside.prop.glow && <mesh name="bakery-inside~glow" geometry={B.inside.prop.glow} material={glowMaterial()} />}
        <mesh name="bakery-glass" geometry={B.inside.glass} material={B.glass} />
        <mesh name="garden-candy" geometry={B.garden.candy.solid!} material={candy()} castShadow receiveShadow />
        <mesh name="garden-soft" geometry={B.garden.soft.solid!} material={frost()} castShadow receiveShadow />
        <InstancedProps name="cafe" geometry={B.cafe.solid!} material={candy()} items={B.cafeItems} castShadow />
        <instancedMesh ref={mice} name="mice" args={[mouseProp().solid!, plain(), N_MICE]} frustumCulled={false} castShadow />
        <instancedMesh ref={birds} name="air-songbirds" args={[songbirdProp().solid!, candy(), PERCH.length]} frustumCulled={false} />
        <instancedMesh ref={flies} name="air-butterflies" args={[butterflyProp().solid!, plain(), N_FLIES]} frustumCulled={false} />
        <instancedMesh ref={kids} name="gingerfolk" args={[gingerProp().solid!, frost(), 2]} frustumCulled={false} castShadow />
        <instancedMesh ref={porter} name="porter" args={[B.porter.solid!, frost(), 1]} frustumCulled={false} castShadow />
        {/* the chalkboard's menu */}
        <group position={[P.BOARD.x, 0, P.BOARD.z]} rotation={[0, P.BOARD.ry, 0]}>
          <group position={[0, P.BOARD_FACE.y, P.BOARD_FACE.z]} rotation={[P.BOARD_FACE.tilt, 0, 0]}>
            <Text font={FONT_DISPLAY} fontSize={0.11} color="#ffe9a8" position={[0, 0.36, 0]} anchorX="center" anchorY="middle">
              Today&apos;s Bakes
            </Text>
            <Text font={FONT_BODY} fontSize={0.072} color="#f4f4f0" position={[0, -0.04, 0]} anchorX="center" anchorY="middle" textAlign="center" lineHeight={1.55} maxWidth={0.7}>
              {'Gingerbread men\nHot cocoa\nSugar plums\nCandy-cane twists'}
            </Text>
          </group>
        </group>
      </group>

      <pointLight position={[0, 3.0, -1.8]} color="#ffb36b" intensity={30} distance={13} decay={2} />
      <StaticColliders shapes={B.colliders} />
    </group>
  )
}
