/**
 * Dev-only console helpers (window.__codemas), for walking around and checking the world:
 *   __codemas.go(hour, r, offDeg = 0, face = 'out' | 'in' | 'cw' | 'ccw')  teleport into a sector
 *   __codemas.goPoi(id, dist = 30)        stand in front of a POI looking at it
 *   __codemas.fly(hour, r, height, offDeg) pin the camera above/behind a sector point, looking at it
 *   __codemas.land()                       release the pinned camera
 *   __codemas.stats()                      draw calls, triangles, and a 1 s fps sample
 */
import * as THREE from 'three'
import { clockPos, faceTreeYaw, poiById, POI_RING } from '../lib/config'
import { useGame } from '../lib/store'
import { groundHeight } from './shape'
import { polar } from './sectors/frame'

type W = { __codemas?: Record<string, unknown> & { teleport?: (x: number, y: number, z: number, yaw?: number) => void; gl?: THREE.WebGLRenderer } }

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const w = window as unknown as W
  const yawFacing = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(-(tx - fx), -(tz - fz))
  const api = {
    go(hour: number, r: number, offDeg = 0, face: 'out' | 'in' | 'cw' | 'ccw' = 'out') {
      const p = polar(hour, r, (offDeg * Math.PI) / 180)
      const ahead = face === 'out' ? polar(hour, r + 20, (offDeg * Math.PI) / 180) : face === 'in' ? polar(hour, Math.max(1, r - 20), (offDeg * Math.PI) / 180) : polar(hour, r, ((offDeg + (face === 'cw' ? 6 : -6)) * Math.PI) / 180)
      useGame.setState({ mode: 'play' })
      w.__codemas?.teleport?.(p.x, p.y + 2, p.z, yawFacing(p.x, p.z, ahead.x, ahead.z))
      return p
    },
    goPoi(id: string, dist = 30) {
      const poi = poiById(id)
      if (!poi) return null
      const [cx, cz] = clockPos(poi.hour, POI_RING)
      const yaw = faceTreeYaw(poi.hour)
      const x = cx + Math.sin(yaw) * dist, z = cz + Math.cos(yaw) * dist
      useGame.setState({ mode: 'play' })
      w.__codemas?.teleport?.(x, groundHeight(x, z) + 2, z, yawFacing(x, z, cx, cz))
      return { x, z }
    },
    fly(hour: number, r: number, height = 120, offDeg = 0, back = 140) {
      const at = polar(hour, r, (offDeg * Math.PI) / 180)
      const from = polar(hour, Math.max(0, r - back), (offDeg * Math.PI) / 180)
      ;(w.__codemas as Record<string, unknown>).cam = { pos: [from.x, at.y + height, from.z], look: [at.x, at.y, at.z] }
      return at
    },
    land() {
      ;(w.__codemas as Record<string, unknown>).cam = null
    },
    stats() {
      const gl = w.__codemas?.gl
      return new Promise((resolve) => {
        let frames = 0
        const t0 = performance.now()
        const tick = () => {
          frames++
          if (performance.now() - t0 < 1000) requestAnimationFrame(tick)
          else resolve({ fps: frames, calls: gl?.info.render.calls, triangles: gl?.info.render.triangles, geometries: gl?.info.memory.geometries, textures: gl?.info.memory.textures })
        }
        requestAnimationFrame(tick)
      })
    },
  }
  w.__codemas = { ...w.__codemas, ...api }
}
