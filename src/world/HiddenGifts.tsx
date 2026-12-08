import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { faceTreeYaw, poiById, POIS, SPAWN } from '../lib/config'
import { flight, player, registerInteractable } from '../lib/runtime'
import { useGame } from '../lib/store'
import type { HideSpot } from '../lib/types'
import { groundHeight, TOP_PLATFORM } from './shape'
import { poiCenter } from './Pois'
import { useGlowTexture } from './Sky'
import { recoveredPosition, WRAPS } from './Presents'
import { wrappingPaper } from './textures'
import { POI_BUILDS } from './places'

const Y = new THREE.Vector3(0, 1, 0)

/** World position (and facing) of a hiding spot given in a POI's frame: +z toward the tree, +x to its right. */
/** Resolves a named spot (if any) to POI-local coordinates; x/y/z then act as offsets. */
export function resolveSpot(h: HideSpot) {
  const named = h.spot ? POI_BUILDS[h.poi]?.spots.find((s) => s.id === h.spot) : undefined
  if (h.spot && !named) console.warn(`[codemas] unknown hiding spot ${h.poi}/${h.spot}`)
  return { x: (named?.x ?? 0) + (h.x ?? 0), y: (named?.y ?? 0) + (h.y ?? 0), z: (named?.z ?? 0) + (h.z ?? 0), named: !!named }
}

export function hideWorld(h: HideSpot): { pos: THREE.Vector3; yaw: number } {
  const s = resolveSpot(h)
  let origin = new THREE.Vector3()
  let yaw = 0
  let poiFrame = false
  if (h.poi === 'spawn') {
    origin.set(SPAWN.x, 0, SPAWN.z)
    yaw = Math.PI // local +z points north at the tree
  } else if (h.poi !== 'tree') {
    const p = poiById(h.poi)
    if (p) {
      origin = poiCenter(p)
      yaw = faceTreeYaw(p.hour)
      poiFrame = true
    }
  }
  const off = new THREE.Vector3(s.x, 0, s.z).applyAxisAngle(Y, yaw)
  const pos = origin.clone().setY(0).add(off)
  // POI models are built on a flat pad at the centre's height, so spot heights are relative to that
  const base = h.top ? TOP_PLATFORM.y : poiFrame ? origin.y : groundHeight(pos.x, pos.z)
  pos.y = base + s.y
  return { pos, yaw }
}

export const RECOVER_SECONDS = 4.2

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/**
 * A small locked gift tucked into the hiding place the day's clue describes. It's deliberately quiet: a
 * faint glint shows only once you're close. Picking it up opens the question; solving it unlocks the gift
 * and carries it home to the tree, where it stays.
 */
function LockedGift({ day, spot, found, solved }: { day: number; spot: HideSpot; found: boolean; solved: boolean }) {
  const { pos: hidePos, yaw } = useMemo(() => hideWorld(spot), [spot])
  const home = useMemo(() => recoveredPosition(day), [day])
  const group = useRef<THREE.Group>(null)
  const lock = useRef<THREE.Group>(null)
  const glint = useRef<THREE.Sprite>(null)
  const trail = useRef<THREE.Sprite>(null)
  const glow = useGlowTexture()
  const recovering = useGame((s) => s.recovering?.day === day)
  const [wrap, ribbon] = WRAPS[day - 1]
  const paper = useMemo(() => wrappingPaper(day, wrap, ribbon), [day, wrap, ribbon])
  const S = 0.75
  const atHome = solved && !recovering

  useEffect(() => {
    if (atHome) return
    return registerInteractable({
      id: `gift-${day}`,
      pos: hidePos.clone().add(new THREE.Vector3(0, 0.6, 0)),
      radius: 3.4,
      label: () => (useGame.getState().finds.includes(day) ? `Reopen the Day ${day} question` : 'Pick up the locked gift'),
      action: () => {
        void useGame.getState().find(day).catch(() => useGame.getState().toast({ title: 'Couldn’t pick that up', body: 'Try again in a moment.' }))
      },
    })
  }, [day, hidePos, atHome])

  const a = useMemo(() => new THREE.Vector3(), [])
  const ctrl = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const t = clock.elapsedTime
    const rec = useGame.getState().recovering
    if (rec && rec.day === day) {
      // the flight home: shake, lock bursts, lift, arc over the world, land under the tree
      const e = (performance.now() - rec.start) / 1000
      const shake = e < 0.8 ? Math.sin(e * 60) * 0.05 * (e / 0.8) : 0
      const lift = new THREE.Vector3().copy(hidePos).setY(hidePos.y + 3)
      if (e < 0.9) {
        g.position.copy(hidePos).add(new THREE.Vector3(shake, 0, 0))
      } else if (e < 1.5) {
        g.position.lerpVectors(hidePos, lift, ease((e - 0.9) / 0.6))
      } else if (e < 3.7) {
        const u = ease((e - 1.5) / 2.2)
        ctrl.copy(lift).lerp(home, 0.5).setY(Math.max(lift.y, home.y) + 28)
        a.copy(lift).multiplyScalar((1 - u) * (1 - u)).addScaledVector(ctrl, 2 * u * (1 - u)).addScaledVector(home, u * u)
        g.position.copy(a)
      } else {
        const u = Math.min(1, (e - 3.7) / 0.5)
        g.position.copy(home).setY(home.y + Math.abs(Math.sin(u * Math.PI * 2)) * 0.6 * (1 - u))
      }
      g.rotation.y = yaw + (e > 0.9 ? (e - 0.9) * 5 : 0)
      if (lock.current) {
        const k = THREE.MathUtils.clamp((e - 0.7) / 0.25, 0, 1)
        lock.current.scale.setScalar(1 - k)
        lock.current.visible = k < 1
      }
      if (trail.current) {
        trail.current.visible = e > 0.7 && e < 3.9
        trail.current.material.opacity = 0.75
      }
      flight.active = true
      flight.pos.copy(g.position)
      flight.target.copy(home)
      return
    }
    if (trail.current) trail.current.visible = false
    if (atHome) {
      g.position.copy(home)
      g.rotation.y = day * 1.3
      if (lock.current) lock.current.visible = false
    } else {
      g.position.copy(hidePos)
      g.rotation.y = yaw + day
      if (lock.current) {
        lock.current.visible = true
        lock.current.scale.setScalar(1)
      }
    }
    if (glint.current) {
      const d = player.pos.distanceTo(hidePos)
      const m = glint.current.material
      m.opacity = atHome ? 0 : (found ? 0.15 : 0.55) * THREE.MathUtils.smoothstep(10, 3, d) * (0.6 + 0.4 * Math.sin(t * 3 + day))
      glint.current.visible = m.opacity > 0.01
    }
  })

  return (
    <group ref={group}>
      <mesh position={[0, S / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[S, S, S]} />
        <meshStandardMaterial map={paper} roughness={0.55} />
      </mesh>
      {/* ribbon cross and bow */}
      <mesh position={[0, S / 2, 0]}>
        <boxGeometry args={[S * 1.01, S * 1.01, S * 0.16]} />
        <meshStandardMaterial color={ribbon} roughness={0.4} />
      </mesh>
      <mesh position={[0, S / 2, 0]}>
        <boxGeometry args={[S * 0.16, S * 1.01, S * 1.01]} />
        <meshStandardMaterial color={ribbon} roughness={0.4} />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * 0.12, S + 0.06, 0]} rotation={[0, 0, k * 0.6]}>
          <torusGeometry args={[0.1, 0.035, 6, 12]} />
          <meshStandardMaterial color={ribbon} roughness={0.4} />
        </mesh>
      ))}
      {/* the lock: iron straps and a padlock on the front */}
      <group ref={lock}>
        <mesh position={[0, S / 2, 0]}>
          <boxGeometry args={[S * 1.04, S * 0.08, S * 1.04]} />
          <meshStandardMaterial color="#3a3d46" metalness={0.7} roughness={0.35} />
        </mesh>
        <group position={[0, S * 0.42, S / 2 + 0.06]}>
          <mesh>
            <boxGeometry args={[0.2, 0.17, 0.08]} />
            <meshStandardMaterial color="#c9a23a" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <torusGeometry args={[0.065, 0.018, 6, 14, Math.PI]} />
            <meshStandardMaterial color="#8d9099" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      </group>
      <sprite ref={glint} position={[0, S + 0.2, 0]} scale={1.3}>
        <spriteMaterial map={glow} color="#ffe2a0" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <sprite ref={trail} position={[0, S / 2, 0]} scale={3.4} visible={false}>
        <spriteMaterial map={glow} color="#ffd36b" transparent opacity={0.75} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  )
}

