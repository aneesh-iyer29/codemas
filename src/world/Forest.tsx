import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { clockPos, PLAY_RADIUS, POIS, POI_RING, SPAWN } from '../lib/config'
import { groundHeight, rng } from './shape'

function paint(g: THREE.BufferGeometry, fn: (y: number, n: THREE.Vector3, x: number, z: number) => THREE.Color) {
  const pos = g.attributes.position
  const nor = g.attributes.normal
  const col = new Float32Array(pos.count * 3)
  const n = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(nor, i)
    const c = fn(pos.getY(i), n, pos.getX(i), pos.getZ(i))
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** A stylized snowy pine: wavy-edged tiers with snow on the upper faces. Unit height ~ 10. */
export function makePineGeometry(tiers = 4, snowiness = 0.6) {
  const parts: THREE.BufferGeometry[] = []
  const trunk = new THREE.CylinderGeometry(0.35, 0.5, 2.4, 10).translate(0, 1.2, 0)
  parts.push(paint(trunk.toNonIndexed(), () => new THREE.Color('#5a3d2c')))
  const green = new THREE.Color('#1c463d')
  const tip = new THREE.Color('#4c8659')
  const snow = new THREE.Color('#f1f4fc')
  for (let i = 0; i < tiers; i++) {
    const r = 3.4 * (1 - i / (tiers + 0.6))
    const h = 3.6 * (1 - i / (tiers + 2))
    const y = 1.8 + i * 1.9
    const cone = new THREE.ConeGeometry(r, h, 18, 4, true)
    const p = cone.attributes.position
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k)
      const z = p.getZ(k)
      const yy = p.getY(k)
      const a = Math.atan2(z, x)
      if (yy < -h / 2 + 0.01) {
        const s = 1 + 0.12 * Math.sin(a * 9)
        p.setXYZ(k, x * s, yy - 0.25 * Math.abs(Math.sin(a * 4.5)), z * s)
      }
    }
    cone.computeVertexNormals()
    cone.translate(0, y + h / 2, 0)
    parts.push(
      paint(cone.toNonIndexed(), (yy, n, x, z) => {
        const local = (yy - y) / h
        const c = green.clone().lerp(tip, 1 - local)
        const a = Math.atan2(z, x)
        const s = n.y > 0.3 && Math.sin(a * 9 + i) * 0.5 + 0.5 > 1 - snowiness && local > 0.15 ? 1 : 0
        return c.lerp(snow, s * 0.92)
      }),
    )
  }
  const top = new THREE.ConeGeometry(0.5, 1.4, 12).translate(0, 1.8 + tiers * 1.9 + 0.4, 0)
  parts.push(paint(top.toNonIndexed(), () => snow))
  return mergeGeometries(parts)!
}

type Placed = { x: number; z: number; s: number; rot: number }

function placeTrees(): Placed[] {
  const rand = rng(1225)
  const out: Placed[] = []
  const pois = POIS.map((p) => ({ xz: clockPos(p.hour, p.id === 'rushmore' ? POI_RING + 18 : POI_RING), clear: p.id === 'rushmore' ? 40 : 24 }))
  const blocked = (x: number, z: number, r: number) => {
    const d = Math.hypot(x, z)
    if (d < 30) return true
    for (const { xz, clear } of pois) if (Math.hypot(x - xz[0], z - xz[1]) < clear) return true
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 22) return true
    // keep the spokes and the ring path clear
    const a = Math.atan2(x, -z)
    const step = Math.PI / 6
    if (d < POI_RING && Math.abs(Math.sin(a - Math.round(a / step) * step) * d) < 5) return true
    if (Math.abs(d - 46) < 5) return true
    for (const t of out) if (Math.hypot(t.x - x, t.z - z) < r) return true
    return false
  }
  // dense forest ring around the play area, thinning into the hills
  for (let i = 0; i < 4200 && out.length < 760; i++) {
    const a = rand() * Math.PI * 2
    const d = 92 + Math.pow(rand(), 0.8) * 150
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d
    const s = 0.9 + rand() * 1.1 + (d > PLAY_RADIUS ? 0.5 : 0)
    if (!blocked(x, z, 3.2 * s)) out.push({ x, z, s, rot: rand() * Math.PI * 2 })
  }
  // scattered groves inside the ring
  for (let i = 0; i < 1500 && out.length < 860; i++) {
    const a = rand() * Math.PI * 2
    const d = 32 + rand() * 60
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d
    const s = 0.6 + rand() * 0.7
    if (rand() < 0.5 && !blocked(x, z, 7)) out.push({ x, z, s, rot: rand() * Math.PI * 2 })
  }
  return out
}

export function Forest() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => makePineGeometry(), [])
  const trees = useMemo(placeTrees, [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    trees.forEach((t, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot)
      m.compose(new THREE.Vector3(t.x, groundHeight(t.x, t.z) - 0.2, t.z), q, new THREE.Vector3(t.s, t.s * (0.9 + (i % 5) * 0.06), t.s))
      ref.current!.setMatrixAt(i, m)
    })
    ref.current!.instanceMatrix.needsUpdate = true
    ref.current!.computeBoundingSphere()
  }, [trees])

  const colliders = trees.filter((t) => Math.hypot(t.x, t.z) < PLAY_RADIUS + 20)

  return (
    <>
      <instancedMesh ref={ref} args={[geometry, undefined, trees.length]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.92} />
      </instancedMesh>
      <RigidBody type="fixed" colliders={false}>
        {colliders.map((t, i) => (
          <CylinderCollider key={i} args={[3, 0.9 * t.s]} position={[t.x, groundHeight(t.x, t.z) + 3, t.z]} />
        ))}
      </RigidBody>
    </>
  )
}
