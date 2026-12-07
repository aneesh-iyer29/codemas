import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { backend } from '../lib/backend'
import { formatCountdown, useClock } from '../lib/clock'
import { nextRelease, SPAWN } from '../lib/config'
import { registerInteractable } from '../lib/runtime'
import { useGame } from '../lib/store'
import type { LeaderRow } from '../lib/types'
import { groundHeight } from './shape'
import { useGlowTexture } from './Sky'
import { woodTexture } from './textures'

const DISPLAY = '/fonts/fraunces-latin-700-normal.woff'
const DISPLAY_ITALIC = '/fonts/fraunces-latin-600-italic.woff'
const BODY = '/fonts/inter-latin-500-normal.woff'
const BOLD = '/fonts/inter-latin-700-normal.woff'
const MONO = '/fonts/jetbrains-mono-latin-700-normal.woff'
const GOLD = '#f4c56a'
const CREAM = '#f3ead6'

// Off to the left of the path, angled toward spawn, so the tree stands clear straight ahead behind it.
export const BOARD_POS = new THREE.Vector3(SPAWN.x - 9.5, 0, SPAWN.z - 15)
const BOARD_YAW = 0.42

function BoardFace() {
  const date = useClock(1)
  const progress = useGame((s) => s.progress)
  const [top, setTop] = useState<LeaderRow[]>([])
  useEffect(() => {
    const load = () => backend.leaderboard().then((r) => setTop(r.slice(0, 5))).catch(() => {})
    load()
    const id = setInterval(load, 60_000)
    return () => clearInterval(id)
  }, [])
  const next = nextRelease(date)

  return (
    <group position={[0, 0, 0.16]} scale={0.86}>
      <Text font={DISPLAY} fontSize={1.25} color={GOLD} position={[0, 2.35, 0]} letterSpacing={0.08} anchorY="middle">
        CODEMAS
      </Text>
      <Text font={DISPLAY_ITALIC} fontSize={0.42} color={CREAM} position={[0, 1.45, 0]} anchorY="middle">
        Twelve Days of Codebusters · Dec 14–25
      </Text>
      <mesh position={[0, 1.05, 0]}>
        <planeGeometry args={[10.6, 0.03]} />
        <meshBasicMaterial color={GOLD} />
      </mesh>

      {/* left column: how to play */}
      <group position={[-5.3, 0.7, 0]}>
        <Text font={BOLD} fontSize={0.3} color={GOLD} anchorX="left" anchorY="top" letterSpacing={0.06}>
          HOW TO PLAY
        </Text>
        <Text font={BODY} fontSize={0.21} color={CREAM} anchorX="left" anchorY="top" position={[0, -0.45, 0]} maxWidth={5.4} lineHeight={1.5}>
          {[
            'A new present appears daily at noon ET.',
            'Some hold a cipher; some hint where it hides.',
            'Solve fast: points drop as time passes.',
            'Each solve grows a branch toward the star.',
            'WASD move · Shift run · Space jump',
            'E use · M map · L scores',
          ].join('\n')}
        </Text>
        <Text font={BODY} fontSize={0.18} color="#b9c7b6" anchorX="left" anchorY="top" position={[0, -2.75, 0]} maxWidth={5.2} lineHeight={1.4}>
          {`${progress.solves.toLocaleString()} ciphers cracked by everyone so far. The tree lights up as the count grows.`}
        </Text>
      </group>

      {/* right column: countdown + leaders */}
      <group position={[0.6, 0.7, 0]}>
        <Text font={BOLD} fontSize={0.3} color={GOLD} anchorX="left" anchorY="top" letterSpacing={0.06}>
          {next ? `DAY ${next.day} UNWRAPS IN` : 'MERRY CHRISTMAS'}
        </Text>
        <Text font={MONO} fontSize={0.55} color={CREAM} anchorX="left" anchorY="top" position={[0, -0.42, 0]}>
          {next ? formatCountdown(next.at.getTime() - date.getTime()) : 'All 12 days are out'}
        </Text>
        <Text font={BOLD} fontSize={0.3} color={GOLD} anchorX="left" anchorY="top" position={[0, -1.2, 0]} letterSpacing={0.06}>
          TOP CODEBUSTERS
        </Text>
        {top.length === 0 && (
          <Text font={BODY} fontSize={0.24} color={CREAM} anchorX="left" anchorY="top" position={[0, -1.62, 0]}>
            Nobody yet. Be the first!
          </Text>
        )}
        {top.map((r, i) => (
          <group key={r.user_id} position={[0, -1.62 - i * 0.33, 0]}>
            <Text font={MONO} fontSize={0.24} color={GOLD} anchorX="left" anchorY="top">
              {String(i + 1)}
            </Text>
            <Text font={BODY} fontSize={0.24} color={CREAM} anchorX="left" anchorY="top" position={[0.4, 0, 0]}>
              {r.username}
            </Text>
            <Text font={MONO} fontSize={0.24} color={CREAM} anchorX="right" anchorY="top" position={[4.7, 0, 0]}>
              {r.total.toLocaleString()}
            </Text>
          </group>
        ))}
      </group>

    </group>
  )
}

