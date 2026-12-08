/**
 * Shared building kit for points of interest. Every POI is modelled in its own local frame:
 *   - origin at the centre of the POI, ground at y = 0 (the terrain is flattened within ~22 m)
 *   - +Z points toward the tree, which is the side players arrive from, so put the entrance/front there
 *   - +X is to the right when facing the tree
 * Pois.tsx places and rotates the whole group, so never use world coordinates in here.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider } from '@react-three/rapier'
import { makeSnowyMaterial } from '../materials'
import { barkTexture, pineAtlas, woodTexture } from '../textures'
import { makePineGeometry } from '../Forest'
import { FONT_BODY, FONT_DISPLAY, FONT_MONO, FONT_STRONG } from '../fonts'
import { lodScale } from '../../lib/quality'
import { envNow } from '../../activity/env'

/** A place a day's locked gift can be hidden. Coordinates are POI-local; y is where the gift's base sits. */
export type HidingSpot = { id: string; label: string; x: number; y: number; z: number }

export { FONT_BODY, FONT_DISPLAY, FONT_MONO, FONT_STRONG }

type V3 = [number, number, number]

let cached: ReturnType<typeof makeMats> | null = null
function makeMats() {
  const wood = woodTexture()
  return {
    snow: new THREE.MeshStandardMaterial({ color: '#f4f7ff', roughness: 1 }),
    wood: new THREE.MeshStandardMaterial({ map: wood, color: '#c9a07a', roughness: 0.85 }),
    darkWood: new THREE.MeshStandardMaterial({ map: wood, color: '#7a5236', roughness: 0.9 }),
    redWood: new THREE.MeshStandardMaterial({ map: wood, color: '#a8443a', roughness: 0.85 }),
    plaster: new THREE.MeshStandardMaterial({ color: '#efe4d2', roughness: 0.95 }),
    gable: new THREE.MeshStandardMaterial({ color: '#e8dcc8', roughness: 0.95, side: THREE.DoubleSide }),
    stone: makeSnowyMaterial('#8d90a4', { threshold: 0.55 }),
    darkStone: makeSnowyMaterial('#5e6074', { threshold: 0.55 }),
    roof: new THREE.MeshStandardMaterial({ color: '#5c3a2c', roughness: 0.9 }),
    metal: new THREE.MeshStandardMaterial({ color: '#3a3d46', metalness: 0.7, roughness: 0.35 }),
    brass: new THREE.MeshStandardMaterial({ color: '#c9a23a', metalness: 0.8, roughness: 0.3 }),
    ice: new THREE.MeshStandardMaterial({ color: '#bfe3f2', roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.82 }),
    water: new THREE.MeshStandardMaterial({ color: '#5fa3b8', roughness: 0.05, metalness: 0.2 }),
    bark: new THREE.MeshStandardMaterial({ map: barkTexture(), color: '#b89a86', roughness: 0.95 }),
    fabricRed: new THREE.MeshStandardMaterial({ color: '#b3203a', roughness: 0.8 }),
    fabricGreen: new THREE.MeshStandardMaterial({ color: '#2f5a3a', roughness: 0.9 }),
    /** glowing warm window pane; use on planes */
    window: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.55, 0.8), toneMapped: false }),
    /** glowing cool light (lamps, screens) */
    glowCool: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.8, 2.4), toneMapped: false }),
  }
}
/** Shared materials (created once, reused by every POI so they all match). */
export function useMats() {
  return useMemo(() => (cached ??= makeMats()), [])
}
export type Mats = ReturnType<typeof makeMats>

/**
 * A box mesh, optionally solid (adds a matching collider). Must be inside a <RigidBody type="fixed"
 * colliders={false}> when solid. rotation is Euler radians.
 */
export function Box({ size, position = [0, 0, 0], rotation = [0, 0, 0], mat, solid = false, shadow = true }: {
  size: V3; position?: V3; rotation?: V3; mat: THREE.Material; solid?: boolean; shadow?: boolean
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh material={mat} castShadow={shadow} receiveShadow>
        <boxGeometry args={size} />
      </mesh>
      {solid && <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />}
    </group>
  )
}

/** A vertical cylinder (radiusTop, radiusBottom, height), optionally solid. */
export function Cyl({ r, rBottom, h, position = [0, 0, 0], rotation = [0, 0, 0], mat, solid = false, seg = 12, shadow = true }: {
  r: number; rBottom?: number; h: number; position?: V3; rotation?: V3; mat: THREE.Material; solid?: boolean; seg?: number; shadow?: boolean
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh material={mat} castShadow={shadow} receiveShadow>
        <cylinderGeometry args={[r, rBottom ?? r, h, seg]} />
      </mesh>
      {solid && <CylinderCollider args={[h / 2, Math.max(r, rBottom ?? r)]} />}
    </group>
  )
}

