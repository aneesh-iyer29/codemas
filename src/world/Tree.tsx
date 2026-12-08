import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ConeCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { TREE } from '../lib/config'
import { BASIN_DEPTH, groundHeight, rng, TIERS, treeSurface } from './shape'
import { useGlowTexture } from './Sky'
import { barkTexture, needleTexture } from './textures'

const SCALLOPS = 11

/**
 * One tier of the big tree: a smooth cone whose skirt droops into soft scalloped boughs, with clumps of
 * foliage and snow resting on the ridges. Built as a shared-vertex grid so it shades smoothly.
 */
function makeTier(i: number, radius: number, yBase: number, top: number) {
  const radial = 128
  const rows = 18
  const height = top - yBase
  const deep = new THREE.Color('#173f3a')
  const mid = new THREE.Color('#2b6450')
  const tipCol = new THREE.Color('#5a9262')
  const snow = new THREE.Color('#f3f5fc')
  const rand = rng(77 + i * 13)
  const jitter = Array.from({ length: radial }, () => rand())
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const cols = radial + 1 // one extra column so the texture wraps without a seam
  for (let row = 0; row <= rows; row++) {
    const t = row / rows // 0 at tip, 1 at skirt
    for (let kk = 0; kk <= radial; kk++) {
      const k = kk % radial
      const a = (kk / radial) * Math.PI * 2
      const scallop = Math.sin(a * SCALLOPS + i * 1.7)
      const clump = Math.sin(a * SCALLOPS * 3 + row * 0.9 + i) * 0.5 + 0.5
      const droop = t > 0.78 ? (t - 0.78) / 0.22 : 0
      const r = radius * t * (1 + 0.08 * scallop * t + 0.035 * clump * t + 0.02 * (jitter[k] - 0.5) * t)
      const y = top - height * Math.pow(t, 0.92) - droop * droop * (0.9 + 0.8 * Math.abs(Math.sin(a * SCALLOPS * 0.5 + i))) * 1.3
      positions.push(Math.sin(a) * r, y, -Math.cos(a) * r)
      const c = deep.clone().lerp(mid, Math.min(1, t * 1.5)).lerp(tipCol, Math.max(0, t - 0.55) * 1.4 * (0.6 + 0.4 * clump))
      const ridge = scallop * 0.5 + 0.5
      const snowy = t > 0.3 && t < 0.95 ? THREE.MathUtils.smoothstep(ridge * 0.8 + clump * 0.35 + jitter[k] * 0.15, 0.82, 1.0) : 0
      c.lerp(snow, snowy)
      colors.push(c.r, c.g, c.b)
      uvs.push((kk / radial) * Math.round(radius * 2.2), t * height * 0.35)
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let k = 0; k < radial; k++) {
      const k2 = k + 1
      const a = row * cols + k
      const b = row * cols + k2
      const c = (row + 1) * cols + k
      const d = (row + 1) * cols + k2
      indices.push(a, c, b, b, c, d)
    }
  }
  // underside, so the cone isn't hollow when you look up from beneath
  // its own vertices (so it gets its own normals), domed up into the tier and falling into deep shade
  const under = new THREE.Color('#0c241f')
  const rim = positions.length / 3
  for (let k = 0; k < radial; k++) {
    const v = (rows * cols + k) * 3
    positions.push(positions[v] * 0.97, positions[v + 1] + 0.05, positions[v + 2] * 0.97)
    colors.push(0.07, 0.19, 0.16)
    uvs.push(k * 0.5, 0)
  }
  const centre = positions.length / 3
  positions.push(0, yBase + height * 0.32, 0)
  colors.push(under.r, under.g, under.b)
  uvs.push(0, 2)
  for (let k = 0; k < radial; k++) indices.push(rim + k, centre, rim + ((k + 1) % radial))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  // the duplicated seam column must share one normal or it shows as a crease
  const nrm = g.attributes.normal
  const n = new THREE.Vector3()
  for (let row = 0; row <= rows; row++) {
    const i0 = row * cols
    const i1 = row * cols + radial
    n.set(nrm.getX(i0) + nrm.getX(i1), nrm.getY(i0) + nrm.getY(i1), nrm.getZ(i0) + nrm.getZ(i1)).normalize()
    nrm.setXYZ(i0, n.x, n.y, n.z)
    nrm.setXYZ(i1, n.x, n.y, n.z)
  }
  return g
}

