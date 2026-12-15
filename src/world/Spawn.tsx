import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { backend } from '../lib/backend'
import { formatCountdown, useClock } from '../lib/clock'
import { DATES_LABEL, LAUNCH, nextRelease, SPAWN } from '../lib/config'
import { registerInteractable } from '../lib/runtime'
import { LOCK_SPAWN, serverNow, SPAWN_PLAZA, spawnLocked } from '../lib/spawnLock'
import { useGame } from '../lib/store'
import type { LeaderRow } from '../lib/types'
import { groundHeight } from './shape'
import { useGlowTexture } from './Sky'
import { woodTexture } from './textures'
import { FONT_BODY as BODY, FONT_DISPLAY as DISPLAY, FONT_MONO as MONO } from './fonts'
import { type ColliderDef, FixedColliders } from './sectors/scatter'

const GOLD = '#f4c56a'
const CREAM = '#f3ead6'

// Layout, relative to the spawn point (player starts at the origin facing -Z, toward the tree).
const rel = (x: number, z: number) => new THREE.Vector3(SPAWN.x + x, 0, SPAWN.z + z)
const facing = (from: THREE.Vector3, tx: number, tz: number) => Math.atan2(SPAWN.x + tx - from.x, SPAWN.z + tz - from.z)

const PLAZA = new THREE.Vector3(SPAWN_PLAZA.x, 0, SPAWN_PLAZA.z) // centre of the fenced plaza (spawnLock.ts)
const FENCE_R = SPAWN_PLAZA.r
const GATE_HALF = 5 // half-width of the gate opening, on the side facing the tree

const HALL_POS = rel(-21, -31)
const HALL_YAW = facing(HALL_POS, 0, -5)
export const BOARD_POS = HALL_POS

/**
 * The reading circle east of the path to the gate (its centre relative to spawn, like the rest of the layout): the four
 * signboards stand side by side round its far side, each facing the centre, and its open side faces spawn, so from
 * there all four show at once, in reading order from left to right. `arc` is the distance round the circle between
 * neighbouring boards' centres, which leaves 2.2 m between their frames.
 */
const CIRCLE = { x: 13, z: -7, r: 11, arc: 7.6 }

const fmtLaunch = (d: Date) =>
  d.toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET'

/** A two-post signboard with a chalk face. Children are laid out in the board's local space, centred. */
function Signboard({ pos, yaw, w, h, children, id, label, onUse }: {
  pos: THREE.Vector3; yaw: number; w: number; h: number; children: React.ReactNode
  id: string; label: string; onUse: () => void
}) {
  const y = groundHeight(pos.x, pos.z)
  const mid = 1.4 + h / 2
  useEffect(
    () =>
      registerInteractable({
        id,
        pos: new THREE.Vector3(pos.x + Math.sin(yaw) * 2.2, y + 1.6, pos.z + Math.cos(yaw) * 2.2),
        radius: 5.5,
        label: () => label,
        action: onUse,
      }),
    [id, label, onUse, pos, yaw, y],
  )
  return (
    <group position={[pos.x, y, pos.z]} rotation={[0, yaw, 0]}>
      {[-w / 2 - 0.15, w / 2 + 0.15].map((x) => (
        <mesh key={x} position={[x, (mid + h / 2 + 0.3) / 2, -0.05]} castShadow>
          <cylinderGeometry args={[0.16, 0.2, mid + h / 2 + 0.3, 8]} />
          <meshStandardMaterial color="#5a3a24" roughness={0.9} />
        </mesh>
      ))}
      <group position={[0, mid, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[w + 0.3, h + 0.3, 0.18]} />
          <meshStandardMaterial map={woodTexture()} color="#d9c2a8" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0, 0.1]}>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial color="#1b3a30" roughness={0.95} />
        </mesh>
        <mesh position={[0, h / 2 + 0.2, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.55, 1, 1]}>
          <capsuleGeometry args={[0.18, w + 0.2, 4, 10]} />
          <meshStandardMaterial color="#f4f8ff" roughness={1} />
        </mesh>
        <group position={[0, 0, 0.13]}>{children}</group>
      </group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[w / 2 + 0.4, mid / 2 + h / 4, 0.3]} position={[0, (mid + h / 2) / 2, 0]} />
      </RigidBody>
    </group>
  )
}

