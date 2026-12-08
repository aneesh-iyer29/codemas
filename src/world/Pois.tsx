import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard, Text } from '@react-three/drei'
import * as THREE from 'three'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { clockPos, DISCOVER_RADIUS, faceTreeYaw, POIS, POI_RING, type Poi } from '../lib/config'
import { player, registerInteractable } from '../lib/runtime'
import { useGame } from '../lib/store'
import { groundHeight } from './shape'
import { Rushmore } from './Rushmore'
import { useGlowTexture } from './Sky'

export const poiCenter = (p: Poi) => {
  const [x, z] = clockPos(p.hour)
  return new THREE.Vector3(x, groundHeight(x, z), z)
}

/** Placeholder until the real POI is built: a snowy plaza with a signpost and a construction rope. */
function Plaza({ poi, discovered }: { poi: Poi; discovered: boolean }) {
  const posts = useMemo(() => Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2), [])
  return (
    <group>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[11, 48]} />
        <meshStandardMaterial color="#c8d2e2" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.2, 11, 64]} />
        <meshStandardMaterial color="#8e9ab0" roughness={1} />
      </mesh>
      {/* rope fence */}
      {posts.map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 7, 0.6, Math.sin(a) * 7]} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 1.2, 6]} />
          <meshStandardMaterial color={i % 2 ? '#e8e8e8' : '#c8213a'} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 1.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[7, 0.035, 4, 64]} />
        <meshStandardMaterial color="#d9a520" roughness={0.6} />
      </mesh>
      {/* signpost */}
      <group position={[0, 0, 8.6]}>
        <mesh position={[0, 1.3, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.14, 2.6, 8]} />
          <meshStandardMaterial color="#5a3a24" roughness={0.9} />
        </mesh>
        <mesh position={[0, 2.35, 0.05]} castShadow>
          <boxGeometry args={[3.4, 1.0, 0.14]} />
          <meshStandardMaterial color="#7a5030" roughness={0.85} />
        </mesh>
        <Text font="/fonts/lilita-one-latin-400-normal.woff" fontSize={0.36} color="#f3ead6" position={[0, 2.45, 0.13]} anchorY="middle" maxWidth={3.2} textAlign="center">
          {discovered ? poi.name : '???'}
        </Text>
        <Text font="/fonts/m-plus-rounded-1c-latin-500-normal.woff" fontSize={0.16} color="#f3ead6" position={[0, 2.1, 0.13]} anchorY="middle">
          Under construction
        </Text>
      </group>
    </group>
  )
}

/** The floating marker over each POI: a "?" until discovered, then a small gold diamond. */
function Marker({ discovered, hasQuestion }: { discovered: boolean; hasQuestion: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const glow = useGlowTexture()
  useFrame(({ clock }) => {
    ref.current!.position.y = 11 + Math.sin(clock.elapsedTime * 1.4) * 0.4
    ref.current!.rotation.y = clock.elapsedTime * 0.8
  })
  const color = hasQuestion ? '#ffd36b' : discovered ? '#9fd8ff' : '#f3ead6'
  return (
    <group ref={ref}>
      {discovered ? (
        <mesh>
          <octahedronGeometry args={[0.9, 0]} />
          <meshBasicMaterial color={new THREE.Color(color).multiplyScalar(2.2)} toneMapped={false} />
        </mesh>
      ) : (
        <Billboard>
          <Text font="/fonts/lilita-one-latin-400-normal.woff" fontSize={3} color={color} anchorY="middle" outlineWidth={0.06} outlineColor="#1a2440">
            ?
          </Text>
        </Billboard>
      )}
      <sprite scale={7}>
        <spriteMaterial map={glow} color={color} transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  )
}

/** A glowing scroll on a pedestal: the hidden question for a day whose present only gave a hint. */
function HiddenScroll({ day, origin }: { day: number; origin: THREE.Vector3 }) {
  const ref = useRef<THREE.Group>(null)
  const glow = useGlowTexture()
  useEffect(
    () =>
      registerInteractable({
        id: `scroll-${day}`,
        pos: origin.clone().add(new THREE.Vector3(0, 1.4, 0)),
        radius: 3.5,
        label: () => (useGame.getState().solves[day] ? `Reread the Day ${day} cipher` : `Read the hidden Day ${day} cipher`),
        action: () => useGame.getState().openModal({ kind: 'present', day }),
      }),
    [day, origin],
  )
  useFrame(({ clock }) => {
    ref.current!.position.y = 1.55 + Math.sin(clock.elapsedTime * 2) * 0.08
    ref.current!.rotation.y = clock.elapsedTime * 0.6
  })
  return (
    <group>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.45, 0.6, 1, 8]} />
        <meshStandardMaterial color="#7c7f8a" roughness={0.8} />
      </mesh>
      <group ref={ref}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.16, 0.16, 0.9, 16]} />
          <meshStandardMaterial color="#f1e2b8" emissive="#c89b3c" emissiveIntensity={0.6} roughness={0.7} />
        </mesh>
        {[-0.5, 0.5].map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.2, 0.2, 0.08, 12]} />
            <meshStandardMaterial color="#8a1d2c" roughness={0.5} />
          </mesh>
        ))}
      </group>
      <sprite position={[0, 1.6, 0]} scale={2.6}>
        <spriteMaterial map={glow} color="#ffd36b" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  )
}

export function Pois() {
  const visited = useGame((s) => s.visited)
  const questions = useGame((s) => s.questions)
  const visit = useGame((s) => s.visit)
  const centers = useMemo(() => POIS.map(poiCenter), [])

  // Discovery: walking into a POI marks it on your map.
  useFrame(() => {
    const st = useGame.getState()
    if (st.phase !== 'ready') return
    POIS.forEach((p, i) => {
      if (st.visited.includes(p.id)) return
      const c = centers[i]
      if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < DISCOVER_RADIUS) visit(p.id)
    })
  })

  return (
    <group>
      {POIS.map((p, i) => {
        const c = centers[i]
        const discovered = visited.includes(p.id)
        const q = questions.find((x) => x.poi === p.id)
        const yaw = faceTreeYaw(p.hour)
        const scrollOrigin = c.clone().add(new THREE.Vector3(Math.sin(yaw) * 3, 0, Math.cos(yaw) * 3))
        if (p.id === 'rushmore') {
          const [rx, rz] = clockPos(p.hour, POI_RING + 18)
          return (
            <group key={p.id}>
              <Rushmore position={[rx, groundHeight(rx, rz) - 0.5, rz]} yaw={yaw} />
              <group position={c}>
                <Marker discovered={discovered} hasQuestion={!!q} />
              </group>
              {q && (
                <group position={scrollOrigin}>
                  <HiddenScroll day={q.day} origin={scrollOrigin} />
                </group>
              )}
            </group>
          )
        }
        return (
          <group key={p.id}>
            <group position={c} rotation={[0, yaw, 0]}>
              <Plaza poi={p} discovered={discovered} />
              <RigidBody type="fixed" colliders={false}>
                <CylinderCollider args={[1.3, 0.2]} position={[0, 1.3, 8.6]} />
              </RigidBody>
            </group>
            <group position={c}>
              <Marker discovered={discovered} hasQuestion={!!q} />
            </group>
            {q && (
              <group position={scrollOrigin}>
                <HiddenScroll day={q.day} origin={scrollOrigin} />
              </group>
            )}
          </group>
        )
      })}
    </group>
  )
}
