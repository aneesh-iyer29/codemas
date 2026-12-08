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
import { activeDef } from '../activity/store'
import { setSpotSource, spotReach } from '../activity/prompts'

const Y = new THREE.Vector3(0, 1, 0)

/** World position (and facing) of a hiding spot given in a POI's frame: +z toward the tree, +x to its right. */
/** Resolves a named spot (if any) to POI-local coordinates; x/y/z then act as offsets. */
export function resolveSpot(h: HideSpot) {
  const named = h.spot ? POI_BUILDS[h.poi]?.spots.find((s) => s.id === h.spot) : undefined
  if (h.spot && !named) console.warn(`[codemas] unknown hiding spot ${h.poi}/${h.spot}`)
  return { x: (named?.x ?? 0) + (h.x ?? 0), y: (named?.y ?? 0) + (h.y ?? 0), z: (named?.z ?? 0) + (h.z ?? 0), named: !!named }
}

/** A hide's frame: its origin, its yaw (+z toward the tree), and whether heights count from the POI's pad (origin.y). */
type HideFrame = { origin: THREE.Vector3; yaw: number; pad: boolean }
function hideFrame(poi: string): HideFrame {
  if (poi === 'spawn') return { origin: new THREE.Vector3(SPAWN.x, 0, SPAWN.z), yaw: Math.PI, pad: false } // local +z points north at the tree
  if (poi !== 'tree') {
    const p = poiById(poi)
    if (p) return { origin: poiCenter(p), yaw: faceTreeYaw(p.hour), pad: true }
  }
  return { origin: new THREE.Vector3(), yaw: 0, pad: false }
}

export function hideWorld(h: HideSpot): { pos: THREE.Vector3; yaw: number } {
  const s = resolveSpot(h)
  const { origin, yaw, pad } = hideFrame(h.poi)
  const off = new THREE.Vector3(s.x, 0, s.z).applyAxisAngle(Y, yaw)
  const pos = origin.clone().setY(0).add(off)
  // POI models are built on a flat pad at the centre's height, so spot heights are relative to that
  const base = h.top ? TOP_PLATFORM.y : pad ? origin.y : groundHeight(pos.x, pos.z)
  pos.y = base + s.y
  return { pos, yaw }
}

/** The player's feet in a hide's frame (what a POI's `registerSpotReach` test gets), written into `out`. */
function feetInFrame(f: HideFrame, out: THREE.Vector3) {
  const fx = player.pos.x
  const fy = player.pos.y - 1.6
  const fz = player.pos.z
  const dx = fx - f.origin.x
  const dz = fz - f.origin.z
  const c = Math.cos(f.yaw)
  const s = Math.sin(f.yaw)
  // the inverse of hideWorld's turn by yaw about +y
  return out.set(dx * c - dz * s, fy - (f.pad ? f.origin.y : groundHeight(fx, fz)), dx * s + dz * c)
}
const local = new THREE.Vector3()

/** How far (horizontally) an unfound gift is drawn: in full to 70 m, shrinking away by 90 m. */
const SHOW_FULL = 70
const SHOW_MAX = 90

const unsolved = new Map<number, { hide: HideSpot; pos: THREE.Vector3 }>()
/**
 * Calls `cb` with each released, unsolved day's hide position in world space (the lake's pile keeps clear of
 * tree-relative hides). The vectors are shared: read them, don't keep or change them.
 */
export function forEachUnsolvedHide(cb: (pos: THREE.Vector3, day: number, hide: HideSpot) => void): void {
  const { questions, solves } = useGame.getState()
  for (const q of questions) {
    if (solves[q.day]) continue
    let c = unsolved.get(q.day)
    if (!c || c.hide !== q.hide) {
      c = { hide: q.hide, pos: hideWorld(q.hide).pos }
      unsolved.set(q.day, c)
    }
    cb(c.pos, q.day, q.hide)
  }
}