function BoardText({ title, lines, w }: { title: string; lines: string[]; w: number }) {
  return (
    <group position={[-w / 2 + 0.4, 0, 0]}>
      <Text font={DISPLAY} fontSize={0.42} color={GOLD} anchorX="left" anchorY="top" position={[0, 1.55, 0]} letterSpacing={-0.01}>
        {title}
      </Text>
      <Text font={BODY} fontSize={0.23} color={CREAM} anchorX="left" anchorY="top" position={[0, 0.85, 0]} maxWidth={w - 0.8} lineHeight={1.55}>
        {lines.join('\n')}
      </Text>
    </group>
  )
}

function LeaderList() {
  const progress = useGame((s) => s.progress)
  const [top, setTop] = useState<LeaderRow[]>([])
  useEffect(() => {
    const load = () => backend.leaderboard().then((r) => setTop(r.slice(0, 6))).catch(() => {})
    load()
    const id = setInterval(load, 60_000)
    return () => clearInterval(id)
  }, [])
  const w = 6.4
  return (
    <group position={[-w / 2 + 0.4, 0, 0]}>
      <Text font={DISPLAY} fontSize={0.42} color={GOLD} anchorX="left" anchorY="top" position={[0, 1.55, 0]} letterSpacing={-0.01}>
        Top codebusters
      </Text>
      {top.length === 0 && (
        <Text font={BODY} fontSize={0.24} color={CREAM} anchorX="left" anchorY="top" position={[0, 0.85, 0]} maxWidth={w - 0.8} lineHeight={1.5}>
          {'No solves yet.\nThe first name here could be yours.'}
        </Text>
      )}
      {top.map((r, i) => (
        <group key={r.user_id ?? r.username} position={[0, 0.85 - i * 0.36, 0]}>
          <Text font={MONO} fontSize={0.23} color={GOLD} anchorX="left" anchorY="top">{String(i + 1)}</Text>
          <Text font={BODY} fontSize={0.24} color={CREAM} anchorX="left" anchorY="top" position={[0.4, 0, 0]}>{r.username}</Text>
          <Text font={MONO} fontSize={0.23} color={CREAM} anchorX="right" anchorY="top" position={[w - 0.8, 0, 0]}>{r.total.toLocaleString()}</Text>
        </group>
      ))}
      <Text font={BODY} fontSize={0.19} color="#a9c2b4" anchorX="left" anchorY="bottom" position={[0, -1.6, 0]} maxWidth={w - 0.8}>
        {`${progress.solves.toLocaleString()} ciphers cracked so far. The tree lights up as the count grows.`}
      </Text>
    </group>
  )
}

/**
 * The notice above the town hall doors: the launch countdown, then each day's countdown. It reads the server's time as
 * the spawn lock measures it (serverNow), and while the lock is on it asks the lock whether launch has come, so once
 * the server has answered, the countdown reaches zero on the same tick the gate opens.
 */
function HallNotice() {
  useClock(1)
  const t = serverNow()
  const before = t < LAUNCH.getTime() && (!LOCK_SPAWN || spawnLocked())
  const next = before ? { day: 1, at: LAUNCH } : nextRelease(new Date(Math.max(t, LAUNCH.getTime())))
  const heading = before ? 'Codemas will begin in' : next ? `Day ${next.day} unwraps in` : 'Merry Christmas'
  const big = next ? formatCountdown(next.at.getTime() - t) : 'All 12 days are out'
  const sub = before ? fmtLaunch(LAUNCH) : next ? fmtLaunch(next.at) : 'Thanks for playing'
  return (
    <group>
      <Text font={DISPLAY} fontSize={0.5} color={GOLD} anchorY="middle" position={[0, 0.95, 0]} letterSpacing={-0.01}>
        {heading}
      </Text>
      <Text font={MONO} fontSize={1.05} color="#fff4dc" anchorY="middle" position={[0, -0.1, 0]} letterSpacing={0.02}>
        {big}
      </Text>
      <Text font={BODY} fontSize={0.27} color={CREAM} anchorY="middle" position={[0, -1.05, 0]}>
        {sub}
      </Text>
    </group>
  )
}

