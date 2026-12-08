import type { HidingSpot } from './places/kit'
import { FONT_BODY, FONT_DISPLAY } from './fonts'
import { Suspense, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { Text, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { makeSnowyMaterial } from './materials'
import { glowMaterial, propMaterial, propMaterialBare } from './sectors/scatter'
import { FACE_LAYOUT, headGeometry, monumentAt, shelfGeometries, type Inst, type Monument } from './sectors/rushmore/monument'

/**
 * Friends' faces. Drop each scanned head into public/models/rushmore/ (GLB, facing +Z, about 1 unit tall)
 * and list the paths here. Until then, placeholder carved heads stand in. Up to four.
 */
export const RUSHMORE_FACES: string[] = [
  // '/models/rushmore/face-1.glb',
]

/**
 * Hiding places, in the POI frame Pois.tsx uses (centre of the clearing in front, +Z toward the tree).
 * The cliff itself sits 18 m further out, so its local z is shifted by −18 here. The viewing terrace's paving
 * is 0.45 m above the plaza.
 */
export const RUSHMORE_SPOTS: HidingSpot[] = [
  { id: 'plaque', label: 'Behind the plaque on the viewing terrace', x: 0.9, y: 0.45, z: 24.4 - 18 },
  { id: 'crack', label: 'In a crack at the base of the cliff', x: -34, y: 0, z: 3.3 - 18 },
  { id: 'boulder', label: 'Beside the big boulder east of the faces', x: 38.8, y: 0, z: 11.8 - 18 },
]

/** Where each head is carved (cliff-local): centre, turn toward the approach, and scale. */
const FACE_SPOTS: { x: number; y: number; z: number; tilt: number; scale: number }[] = FACE_LAYOUT

/** Placeholder carved head: one granite piece, four styles, so it reads as a sculpture from across the map. */
function PlaceholderHead({ seed }: { seed: number }) {
  return <mesh name="air-carved-head" geometry={headGeometry(seed)} material={propMaterial()} castShadow receiveShadow />
}

function ScannedHead({ url }: { url: string }) {
  const { scene } = useGLTF(url)
  const mat = useMemo(() => makeSnowyMaterial('#aaa29a', { threshold: 0.62 }), [])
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

const FLAG = (() => {
  const g = new THREE.PlaneGeometry(1.7, 1.05, 10, 2).translate(0.85, 0, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    p.setZ(i, 0.15 * Math.sin(x * 3.2 - 0.4) * (x / 1.7) + 0.04 * Math.sin(p.getY(i) * 3 + x))
  }
  g.computeVertexNormals()
  return g
})()

/** The Avenue of Flags' flags: one instanced draw, each flag swinging gently on its pole. */
function Flags({ flags }: { flags: Monument['flags'] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.75 }), [])
  const o = useMemo(() => new THREE.Object3D(), [])
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const c = new THREE.Color()
    flags.forEach((f, i) => m.setColorAt(i, c.set(f.color)))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [flags])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const t = clock.elapsedTime
    for (let i = 0; i < flags.length; i++) {
      const f = flags[i]
      o.position.set(f.x, f.y, f.z)
      o.rotation.set(0, -0.75 + 0.22 * Math.sin(t * 1.25 + i * 1.7) + 0.08 * Math.sin(t * 3.1 + i), 0)
      o.scale.set(0.94 + 0.06 * Math.sin(t * 2.2 + i * 0.9), 1, 1)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} name="air-flags" args={[FLAG, mat, flags.length]} frustumCulled={false} />
}

/** A handful of props drawn as one instanced mesh (static: matrices written once). */
function Shelf({ name, geometry, items }: { name: string; geometry: THREE.BufferGeometry; items: Inst[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    items.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z)
      o.rotation.set(0, it.ry, 0)
      o.scale.setScalar(it.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [items])
  if (!items.length) return null
  return <instancedMesh ref={ref} name={name} args={[geometry, propMaterial(), items.length]} castShadow receiveShadow />
}

function Lettering({ position, yaw = 0, tilt = 0, children }: { position: [number, number, number]; yaw?: number; tilt?: number; children: ReactNode }) {
  return (
    <group position={position} rotation={[tilt, yaw, 0]}>
      {children}
    </group>
  )
}

export function Rushmore({ position, yaw }: { position: [number, number, number]; yaw: number }) {
  const m = monumentAt({ x: position[0], y: position[1], z: position[2], yaw })
  const cream = '#f1dca8', ink = '#2a1a0e'
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <mesh name="rushmore-cliff" geometry={m.cliff.prop.solid!} material={propMaterial()} castShadow receiveShadow />
      {m.cliff.bare.solid && <mesh name="rushmore-cliff-bare" geometry={m.cliff.bare.solid} material={propMaterialBare()} receiveShadow />}
      {m.site.prop.solid && <mesh name="rushmore-site" geometry={m.site.prop.solid} material={propMaterial()} castShadow receiveShadow />}
      {m.site.bare.solid && <mesh name="rushmore-paving" geometry={m.site.bare.solid} material={propMaterialBare()} receiveShadow />}
      {m.site.prop.glow && <mesh name="rushmore-lamps~glow" geometry={m.site.prop.glow} material={glowMaterial()} />}
      <mesh name="rushmore-avenue" geometry={m.avenue} material={propMaterialBare()} receiveShadow />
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
      <Flags flags={m.flags} />
      <Shelf name="massif-pines" geometry={shelfGeometries().pine} items={m.shelf.pines} />
      <Shelf name="massif-junipers" geometry={shelfGeometries().juniper} items={m.shelf.junipers} />
      <Shelf name="massif-rocks" geometry={shelfGeometries().rock} items={m.shelf.rocks} />
      <group name="air-poi-lettering">
        {/* the plaque on the terrace */}
        <Lettering position={[0, 2.4, 26.45]} tilt={-0.3}>
          <Text font={FONT_DISPLAY} fontSize={0.38} color={cream} outlineWidth={0.012} outlineColor={ink} position={[0, 0.18, 0.13]} anchorY="middle">
            Mount Rushmore
          </Text>
          <Text font={FONT_BODY} fontSize={0.22} color={cream} outlineWidth={0.008} outlineColor={ink} position={[0, -0.33, 0.13]} anchorY="middle">
            Codemas edition
          </Text>
        </Lettering>
        <Lettering position={[-18.44, m.kioskY + 3.0, 54]} yaw={Math.PI / 2}>
          <Text font={FONT_DISPLAY} fontSize={0.5} color={cream} outlineWidth={0.014} outlineColor={ink} position={[0, 0, 0.07]} anchorY="middle">
            Visitor Center
          </Text>
        </Lettering>
        <Lettering position={[19.54, m.studioY + 3.02, 54]} yaw={-Math.PI / 2}>
          <Text font={FONT_DISPLAY} fontSize={0.42} color={cream} outlineWidth={0.012} outlineColor={ink} position={[0, 0, 0.05]} anchorY="middle">
            {'Sculptor\u2019s Studio'}
          </Text>
        </Lettering>
      </group>
      <RigidBody type="fixed" colliders={false}>
        {m.cols.map((c, i) =>
          c.kind === 'box' ? (
            <CuboidCollider key={i} args={[c.hx, c.hy, c.hz]} position={[c.x, c.y, c.z]} rotation={[c.rx ?? 0, c.ry ?? 0, 0]} />
          ) : (
            <CylinderCollider key={i} args={[c.hh, c.r]} position={[c.x, c.y, c.z]} />
          ),
        )}
      </RigidBody>
    </group>
  )
}
