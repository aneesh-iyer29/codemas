import type { HidingSpot } from './places/kit'
import { FONT_BODY, FONT_DISPLAY } from './fonts'
import { Component, Suspense, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { Text, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { type ColliderDef, FixedColliders, glowMaterial, propMaterial, propMaterialBare } from './sectors/scatter'
import { makeSnowyMaterial } from './materials'
import { FACE_LAYOUT, PLAQUE_AT, graniteFn, headGeometry, monumentAt, shelfGeometries, type Inst, type MCol, type Monument } from './sectors/rushmore/monument'

/**
 * The carved faces. Drop each scanned head into public/models/rushmore/ (GLB, facing +Z, about 1 unit tall)
 * and list the paths here; until a head loads (or if one fails to), a placeholder carved head stands in. Up to
 * four. The two heads here are made offline by scripts/rushmore/make_head.py from two crops of the same photo
 * session, one keeping a little of the head tilt and one level, alternated so neighbours differ a little.
 */
export const RUSHMORE_FACES: string[] = [
  '/models/rushmore/head-a.glb',
  '/models/rushmore/head-b.glb',
  '/models/rushmore/head-a.glb',
  '/models/rushmore/head-b.glb',
]

/**
 * Hiding places, in the POI frame Pois.tsx uses (centre of the clearing in front, +Z toward the tree).
 * The cliff itself sits 18 m further out, so its local z is shifted by −18 here. The viewing terrace's paving
 * is 0.45 m above the plaza.
 */
export const RUSHMORE_SPOTS: HidingSpot[] = [
  { id: 'plaque', label: 'Behind the plaque on the viewing terrace', x: PLAQUE_AT.x + 0.9, y: 0.45, z: PLAQUE_AT.z - 1.8 - 18 },
  { id: 'crack', label: 'In a crack at the base of the cliff', x: -34, y: 0, z: 3.3 - 18 },
  { id: 'boulder', label: 'Beside the big boulder east of the faces', x: 38.8, y: 0, z: 11.8 - 18 },
]

/** Where each head is carved (cliff-local): centre, turn toward the approach, and scale. */
const FACE_SPOTS: { x: number; y: number; z: number; tilt: number; scale: number }[] = FACE_LAYOUT

/** Placeholder carved head: one granite piece, four styles, so it reads as a sculpture from across the map. */
function PlaceholderHead({ seed }: { seed: number }) {
  return <mesh name="air-carved-head" geometry={headGeometry(seed)} material={propMaterial()} castShadow receiveShadow />
}

/**
 * The cliff's granite on a scanned head, whose GLB carries geometry only: the cliff's colours (base, pink patches,
 * lichen, mottling) without its dark-underside and rain-streak rules, which would paint a face that bows toward the
 * terrace, darkened in the hollows (eye sockets, the mouth, under the brows, between the locks) so the carving still
 * reads when the monument stands in its own shade. Computed once per geometry. `toHead` takes the geometry's units
 * to the head's (a quantised GLB stores them normalised, with the scale on its node); ×8.5 they are the
 * placeholder's metres, so the stone's patterns match.
 */
function graniteHead(geo: THREE.BufferGeometry, toHead: THREE.Matrix4) {
  const pos = geo.getAttribute('position')
  if (!pos || geo.getAttribute('color')) return
  if (!geo.getAttribute('normal')) geo.computeVertexNormals()
  const nor = geo.getAttribute('normal'), idx = geo.getIndex()
  const n = pos.count
  const corners = idx ? idx.count : n - (n % 3)
  const vert = (c: number) => (idx ? idx.getX(c) : c) // non-indexed: each triangle is three consecutive vertices
  const sum = new Float32Array(n * 3), cnt = new Float32Array(n), len = new Float32Array(n)
  for (let t = 0; t < corners; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = vert(t + k), b = vert(t + ((k + 1) % 3))
      const l = Math.hypot(pos.getX(b) - pos.getX(a), pos.getY(b) - pos.getY(a), pos.getZ(b) - pos.getZ(a))
      for (let d = 0; d < 3; d++) {
        sum[a * 3 + d] += pos.getComponent(b, d)
        sum[b * 3 + d] += pos.getComponent(a, d)
      }
      cnt[a]++
      cnt[b]++
      len[a] += l
      len[b] += l
    }
  }
  // cavity: how far a vertex sits behind the mean of its neighbours, along its normal, per unit of edge length
  const cav = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    if (!cnt[i]) continue
    const c = cnt[i]
    cav[i] = ((sum[i * 3] / c - pos.getX(i)) * nor.getX(i) + (sum[i * 3 + 1] / c - pos.getY(i)) * nor.getY(i) + (sum[i * 3 + 2] / c - pos.getZ(i)) * nor.getZ(i)) / Math.max(1e-6, len[i] / c)
  }
  const stone = graniteFn(21, 0.34)
  const level = new THREE.Vector3(0, 0.5, Math.sqrt(0.75)) // a normal that trips neither the underside nor the streak rule
  const toMetres = new THREE.Matrix4().makeScale(8.5, 8.5, 8.5).multiply(toHead)
  const p = new THREE.Vector3(), col = new THREE.Color()
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    stone(p.fromBufferAttribute(pos, i).applyMatrix4(toMetres), level, col)
    const k = 1 - 0.42 * THREE.MathUtils.smoothstep(cav[i], 0.03, 0.35) + 0.08 * THREE.MathUtils.smoothstep(-cav[i], 0.03, 0.35)
    out[i * 3] = col.r * k
    out[i * 3 + 1] = col.g * k
    out[i * 3 + 2] = col.b * k
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3))
}

