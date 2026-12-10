/**
 * Sector 2's POI: the house at the bottom of the hill (from the ending of *The Giver*), a red cottage deep in snow
 * with every window glowing, strings of coloured lights twinkling along its eaves, porch and picket fence, a lit fir
 * and a snowman in the yard; through the open door one cosy room with a fire, the decorated tree, an armchair, a
 * lamp-lit table, a rug, shelves and a window seat. Round it, as its neighbours, the old mill farm: the stone mill and
 * its frozen waterwheel, the race, the granary, the cart shed, the hen house, the donkey's paddock.
 * The geometry is built once (src/world/sectors/mill/poi.ts, house.ts) into a few merged meshes.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { Detail, FONT_BODY, FONT_DISPLAY, type HidingSpot } from './kit'
import { registerSpotReach } from '../../activity/prompts'
import { type ColliderDef, FixedColliders, glowMaterial, propMaterial, propMaterialBare } from '../sectors/scatter'
import type { Built } from '../sectors/mill/asm'
import { buildPoi, INTERIOR, inInterior, type PShape } from '../sectors/mill/poi'
import { HOUSE, HOUSE_SPOTS } from '../sectors/mill/house'
import { decalMaterial, glassMaterial, iceMaterial, puffGeometry, smokeMaterial, twinkleMaterial, twinkleTime, updateSmoke } from '../sectors/mill/mats'

const at = (p: readonly number[]) => ({ x: HOUSE.x + p[0], y: p[1], z: HOUSE.z + p[2] })

/** Hiding places for a locked gift, in this POI's local frame: all three inside the house. */
export const SPOTS: HidingSpot[] = [
  { id: 'wheel', label: 'Beside the spinning wheel by the fireplace', ...at(HOUSE_SPOTS.wheel) },
  { id: 'sacks', label: 'Under the Christmas tree, behind the sack of presents', ...at(HOUSE_SPOTS.sacks) },
  { id: 'cart', label: 'In the toy cart on the window seat', ...at(HOUSE_SPOTS.cart) },
]

/**
 * No reaching a gift through the walls (build-sled.md item 7, sled.md §3.9): the house's three spots answer only to a
 * player standing in the room (feet inside the walls' inner faces, under the ceiling). The doorway is the only way in,
 * and its door is the sled's. Every other spot id (none today) stays reachable.
 */
const HOUSE_SPOT_IDS = new Set(SPOTS.map((s) => s.id))
registerSpotReach('mill', (spotId, local) => !HOUSE_SPOT_IDS.has(spotId) || (inInterior(local.x, local.z) && local.y > -0.5 && local.y < INTERIOR.ceilY))

// 2 chimneys x 6 puffs here + 4 x 7 in the sector = 40 transparent puffs for the whole part (budget: <= 40)
const PUFFS = 6
/** The world's wind (+x 5, +z 2 over a puff's life) seen from this POI's turned frame. */
const WIND: [number, number] = [4.23, -3.33]

function Group({ name, b, shadow, bare }: { name: string; b: Built; shadow: boolean; bare?: boolean }) {
  return (
    <group name={name}>
      {b.prop.solid && <mesh geometry={b.prop.solid} material={bare ? propMaterialBare() : propMaterial()} castShadow={shadow} receiveShadow />}
      {b.bare.solid && <mesh name={`${name}-bare`} geometry={b.bare.solid} material={propMaterialBare()} receiveShadow />}
      {b.prop.glow && <mesh name={`${name}~glow`} geometry={b.prop.glow} material={glowMaterial()} />}
    </group>
  )
}

/** A POI shape as collider props: a box turns about Y, then tilts about its own X (Euler order YXZ). */
function poiDef(s: PShape): ColliderDef {
  if (s.kind === 'box') return { shape: 'cuboid', args: [s.hx, s.hy, s.hz], position: [s.x, s.y, s.z], rotation: [s.rx ?? 0, s.ry ?? 0, 0, 'YXZ'] }
  return { shape: 'cylinder', args: [s.hh, s.r], position: [s.x, s.y, s.z] }
}

/** All the POI's colliders in one fixed body (boxes may tilt about their own X, for the footbridge's ramp). */
function Colliders({ shapes }: { shapes: PShape[] }) {
  const defs = useMemo(() => shapes.map(poiDef), [shapes])
  return <FixedColliders colliders={defs} />
}