function ClockHands() {
  useClock(10)
  const date = new Date(serverNow()) // the same time as the notice below it
  const [h, m] = date
    .toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', timeZone: 'America/New_York' })
    .split(':')
    .map(Number)
  const mA = (m / 60) * Math.PI * 2
  const hA = (((h % 12) + m / 60) / 12) * Math.PI * 2
  return (
    <group position={[0, 0, 0.04]}>
      <mesh rotation={[0, 0, -hA]}>
        <boxGeometry args={[0.09, 0.62, 0.03]} />
        <meshStandardMaterial color="#2a1c12" />
      </mesh>
      <mesh rotation={[0, 0, -mA]} position={[0, 0, 0.02]}>
        <boxGeometry args={[0.06, 0.92, 0.03]} />
        <meshStandardMaterial color="#2a1c12" />
      </mesh>
    </group>
  )
}

function TownHall() {
  const openModal = useGame((s) => s.openModal)
  const y = groundHeight(HALL_POS.x, HALL_POS.z)
  const wood = woodTexture()
  const pitch = 0.62
  const halfD = 5.6
  const rise = halfD * Math.tan(pitch)
  const slope = halfD / Math.cos(pitch)
  const wallTop = 8.2
  const gable = useMemo(() => {
    const sh = new THREE.Shape()
    sh.moveTo(-7, 0)
    sh.lineTo(7, 0)
    sh.lineTo(0, rise)
    sh.closePath()
    return new THREE.ShapeGeometry(sh)
  }, [rise])
  const glow = useGlowTexture()
  useEffect(
    () =>
      registerInteractable({
        id: 'board',
        pos: new THREE.Vector3(HALL_POS.x + Math.sin(HALL_YAW) * 8, y + 1.6, HALL_POS.z + Math.cos(HALL_YAW) * 8),
        radius: 6,
        label: () => 'Read the town hall notice',
        action: () => openModal({ kind: 'board' }),
      }),
    [openModal, y],
  )
  const plaster = <meshStandardMaterial color="#efe4d2" roughness={0.95} />
  const timber = <meshStandardMaterial map={wood} color="#7a5236" roughness={0.9} />
  return (
    <group position={[HALL_POS.x, y, HALL_POS.z]} rotation={[0, HALL_YAW, 0]}>
      {/* stone footing */}
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[14.6, 1.2, 10.6]} />
        <meshStandardMaterial color="#8d90a4" roughness={1} />
      </mesh>
      <mesh position={[0, 4.7, 0]} castShadow receiveShadow>
        <boxGeometry args={[14, 7, 10]} />
        {plaster}
      </mesh>
      {/* timber frame */}
      {[-6.8, 6.8].flatMap((x) => [-4.8, 4.8].map((z) => (
        <mesh key={`${x}${z}`} position={[x, 4.7, z]} castShadow>
          <boxGeometry args={[0.55, 7.1, 0.55]} />
          {timber}
        </mesh>
      )))}
      <mesh position={[0, 8.05, 5.05]}>
        <boxGeometry args={[14.2, 0.4, 0.2]} />
        {timber}
      </mesh>
      {/* gables */}
      {[5.01, -5.01].map((z) => (
        <mesh key={z} geometry={gable} position={[0, wallTop, z]} rotation={[0, z < 0 ? Math.PI : 0, 0]}>
          <meshStandardMaterial color="#efe4d2" roughness={0.95} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* roof planes with a thick snow layer */}
      {[1, -1].map((side) => (
        <group key={side} position={[0, wallTop + rise / 2, (side * halfD) / 2]} rotation={[side * pitch, 0, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[15.6, 0.35, slope + 0.9]} />
            <meshStandardMaterial color="#5c3a2c" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
            <boxGeometry args={[15.8, 0.4, slope + 1.0]} />
            <meshStandardMaterial color="#f4f7ff" roughness={1} />
          </mesh>
        </group>
      ))}
      {/* clock tower */}
      <group position={[0, wallTop + rise - 0.6, 0.4]}>
        <mesh position={[0, 2.2, 0]} castShadow>
          <boxGeometry args={[3.2, 4.4, 3.2]} />
          {plaster}
        </mesh>
        <mesh position={[0, 5.6, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[2.7, 2.8, 4]} />
          <meshStandardMaterial color="#f4f7ff" roughness={1} />
        </mesh>
        <group position={[0, 2.5, 1.62]}>
          <mesh>
            <circleGeometry args={[1.12, 40]} />
            <meshStandardMaterial color="#f6ecd2" emissive="#ffcf8a" emissiveIntensity={0.35} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, -0.01]}>
            <ringGeometry args={[1.1, 1.28, 40]} />
            <meshStandardMaterial color="#3b2a1d" />
          </mesh>
          <ClockHands />
        </group>
      </group>
      {/* doors with a wreath */}
      <mesh position={[0, 2.95, 5.08]}>
        <boxGeometry args={[3, 3.5, 0.2]} />
        <meshStandardMaterial map={wood} color="#6b3f27" roughness={0.85} />
      </mesh>
      <mesh position={[0, 3.55, 5.22]}>
        <torusGeometry args={[0.55, 0.16, 8, 24]} />
        <meshStandardMaterial color="#2f5a3a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 3.0, 5.25]}>
        <boxGeometry args={[0.36, 0.24, 0.1]} />
        <meshStandardMaterial color="#b3203a" roughness={0.7} />
      </mesh>
      {/* warm windows either side of the door */}
      {[-4.6, 4.6].map((x) => (
        <group key={x} position={[x, 3.1, 5.04]}>
          <mesh position={[0, 0, 0.02]}>
            <planeGeometry args={[1.8, 2]} />
            <meshBasicMaterial color={[2.2, 1.55, 0.8]} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 0.05]}>
            <boxGeometry args={[0.12, 2.1, 0.06]} />
            {timber}
          </mesh>
          <mesh position={[0, 0, 0.05]}>
            <boxGeometry args={[1.9, 0.12, 0.06]} />
            {timber}
          </mesh>
          <sprite position={[0, 0, 0.4]} scale={4}>
            <spriteMaterial map={glow} color="#ffb867" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
      {/* the notice board above the doors */}
      <group position={[0, 6.05, 5.12]}>
        <mesh>
          <boxGeometry args={[10.6, 3.2, 0.2]} />
          <meshStandardMaterial map={wood} color="#9b6d48" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0, 0.11]}>
          <planeGeometry args={[10.1, 2.75]} />
          <meshStandardMaterial color="#1b3a30" roughness={0.95} />
        </mesh>
        <group position={[0, 0.05, 0.14]}>
          <HallNotice />
        </group>
      </group>
      <pointLight position={[0, 4, 7.5]} color="#ffbf80" intensity={60} distance={18} decay={1.8} />
      <BoardBulbs width={14} y={wallTop + 0.1} z={5.4} />
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[7.3, 6, 5.3]} position={[0, 6, 0]} />
      </RigidBody>
    </group>
  )
}