let _headMat: THREE.Material | null = null
/** The props' snowy stone, but snow only on near-level ledges, so the hair doesn't go white (it ages the faces). */
function headMaterial() {
  if (!_headMat) {
    const m = makeSnowyMaterial('#ffffff', { threshold: 0.86 })
    m.vertexColors = true
    _headMat = m
  }
  return _headMat
}

function ScannedHead({ url }: { url: string }) {
  const { scene } = useGLTF(url)
  const clone = useMemo(() => {
    const c = scene.clone(true)
    c.updateMatrixWorld(true)
    c.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        graniteHead(m.geometry, m.matrixWorld)
        m.material = headMaterial()
        m.name = 'air-carved-head'
        m.castShadow = m.receiveShadow = true
      }
    })
    return c
  }, [scene])
  return <primitive object={clone} scale={8.5} />
}

/**
 * A head that fails to load (a missing or broken GLB) shows the placeholder instead. Suspense only covers the
 * loading; without this the error would reach the POI's own boundary, which drops the whole monument.
 */
class HeadBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error('[codemas] Rushmore head failed to load, using the placeholder:', error)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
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

/** A monument collider as collider props: a box's rotation is the Euler [rx, ry, 0] (order XYZ); a mesh is a trimesh in the monument's frame, with its flags. */
function colDef(c: MCol): ColliderDef {
  if (c.kind === 'box') return { shape: 'cuboid', args: [c.hx, c.hy, c.hz], position: [c.x, c.y, c.z], rotation: [c.rx ?? 0, c.ry ?? 0, 0] }
  if (c.kind === 'cyl') return { shape: 'cylinder', args: [c.hh, c.r], position: [c.x, c.y, c.z] }
  return { shape: 'trimesh', args: [c.vertices, c.indices, c.flags] }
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
  const cols = useMemo(() => m.cols.map(colDef), [m.cols])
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
            <HeadBoundary fallback={<PlaceholderHead seed={i} />}>
              <Suspense fallback={<PlaceholderHead seed={i} />}>
                <ScannedHead url={RUSHMORE_FACES[i]} />
              </Suspense>
            </HeadBoundary>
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
        <Lettering position={[PLAQUE_AT.x, 2.4, PLAQUE_AT.z + 0.25]} tilt={-0.3}>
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
      <FixedColliders colliders={cols} />
    </group>
  )
}
