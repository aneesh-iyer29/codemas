import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CylinderCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import { RAMP, rampPoint, TOP_PLATFORM, treeSurface } from './shape'
import { useGlowTexture } from './Sky'

export const GROW_SECONDS = 4.2
const SAMPLES = 72

type Built = { geometry: THREE.BufferGeometry; collider: [Float32Array, Uint32Array]; bulbs: THREE.Vector3[]; supportFrom: THREE.Vector3; supportTo: THREE.Vector3 }

function frameAt(u: number) {
  const { pos, angle } = rampPoint(u)
  const outward = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle))
  return { pos, outward }
}

/** One curved bough-walkway segment. Triangles are ordered along the path so drawRange can grow it. */
function buildSegment(i: number): Built {
  const u0 = i / RAMP.segments
  const u1 = (i + 1) / RAMP.segments
  const half = RAMP.width / 2
  const th = RAMP.thickness
  const verts: number[] = []
  const cols: number[] = []
  const snow = new THREE.Color('#f4f8ff')
  const snowShade = new THREE.Color('#d7e2f3')
  const needle = new THREE.Color('#2a6644')
  const under = new THREE.Color('#163b28')
  const ring: THREE.Vector3[][] = []
  for (let s = 0; s <= SAMPLES; s++) {
    const u = u0 + ((u1 - u0) * s) / SAMPLES
    const { pos, outward } = frameAt(u)
    const wob = 0.12 * Math.sin(s * 1.7 + i)
    const inT = pos.clone().addScaledVector(outward, -half + wob)
    const outT = pos.clone().addScaledVector(outward, half + wob)
    // a soft snowy crown: the middle of the top bulges up a little
    const midT = pos.clone().addScaledVector(outward, wob).add(new THREE.Vector3(0, 0.12, 0))
    const outB = outT.clone().add(new THREE.Vector3(0, -th, 0)).addScaledVector(outward, -0.25)
    const inB = inT.clone().add(new THREE.Vector3(0, -th, 0)).addScaledVector(outward, 0.25)
    ring.push([inT, midT, outT, outB, inB])
  }
  const push = (v: THREE.Vector3, c: THREE.Color) => {
    verts.push(v.x, v.y, v.z)
    cols.push(c.r, c.g, c.b)
  }
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, ca: THREE.Color, cb = ca) => {
    push(a, ca); push(b, ca); push(c, cb)
    push(c, cb); push(b, ca); push(d, cb)
  }
  for (let s = 0; s < SAMPLES; s++) {
    const A = ring[s]
    const B = ring[s + 1]
    const shade = s % 2 === 0 ? snow : snowShade
    quad(A[0], B[0], A[1], B[1], snow, shade) // top inner half
    quad(A[1], B[1], A[2], B[2], shade, snow) // top outer half
    quad(A[2], B[2], A[3], B[3], needle) // outer side
    quad(A[3], B[3], A[4], B[4], under) // bottom
    quad(A[4], B[4], A[0], B[0], needle) // inner side
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.computeVertexNormals()

  // collider: walking surface plus invisible guard walls on both edges so nobody slips off
  const cv: number[] = []
  const ci: number[] = []
  const WALL = 1.4
  for (let s = 0; s <= SAMPLES; s++) {
    const [inT, , outT] = ring[s]
    cv.push(inT.x, inT.y, inT.z, outT.x, outT.y, outT.z, inT.x, inT.y + WALL, inT.z, outT.x, outT.y + WALL, outT.z)
  }
  for (let s = 0; s < SAMPLES; s++) {
    const a = s * 4
    const b = (s + 1) * 4
    ci.push(a, b, a + 1, a + 1, b, b + 1) // floor
    ci.push(a, a + 2, b, b, a + 2, b + 2) // inner wall
    ci.push(a + 1, b + 1, a + 3, a + 3, b + 1, b + 3) // outer wall
  }

  const bulbs: THREE.Vector3[] = []
  for (let s = 2; s < SAMPLES; s += 4) {
    const u = u0 + ((u1 - u0) * s) / SAMPLES
    const { pos, outward } = frameAt(u)
    bulbs.push(pos.clone().addScaledVector(outward, half + 0.05).add(new THREE.Vector3(0, -0.2, 0)))
  }

  const mid = frameAt((u0 + u1) / 2)
  const supportTo = mid.pos.clone().addScaledVector(mid.outward, -half + 0.4).add(new THREE.Vector3(0, -th * 0.6, 0))
  const supportFrom = mid.outward.clone().multiplyScalar(Math.max(0.6, treeSurface(mid.pos.y - 2) * 0.55)).setY(mid.pos.y - 2.6)

  return { geometry: g, collider: [new Float32Array(cv), new Uint32Array(ci)], bulbs, supportFrom, supportTo }
}