function useTreeGeometry() {
  return useMemo(() => mergeGeometries(TIERS.map((t, i) => makeTier(i, t.radius, t.yBase, t.top)))!, [])
}

// --- Ornaments ---------------------------------------------------------------------------------------------
const ORNAMENT_COLORS = ['#c8213a', '#d9a520', '#e8e8f0', '#2456b8', '#a0153e', '#e7c35a', '#1f8a5a']

function Ornaments() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const items = useMemo(() => {
    const rand = rng(2512)
    const out: { p: THREE.Vector3; s: number; c: THREE.Color }[] = []
    TIERS.forEach((t, i) => {
      const n = Math.round(t.radius * 2.4)
      // the lowest tier hangs at eye level, so skip its dangling ornaments to keep the presents in view
      for (let k = 0; k < (i === 0 ? 0 : n); k++) {
        // hang from the drooping branch tips (the scallop troughs droop lowest)
        const a = ((k + rand() * 0.6) / n) * Math.PI * 2
        const r = t.radius * (1 + 0.07 * Math.sin(a * SCALLOPS + i * 1.7)) * 0.95
        const y = t.yBase - (0.9 + 0.7 * Math.abs(Math.sin(a * SCALLOPS * 0.5 + i))) * 1.1 - 0.55 - rand() * 0.3
        out.push({ p: new THREE.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r), s: 0.5 + rand() * 0.35, c: new THREE.Color(ORNAMENT_COLORS[Math.floor(rand() * ORNAMENT_COLORS.length)]) })
      }
      // and a few sitting higher up on the tier
      for (let k = 0; k < n * 0.6; k++) {
        const y = t.yBase + 1 + rand() * (t.top - t.yBase) * 0.55
        const r = treeSurface(y) + 0.25
        const a = rand() * Math.PI * 2
        out.push({ p: new THREE.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r), s: 0.42 + rand() * 0.3, c: new THREE.Color(ORNAMENT_COLORS[Math.floor(rand() * ORNAMENT_COLORS.length)]) })
      }
    })
    return out
  }, [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    items.forEach((o, i) => {
      m.makeScale(o.s, o.s, o.s).setPosition(o.p)
      ref.current!.setMatrixAt(i, m)
      ref.current!.setColorAt(i, o.c)
    })
    ref.current!.instanceMatrix.needsUpdate = true
    ref.current!.instanceColor!.needsUpdate = true
  }, [items])

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow>
      <sphereGeometry args={[1, 24, 16]} />
      <meshPhysicalMaterial metalness={0.75} roughness={0.18} clearcoat={1} clearcoatRoughness={0.1} envMapIntensity={1.6} />
    </instancedMesh>
  )
}

// --- String lights: lit share grows with everyone's solves -------------------------------------------------
const BULB_COLORS = ['#ffcf6b', '#ff5d5d', '#7cc8ff', '#8dff9a', '#ffb3f0', '#fff2c9']
export const LIGHT_COUNT = 520

function StringLights({ litFraction }: { litFraction: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const bulbs = useMemo(() => {
    const rand = rng(99)
    const out: { p: THREE.Vector3; c: THREE.Color; phase: number; order: number }[] = []
    for (let i = 0; i < LIGHT_COUNT; i++) {
      const s = i / LIGHT_COUNT
      const y = TREE.skirtBottom + 0.4 + s * (TREE.height - TREE.skirtBottom - 2.5)
      const a = s * Math.PI * 2 * 9.5
      const r = treeSurface(y) + 0.35
      out.push({ p: new THREE.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r), c: new THREE.Color(BULB_COLORS[i % BULB_COLORS.length]), phase: rand() * 10, order: rand() })
    }
    return out
  }, [])
  const tmp = useMemo(() => new THREE.Color(), [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    bulbs.forEach((b, i) => {
      m.makeScale(0.24, 0.32, 0.24).setPosition(b.p)
      ref.current!.setMatrixAt(i, m)
      ref.current!.setColorAt(i, b.c)
    })
    ref.current!.instanceMatrix.needsUpdate = true
  }, [bulbs])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const mesh = ref.current!
    bulbs.forEach((b, i) => {
      const lit = b.order < litFraction
      const twinkle = 0.65 + 0.35 * Math.sin(t * 2.2 + b.phase) * Math.sin(t * 0.7 + b.phase * 2)
      tmp.copy(b.c).multiplyScalar(lit ? 3.2 * twinkle : 0.06)
      mesh.setColorAt(i, tmp)
    })
    mesh.instanceColor!.needsUpdate = true
  })

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, LIGHT_COUNT]}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  )
}