export function HiddenGifts() {
  const questions = useGame((s) => s.questions)
  const finds = useGame((s) => s.finds)
  const solves = useGame((s) => s.solves)
  return (
    <group>
      {questions.map((q) => (
        <LockedGift key={q.day} day={q.day} spot={q.hide} found={finds.includes(q.day)} solved={!!solves[q.day]} />
      ))}
    </group>
  )
}

// dev: __codemas.spot('lake', 'hut-bench') → world position of a hiding spot; __codemas.poi('lake') → POI centre/yaw;
// __codemas.markSpots('lake' | hour) → gift-sized magenta markers on every spot, plus a camera framing each
if (import.meta.env.DEV && typeof window !== 'undefined') {
  const w = window as unknown as { __codemas?: Record<string, unknown> & { scene?: THREE.Scene } }
  let markers: THREE.Group | null = null
  w.__codemas = {
    ...w.__codemas,
    spot: (poi: string, spot?: string) => hideWorld({ poi, spot }),
    poi: (id: string) => {
      const p = poiById(id)!
      return { c: poiCenter(p), yaw: faceTreeYaw(p.hour) }
    },
    markSpots: (which: string | number) => {
      const p = typeof which === 'number' || /^\d+$/.test(String(which)) ? POIS.find((q) => q.hour === Number(which)) : poiById(String(which))
      const scene = w.__codemas?.scene
      if (!p || !scene) return []
      if (markers) scene.remove(markers)
      markers = new THREE.Group()
      markers.name = 'air-spot-markers'
      const box = new THREE.BoxGeometry(0.75, 0.75, 0.75).translate(0, 0.375, 0)
      const beam = new THREE.CylinderGeometry(0.05, 0.05, 6, 6).translate(0, 3.75, 0)
      const mat = new THREE.MeshBasicMaterial({ color: '#ff2bd6' })
      const beamMat = new THREE.MeshBasicMaterial({ color: '#ff2bd6', transparent: true, opacity: 0.45 })
      const yaw = faceTreeYaw(p.hour)
      const toward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
      const out = (POI_BUILDS[p.id]?.spots ?? []).map((s) => {
        const { pos } = hideWorld({ poi: p.id, spot: s.id })
        const m = new THREE.Mesh(box, mat)
        m.position.copy(pos)
        const b = new THREE.Mesh(beam, beamMat)
        b.position.copy(pos)
        markers!.add(m, b)
        const cam = pos.clone().addScaledVector(toward, 6).add(new THREE.Vector3(0, 2.2, 0))
        return { id: s.id, label: s.label, pos: pos.toArray(), cam: { pos: cam.toArray(), look: pos.clone().add(new THREE.Vector3(0, 0.4, 0)).toArray(), fov: 70 } }
      })
      scene.add(markers)
      return out
    },
  }
}
