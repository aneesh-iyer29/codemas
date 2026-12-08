/**
 * Everything that moves on the Frozen Coast, driven by the sector's single useFrame: seals lifting their
 * heads on the ice, puffins shuffling on the cliff tops, gulls wheeling over the hamlet, the wreck and the
 * stacks, a polar bear pacing the far edge of the bay, buoys bobbing in the open lead, chimney smoke, and
 * the blinking lights of the foghorn mast and the far lead-light. Groups farther than ~250 m from the
 * camera are left alone; nothing is allocated per frame.
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { propMaterial } from '../scatter'
import type { Layout } from './layout'
import { buoy, gullFly, polarBear, puffin, seal, sheep } from './props'

const _o = new THREE.Object3D()
const _c = new THREE.Color()
const NEAR = 250 * 250

type Group = { cx: number; cz: number; rad: number }
const centre = (pts: { x: number; z: number }[]): Group => {
  let cx = 0, cz = 0
  for (const p of pts) {
    cx += p.x
    cz += p.z
  }
  cx /= Math.max(1, pts.length)
  cz /= Math.max(1, pts.length)
  let rad = 0
  for (const p of pts) rad = Math.max(rad, Math.hypot(p.x - cx, p.z - cz))
  return { cx, cz, rad }
}
const near = (g: Group, x: number, z: number) => {
  const dx = x - g.cx, dz = z - g.cz
  const lim = 250 + g.rad
  return dx * dx + dz * dz < Math.max(NEAR, lim * lim)
}

const SMOKE_PER = 7
const smokeGeo = new THREE.IcosahedronGeometry(1, 1)
let _smokeMat: THREE.Material | null = null
const smokeMat = () => (_smokeMat ??= new THREE.MeshStandardMaterial({ color: '#e7ebee', roughness: 1, transparent: true, opacity: 0.5, depthWrite: false, flatShading: true }))

/**
 * Steam vents on the thawed ground toward the hot springs (7 o'clock), at [r, offset from the spoke in degrees].
 * The puffs are opaque (they swell and shrink instead of fading), so they add nothing to the transparent count.
 */
const VENTS = ([[196, -13.4], [268, -13.9], [338, -12.8]] as const).map(([r, od]) => {
  const a = ((240 + od) * Math.PI) / 180
  const x = Math.sin(a) * r, z = -Math.cos(a) * r
  return { x, z, y: groundHeight(x, z) }
})
const STEAM_PER = 6
const STEAM_G = centre(VENTS)
let _steamMat: THREE.Material | null = null
const steamMat = () => (_steamMat ??= new THREE.MeshStandardMaterial({ color: '#f1f4f6', roughness: 1, flatShading: true }))
const blinkGeo = new THREE.SphereGeometry(1, 10, 8)
let _blinkMat: THREE.Material | null = null
const blinkMat = () => (_blinkMat ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.2, 3.2), toneMapped: false }))

