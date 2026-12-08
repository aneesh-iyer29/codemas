import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { roughen } from '../materials'
import { useGlowTexture } from '../Sky'
import { Box, Cyl, FONT_BODY, FONT_DISPLAY, GableRoof, type HidingSpot, NameSign, Pine, SnowCap, useMats } from './kit'

type V3 = [number, number, number]

/** Track centre line (runs along X) and platform height. */
const TZ = -4
const PH = 0.5

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'luggage-cart', label: 'Among the trunks on the luggage cart', x: -2.5, y: 0.95, z: 0.8 },
  { id: 'cab', label: 'On the floor of the locomotive cab', x: 1.9, y: 1.0, z: -4.3 },
]

let cachedMats: ReturnType<typeof makeStationMats> | null = null
function makeStationMats() {
  return {
    locoRed: new THREE.MeshStandardMaterial({ color: '#b0262c', roughness: 0.55, metalness: 0.15 }),
    locoBlack: new THREE.MeshStandardMaterial({ color: '#23242b', roughness: 0.5, metalness: 0.35 }),
    gravel: new THREE.MeshStandardMaterial({ color: '#6d6872', roughness: 1 }),
    coal: new THREE.MeshStandardMaterial({ color: '#1c1c22', roughness: 0.8, flatShading: true }),
    safety: new THREE.MeshStandardMaterial({ color: '#e8c547', roughness: 0.8 }),
    board: new THREE.MeshStandardMaterial({ color: '#1b3a30', roughness: 0.95 }),
    clockFace: new THREE.MeshStandardMaterial({ color: '#f6ecd2', emissive: '#ffcf8a', emissiveIntensity: 0.35, roughness: 0.7 }),
    hand: new THREE.MeshStandardMaterial({ color: '#2a1c12' }),
    puffs: Array.from({ length: 5 }, () => new THREE.SpriteMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false })),
  }
}
function useStationMats() {
  return useMemo(() => (cachedMats ??= makeStationMats()), [])
}

const xf = (p: V3, r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) =>
  new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s))

/** An instanced mesh from a fixed list of transforms. */
function Instanced({ geo, mat, list, shadow = true }: { geo: THREE.BufferGeometry; mat: THREE.Material; list: THREE.Matrix4[]; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = ref.current!
    list.forEach((m, i) => im.setMatrixAt(i, m))
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
  }, [list])
  return <instancedMesh ref={ref} args={[geo, mat, list.length]} castShadow={shadow} receiveShadow />
}

function Track() {
  const m = useMats()
  const s = useStationMats()
  const sleeperGeo = useMemo(() => new THREE.BoxGeometry(0.32, 0.12, 2.4), [])
  const sleepers = useMemo(() => Array.from({ length: 45 }, (_, i) => xf([-17.6 + i * 0.8, 0.2, TZ])), [])
  return (
    <group>
      <Box size={[36.4, 0.16, 3.2]} position={[0, 0.08, TZ]} mat={s.gravel} shadow={false} />
      <Instanced geo={sleeperGeo} mat={m.darkWood} list={sleepers} />
      {[-0.6, 0.6].map((dz) => (
        <Box key={dz} size={[36, 0.14, 0.12]} position={[0, 0.33, TZ + dz]} mat={m.metal} />
      ))}
      <CuboidCollider args={[18.2, 0.2, 1.6]} position={[0, 0.2, TZ]} />
      <BufferStop x={17.5} />
      <BufferStop x={-17.5} />
    </group>
  )
}

function BufferStop({ x }: { x: number }) {
  const m = useMats()
  const s = useStationMats()
  const dir = -Math.sign(x)
  return (
    <group position={[x, 0, TZ]}>
      {[-0.6, 0.6].map((dz) => (
        <Box key={dz} size={[0.25, 1.0, 0.25]} position={[0, 0.7, dz]} mat={m.darkWood} />
      ))}
      <Box size={[0.4, 0.45, 2.6]} position={[0, 1.15, 0]} mat={s.locoRed} />
      {[-0.75, 0.75].map((dz) => (
        <Cyl key={dz} r={0.16} h={0.4} position={[dir * 0.38, 1.15, dz]} rotation={[0, 0, Math.PI / 2]} mat={m.metal} seg={10} />
      ))}
      <SnowCap size={[0.55, 0.25, 2.75]} position={[0, 1.37, 0]} />
      <CuboidCollider args={[0.35, 0.7, 1.3]} position={[0, 0.7, 0]} />
    </group>
  )
}

