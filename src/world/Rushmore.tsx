import type { HidingSpot } from './places/kit'
import { Suspense, useMemo } from 'react'
import { Text, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { makeSnowyMaterial, roughen } from './materials'
import { rng } from './shape'

/**
 * Friends' faces. Drop each scanned head into public/models/rushmore/ (GLB, facing +Z, about 1 unit tall)
 * and list the paths here. Until then, placeholder carved heads stand in. Up to four.
 */
export const RUSHMORE_FACES: string[] = [
  // '/models/rushmore/face-1.glb',
]

/**
 * Hiding places, in the POI frame Pois.tsx uses (centre of the clearing in front, +Z toward the tree).
 * The cliff itself sits 18 m further out, so its local z is shifted by −18 here.
 */
export const RUSHMORE_SPOTS: HidingSpot[] = [
  { id: 'plaque', label: 'Behind the plaque', x: 2.6, y: 0, z: 14.3 - 18 },
  { id: 'crack', label: 'In a crack at the base of the cliff', x: -11, y: 0, z: 8.7 - 18 },
  { id: 'boulder', label: 'Beside the boulder at the east end', x: 24, y: 0, z: 9.4 - 18 },
]

const FACE_SPOTS: { x: number; y: number; z: number; tilt: number; scale: number }[] = [
  { x: -15, y: 17, z: 8.5, tilt: 0.18, scale: 1 },
  { x: -5, y: 18.5, z: 9.5, tilt: 0.05, scale: 1.06 },
  { x: 5, y: 17.5, z: 9.2, tilt: -0.06, scale: 1.02 },
  { x: 15, y: 16, z: 8, tilt: -0.2, scale: 0.97 },
]

function useCliffGeometry() {
  return useMemo(() => {
    const rand = rng(1776)
    const parts: THREE.BufferGeometry[] = []
    // main mass: a row of big boulders, taller in the middle
    for (let i = 0; i < 9; i++) {
      const x = -30 + i * 7.5 + (rand() - 0.5) * 3
      const h = 20 + 10 * Math.sin((i / 8) * Math.PI) + rand() * 4
      const g = roughen(new THREE.IcosahedronGeometry(1, 4).scale(8 + rand() * 3, h, 9 + rand() * 3), 1.1, 0.35, i * 1.3)
      g.translate(x, h * 0.55, -2 + rand() * 2)
      parts.push(g.toNonIndexed())
    }
    // rubble at the base
    for (let i = 0; i < 14; i++) {
      const s = 1.5 + rand() * 2.5
      const g = new THREE.DodecahedronGeometry(s, 0)
      g.translate(-32 + rand() * 64, s * 0.4, 8 + rand() * 6)
      parts.push(g.toNonIndexed())
    }
    const merged = mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p }))!
    merged.computeVertexNormals()
    return merged
  }, [])
}

/** Placeholder carved head: blocky features so it reads as a sculpture from across the map. */
function PlaceholderHead({ seed }: { seed: number }) {
  const mat = useMemo(() => makeSnowyMaterial('#9a958c', { threshold: 0.62 }), [])
  const head = useMemo(() => roughen(new THREE.IcosahedronGeometry(1, 3).scale(3.2, 4.2, 3), 0.12, 2.2, seed), [seed])
  return (
    <group>
      <mesh geometry={head} material={mat} castShadow receiveShadow />
      {/* brow */}
      <mesh position={[0, 0.9, 2.55]} material={mat} castShadow>
        <boxGeometry args={[4.2, 0.7, 1.1]} />
      </mesh>
      {/* nose */}
      <mesh position={[0, 0, 3.05]} rotation={[0.25, 0, 0]} material={mat} castShadow>
        <coneGeometry args={[0.55, 2.0, 4]} />
      </mesh>
      {/* eyes: shadowed sockets */}
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} position={[x, 0.35, 2.55]}>
          <sphereGeometry args={[0.45, 10, 8]} />
          <meshStandardMaterial color="#4e4b46" roughness={1} />
        </mesh>
      ))}
      {/* mouth line and chin */}
      <mesh position={[0, -1.35, 2.62]}>
        <boxGeometry args={[1.5, 0.16, 0.3]} />
        <meshStandardMaterial color="#5b5852" roughness={1} />
      </mesh>
      <mesh position={[0, -2.6, 1.9]} material={mat} castShadow>
        <boxGeometry args={[2.4, 1.3, 1.6]} />
      </mesh>
      {/* hair */}
      <mesh position={[0, 2.9, -0.2]} material={mat} castShadow>
        <icosahedronGeometry args={[2.9, 1]} />
      </mesh>
    </group>
  )
}

function ScannedHead({ url }: { url: string }) {
  const { scene } = useGLTF(url)
  const mat = useMemo(() => makeSnowyMaterial('#9a958c', { threshold: 0.62 }), [])
  const clone = useMemo(() => {
    const c = scene.clone(true)
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        ;(o as THREE.Mesh).material = mat
        o.castShadow = o.receiveShadow = true
      }
    })
    return c
  }, [scene, mat])
  return <primitive object={clone} scale={8.5} />
}

export function Rushmore({ position, yaw }: { position: [number, number, number]; yaw: number }) {
  const cliff = useCliffGeometry()
  const stone = useMemo(() => makeSnowyMaterial('#8d8a84', { threshold: 0.5 }), [])
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <mesh geometry={cliff} material={stone} castShadow receiveShadow />
      {FACE_SPOTS.map((s, i) => (
        <group key={i} position={[s.x, s.y, s.z]} rotation={[0, s.tilt, 0]} scale={s.scale}>
          {RUSHMORE_FACES[i] ? (
            <Suspense fallback={<PlaceholderHead seed={i} />}>
              <ScannedHead url={RUSHMORE_FACES[i]} />
            </Suspense>
          ) : (
            <PlaceholderHead seed={i} />
          )}
        </group>
      ))}
      {/* plaque */}
      <group position={[0, 1.6, 15.5]} rotation={[-0.25, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[9, 2.4, 0.5]} />
          <meshStandardMaterial color="#6d5a3c" metalness={0.7} roughness={0.35} />
        </mesh>
        <Text font="/fonts/lilita-one-latin-400-normal.woff" fontSize={0.7} color="#f1dca8" position={[0, 0.35, 0.27]} anchorY="middle" letterSpacing={0.1}>
          MOUNT RUSHMORE
        </Text>
        <Text font="/fonts/m-plus-rounded-1c-latin-700-normal.woff" fontSize={0.38} color="#f1dca8" position={[0, -0.5, 0.27]} anchorY="middle">
          Codemas edition
        </Text>
      </group>
      <mesh position={[0, 0.6, 15.3]} castShadow>
        <boxGeometry args={[1.2, 1.4, 0.6]} />
        <meshStandardMaterial color="#5c5853" roughness={0.9} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[33, 18, 9]} position={[0, 18, -1]} />
        <CuboidCollider args={[4.6, 1.5, 0.6]} position={[0, 1.5, 15.5]} />
      </RigidBody>
    </group>
  )
}