function Lamp({ x, z }: { x: number; z: number }) {
  const glow = useGlowTexture()
  const y = groundHeight(x, z)
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 2.2, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.14, 4.4, 8]} />
        <meshStandardMaterial color="#1d2028" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 4.6, 0]}>
        <boxGeometry args={[0.55, 0.7, 0.55]} />
        <meshStandardMaterial color="#1d2028" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 4.6, 0]}>
        <boxGeometry args={[0.42, 0.55, 0.42]} />
        <meshBasicMaterial color={[3.2, 2.2, 1.1]} toneMapped={false} />
      </mesh>
      <mesh position={[0, 5.05, 0]}>
        <coneGeometry args={[0.48, 0.35, 4]} />
        <meshStandardMaterial color="#f4f8ff" roughness={1} />
      </mesh>
      <sprite position={[0, 4.6, 0]} scale={3.2}>
        <spriteMaterial map={glow} color="#ffcf8a" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[2.4, 0.25]} position={[0, 2.4, 0]} />
      </RigidBody>
    </group>
  )
}

function Campfire({ x, z }: { x: number; z: number }) {
  const light = useRef<THREE.PointLight>(null)
  const flames = useRef<THREE.Group>(null)
  const glow = useGlowTexture()
  const y = groundHeight(x, z)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    light.current!.intensity = 70 + 18 * Math.sin(t * 13) * Math.sin(t * 7.3) + 10 * Math.sin(t * 3.1)
    flames.current!.children.forEach((f, i) => {
      f.scale.y = 1 + 0.25 * Math.sin(t * (9 + i * 2.3) + i)
      f.rotation.y = t * (1 + i * 0.3)
    })
  })
  return (
    <group position={[x, y, z]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.cos((i / 5) * Math.PI * 2) * 0.55, 0.2, Math.sin((i / 5) * Math.PI * 2) * 0.55]} rotation={[0, (-i / 5) * Math.PI * 2, Math.PI / 2 - 0.35]} castShadow>
          <cylinderGeometry args={[0.13, 0.17, 1.5, 7]} />
          <meshStandardMaterial color="#3d2617" roughness={1} />
        </mesh>
      ))}
      <group ref={flames} position={[0, 0.35, 0]}>
        {[
          [0, 1.3, 0.42, '#ffb03a'],
          [0.18, 0.95, 0.3, '#ff6a2a'],
          [-0.16, 0.85, 0.28, '#ffd36b'],
        ].map(([ox, h, r, c], i) => (
          <mesh key={i} position={[ox as number, (h as number) / 2, 0]}>
            <coneGeometry args={[r as number, h as number, 8]} />
            <meshBasicMaterial color={new THREE.Color(c as string).multiplyScalar(2.6)} toneMapped={false} transparent opacity={0.92} />
          </mesh>
        ))}
      </group>
      <sprite position={[0, 0.9, 0]} scale={4}>
        <spriteMaterial map={glow} color="#ff9a4a" transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight ref={light} position={[0, 1.2, 0]} color="#ff9c50" distance={22} decay={1.8} castShadow={false} />
      {/* log benches */}
      {[0.6, 2.4].map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 2.6, 0.3, Math.sin(a) * 2.6]} rotation={[0, -a, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[0.35, 0.35, 2.4, 10]} />
          <meshStandardMaterial color="#5a3b26" roughness={0.95} />
        </mesh>
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.5, 0.9]} position={[0, 0.5, 0]} />
      </RigidBody>
    </group>
  )
}