export function Mill() {
  const B = useMemo(buildPoi, [])
  const puff = useMemo(() => puffGeometry(B.smoke.length * PUFFS), [B])
  const smokeRef = useRef<THREE.InstancedMesh>(null)
  const lightRef = useRef<THREE.PointLight>(null)
  const headRef = useRef<THREE.Mesh>(null)
  const hoistRef = useRef<THREE.Mesh>(null)
  // scratch state for the frame loop (no allocations per frame): the smoke hides itself when the camera is far
  const S = useMemo(() => {
    const s = { w: new THREE.Vector3(), far: false, hide: (): boolean => false }
    s.hide = () => s.far
    return s
  }, [])

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    twinkleTime.value = t
    // the fire's glow in the room flickers
    const light = lightRef.current
    if (light) light.intensity = 14 + Math.sin(t * 6.1) * 1.1 + Math.sin(t * 11.7) * 0.7 + Math.sin(t * 2.3) * 0.6
    // the donkey dips its head to the snow now and then, and flicks it
    const head = headRef.current
    if (head) head.rotation.set(0, B.donkey.yaw, -0.5 * Math.max(0, Math.sin(t * 0.45)) ** 3 + 0.05 * Math.sin(t * 1.9), 'YXZ')
    // the sack on the hoist rope swings a little in the wind
    const hoist = hoistRef.current
    if (hoist) hoist.rotation.set(0.05 * Math.sin(t * 0.8), 0, 0.035 * Math.sin(t * 0.63 + 1.3))
    const m = smokeRef.current
    if (m) {
      m.getWorldPosition(S.w)
      S.far = S.w.distanceToSquared(camera.position) > 700 * 700
      updateSmoke(m, B.smoke, PUFFS, t, S.hide, WIND)
    }
  })

  return (
    <group name="mill-poi">
      {B.groups.map((g) =>
        g.detail ? (
          <Detail key={g.name}>
            <Group name={g.name} b={g.built} shadow={g.shadow} bare={g.bare} />
          </Detail>
        ) : (
          <Group key={g.name} name={g.name} b={g.built} shadow={g.shadow} bare={g.bare} />
        ),
      )}
      <mesh name="house-lights~glow" geometry={B.bulbs} material={twinkleMaterial()} />
      <mesh name="house-glass" geometry={B.glass} material={glassMaterial()} renderOrder={2} />
      <mesh name="donkey-head" ref={headRef} geometry={B.donkey.head} material={propMaterialBare()} position={B.donkey.pos} rotation={[0, B.donkey.yaw, 0, 'YXZ']} receiveShadow />
      <mesh name="hoist" ref={hoistRef} geometry={B.hoist.geo} material={propMaterial()} position={B.hoist.pos} castShadow receiveShadow />
      <mesh name="race-ice" geometry={B.ice} material={iceMaterial()} receiveShadow />
      <mesh name="track" geometry={B.track} material={decalMaterial()} receiveShadow />
      <instancedMesh name="air-smoke" ref={smokeRef} args={[puff, smokeMaterial(), B.smoke.length * PUFFS]} frustumCulled={false} />
      <pointLight name="house-fire-light" ref={lightRef} position={B.light} color="#ffb46a" intensity={14} distance={13} decay={2} />

      <Text
        name="air-sign-text"
        font={FONT_DISPLAY}
        fontSize={0.62}
        color="#fff4dc"
        outlineWidth={0.02}
        outlineColor="#3a2414"
        anchorX="center"
        anchorY="middle"
        maxWidth={4}
        position={[B.sign.pos[0], B.sign.pos[1] + 0.12, B.sign.pos[2]]}
        rotation={[0, B.sign.yaw, 0]}
      >
        Elsewhere
      </Text>
      <Text
        name="air-sign-sub"
        font={FONT_BODY}
        fontSize={0.2}
        color="#f3e6c8"
        anchorX="center"
        anchorY="middle"
        maxWidth={4}
        position={[B.sign.pos[0], B.sign.pos[1] - 0.27, B.sign.pos[2]]}
        rotation={[0, B.sign.yaw, 0]}
      >
        the house at the bottom of the hill
      </Text>
      <Text
        name="air-mill-board"
        font={FONT_DISPLAY}
        fontSize={0.62}
        letterSpacing={0.08}
        color="#f6e7c4"
        outlineWidth={0.015}
        outlineColor="#3a2414"
        anchorX="center"
        anchorY="middle"
        position={B.board.pos}
      >
        RIVERLANDS MILL
      </Text>

      <Colliders shapes={B.cols} />
    </group>
  )
}