/** A soft snow cap: a flattened capsule-ish slab for roofs, ledges and railings. */
export function SnowCap({ size, position, rotation = [0, 0, 0] }: { size: V3; position: V3; rotation?: V3 }) {
  const m = useMats()
  return (
    <mesh position={position} rotation={rotation} material={m.snow} castShadow receiveShadow scale={[size[0], size[1], size[2]]}>
      <sphereGeometry args={[0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
    </mesh>
  )
}

/**
 * A gable roof over a w × d footprint, ridge along X, eaves at height y. Snow on both slopes.
 * pitch is the slope angle in radians.
 */
export function GableRoof({ w, d, y, pitch = 0.6, overhang = 0.5, mat }: { w: number; d: number; y: number; pitch?: number; overhang?: number; mat?: THREE.Material }) {
  const m = useMats()
  const half = d / 2 + overhang
  const rise = half * Math.tan(pitch)
  const slope = half / Math.cos(pitch)
  const gable = useMemo(() => {
    const sh = new THREE.Shape()
    sh.moveTo(-d / 2, 0)
    sh.lineTo(d / 2, 0)
    sh.lineTo(0, (d / 2) * Math.tan(pitch))
    sh.closePath()
    return new THREE.ShapeGeometry(sh)
  }, [d, pitch])
  return (
    <group>
      {[1, -1].map((side) => (
        <group key={side} position={[0, y + rise / 2, (side * half) / 2]} rotation={[side * pitch, 0, 0]}>
          <mesh material={mat ?? m.roof} castShadow receiveShadow>
            <boxGeometry args={[w + overhang * 2, 0.3, slope + 0.2]} />
          </mesh>
          <mesh position={[0, 0.28, 0]} material={m.snow} castShadow receiveShadow>
            <boxGeometry args={[w + overhang * 2 + 0.2, 0.35, slope + 0.3]} />
          </mesh>
        </group>
      ))}
      {[w / 2, -w / 2].map((x) => (
        <mesh key={x} geometry={gable} position={[x, y, 0]} rotation={[0, Math.PI / 2, 0]} material={m.gable} />
      ))}
    </group>
  )
}

let pineGeo: THREE.BufferGeometry | null = null
let pineMat: THREE.Material | null = null
/** A single snowy pine, the same model as the forest (must sit inside a fixed RigidBody). scale 1 ≈ 10 m tall. */
export function Pine({ position, scale = 0.6, rot = 0 }: { position: V3; scale?: number; rot?: number }) {
  const geo = useMemo(() => (pineGeo ??= makePineGeometry(7)), [])
  const mat = useMemo(() => (pineMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, map: pineAtlas(), roughness: 0.92 })), [])
  return (
    <group position={position} rotation={[0, rot, 0]}>
      <mesh geometry={geo} material={mat} scale={scale} castShadow receiveShadow />
      <CylinderCollider args={[3 * scale, 0.6 * scale]} position={[0, 3 * scale, 0]} />
    </group>
  )
}

/** A wooden sign on two posts with the POI's name, facing +Z. */
export function NameSign({ text, position, rotation = [0, 0, 0], width = 4 }: { text: string; position: V3; rotation?: V3; width?: number }) {
  const m = useMats()
  return (
    <group position={position} rotation={rotation}>
      {[-width / 2 + 0.2, width / 2 - 0.2].map((x) => (
        <Cyl key={x} r={0.1} h={2.4} position={[x, 1.2, 0]} mat={m.darkWood} seg={6} />
      ))}
      <Box size={[width, 0.9, 0.14]} position={[0, 2.1, 0]} mat={m.wood} />
      <SnowCap size={[width + 0.1, 0.22, 0.3]} position={[0, 2.55, 0]} />
      <Text font={FONT_DISPLAY} fontSize={0.42} color="#fff4dc" outlineWidth={0.025} outlineColor="#3a2414" position={[0, 2.12, 0.08]} anchorY="middle" maxWidth={width - 0.3} textAlign="center">
        {text}
      </Text>
      <CuboidCollider args={[width / 2, 1.3, 0.15]} position={[0, 1.3, 0]} />
    </group>
  )
}

/**
 * Wrap small props (clutter, interior bits, decorations) in <Detail>: they're hidden while the camera is
 * more than `range` metres away, which keeps the far side of the world cheap. Big silhouettes (buildings,
 * towers, cliffs) stay outside it so places still read from a distance. Colliders inside keep working.
 */
export function Detail({ range = 110, children }: { range?: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const tmp = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    const g = ref.current
    if (!g) return
    g.getWorldPosition(tmp)
    // the low quality tier draws them out to 0.7 of the range; an activity's env lodScale multiplies that (up to 4)
    const r = range * lodScale() * envNow.lodScale
    g.visible = tmp.distanceToSquared(camera.position) < r * r
  })
  return <group ref={ref}>{children}</group>
}