/** Steam puffs rising from the chimney and drifting back over the cab. */
function Steam({ position }: { position: V3 }) {
  const s = useStationMats()
  const glow = useGlowTexture()
  const refs = useRef<(THREE.Sprite | null)[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    refs.current.forEach((sp, i) => {
      if (!sp) return
      const p = (t * 0.35 + i / 5) % 1
      sp.position.set(-p * 1.6 + Math.sin(t * 1.3 + i) * 0.1, p * 3.2, Math.sin(i * 2.1 + t * 0.7) * 0.25)
      sp.scale.setScalar(0.7 + p * 2.4)
      ;(sp.material as THREE.SpriteMaterial).opacity = 0.75 * (1 - p) * Math.min(1, p * 6)
    })
  })
  return (
    <group position={position}>
      {s.puffs.map((mat, i) => {
        mat.map = glow
        return <sprite key={i} ref={(el) => { refs.current[i] = el }} material={mat} />
      })}
    </group>
  )
}

function Locomotive() {
  const m = useMats()
  const s = useStationMats()
  const wheelGeo = useMemo(() => new THREE.CylinderGeometry(1, 1, 0.14, 18), [])
  const coalGeo = useMemo(() => roughen(new THREE.IcosahedronGeometry(1, 2).scale(1.3, 0.45, 1.0), 0.08, 3, 2), [])
  const wheels = useMemo(() => {
    const list: THREE.Matrix4[] = []
    const add = (x: number, r: number) =>
      [-0.66, 0.66].forEach((dz) => list.push(xf([x, 0.4 + r, TZ + dz], [Math.PI / 2, 0, 0], [r, 1, r])))
    ;[3.6, 4.85, 6.1].forEach((x) => add(x, 0.55))
    add(7.85, 0.38)
    ;[-1.9, 0.0].forEach((x) => add(x, 0.38))
    ;[-10.3, -9.5, -4.9, -4.1].forEach((x) => add(x, 0.38))
    return list
  }, [])
  const ax: V3 = [0, 0, Math.PI / 2] // cylinders lying along X
  return (
    <group>
      <Instanced geo={wheelGeo} mat={s.locoRed} list={wheels} />
      {[-0.76, 0.76].map((dz) => (
        <Box key={dz} size={[2.7, 0.1, 0.06]} position={[4.85, 0.95, TZ + dz]} mat={m.metal} />
      ))}

      {/* engine: frame, running board, boiler, smokebox */}
      <Box size={[8.0, 0.35, 1.1]} position={[4.8, 0.85, TZ]} mat={s.locoBlack} />
      <Box size={[5.6, 0.08, 2.3]} position={[5.8, 1.56, TZ]} mat={s.locoRed} />
      <Cyl r={0.85} h={5.0} position={[5.5, 2.45, TZ]} rotation={ax} mat={s.locoBlack} seg={20} />
      <Cyl r={0.9} h={0.9} position={[8.1, 2.45, TZ]} rotation={ax} mat={m.metal} seg={20} />
      <Cyl r={0.72} h={0.1} position={[8.6, 2.45, TZ]} rotation={ax} mat={s.locoBlack} seg={20} />
      {[4.0, 5.6, 7.2].map((x) => (
        <Cyl key={x} r={0.875} h={0.08} position={[x, 2.45, TZ]} rotation={ax} mat={m.brass} seg={20} shadow={false} />
      ))}
      {/* chimney with flared top, dome, sandbox */}
      <Cyl r={0.24} rBottom={0.3} h={1.1} position={[8.1, 3.75, TZ]} mat={s.locoBlack} seg={12} />
      <Cyl r={0.42} rBottom={0.26} h={0.32} position={[8.1, 4.42, TZ]} mat={s.locoBlack} seg={12} />
      <Cyl r={0.34} h={0.5} position={[6.0, 3.35, TZ]} mat={m.brass} seg={12} />
      <mesh position={[6.0, 3.6, TZ]} material={m.brass} castShadow>
        <sphereGeometry args={[0.34, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <Box size={[0.8, 0.4, 0.9]} position={[4.4, 3.35, TZ]} mat={s.locoRed} />
      <SnowCap size={[0.9, 0.2, 1.0]} position={[4.4, 3.55, TZ]} />
      {/* headlamp */}
      <Box size={[0.4, 0.4, 0.4]} position={[8.5, 3.45, TZ]} mat={s.locoBlack} />
      <mesh position={[8.71, 3.45, TZ]} rotation={[0, Math.PI / 2, 0]} material={m.window}>
        <circleGeometry args={[0.15, 12]} />
      </mesh>
      {/* pistons, buffer beam, buffers, cowcatcher */}
      {[-1.0, 1.0].map((dz) => (
        <Cyl key={dz} r={0.3} h={1.1} position={[7.4, 1.1, TZ + dz]} rotation={ax} mat={s.locoBlack} seg={12} />
      ))}
      <Box size={[0.2, 0.42, 2.5]} position={[8.75, 1.05, TZ]} mat={s.locoRed} />
      {[-0.8, 0.8].map((dz) => (
        <Cyl key={dz} r={0.14} h={0.35} position={[9.0, 1.05, TZ + dz]} rotation={ax} mat={m.metal} seg={10} />
      ))}
      <Box size={[0.9, 0.5, 2.0]} position={[9.15, 0.62, TZ]} rotation={[0, 0, -0.55]} mat={s.locoRed} />

      {/* cab: floor at y 1.0, open doorway on the platform (+Z) side, open at the back */}
      <Box size={[2.2, 0.4, 2.4]} position={[1.9, 0.8, TZ]} mat={s.locoRed} />
      <Box size={[0.15, 2.6, 2.4]} position={[2.93, 2.3, TZ]} mat={s.locoRed} />
      <Box size={[2.2, 2.6, 0.12]} position={[1.9, 2.3, TZ - 1.14]} mat={s.locoRed} />
      <Box size={[0.5, 2.6, 0.12]} position={[1.05, 2.3, TZ + 1.14]} mat={s.locoRed} />
      <Box size={[0.35, 2.6, 0.12]} position={[2.78, 2.3, TZ + 1.14]} mat={s.locoRed} />
      <Box size={[2.9, 0.16, 2.9]} position={[1.9, 3.68, TZ]} mat={s.locoBlack} />
      <SnowCap size={[2.9, 0.3, 2.9]} position={[1.9, 3.76, TZ]} />
      {/* glowing firebox door and gauge on the backhead */}
      <mesh position={[2.84, 1.55, TZ]} rotation={[0, -Math.PI / 2, 0]} material={m.window}>
        <planeGeometry args={[0.6, 0.45]} />
      </mesh>
      <Cyl r={0.12} h={0.06} position={[2.84, 2.6, TZ + 0.4]} rotation={ax} mat={m.brass} seg={10} shadow={false} />
      {/* cab side windows on the far side */}
      <mesh position={[1.9, 2.75, TZ - 1.21]} rotation={[0, Math.PI, 0]} material={s.locoBlack}>
        <planeGeometry args={[1.2, 0.7]} />
      </mesh>
      {/* step bridging platform edge and cab floor */}
      <Box size={[1.3, 0.08, 0.84]} position={[1.95, 0.71, -2.42]} mat={m.metal} />
      <Box size={[0.08, 0.3, 0.08]} position={[1.4, 0.86, -2.82]} mat={m.metal} />
      <Box size={[0.08, 0.3, 0.08]} position={[2.5, 0.86, -2.82]} mat={m.metal} />

      {/* tender */}
      <Box size={[2.9, 0.3, 1.2]} position={[-0.95, 0.75, TZ]} mat={s.locoBlack} />
      <Box size={[2.9, 1.5, 2.3]} position={[-0.95, 1.65, TZ]} mat={s.locoBlack} />
      <Box size={[2.92, 0.16, 2.32]} position={[-0.95, 2.0, TZ]} mat={s.locoRed} shadow={false} />
      <mesh geometry={coalGeo} position={[-0.95, 2.4, TZ]} material={s.coal} castShadow />
      <SnowCap size={[1.6, 0.35, 1.3]} position={[-1.3, 2.62, TZ]} />

      {/* carriage */}
      <Box size={[8.0, 0.3, 1.2]} position={[-7.2, 0.85, TZ]} mat={s.locoBlack} />
      <Box size={[8.4, 2.1, 2.5]} position={[-7.2, 2.05, TZ]} mat={m.fabricGreen} />
      <Box size={[8.44, 0.75, 2.54]} position={[-7.2, 2.35, TZ]} mat={m.plaster} />
      <CarriageWindows />
      <Box size={[8.8, 0.22, 2.8]} position={[-7.2, 3.2, TZ]} mat={s.locoBlack} />
      <SnowCap size={[8.9, 0.45, 2.9]} position={[-7.2, 3.3, TZ]} />
      {[-1.5, 1.5].map((dz) => (
        <Box key={dz} size={[0.05, 0.5, 0.05]} position={[-11.55, 1.25, TZ + dz * 0.5]} mat={m.brass} shadow={false} />
      ))}
      {/* couplings */}
      <Box size={[0.5, 0.15, 0.15]} position={[0.65, 0.9, TZ]} mat={m.metal} />
      <Box size={[0.7, 0.15, 0.15]} position={[-2.7, 0.9, TZ]} mat={m.metal} />

      {/* colliders: engine body, cab shell, tender, carriage, step + ramp */}
      <CuboidCollider args={[3.1, 1.45, 1.2]} position={[6.1, 1.85, TZ]} />
      <CylinderCollider args={[0.4, 0.4]} position={[8.1, 3.9, TZ]} />
      <CuboidCollider args={[1.1, 0.2, 1.2]} position={[1.9, 0.8, TZ]} />
      <CuboidCollider args={[0.08, 1.3, 1.2]} position={[2.93, 2.3, TZ]} />
      <CuboidCollider args={[1.1, 1.3, 0.06]} position={[1.9, 2.3, TZ - 1.14]} />
      <CuboidCollider args={[0.25, 1.3, 0.06]} position={[1.05, 2.3, TZ + 1.14]} />
      <CuboidCollider args={[0.18, 1.3, 0.06]} position={[2.78, 2.3, TZ + 1.14]} />
      <CuboidCollider args={[1.45, 0.08, 1.45]} position={[1.9, 3.68, TZ]} />
      <CuboidCollider args={[1.45, 1.0, 1.15]} position={[-0.95, 1.4, TZ]} />
      <CuboidCollider args={[4.2, 1.5, 1.25]} position={[-7.2, 1.9, TZ]} />
      <CuboidCollider args={[0.65, 0.15, 0.42]} position={[1.95, 0.6, -2.42]} />
      {/* invisible ramp from the platform (y 0.5 at z -0.5) up to the cab floor (y 1.0 at z -2.84) */}
      <CuboidCollider args={[0.6, 0.1, 1.2]} position={[1.95, 0.65, -1.67]} rotation={[0.21, 0, 0]} />
    </group>
  )
}

function CarriageWindows() {
  const m = useMats()
  const geo = useMemo(() => new THREE.PlaneGeometry(1.0, 0.55), [])
  const list = useMemo(() => {
    const out: THREE.Matrix4[] = []
    for (let i = 0; i < 5; i++) {
      const x = -10.4 + i * 1.6
      out.push(xf([x, 2.38, TZ + 1.28]))
      out.push(xf([x, 2.38, TZ - 1.28], [0, Math.PI, 0]))
    }
    return out
  }, [])
  return <Instanced geo={geo} mat={m.window} list={list} shadow={false} />
}

function Platform() {
  const m = useMats()
  const s = useStationMats()
  return (
    <group>
      <Box size={[22, PH, 9]} position={[-1, PH / 2, 2.5]} mat={m.stone} solid />
      <Box size={[22.1, 0.1, 0.5]} position={[-1, PH + 0.02, -1.95]} mat={m.plaster} shadow={false} />
      <Box size={[22, 0.02, 0.14]} position={[-1, PH + 0.08, -1.55]} mat={s.safety} shadow={false} />
      {/* two steps at the front (+Z) */}
      <Box size={[12, 0.25, 0.45]} position={[2, 0.125, 7.225]} mat={m.stone} solid />
      <CuboidCollider args={[6, 0.1, 0.515]} position={[2, 0.135, 7.45]} rotation={[0.507, 0, 0]} />
      {/* ramp down at the +X end */}
      <Box size={[3.04, 0.3, 4]} position={[11.5, 0.1, 0.5]} rotation={[0, 0, -0.165]} mat={m.stone} solid />
    </group>
  )
}

function ClockFace({ position }: { position: V3 }) {
  const s = useStationMats()
  const hr = useRef<THREE.Group>(null)
  const mn = useRef<THREE.Group>(null)
  useFrame(() => {
    const d = new Date()
    const mins = d.getMinutes() + d.getSeconds() / 60
    mn.current!.rotation.z = -(mins / 60) * Math.PI * 2
    hr.current!.rotation.z = -(((d.getHours() % 12) + mins / 60) / 12) * Math.PI * 2
  })
  return (
    <group position={position}>
      <mesh material={s.clockFace}>
        <circleGeometry args={[0.5, 28]} />
      </mesh>
      <mesh position={[0, 0, -0.01]} material={s.locoBlack}>
        <ringGeometry args={[0.48, 0.6, 28]} />
      </mesh>
      <group ref={hr} position={[0, 0, 0.02]}>
        <mesh position={[0, 0.13, 0]} material={s.hand}>
          <boxGeometry args={[0.06, 0.28, 0.02]} />
        </mesh>
      </group>
      <group ref={mn} position={[0, 0, 0.04]}>
        <mesh position={[0, 0.19, 0]} material={s.hand}>
          <boxGeometry args={[0.04, 0.4, 0.02]} />
        </mesh>
      </group>
    </group>
  )
}

function StationHouse() {
  const m = useMats()
  const glow = useGlowTexture()
  const cx = -8.5
  const cz = 3.25
  return (
    <group>
      <Box size={[6.1, 0.4, 4.6]} position={[cx, PH + 0.2, cz]} mat={m.darkStone} />
      <Box size={[6, 3, 4.5]} position={[cx, PH + 1.5, cz]} mat={m.plaster} solid />
      {[-2.95, 2.95].flatMap((dx) => [-2.2, 2.2].map((dz) => (
        <Box key={`${dx}${dz}`} size={[0.25, 3.05, 0.25]} position={[cx + dx, PH + 1.52, cz + dz]} mat={m.darkWood} />
      )))}
      <Box size={[6.1, 0.22, 4.6]} position={[cx, PH + 2.95, cz]} mat={m.darkWood} />
      <group position={[cx, PH, cz]} rotation={[0, Math.PI / 2, 0]}>
        <GableRoof w={4.5} d={6} y={3.0} pitch={0.55} overhang={0.5} />
      </group>
      <Box size={[0.6, 1.3, 0.6]} position={[cx - 1.4, 5.1, cz - 0.8]} mat={m.stone} />
      <SnowCap size={[0.75, 0.3, 0.75]} position={[cx - 1.4, 5.75, cz - 0.8]} />
      <ClockFace position={[cx, PH + 3.85, cz + 2.27]} />

      {/* front (+Z): door with wreath, glowing ticket window with counter */}
      <Box size={[1.2, 2.2, 0.1]} position={[cx - 1.6, PH + 1.1, cz + 2.28]} mat={m.redWood} />
      <mesh position={[cx - 1.6, PH + 1.75, cz + 2.37]} material={m.fabricGreen}>
        <torusGeometry args={[0.24, 0.08, 6, 16]} />
      </mesh>
      <mesh position={[cx + 1.1, PH + 1.5, cz + 2.26]} material={m.window}>
        <planeGeometry args={[1.5, 1.0]} />
      </mesh>
      <Box size={[1.7, 0.1, 0.08]} position={[cx + 1.1, PH + 2.05, cz + 2.29]} mat={m.darkWood} />
      <Box size={[0.08, 1.1, 0.08]} position={[cx + 1.1, PH + 1.5, cz + 2.29]} mat={m.darkWood} shadow={false} />
      <Box size={[1.8, 0.12, 0.45]} position={[cx + 1.1, PH + 0.98, cz + 2.45]} mat={m.wood} />
      <Text font={FONT_DISPLAY} fontSize={0.26} color="#3a2414" position={[cx + 1.1, PH + 2.35, cz + 2.27]} anchorY="middle">
        Tickets
      </Text>
      <sprite position={[cx + 1.1, PH + 1.5, cz + 2.7]} scale={3}>
        <spriteMaterial map={glow} color="#ffb867" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      {/* track side windows and the side window under the canopy */}
      {[-1.4, 1.4].map((dx) => (
        <mesh key={dx} position={[cx + dx, PH + 1.7, cz - 2.26]} rotation={[0, Math.PI, 0]} material={m.window}>
          <planeGeometry args={[1.1, 1.2]} />
        </mesh>
      ))}
      <mesh position={[cx + 3.01, PH + 1.7, cz - 0.5]} rotation={[0, Math.PI / 2, 0]} material={m.window}>
        <planeGeometry args={[1.1, 1.2]} />
      </mesh>
    </group>
  )
}

function Canopy() {
  const m = useMats()
  const postGeo = useMemo(() => new THREE.CylinderGeometry(0.12, 0.14, 3.5, 8), [])
  const spots = useMemo(() => [-4.5, -0.5, 3.5, 7.5].flatMap((x) => [-1.3, 2.9].map((z) => [x, z] as [number, number])), [])
  const posts = useMemo(() => spots.map(([x, z]) => xf([x, PH + 1.75, z])), [spots])
  return (
    <group>
      <Instanced geo={postGeo} mat={m.darkWood} list={posts} />
      {[-1.3, 2.9].map((z) => (
        <Box key={z} size={[14.5, 0.2, 0.2]} position={[1.75, PH + 3.3 + (z < 0 ? 0 : 0.25), z]} mat={m.darkWood} />
      ))}
      <group position={[1.75, PH + 3.55, 0.8]} rotation={[-0.08, 0, 0]}>
        <Box size={[14.5, 0.18, 5.4]} mat={m.redWood} />
        <SnowCap size={[14.7, 0.4, 5.5]} position={[0, 0.08, 0]} />
        <Box size={[14.5, 0.35, 0.08]} position={[0, -0.2, -2.7]} mat={m.plaster} />
      </group>
      {[-2.5, 1.75, 6].map((x) => (
        <mesh key={x} position={[x, PH + 3.05, 0.8]} material={m.window}>
          <sphereGeometry args={[0.13, 8, 6]} />
        </mesh>
      ))}
      {spots.map(([x, z]) => (
        <CylinderCollider key={`${x}${z}`} args={[1.65, 0.15]} position={[x, PH + 1.65, z]} />
      ))}
      <CuboidCollider args={[7.25, 0.2, 2.7]} position={[1.75, PH + 3.55, 0.8]} rotation={[-0.08, 0, 0]} />
    </group>
  )
}

function Bench({ position }: { position: V3 }) {
  const m = useMats()
  return (
    <group position={position}>
      <Box size={[1.8, 0.1, 0.5]} position={[0, 0.48, 0]} mat={m.wood} />
      <Box size={[1.8, 0.4, 0.08]} position={[0, 0.82, 0.24]} mat={m.wood} />
      {[-0.75, 0.75].map((x) => (
        <Box key={x} size={[0.08, 0.9, 0.5]} position={[x, 0.45, 0.02]} mat={m.metal} />
      ))}
      <CuboidCollider args={[0.9, 0.5, 0.3]} position={[0, 0.5, 0]} />
    </group>
  )
}

function Lamp({ position }: { position: V3 }) {
  const m = useMats()
  const glow = useGlowTexture()
  return (
    <group position={position}>
      <Cyl r={0.08} rBottom={0.13} h={3.6} position={[0, 1.8, 0]} mat={m.metal} seg={8} />
      <Box size={[0.5, 0.6, 0.5]} position={[0, 3.85, 0]} mat={m.metal} />
      <Box size={[0.38, 0.46, 0.38]} position={[0, 3.85, 0]} mat={m.window} shadow={false} />
      <mesh position={[0, 4.27, 0]} material={m.snow}>
        <coneGeometry args={[0.45, 0.32, 4]} />
      </mesh>
      <sprite position={[0, 3.85, 0]} scale={3}>
        <spriteMaterial map={glow} color="#ffcf8a" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <CylinderCollider args={[1.9, 0.2]} position={[0, 1.9, 0]} />
    </group>
  )
}

function Timetable({ position }: { position: V3 }) {
  const m = useMats()
  const s = useStationMats()
  return (
    <group position={position}>
      {[-0.95, 0.95].map((x) => (
        <Cyl key={x} r={0.07} h={2.5} position={[x, 1.25, 0]} mat={m.darkWood} seg={6} />
      ))}
      <Box size={[2.1, 1.35, 0.1]} position={[0, 1.85, 0]} mat={m.wood} />
      <mesh position={[0, 1.85, 0.06]} material={s.board}>
        <planeGeometry args={[1.9, 1.15]} />
      </mesh>
      <SnowCap size={[2.2, 0.2, 0.25]} position={[0, 2.55, 0]} />
      <Text font={FONT_DISPLAY} fontSize={0.2} color="#f4c56a" position={[-0.82, 2.3, 0.07]} anchorX="left" anchorY="top">
        Departures
      </Text>
      <Text font={FONT_BODY} fontSize={0.12} color="#f3ead6" position={[-0.82, 2.03, 0.07]} anchorX="left" anchorY="top" lineHeight={1.5}>
        {'North Pole Express    12:00\nTree Junction           12:25\nCipher Falls              13:10\nLighthouse Point       14:40'}
      </Text>
      <CuboidCollider args={[1.05, 1.25, 0.15]} position={[0, 1.25, 0]} />
    </group>
  )
}

function LuggageCart({ position }: { position: V3 }) {
  const m = useMats()
  const ax: V3 = [Math.PI / 2, 0, 0]
  return (
    <group position={position}>
      {/* deck top at local y 0.45 */}
      <Box size={[2.4, 0.1, 1.2]} position={[0, 0.4, 0]} mat={m.wood} />
      <Box size={[2.4, 0.12, 0.08]} position={[0, 0.3, 0.55]} mat={m.metal} shadow={false} />
      <Box size={[2.4, 0.12, 0.08]} position={[0, 0.3, -0.55]} mat={m.metal} shadow={false} />
      {[-0.95, 0.95].flatMap((x) => [-0.55, 0.55].map((z) => (
        <Cyl key={`${x}${z}`} r={0.17} h={0.08} position={[x, 0.17, z]} rotation={ax} mat={m.metal} seg={10} />
      )))}
      <Cyl r={0.04} h={1.1} position={[1.55, 0.75, 0]} rotation={[0, 0, -0.7]} mat={m.metal} seg={6} />
      <Cyl r={0.05} h={0.9} position={[1.92, 1.17, 0]} rotation={ax} mat={m.darkWood} seg={6} />
      {/* left stack */}
      <Box size={[0.7, 0.5, 1.0]} position={[-0.85, 0.7, 0]} mat={m.darkWood} />
      <Box size={[0.72, 0.06, 1.02]} position={[-0.85, 0.75, 0]} mat={m.brass} shadow={false} />
      <Box size={[0.62, 0.4, 0.85]} position={[-0.85, 1.15, 0.03]} mat={m.fabricRed} />
      <Box size={[0.5, 0.32, 0.7]} position={[-0.85, 1.51, -0.02]} mat={m.redWood} />
      <SnowCap size={[0.5, 0.12, 0.7]} position={[-0.85, 1.67, -0.02]} />
      {/* right stack */}
      <Box size={[0.7, 0.55, 1.0]} position={[0.85, 0.72, 0]} mat={m.fabricGreen} />
      <Box size={[0.62, 0.3, 0.9]} position={[0.85, 1.15, 0]} mat={m.wood} />
      <Cyl r={0.24} h={0.3} position={[0.85, 1.45, 0.1]} mat={m.plaster} seg={12} />
      <CuboidCollider args={[1.2, 0.25, 0.6]} position={[0, 0.2, 0]} />
      <CuboidCollider args={[0.35, 0.55, 0.5]} position={[-0.85, 1.0, 0]} />
      <CuboidCollider args={[0.35, 0.45, 0.5]} position={[0.85, 0.9, 0]} />
    </group>
  )
}

export function Station() {
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <Track />
        <Locomotive />
        <Steam position={[8.1, 4.6, TZ]} />
        <Platform />
        <StationHouse />
        <Canopy />
        <Bench position={[1.3, PH, 2.0]} />
        <Bench position={[5.5, PH, 2.0]} />
        <Lamp position={[9.2, PH, 6.2]} />
        <Timetable position={[-3.6, PH, 5.6]} />
        <LuggageCart position={[-2.5, PH, 0.8]} />
        <Pine position={[-16, 0, 8]} scale={0.6} />
        <Pine position={[15.5, 0, 9]} scale={0.55} rot={1.3} />
        <Pine position={[-14.5, 0, -11]} scale={0.7} rot={2.1} />
        <Pine position={[12, 0, -12]} scale={0.65} rot={0.6} />
        <NameSign text="Train Station" position={[6, 0, 15]} width={4.4} />
      </RigidBody>
      <pointLight position={[-6.5, 2.8, 7.4]} color="#ffbf80" intensity={22} distance={14} decay={2} />
    </group>
  )
}
