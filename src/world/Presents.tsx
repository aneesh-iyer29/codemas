import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { DAYS, dayDateLabel, releaseAt } from '../lib/config'
import { registerInteractable } from '../lib/runtime'
import { now } from '../lib/clock'
import { useGame } from '../lib/store'
import { groundHeight, TOP_PLATFORM } from './shape'
import { useGlowTexture } from './Sky'
import { wrappingPaper } from './textures'
import { FONT_BODY, FONT_DISPLAY } from './fonts'

export const WRAPS: [string, string][] = [
  ['#b3203a', '#f2d27a'], ['#1f6b4a', '#f4e9d0'], ['#2b4f9e', '#e8c766'], ['#f1ece1', '#c8213a'],
  ['#7b2d8f', '#f2d27a'], ['#c46a1d', '#f8f1e2'], ['#165a6e', '#f3b5c4'], ['#d9a520', '#9e1b32'],
  ['#9e1b32', '#e6e6ef'], ['#3c7d3c', '#d94a5a'], ['#24305e', '#d8b765'], ['#f2d27a', '#b3203a'],
]

export function presentPosition(day: number): { pos: THREE.Vector3; size: number; yaw: number } {
  if (day === 12) return { pos: new THREE.Vector3(0, TOP_PLATFORM.y, 2.6), size: 1.7, yaw: 0 }
  const a = Math.PI + (day - 1) * ((Math.PI * 2) / 11) // day 1 faces spawn, then clockwise
  const r = day % 2 ? 12.6 : 10.4
  const x = Math.sin(a) * r
  const z = -Math.cos(a) * r
  return { pos: new THREE.Vector3(x, groundHeight(x, z) - 0.05, z), size: 1.3 + ((day * 37) % 5) * 0.12, yaw: a + 0.4 * Math.sin(day * 3) }
}

/** Where a day's recovered gift sits once it has been carried home: just inside that day's present. */
export function recoveredPosition(day: number): THREE.Vector3 {
  if (day === 12) return new THREE.Vector3(1.9, TOP_PLATFORM.y, 2.2)
  const a = Math.PI + (day - 1) * ((Math.PI * 2) / 11) + 0.16
  const r = (day % 2 ? 12.6 : 10.4) - 2.4
  const x = Math.sin(a) * r
  const z = -Math.cos(a) * r
  return new THREE.Vector3(x, groundHeight(x, z) - 0.05, z)
}

const fmtTime = (d: Date) =>
  d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })

function Present({ day, state }: { day: number; state: 'locked' | 'open' | 'solved' }) {
  const { pos, size, yaw } = useMemo(() => presentPosition(day), [day])
  const [wrap, ribbon] = WRAPS[day - 1]
  const lid = useRef<THREE.Group>(null)
  const ribbonMat = useRef<THREE.MeshStandardMaterial>(null)
  const halo = useRef<THREE.Sprite>(null)
  const glow = useGlowTexture()
  const s = size

  useEffect(
    () =>
      registerInteractable({
        id: `present-${day}`,
        pos: pos.clone().add(new THREE.Vector3(0, 1, 0)),
        radius: 4.6,
        priority: 10, // like an unfound gift: ahead of any feature's prompt
        label: () =>
          state === 'locked' ? `Day ${day} unlocks ${fmtTime(releaseAt(day))} ET` : state === 'solved' ? `Revisit the Day ${day} present` : `Open the Day ${day} present`,
        action: () => {
          if (state === 'locked') return
          useGame.getState().openModal({ kind: 'present', day })
        },
      }),
    [day, pos, state],
  )

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const target = state === 'solved' ? -1.9 : 0
    lid.current!.rotation.x += (target - lid.current!.rotation.x) * 0.06
    if (ribbonMat.current) ribbonMat.current.emissiveIntensity = state === 'open' ? 0.6 + 0.5 * Math.sin(t * 3 + day) : 0.08
    if (halo.current) {
      halo.current.visible = state !== 'locked'
      halo.current.position.y = s * 1.6 + 0.15 * Math.sin(t * 2 + day)
      halo.current.material.opacity = state === 'open' ? 0.55 + 0.25 * Math.sin(t * 3 + day) : 0.35
    }
  })

  const wrapColor = state === 'locked' ? new THREE.Color('#ffffff').lerp(new THREE.Color('#9aa0b8'), 0.4) : '#ffffff'
  const paper = useMemo(() => wrappingPaper(day, wrap, ribbon), [day, wrap, ribbon])
  return (
    <group position={pos} rotation={[0, yaw, 0]}>
      {/* box */}
      <mesh position={[0, s / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[s, s, s]} />
        <meshStandardMaterial map={paper} color={wrapColor} roughness={0.5} />
      </mesh>
      {/* ribbons down the sides */}
      <mesh position={[0, s / 2, 0]}>
        <boxGeometry args={[s * 0.18, s * 1.005, s * 1.01]} />
        <meshStandardMaterial ref={ribbonMat} color={ribbon} emissive={ribbon} roughness={0.35} metalness={0.4} />
      </mesh>
      <mesh position={[0, s / 2, 0]}>
        <boxGeometry args={[s * 1.01, s * 1.005, s * 0.18]} />
        <meshStandardMaterial color={ribbon} roughness={0.35} metalness={0.4} />
      </mesh>
      {state === 'solved' && (
        <mesh position={[0, s * 0.98, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[s * 0.9, s * 0.9]} />
          <meshBasicMaterial color={[3, 2.4, 1.2]} toneMapped={false} />
        </mesh>
      )}
      {/* lid, hinged at the back edge */}
      <group ref={lid} position={[0, s, -s / 2 - 0.03]}>
        <group position={[0, 0.09, s / 2 + 0.03]}>
          <mesh castShadow>
            <boxGeometry args={[s * 1.08, s * 0.18, s * 1.08]} />
            <meshStandardMaterial map={paper} color={wrapColor} roughness={0.5} />
          </mesh>
          <mesh>
            <boxGeometry args={[s * 0.19, s * 0.19, s * 1.09]} />
            <meshStandardMaterial color={ribbon} roughness={0.35} metalness={0.4} />
          </mesh>
          <mesh>
            <boxGeometry args={[s * 1.09, s * 0.19, s * 0.19]} />
            <meshStandardMaterial color={ribbon} roughness={0.35} metalness={0.4} />
          </mesh>
          {/* bow */}
          {[-1, 1].map((k) => (
            <mesh key={k} position={[k * s * 0.17, s * 0.2, 0]} rotation={[0, 0, k * 0.7]} castShadow>
              <torusGeometry args={[s * 0.16, s * 0.05, 8, 20]} />
              <meshStandardMaterial color={ribbon} roughness={0.35} metalness={0.4} />
            </mesh>
          ))}
          {state === 'locked' && (
            <mesh position={[0, s * 0.11, 0]}>
              <boxGeometry args={[s * 1.1, 0.12, s * 1.1]} />
              <meshStandardMaterial color="#f4f8ff" roughness={1} />
            </mesh>
          )}
        </group>
      </group>
      {/* gift tag */}
      <group position={[0, s * 0.55, s / 2 + 0.03]}>
        <mesh>
          <planeGeometry args={[s * 0.62, s * 0.3]} />
          <meshStandardMaterial color="#f5ecd6" roughness={0.9} />
        </mesh>
        <Text font={FONT_DISPLAY} fontSize={s * 0.12} color="#5a1520" position={[0, s * 0.04, 0.01]} anchorY="middle">
          {`Day ${day}`}
        </Text>
        <Text font={FONT_BODY} fontSize={s * 0.065} color="#5a1520" position={[0, -s * 0.07, 0.01]} anchorY="middle">
          {state === 'solved' ? 'Solved' : dayDateLabel(day)}
        </Text>
      </group>
      <sprite ref={halo} scale={s * 2.4}>
        <spriteMaterial map={glow} color={state === 'solved' ? '#ffe6a6' : '#fff4d6'} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  )
}

export function Presents({ topReady }: { topReady: boolean }) {
  const solves = useGame((s) => s.solves)
  const questions = useGame((s) => s.questions)
  const t = now().getTime()
  // each present is solid: its box, and its lid while shut (the bow is ribbon and a locked lid's snow is soft; an
  // open lid stands up behind the box, within reach of the box's own collider). One fixed body holds them all.
  const boxes = useMemo(
    () =>
      DAYS.map((day) => {
        const { pos, size, yaw } = presentPosition(day)
        const h = solves[day] ? size : size * 1.09 + 0.09
        return { day, half: [size / 2, h / 2, size / 2] as [number, number, number], at: [pos.x, pos.y + h / 2, pos.z] as [number, number, number], yaw }
      }),
    [solves],
  )
  return (
    <group>
      {DAYS.map((day) => {
        if (day === 12 && !topReady) return null
        const released = questions.some((q) => q.day === day) || releaseAt(day).getTime() <= t
        const state = solves[day] ? 'solved' : released ? 'open' : 'locked'
        return <Present key={day} day={day} state={state} />
      })}
      <RigidBody type="fixed" colliders={false}>
        {boxes.map((b) =>
          b.day === 12 && !topReady ? null : <CuboidCollider key={b.day} args={b.half} position={b.at} rotation={[0, b.yaw, 0]} />,
        )}
      </RigidBody>
    </group>
  )
}