// --- Star --------------------------------------------------------------------------------------------------
function starShape(outer: number, inner: number) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
}

function onGround(g: THREE.BufferGeometry, lift: number) {
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i)) + lift)
  g.computeVertexNormals()
  return g
}

export function Star({ lit }: { lit: boolean }) {
  const group = useRef<THREE.Group>(null)
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const light = useRef<THREE.PointLight>(null)
  const halo = useRef<THREE.Sprite>(null)
  const glow = useGlowTexture()
  const geometry = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(starShape(3.2, 1.35), { depth: 0.7, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.35, bevelSegments: 4 })
    g.center()
    return g
  }, [])
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    group.current!.rotation.y += dt * 0.35
    const pulse = 0.85 + 0.15 * Math.sin(t * 1.8)
    mat.current!.emissiveIntensity = lit ? 5 * pulse : 0.55 + 0.1 * Math.sin(t)
    light.current!.intensity = lit ? 1400 * pulse : 60
    halo.current!.material.opacity = lit ? 0.85 * pulse : 0.18
    halo.current!.scale.setScalar(lit ? 22 + 2 * Math.sin(t * 1.8) : 9)
  })
  return (
    <group position={[0, TREE.height + 2.6, 0]}>
      <group ref={group}>
        <mesh geometry={geometry} castShadow>
          <meshStandardMaterial ref={mat} color="#ffd36e" emissive="#ffb43a" metalness={0.8} roughness={0.25} toneMapped={false} />
        </mesh>
      </group>
      <pointLight ref={light} color="#ffc76a" distance={140} decay={1.6} />
      <sprite ref={halo}>
        <spriteMaterial map={glow} color="#ffd88a" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  )
}

// --- Whole tree --------------------------------------------------------------------------------------------
export function ChristmasTree({ litFraction, starLit }: { litFraction: number; starLit: boolean }) {
  const geometry = useTreeGeometry()
  // the skirt drapes over the hollow, so bend flat discs onto the ground
  const skirt = useMemo(() => onGround(new THREE.RingGeometry(TREE.trunkRadius, 15.6, 96, 8), 0.06), [])
  const skirtTrim = useMemo(() => onGround(new THREE.RingGeometry(15.1, 16, 128, 1), 0.08), [])
  const trunkMap = useMemo(() => {
    const t = barkTexture().clone()
    t.repeat.set(3, 1)
    t.needsUpdate = true
    return t
  }, [])
  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors map={needleTexture()} bumpMap={needleTexture()} bumpScale={1.2} roughness={0.9} metalness={0} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, (TREE.skirtBottom + 1.2 - BASIN_DEPTH) / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[TREE.trunkRadius * 0.85, TREE.trunkRadius * 1.15, TREE.skirtBottom + 1.2 + BASIN_DEPTH, 24]} />
        <meshStandardMaterial map={trunkMap} color="#b89a86" roughness={0.95} />
      </mesh>
      {/* tree skirt: a red velvet disc around the trunk */}
      <mesh geometry={skirt} receiveShadow>
        <meshStandardMaterial color="#7d1426" roughness={0.9} />
      </mesh>
      <mesh geometry={skirtTrim}>
        <meshStandardMaterial color="#f3ecdc" roughness={1} />
      </mesh>
      <Ornaments />
      <StringLights litFraction={litFraction} />
      <Star lit={starLit} />
      {/* warm glow from inside the branches, lighting the presents underneath */}
      <pointLight position={[0, 2.6, 0]} color="#ffb867" intensity={260} distance={26} decay={1.7} />
      <pointLight position={[0, 20, 0]} color="#ffcf8a" intensity={500} distance={46} decay={1.6} />
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[TREE.skirtBottom / 2 + 0.5, TREE.trunkRadius + 0.3]} position={[0, TREE.skirtBottom / 2 + 0.5, 0]} />
        <ConeCollider args={[(TREE.height - TREE.skirtBottom) / 2, TREE.baseRadius * 0.92]} position={[0, (TREE.height + TREE.skirtBottom) / 2 + 0.4, 0]} />
      </RigidBody>
    </group>
  )
}