// the prompt audit checks feature prompts against every named spot, and against the days' own hides
setSpotSource(() => {
  const out: { id: string; pos: THREE.Vector3 }[] = []
  for (const [poi, b] of Object.entries(POI_BUILDS)) for (const s of b.spots) out.push({ id: `${poi}/${s.id}`, pos: hideWorld({ poi, spot: s.id }).pos })
  for (const q of useGame.getState().questions) out.push({ id: `day ${q.day} (${q.hide.poi}${q.hide.spot ? '/' + q.hide.spot : ''})`, pos: hideWorld(q.hide).pos })
  return out
})

export const RECOVER_SECONDS = 4.2

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/**
 * A small locked gift tucked into the hiding place the day's clue describes. It's deliberately quiet: a
 * faint glint shows only once you're close. Picking it up opens the question; solving it unlocks the gift
 * and carries it home to the tree, where it stays.
 */
function LockedGift({ day, spot, found, solved }: { day: number; spot: HideSpot; found: boolean; solved: boolean }) {
  const { pos: hidePos, yaw } = useMemo(() => hideWorld(spot), [spot])
  const frame = useMemo(() => hideFrame(spot.poi), [spot])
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

  // An unfound gift outranks feature prompts (priority 10, today's 3.4 m sphere); once found, its "Reopen" steps
  // back (priority −1, 1.5 m) so it never hides a feature's prompt while the day stays unsolved. Either way the POI's
  // own wall test, if it registered one, must let the player reach the spot from where they stand.
  useEffect(() => {
    if (atHome) return
    const spotId = spot.spot ?? ''
    return registerInteractable({
      id: `gift-${day}`,
      pos: hidePos.clone().add(new THREE.Vector3(0, 0.6, 0)),
      reach: 'sphere',
      radius: found ? 1.5 : 3.4,
      priority: found ? -1 : 10,
      when: () => spotReach(spot.poi, spotId, feetInFrame(frame, local)),
      label: () => (found ? `Reopen the Day ${day} question` : 'Pick up the locked gift'),
      action: () => {
        void useGame.getState().find(day).catch(() => useGame.getState().toast({ title: 'Couldn’t pick that up', body: 'Try again in a moment.' }))
      },
    })
  }, [day, hidePos, atHome, found, spot, frame])

  const a = useMemo(() => new THREE.Vector3(), [])
  const ctrl = useMemo(() => new THREE.Vector3(), [])
  const lift = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const t = clock.elapsedTime
    const rec = useGame.getState().recovering
    if (rec && rec.day === day) {
      // the flight home: shake, lock bursts, lift, arc over the world, land under the tree
      g.visible = true
      g.scale.setScalar(1)
      const e = (performance.now() - rec.start) / 1000
      const shake = e < 0.8 ? Math.sin(e * 60) * 0.05 * (e / 0.8) : 0
      lift.copy(hidePos).setY(hidePos.y + 3)
      if (e < 0.9) {
        g.position.copy(hidePos)
        g.position.x += shake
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
      g.visible = true
      g.scale.setScalar(1)
      if (lock.current) lock.current.visible = false
    } else {
      g.position.copy(hidePos)
      g.rotation.y = yaw + day
      if (lock.current) {
        lock.current.visible = true
        lock.current.scale.setScalar(1)
      }
      // an unfound gift is drawn only near the player, and never while a lookout or telescope could find it
      if (found) {
        g.visible = true
        g.scale.setScalar(1)
      } else {
        const d = Math.hypot(player.pos.x - hidePos.x, player.pos.z - hidePos.z)
        const k = activeDef()?.hidesGifts ? 0 : THREE.MathUtils.clamp((SHOW_MAX - d) / (SHOW_MAX - SHOW_FULL), 0, 1)
        g.visible = k > 0
        g.scale.setScalar(Math.max(k, 1e-3))
        if (!g.visible) return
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
    <group ref={group} name={`gift-${day}`}>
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
