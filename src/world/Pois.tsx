import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard, Text } from '@react-three/drei'
import * as THREE from 'three'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { clockPos, DISCOVER_RADIUS, DISCOVERY_EXTRA, faceTreeYaw, POIS, POI_RING, type Poi } from '../lib/config'
import { player } from '../lib/runtime'
import { useGame } from '../lib/store'
import { groundHeight } from './shape'
import { Rushmore } from './Rushmore'
import { useGlowTexture } from './Sky'
import { POI_BUILDS } from './places'
import { Safe } from './Safe'
import { SHOT, shows } from '../lib/devflags'
import { activeDef } from '../activity/store'
import { envNow } from '../activity/env'
import { FONT_BODY, FONT_DISPLAY } from './fonts'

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
        <Text font={FONT_DISPLAY} fontSize={0.36} color="#f3ead6" position={[0, 2.45, 0.13]} anchorY="middle" maxWidth={3.2} textAlign="center">
          {discovered ? poi.name : '???'}
        </Text>
        <Text font={FONT_BODY} fontSize={0.16} color="#f3ead6" position={[0, 2.1, 0.13]} anchorY="middle">
          Under construction
        </Text>
      </group>
    </group>
  )
}

/** The floating marker over each POI, `y` m above its centre: a "?" until discovered, then a small gold diamond. */
function Marker({ discovered, y = 18 }: { discovered: boolean; y?: number }) {
  const ref = useRef<THREE.Group>(null)
  const glow = useGlowTexture()
  useFrame(({ clock }) => {
    ref.current!.position.y = y + Math.sin(clock.elapsedTime * 1.4) * 0.4
    ref.current!.rotation.y = clock.elapsedTime * 0.8
  })
  const color = discovered ? '#9fd8ff' : '#f3ead6'
  return (
    <group ref={ref}>
      {discovered ? (
        <mesh>
          <octahedronGeometry args={[0.9, 0]} />
          <meshBasicMaterial color={new THREE.Color(color).multiplyScalar(2.2)} toneMapped={false} />
        </mesh>
      ) : (
        <Billboard>
          <Text font={FONT_DISPLAY} fontSize={3} color={color} anchorY="middle" outlineWidth={0.06} outlineColor="#1a2440">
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

export function Pois() {
  const visited = useGame((s) => s.visited)
  const visit = useGame((s) => s.visit)
  const centers = useMemo(() => POIS.map(poiCenter), [])

  // Discovery: walking into a POI (or one of its extra points, config.ts DISCOVERY_EXTRA) marks it on your map (not
  // while an activity carries you, unless it allows it, nor while an activity hides the world; never in a shot, which
  // saves nothing and shows no toasts)
  useFrame(() => {
    const st = useGame.getState()
    if (SHOT || st.phase !== 'ready' || envNow.hideWorld) return
    const def = activeDef()
    if (def && !def.allowDiscovery) return
    POIS.forEach((p, i) => {
      if (st.visited.includes(p.id)) return
      const c = centers[i]
      if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < DISCOVER_RADIUS) visit(p.id)
    })
    for (const e of DISCOVERY_EXTRA)
      if (!st.visited.includes(e.poi) && Math.hypot(player.pos.x - e.x, player.pos.z - e.z) < e.r) visit(e.poi)
  })

  return (
    <group>
      {POIS.map((p, i) => {
        if (!shows(p.hour)) return null
        const c = centers[i]
        const discovered = visited.includes(p.id)
        const yaw = faceTreeYaw(p.hour)
        if (p.id === 'rushmore') {
          const [rx, rz] = clockPos(p.hour, POI_RING + 18)
          return (
            <group key={p.id} name="poi-rushmore">
              <Safe name="POI rushmore">
                <Rushmore position={[rx, groundHeight(rx, rz) - 0.5, rz]} yaw={yaw} />
              </Safe>
              <group position={c}>
                {/* above the cliff's skyline: at 18 m it would hang on the faces seen from the viewing terrace */}
                <Marker discovered={discovered} y={46} />
              </group>
            </group>
          )
        }
        const Build = POI_BUILDS[p.id]?.Component
        if (Build) {
          return (
            <group key={p.id} name={`poi-${p.id}`}>
              <group position={c} rotation={[0, yaw, 0]}>
                <Safe name={`POI ${p.id}`}>
                  <Build />
                </Safe>
              </group>
              <group position={c}>
                <Marker discovered={discovered} />
              </group>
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
              <Marker discovered={discovered} />
            </group>
          </group>
        )
      })}
    </group>
  )
}