function Support({ from, to, progress }: { from: THREE.Vector3; to: THREE.Vector3; progress: number }) {
  const { position, quaternion, length } = useMemo(() => {
    const dir = to.clone().sub(from)
    const len = dir.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    return { position: from.clone().lerp(to, 0.5), quaternion: q, length: len }
  }, [from, to])
  if (progress <= 0) return null
  return (
    <mesh position={position} quaternion={quaternion} scale={[1, Math.min(1, progress * 2), 1]} castShadow>
      <cylinderGeometry args={[0.35, 0.75, length, 10]} />
      <meshStandardMaterial color="#4a2f1f" roughness={0.9} />
    </mesh>
  )
}

function Segment({ built, progress, solid }: { built: Built; progress: number; solid: boolean }) {
  const bulbRef = useRef<THREE.InstancedMesh>(null)
  const total = built.geometry.attributes.position.count
  useLayoutEffect(() => {
    built.geometry.setDrawRange(0, Math.floor((total / SAMPLES) * Math.round(progress * SAMPLES)))
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    built.bulbs.forEach((p, k) => {
      const visible = k / built.bulbs.length < progress
      m.makeScale(visible ? 0.2 : 0, visible ? 0.26 : 0, visible ? 0.2 : 0).setPosition(p)
      bulbRef.current!.setMatrixAt(k, m)
      bulbRef.current!.setColorAt(k, c.set(k % 2 ? '#ff5d5d' : '#ffd36b').multiplyScalar(3))
    })
    bulbRef.current!.instanceMatrix.needsUpdate = true
    if (bulbRef.current!.instanceColor) bulbRef.current!.instanceColor.needsUpdate = true
  }, [built, progress, total])

  return (
    <group>
      {progress > 0 && (
        <mesh geometry={built.geometry} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
      <instancedMesh ref={bulbRef} args={[undefined, undefined, built.bulbs.length]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <Support from={built.supportFrom} to={built.supportTo} progress={progress} />
      {solid && (
        <RigidBody type="fixed" colliders={false}>
          <TrimeshCollider args={built.collider} />
        </RigidBody>
      )}
    </group>
  )
}

/**
 * The spiral of boughs around the tree. `grown` holds fully grown segments; `growing` animates one in.
 * When all 11 are grown the top platform appears, holding the Day 12 present below the star.
 */
export function BranchPath({ grown, growing }: { grown: Set<number>; growing: { segment: number; start: number } | null }) {
  const segments = useMemo(() => Array.from({ length: RAMP.segments }, (_, i) => buildSegment(i)), [])
  const tipRef = useRef<THREE.Sprite>(null)
  const glow = useGlowTexture()
  const progressRef = useRef(0)
  const [, setTick] = useState(0)
  const force = () => setTick((n) => n + 1)

  useFrame(() => {
    if (!growing) return
    const p = Math.min(1, (performance.now() - growing.start) / 1000 / GROW_SECONDS)
    const eased = 1 - Math.pow(1 - p, 3)
    if (Math.abs(eased - progressRef.current) > 0.004 || p === 1) {
      progressRef.current = eased
      force()
    }
    const u = (growing.segment + eased) / RAMP.segments
    const { pos } = rampPoint(u)
    tipRef.current!.position.copy(pos).add(new THREE.Vector3(0, 0.6, 0))
    tipRef.current!.scale.setScalar(5 + Math.sin(performance.now() / 90) * 0.8)
  })

  const complete = grown.size >= RAMP.segments

  return (
    <group>
      {segments.map((b, i) => {
        const isGrowing = growing?.segment === i
        const progress = isGrowing ? progressRef.current : grown.has(i) ? 1 : 0
        return <Segment key={i} built={b} progress={progress} solid={grown.has(i) && !isGrowing} />
      })}
      <sprite ref={tipRef} visible={!!growing}>
        <spriteMaterial map={glow} color="#ffe2a0" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      {complete && (
        <group position={[0, TOP_PLATFORM.y, 0]}>
          <mesh position={[0, -0.35, 0]} receiveShadow castShadow>
            <cylinderGeometry args={[TOP_PLATFORM.radius, TOP_PLATFORM.radius - 0.6, 0.7, 40]} />
            <meshStandardMaterial color="#eef4ff" roughness={0.9} />
          </mesh>
          <RigidBody type="fixed" colliders={false}>
            <CylinderCollider args={[0.35, TOP_PLATFORM.radius]} position={[0, -0.35, 0]} />
          </RigidBody>
        </group>
      )}
    </group>
  )
}