export function Critters({ L }: { L: Layout }) {
  const sealRef = useRef<THREE.InstancedMesh>(null)
  const puffRef = useRef<THREE.InstancedMesh>(null)
  const gullRef = useRef<THREE.InstancedMesh>(null)
  const bearRef = useRef<THREE.InstancedMesh>(null)
  const bobRef = useRef<THREE.InstancedMesh>(null)
  const smokeRef = useRef<THREE.InstancedMesh>(null)
  const steamRef = useRef<THREE.InstancedMesh>(null)
  const blinkRef = useRef<THREE.InstancedMesh>(null)
  const sheepRef = useRef<THREE.InstancedMesh>(null)

  const s = useMemo(() => {
    const gullBase = L.gulls.map((g) => Math.max(groundHeight(g.x, g.z), -6) + g.h)
    // the bear's beat: cumulative lengths along its path, walked there and back
    const bp = L.bear.pts
    const cum = [0]
    for (let i = 1; i < bp.length; i++) cum.push(cum[i - 1] + Math.hypot(bp[i][0] - bp[i - 1][0], bp[i][1] - bp[i - 1][1]))
    const blinks = [
      { p: L.beaconLamp, s: 0.55, color: '#ff3b2e', period: 2.0, on: 0.7, phase: 0 },
      { p: L.leadLamp, s: 1.6, color: '#ffd27a', period: 4.0, on: 1.2, phase: 0.6 },
    ]
    return {
      gullBase,
      cum,
      len: cum[cum.length - 1],
      blinks,
      gSeals: centre(L.seals),
      gSheep: centre(L.sheep),
      gPuffins: centre(L.puffins),
      gGulls: centre(L.gulls),
      gBear: centre(bp.map(([x, z]) => ({ x, z }))),
      gBob: centre(L.bobbers),
      gSmoke: centre(L.smoke.map(([x, , z]) => ({ x, z }))),
    }
  }, [L])

  // static set-up: counts, colours, a first pose (so the census sees everything in place)
  useLayoutEffect(() => {
    const b = blinkRef.current
    if (b) {
      s.blinks.forEach((k, i) => {
        _o.position.set(k.p[0], k.p[1], k.p[2])
        _o.rotation.set(0, 0, 0)
        _o.scale.setScalar(k.s)
        _o.updateMatrix()
        b.setMatrixAt(i, _o.matrix)
        b.setColorAt(i, _c.set(k.color))
      })
      b.instanceMatrix.needsUpdate = true
      if (b.instanceColor) b.instanceColor.needsUpdate = true
    }
    pose(0, true)
  }, [s]) // eslint-disable-line react-hooks/exhaustive-deps

  const pose = (t: number, all: boolean, cx = 0, cz = 0) => {
    const seals = sealRef.current
    if (seals && (all || near(s.gSeals, cx, cz))) {
      L.seals.forEach((p, i) => {
        const ph = i * 1.7
        const lift = Math.max(0, Math.sin(t * 0.45 + ph)) ** 6
        _o.position.set(p.x, p.y, p.z)
        _o.rotation.set(-0.22 * lift, p.ry, Math.sin(t * 0.7 + ph) * 0.05)
        _o.scale.setScalar(1.15)
        _o.updateMatrix()
        seals.setMatrixAt(i, _o.matrix)
      })
      seals.instanceMatrix.needsUpdate = true
    }
    const flock = sheepRef.current
    if (flock && (all || near(s.gSheep, cx, cz))) {
      L.sheep.forEach((p, i) => {
        const ph = i * 2.9
        // heads down to graze, now and then a look round
        const graze = 0.5 + 0.5 * Math.sin(t * 0.23 + ph)
        _o.position.set(p.x, p.y, p.z)
        _o.rotation.set(0.16 * graze, p.ry + Math.sin(t * 0.11 + ph) * 0.5, 0)
        _o.scale.setScalar(p.s ?? 1)
        _o.updateMatrix()
        flock.setMatrixAt(i, _o.matrix)
        if (all) flock.setColorAt(i, _c.set(i % 4 === 3 ? '#8a6a52' : i % 5 === 2 ? '#d9cbb4' : '#ffffff'))
      })
      flock.instanceMatrix.needsUpdate = true
      if (all && flock.instanceColor) flock.instanceColor.needsUpdate = true
    }
    const puffs = puffRef.current
    if (puffs && (all || near(s.gPuffins, cx, cz))) {
      L.puffins.forEach((p, i) => {
        const ph = i * 2.39
        const hop = Math.max(0, Math.sin(t * 2.2 + ph)) ** 12 * 0.12
        _o.position.set(p.x, p.y + hop, p.z)
        _o.rotation.set(0, p.ry + Math.sin(t * 0.6 + ph) * 0.5, 0)
        _o.scale.setScalar(p.s ?? 1.6)
        _o.updateMatrix()
        puffs.setMatrixAt(i, _o.matrix)
      })
      puffs.instanceMatrix.needsUpdate = true
    }
    const gulls = gullRef.current
    if (gulls && (all || near(s.gGulls, cx, cz))) {
      L.gulls.forEach((g, i) => {
        const a = g.phase + g.speed * t
        const dir = Math.sign(g.speed)
        _o.position.set(g.x + Math.cos(a) * g.r, s.gullBase[i] + Math.sin(t * 0.8 + g.phase) * 1.2, g.z + Math.sin(a) * g.r)
        // heading along the circle's tangent, banked into the turn, wings flapping now and then
        _o.rotation.set(0, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), 0)
        _o.rotateZ(-0.32 * dir + Math.sin(t * 9 + i) * 0.06 * (Math.sin(t * 0.7 + i) > 0.6 ? 1 : 0))
        _o.scale.setScalar(1.6)
        _o.updateMatrix()
        gulls.setMatrixAt(i, _o.matrix)
      })
      gulls.instanceMatrix.needsUpdate = true
    }
    const bear = bearRef.current
    if (bear && s.len > 0 && (all || near(s.gBear, cx, cz))) {
      const bp = L.bear.pts
      const cycle = (t * 0.9) % (s.len * 2 + 16)
      // walk out, pause, walk back, pause
      let d: number, back: boolean
      if (cycle < s.len) (d = cycle), (back = false)
      else if (cycle < s.len + 8) (d = s.len), (back = false)
      else if (cycle < s.len * 2 + 8) (d = s.len * 2 + 8 - cycle), (back = true)
      else (d = 0), (back = true)
      let k = 1
      while (k < bp.length - 1 && s.cum[k] < d) k++
      const f = Math.min(1, Math.max(0, (d - s.cum[k - 1]) / Math.max(1e-6, s.cum[k] - s.cum[k - 1])))
      const x = bp[k - 1][0] + (bp[k][0] - bp[k - 1][0]) * f
      const z = bp[k - 1][1] + (bp[k][1] - bp[k - 1][1]) * f
      let yaw = Math.atan2(bp[k][0] - bp[k - 1][0], bp[k][1] - bp[k - 1][1])
      if (back) yaw += Math.PI
      const walking = cycle < s.len || (cycle >= s.len + 8 && cycle < s.len * 2 + 8)
      _o.position.set(x, L.bear.y + (walking ? Math.abs(Math.sin(t * 3.2)) * 0.06 : 0), z)
      _o.rotation.set(0, yaw + (walking ? Math.sin(t * 3.2) * 0.04 : Math.sin(t * 0.5) * 0.3), walking ? Math.sin(t * 3.2) * 0.03 : 0)
      _o.scale.setScalar(1.25)
      _o.updateMatrix()
      bear.setMatrixAt(0, _o.matrix)
      bear.instanceMatrix.needsUpdate = true
    }
    const bob = bobRef.current
    if (bob && (all || near(s.gBob, cx, cz))) {
      L.bobbers.forEach((p, i) => {
        _o.position.set(p.x, p.y - 0.18 + Math.sin(t * 1.3 + i * 2) * 0.08, p.z)
        _o.rotation.set(Math.sin(t * 0.9 + i) * 0.12, p.ry, Math.cos(t * 1.1 + i) * 0.12)
        _o.scale.setScalar(1)
        _o.updateMatrix()
        bob.setMatrixAt(i, _o.matrix)
      })
      bob.instanceMatrix.needsUpdate = true
    }
    const smoke = smokeRef.current
    if (smoke && (all || near(s.gSmoke, cx, cz))) {
      L.smoke.forEach(([x, y, z], j) => {
        for (let k = 0; k < SMOKE_PER; k++) {
          const life = (t * 0.16 + k / SMOKE_PER + j * 0.37) % 1
          const grow = 0.3 + life * 1.5
          const fade = life > 0.8 ? (1 - life) / 0.2 : 1
          _o.position.set(x + life * 5.5 + Math.sin(life * 6 + j) * 0.4, y + 0.3 + life * 8, z - life * 2.0)
          _o.rotation.set(life * 2, k, 0)
          _o.scale.setScalar(grow * fade)
          _o.updateMatrix()
          smoke.setMatrixAt(j * SMOKE_PER + k, _o.matrix)
        }
      })
      smoke.instanceMatrix.needsUpdate = true
    }
    const steam = steamRef.current
    if (steam && (all || near(STEAM_G, cx, cz))) {
      for (let j = 0; j < VENTS.length; j++) {
        const v = VENTS[j]
        for (let k = 0; k < STEAM_PER; k++) {
          const life = (t * 0.22 + k / STEAM_PER + j * 0.29) % 1
          // swells as it rises and drifts seaward, then shrinks away (opaque: no fade)
          const size = (0.35 + life * 1.3) * Math.min(1, (1 - life) * 3.2)
          _o.position.set(v.x + Math.sin(life * 5 + k * 2.1 + j) * 0.5 + life * 1.6, v.y + 0.2 + life * 5.5, v.z + Math.cos(life * 4 + k) * 0.4 - life * 1.1)
          _o.rotation.set(life * 1.7, k * 1.3, j)
          _o.scale.setScalar(size)
          _o.updateMatrix()
          steam.setMatrixAt(j * STEAM_PER + k, _o.matrix)
        }
      }
      steam.instanceMatrix.needsUpdate = true
    }
    const blink = blinkRef.current
    if (blink) {
      s.blinks.forEach((k, i) => {
        const on = (t + k.phase) % k.period < k.on
        _o.position.set(k.p[0], k.p[1], k.p[2])
        _o.rotation.set(0, 0, 0)
        _o.scale.setScalar(on ? k.s : 0.0001)
        _o.updateMatrix()
        blink.setMatrixAt(i, _o.matrix)
      })
      blink.instanceMatrix.needsUpdate = true
    }
  }

  useFrame(({ clock, camera }) => pose(clock.elapsedTime, false, camera.position.x, camera.position.z))

  const sealG = seal().solid!
  const puffG = puffin().solid!
  const gullG = gullFly().solid!
  const bearG = polarBear().solid!
  const bobG = buoy().solid!
  const sheepG = sheep().solid!
  return (
    <>
      <instancedMesh ref={sealRef} name="seals" args={[sealG, propMaterial(), L.seals.length]} frustumCulled={false} castShadow />
      <instancedMesh ref={puffRef} name="puffins" args={[puffG, propMaterial(), L.puffins.length]} frustumCulled={false} />
      <instancedMesh ref={gullRef} name="air-gulls" args={[gullG, propMaterial(), L.gulls.length]} frustumCulled={false} />
      <instancedMesh ref={bearRef} name="polarbear" args={[bearG, propMaterial(), 1]} frustumCulled={false} castShadow />
      <instancedMesh ref={bobRef} name="bobbers" args={[bobG, propMaterial(), L.bobbers.length]} frustumCulled={false} />
      <instancedMesh ref={smokeRef} name="air-smoke" args={[smokeGeo, smokeMat(), L.smoke.length * SMOKE_PER]} frustumCulled={false} />
      <instancedMesh ref={steamRef} name="steam-vents" args={[smokeGeo, steamMat(), VENTS.length * STEAM_PER]} frustumCulled={false} />
      <instancedMesh ref={sheepRef} name="sheep" args={[sheepG, propMaterial(), L.sheep.length]} frustumCulled={false} />
      <instancedMesh ref={blinkRef} name="air-blink" args={[blinkGeo, blinkMat(), 2]} frustumCulled={false} />
    </>
  )
}