export function Spawn() {
  const openModal = useGame((s) => s.openModal)
  useEffect(
    () =>
      registerInteractable({
        id: 'board',
        pos: BOARD_POS.clone().add(new THREE.Vector3(Math.sin(BOARD_YAW) * 2.5, 1.5, Math.cos(BOARD_YAW) * 2.5)),
        radius: 6.5,
        label: () => 'Read the board: rules, scores, reference sheet',
        action: () => openModal({ kind: 'board' }),
      }),
    [openModal],
  )
  const plankGeo = useMemo(() => new THREE.BoxGeometry(11, 6.4, 0.25), [])
  const by = groundHeight(BOARD_POS.x, BOARD_POS.z)

  return (
    <group>
      <group position={[BOARD_POS.x, by, BOARD_POS.z]} rotation={[0, BOARD_YAW, 0]}>
        {/* posts */}
        {[-5.8, 5.8].map((x) => (
          <mesh key={x} position={[x, 3.8, -0.05]} castShadow>
            <cylinderGeometry args={[0.3, 0.36, 7.6, 10]} />
            <meshStandardMaterial color="#5a3a24" roughness={0.9} />
          </mesh>
        ))}
        <group position={[0, 4.0, 0]}>
          {/* frame */}
          <mesh geometry={plankGeo} castShadow receiveShadow>
            <meshStandardMaterial map={woodTexture()} color="#d9c2a8" roughness={0.85} />
          </mesh>
          {/* chalkboard surface */}
          <mesh position={[0, 0, 0.13]}>
            <planeGeometry args={[10.3, 5.8]} />
            <meshStandardMaterial color="#173a2b" roughness={0.95} />
          </mesh>
          {/* snow on the top edge */}
          <mesh position={[0, 3.22, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.6, 1, 1]}>
            <capsuleGeometry args={[0.26, 10.6, 4, 12]} />
            <meshStandardMaterial color="#f4f8ff" roughness={1} />
          </mesh>
          <BoardFace />
        </group>
        {/* lights strung across the top */}
        <BoardBulbs />
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[6.1, 3.8, 0.4]} position={[0, 3.8, 0]} />
        </RigidBody>
      </group>
      <Lamp x={SPAWN.x - 4.5} z={SPAWN.z - 24} />
      <Lamp x={SPAWN.x + 4.5} z={SPAWN.z - 24} />
      <Lamp x={SPAWN.x - 4.5} z={SPAWN.z - 38} />
      <Lamp x={SPAWN.x + 4.5} z={SPAWN.z - 38} />
      <Campfire x={SPAWN.x + 10} z={SPAWN.z - 4} />
    </group>
  )
}

function BoardBulbs() {
  const pts = useMemo(() => {
    const out: THREE.Vector3[] = []
    for (let i = 0; i <= 26; i++) {
      const t = i / 26
      out.push(new THREE.Vector3(-5.8 + t * 11.6, 7.55 - Math.sin(t * Math.PI) * 0.45, 0.25))
    }
    return out
  }, [])
  const colors = ['#ffcf6b', '#ff5d5d', '#7cc8ff', '#8dff9a']
  return (
    <group>
      {pts.map((p, i) => (
        <mesh key={i} position={p} scale={[0.13, 0.18, 0.13]}>
          <sphereGeometry args={[1, 8, 6]} />
          <meshBasicMaterial color={new THREE.Color(colors[i % 4]).multiplyScalar(3)} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}