/**
 * Post-and-rail fence around the plaza, with a gate toward the tree. While spawn is locked (spawnLock.ts) it is a wall
 * too tall to jump and the gate is shut; after launch the gate stands open and the rails can be hopped. It checks the
 * lock every second, so the gate swings open by itself when Day 1 opens.
 */
function Fence() {
  useClock(1)
  const locked = spawnLocked()
  const posts = useRef<THREE.InstancedMesh>(null)
  const rails = useRef<THREE.InstancedMesh>(null)
  const caps = useRef<THREE.InstancedMesh>(null)
  const { pts, segs } = useMemo(() => {
    const g = GATE_HALF / FENCE_R
    const n = Math.round(((Math.PI * 2 - 2 * g) * FENCE_R) / 3.2)
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const phi = g + (i / n) * (Math.PI * 2 - 2 * g)
      const x = PLAZA.x + Math.sin(phi) * FENCE_R
      const z = PLAZA.z - Math.cos(phi) * FENCE_R
      return new THREE.Vector3(x, groundHeight(x, z), z)
    })
    const segs = pts.slice(1).map((b, i) => {
      const a = pts[i]
      const dx = b.x - a.x
      const dz = b.z - a.z
      return { mid: a.clone().lerp(b, 0.5), len: Math.hypot(dx, dz), yaw: Math.atan2(-dz, dx) }
    })
    return { pts, segs }
  }, [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const one = new THREE.Vector3(1, 1, 1)
    pts.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, p.y + 0.8, p.z), q.identity(), one)
      posts.current!.setMatrixAt(i, m)
      m.compose(new THREE.Vector3(p.x, p.y + 1.7, p.z), q, one)
      caps.current!.setMatrixAt(i, m)
    })
    segs.forEach((s, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw)
      ;[0.65, 1.25].forEach((h, k) => {
        m.compose(new THREE.Vector3(s.mid.x, s.mid.y + h, s.mid.z), q, new THREE.Vector3(s.len, 1, 1))
        rails.current!.setMatrixAt(i * 2 + k, m)
      })
    })
    ;[posts, rails, caps].forEach((r) => {
      r.current!.instanceMatrix.needsUpdate = true
      r.current!.computeBoundingSphere()
    })
  }, [pts, segs])

  // gate leaves swing open toward the tree unless the plaza is locked
  const left = useRef<THREE.Group>(null)
  const right = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 3)
    if (left.current) left.current.rotation.y += ((locked ? 0 : Math.PI / 2 - 0.1) - left.current.rotation.y) * k
    if (right.current) right.current.rotation.y += ((locked ? Math.PI : Math.PI / 2 + 0.1) - right.current.rotation.y) * k
  })
  const gz = PLAZA.z - Math.sqrt(FENCE_R * FENCE_R - GATE_HALF * GATE_HALF)
  const gy = groundHeight(PLAZA.x, gz)
  // One body, rebuilt when the lock changes. Locked: a 5 m wall along the rails and the gate shut. After launch: the
  // rails up to their top (1.32 m, so a jump clears them) and the open leaves. The arch posts always.
  const colliders = useMemo(() => {
    // the rail colliders' half-height and half-thickness: a 5 m wall while locked, the rails themselves after launch (up
    // to their top, and only just outside their faces, so a player fits between the fence and the outer gate lamps)
    const wall = locked ? { hh: 2.5, hz: 0.3 } : { hh: 0.66, hz: 0.06 }
    const out: ColliderDef[] = segs.map((s) => ({ shape: 'cuboid', args: [s.len / 2 + 0.2, wall.hh, wall.hz], position: [s.mid.x, s.mid.y + wall.hh, s.mid.z], rotation: [0, s.yaw, 0] }))
    for (const side of [-1, 1]) out.push({ shape: 'cylinder', args: [2.6, 0.26], position: [PLAZA.x + side * (GATE_HALF + 0.3), gy + 2.6, gz] })
    if (locked) out.push({ shape: 'cuboid', args: [GATE_HALF + 0.5, 2.5, 0.3], position: [PLAZA.x, gy + 2.5, gz] })
    else for (const side of [-1, 1]) out.push({ shape: 'cuboid', args: [2.45, 0.67, 0.08], position: [PLAZA.x + side * 4.75, gy + 0.67, gz - 2.49], rotation: [0, Math.PI / 2 + side * 0.1, 0] })
    return out
  }, [locked, segs, gy, gz])
  const leaf = (
    <group>
      {[0.65, 1.25].map((h) => (
        <mesh key={h} position={[GATE_HALF / 2, h, 0]} castShadow>
          <boxGeometry args={[GATE_HALF - 0.2, 0.16, 0.12]} />
          <meshStandardMaterial map={woodTexture()} color="#8a5e3c" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[GATE_HALF / 2, 0.95, 0]} rotation={[0, 0, Math.atan2(0.6, GATE_HALF)]}>
        <boxGeometry args={[GATE_HALF, 0.12, 0.1]} />
        <meshStandardMaterial color="#8a5e3c" roughness={0.9} />
      </mesh>
    </group>
  )

  return (
    <group>
      <instancedMesh ref={posts} args={[undefined, undefined, pts.length]} castShadow>
        <cylinderGeometry args={[0.13, 0.16, 1.7, 7]} />
        <meshStandardMaterial map={woodTexture()} color="#7a5236" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={caps} args={[undefined, undefined, pts.length]}>
        <sphereGeometry args={[0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#f4f8ff" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={rails} args={[undefined, undefined, segs.length * 2]} castShadow>
        <boxGeometry args={[1, 0.14, 0.1]} />
        <meshStandardMaterial map={woodTexture()} color="#8a5e3c" roughness={0.9} />
      </instancedMesh>
      {/* gate arch */}
      <group position={[PLAZA.x, gy, gz]}>
        {[-GATE_HALF - 0.3, GATE_HALF + 0.3].map((x) => (
          <mesh key={x} position={[x, 2.6, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.3, 5.2, 8]} />
            <meshStandardMaterial map={woodTexture()} color="#6b4428" roughness={0.9} />
          </mesh>
        ))}
        <mesh position={[0, 5.0, 0]} castShadow>
          <boxGeometry args={[GATE_HALF * 2 + 1.6, 1.0, 0.3]} />
          <meshStandardMaterial map={woodTexture()} color="#9b6d48" roughness={0.85} />
        </mesh>
        <mesh position={[0, 5.62, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.5, 1, 1]}>
          <capsuleGeometry args={[0.2, GATE_HALF * 2 + 1.4, 4, 10]} />
          <meshStandardMaterial color="#f4f8ff" roughness={1} />
        </mesh>
        <Text font={DISPLAY} fontSize={0.48} color={GOLD} anchorY="middle" position={[0, 5.0, 0.17]} letterSpacing={-0.01}>
          {locked ? `Opens ${LAUNCH.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })} at noon` : 'To the tree'}
        </Text>
        <group ref={left} position={[-GATE_HALF, 0, 0]}>{leaf}</group>
        <group ref={right} position={[GATE_HALF, 0, 0]}>{leaf}</group>
      </group>
      <FixedColliders key={locked ? 'locked' : 'open'} colliders={colliders} />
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
        <CylinderCollider args={[2.4, 0.14]} position={[0, 2.4, 0]} />
      </RigidBody>
    </group>
  )
}

/** Where the campfire's two log benches sit round it (radians; each 2.6 m out). */
const SEATS = [0.6, 2.4]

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
      {SEATS.map((a, i) => (
        <mesh key={i} position={[Math.cos(a) * 2.6, 0.3, Math.sin(a) * 2.6]} rotation={[0, -a, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[0.35, 0.35, 2.4, 10]} />
          <meshStandardMaterial color="#5a3b26" roughness={0.95} />
        </mesh>
      ))}
      <RigidBody type="fixed" colliders={false}>
        {/* the fire, 1.6 m tall: 1.0 m above the log seats, too high to step up onto from them, so walking along a log
            stops at it */}
        <CylinderCollider args={[0.8, 0.9]} position={[0, 0.8, 0]} />
        {/* each log bench, inside the log and 0.6 m tall, so players step up onto it */}
        {SEATS.map((a, i) => (
          <CuboidCollider key={i} args={[1.15, 0.3, 0.3]} position={[Math.cos(a) * 2.6, 0.3, Math.sin(a) * 2.6]} rotation={[0, -a, 0]} />
        ))}
      </RigidBody>
    </group>
  )
}

export function Spawn() {
  const openModal = useGame((s) => s.openModal)
  const openBoard = useMemo(() => () => openModal({ kind: 'board' }), [openModal])
  const openScores = useMemo(() => () => openModal({ kind: 'leaderboard' }), [openModal])
  const boards = useMemo(() => {
    const mid = Math.atan2(CIRCLE.x, -CIRCLE.z) // the bearing from spawn through the circle's centre
    const at = (k: number) => {
      const a = mid + ((k - 2) * CIRCLE.arc) / CIRCLE.r
      const p = rel(CIRCLE.x + Math.sin(a) * CIRCLE.r, CIRCLE.z - Math.cos(a) * CIRCLE.r)
      return { pos: p, yaw: facing(p, CIRCLE.x, CIRCLE.z) }
    }
    return { first: at(0), how: at(1), score: at(2), keys: at(3), leaders: at(4) }
  }, [])
  const W = 6.4
  const H = 4

  return (
    <group>
      <TownHall />
      <Signboard {...boards.first} w={W} h={H} id="board-first" label="Read: before you start" onUse={openBoard}>
        <BoardText
          w={W}
          title="Before you start"
          lines={[
            'These puzzles are non-standard and were',
            'written for fun, not Science Olympiad',
            'practice. Each may take a long time.',
            'Solve them yourself or with partners,',
            'with as little online help as you can.',
            'Stuck? Message savage9274 on Discord',
            'for a small hint.',
          ]}
        />
      </Signboard>
      <Signboard {...boards.how} w={W} h={H} id="board-how" label="Read: how Codemas works" onUse={openBoard}>
        <BoardText
          w={W}
          title="How it works"
          lines={[
            'A new present appears under the tree',
            `every day at noon ET, ${DATES_LABEL}.`,
            'Some hold a cipher. Others point to the',
            'place around the map where it hides.',
            'Solve days 1 to 11 in any order. Each',
            'grows a branch; grow all 11 to reach the',
            'star, where Day 12 brings them together.',
          ]}
        />
      </Signboard>
      <Signboard {...boards.score} w={W} h={H} id="board-score" label="Read: scoring" onUse={openBoard}>
        <BoardText
          w={W}
          title="Scoring"
          lines={[
            'Every solve is worth 1,000 points.',
            'Solve early for a bonus: 1,500 more',
            'at the noon ET release, 1 less each',
            'minute, gone after 25 hours.',
            'First to solve a day: 500 more.',
            'Wrong guesses are free. Guess away.',
          ]}
        />
      </Signboard>
      <Signboard {...boards.keys} w={W} h={H} id="board-keys" label="Read: controls and the reference sheet" onUse={openBoard}>
        <BoardText
          w={W}
          title="Getting around"
          lines={[
            'WASD to walk, Shift to run, Space to jump.',
            'E opens presents and reads signs.',
            'M shows the map, L the leaderboard.',
            'Esc frees your mouse.',
            'Open any board for the reference sheet.',
          ]}
        />
      </Signboard>
      <Signboard {...boards.leaders} w={W} h={H} id="board-leaders" label="See the full leaderboard" onUse={openScores}>
        <LeaderList />
      </Signboard>
      <Fence />
      <Lamp x={SPAWN.x - 5} z={SPAWN.z - 30} />
      <Lamp x={SPAWN.x + 5} z={SPAWN.z - 30} />
      {/* the outer pair stands 1.1 m clear of the locked wall, so a player walks past it rather than wedging in a gap
          narrower than the capsule */}
      <Lamp x={SPAWN.x - 7.5} z={SPAWN.z - 43.5} />
      <Lamp x={SPAWN.x + 7.5} z={SPAWN.z - 43.5} />
      <Campfire x={SPAWN.x - 9} z={SPAWN.z + 5} />
    </group>
  )
}

function BoardBulbs({ width, y, z }: { width: number; y: number; z: number }) {
  const pts = useMemo(() => {
    const out: THREE.Vector3[] = []
    const n = Math.round(width * 2.3)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      out.push(new THREE.Vector3(-width / 2 + t * width, y - Math.sin(t * Math.PI) * 0.45, z))
    }
    return out
  }, [width, y, z])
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
