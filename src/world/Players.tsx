import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard, Text } from '@react-three/drei'
import * as THREE from 'three'
import { backend } from '../lib/backend'
import { player, remotes } from '../lib/runtime'
import { useGame } from '../lib/store'
import type { PlayerState, WorldLink } from '../lib/types'
import { AvatarModel } from './Avatar'
import { FONT_STRONG } from './fonts'

const SEND_HZ = 8
const STALE_MS = 6000

/** Joins the shared world: sends your position a few times a second and draws everyone else. */
export function Multiplayer() {
  const profile = useGame((s) => s.profile)
  const [ids, setIds] = useState<string[]>([])
  const link = useRef<WorldLink | null>(null)
  const lastSend = useRef(0)
  const lastSent = useRef<string>('')

  useEffect(() => {
    if (!profile) return
    const sync = () => {
      const list = [...remotes.keys()]
      setIds((prev) => (prev.length === list.length && prev.every((x, i) => x === list[i]) ? prev : list))
      useGame.setState({ remoteCount: list.length })
    }
    const onState = (s: PlayerState) => {
      const r = remotes.get(s.id)
      if (r) {
        r.state = s
        r.last = performance.now()
      } else {
        remotes.set(s.id, { state: s, last: performance.now(), pos: new THREE.Vector3(...s.p), yaw: s.yaw })
        sync()
      }
    }
    const onLeave = (id: string) => {
      for (const key of [...remotes.keys()]) if (key === id || key.startsWith(id + ':')) remotes.delete(key)
      sync()
    }
    link.current = backend.joinWorld({ id: profile.id, username: profile.username, avatar: profile.avatar }, onState, onLeave)
    const sweep = setInterval(() => {
      const t = performance.now()
      let changed = false
      remotes.forEach((r, id) => {
        if (t - r.last > STALE_MS) {
          remotes.delete(id)
          changed = true
        }
      })
      if (changed) sync()
    }, 2000)
    return () => {
      clearInterval(sweep)
      link.current?.leave()
      link.current = null
      remotes.clear()
      sync()
    }
  }, [profile])

  useFrame(() => {
    if (!profile || !link.current) return
    const t = performance.now()
    if (t - lastSend.current < 1000 / SEND_HZ) return
    const p: [number, number, number] = [+player.pos.x.toFixed(2), +player.pos.y.toFixed(2), +player.pos.z.toFixed(2)]
    const key = `${p.join(',')}:${player.yaw.toFixed(2)}`
    // idle players still send a heartbeat every 2s so they don't time out for others
    if (key === lastSent.current && t - lastSend.current < 2000) return
    lastSend.current = t
    lastSent.current = key
    link.current.send({ id: profile.id, username: profile.username, avatar: profile.avatar, p, yaw: player.yaw, moving: player.moving, t: Date.now() })
  })

  return (
    <group>
      {ids.map((id) => (
        <RemotePlayer key={id} id={id} />
      ))}
    </group>
  )
}

function RemotePlayer({ id }: { id: string }) {
  const group = useRef<THREE.Group>(null)
  const [phase, setPhase] = useState(0)
  const r = remotes.get(id)
  const look = r?.state.avatar
  useFrame((_, dt) => {
    const rem = remotes.get(id)
    if (!rem || !group.current) return
    const target = new THREE.Vector3(...rem.state.p)
    rem.pos.lerp(target, Math.min(1, dt * 10))
    let dy = rem.state.yaw - rem.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    rem.yaw += dy * Math.min(1, dt * 10)
    group.current.position.copy(rem.pos)
    group.current.rotation.y = rem.yaw
    if (rem.state.moving) setPhase((p) => p + dt * 9)
  })
  if (!r || !look) return null
  return (
    <group ref={group}>
      {/* player.pos is eye height above the feet */}
      <group position={[0, -1.6, 0]}>
        <AvatarModel look={look} legPhase={phase} />
      </group>
      <Billboard position={[0, 0.65, 0]}>
        <Text font={FONT_STRONG} fontSize={0.26} color="#ffffff" outlineWidth={0.02} outlineColor="#0b1430" anchorY="bottom">
          {r.state.username}
        </Text>
      </Billboard>
    </group>
  )
}
