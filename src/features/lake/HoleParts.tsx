/**
 * The holes' living parts (≤ 5 draws, within the corner's latch): open water in each hole with a slow ripple, the resting
 * rods and bobbers (hidden at the hole you fish; held and bent by anyone else fishing there, with the tension they send),
 * what someone else brings up (fishing.md §5: a gift in their wrap pops up and streaks off to the tree, a boot or a fish
 * flips and falls back; one at a time, drawn only while it's up), and the chalkboard's count. The static props
 * (lanterns, buckets, rests, the board itself) are Lake.tsx's and the camps' (LakeSector).
 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Text } from '@react-three/drei'
import { forEachRemote, prefersReducedMotion, type Remote } from '../../activity'
import { FONT_DISPLAY } from '../../world/fonts'
import { faceTreeYaw } from '../../lib/config'
import { CHALK, clusters, fishingHoles, poiBaseY, poiToWorld, POI_ICE_Y } from './holes'
import { camPos, devHold } from './frame'
import { PH } from './sim'
import { run } from './run'
import { addTick } from './ticks'
import { catchGeometry, rodGeometry } from './art'
import { chalkLine, usePile } from './pileStore'
import { REVEAL_CODE } from './lakePile'

const UP = new THREE.Vector3(0, 1, 0)
const COLS = ['#c9a07a', '#2b2b30', '#9aa6b2', '#eef3f6']
/** The hole dressing draws only this close to a cluster (fishing.md §8); the latch loads it at 150 m. */
const DRAW_WITHIN = 120
/** A tossed-back boot or fish: up at this speed (m/s), back at the water after FLIP_T s. */
const TOSS = 3.6
const FLIP_T = (2 * TOSS) / 9.8

export function Holes() {
  const holes = fishingHoles()
  const root = useRef<THREE.Group>(null)
  const parts = useMemo(() => {
    const n = holes.length
    const waterGeo = new THREE.CircleGeometry(0.46, 20).rotateX(-Math.PI / 2)
    const wc: number[] = []
    const wp = waterGeo.attributes.position as THREE.BufferAttribute
    const deep = new THREE.Color('#0c2f3c')
    const light = new THREE.Color('#1d5566')
    for (let i = 0; i < wp.count; i++) {
      // deep teal in the middle, lighter at the rim (fishing.md §5)
      const r = Math.hypot(wp.getX(i), wp.getZ(i)) / 0.46
      const c = deep.clone().lerp(light, r)
      wc.push(c.r, c.g, c.b)
    }
    waterGeo.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3))
    const water = new THREE.InstancedMesh(waterGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 }), n)
    water.name = 'lake-hole-water'
    const ripples = new THREE.InstancedMesh(
      new THREE.RingGeometry(0.9, 1, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#cfe6ee', transparent: true, opacity: 0.4, depthWrite: false }),
      n,
    )
    ripples.name = 'lake-hole-ripples'
    const rods = new THREE.InstancedMesh(rodGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.6 }), n * 4)
    rods.name = 'lake-hole-rods'
    const c = new THREE.Color()
    for (let i = 0; i < n * 4; i++) rods.setColorAt(i, c.set(COLS[i % 4]))
    const bobbers = new THREE.InstancedMesh(catchGeometry('bobber', 0, '#ffffff'), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), n)
    bobbers.name = 'lake-hole-bobbers'
    // someone else's catch as it comes up; it shares the bobbers' material (and so their shader)
    const catches = new THREE.InstancedMesh(catchGeometry('boot', 0, '#ffffff'), bobbers.material, 1)
    catches.name = 'lake-hole-catch'
    catches.visible = false
    const m = new THREE.Matrix4()
    holes.forEach((h, i) => {
      water.setMatrixAt(i, m.makeTranslation(h.x, h.y + 0.03, h.z))
    })
    // one culling sphere round the holes for all four (the instances start unplaced, at the origin)
    const centre = new THREE.Vector3()
    for (const h of holes) centre.add(new THREE.Vector3(h.x, h.y + 0.5, h.z))
    centre.multiplyScalar(1 / Math.max(1, n))
    let r = 0
    for (const h of holes) r = Math.max(r, Math.hypot(h.x - centre.x, h.z - centre.z))
    const sphere = new THREE.Sphere(centre, r + 3)
    for (const mesh of [water, ripples, rods, bobbers, catches]) {
      mesh.castShadow = false
      mesh.boundingSphere = sphere
    }
    const group = new THREE.Group()
    group.add(water, ripples, rods, bobbers, catches)
    return { group, water, ripples, rods, bobbers, catches }
  }, [holes])

  useEffect(() => {
    const { ripples, rods, bobbers, catches } = parts
    const n = holes.length
    const occ: (Readonly<Remote> | null)[] = new Array(n).fill(null)
    // each hole's phase and catch last frame, to see a reveal begin
    const lastPh = new Int8Array(n).fill(-1)
    const lastCode = new Int16Array(n).fill(-1)
    // the catch on show: its hole (-1 none), when it came up (the frame clock, s) and what it is
    let revHole = -1
    let revT0 = 0
    let revCode = 0
    // when a boot or a fish falls back into each hole (the frame clock, s; -1 none): its splash ring runs 0.6 s from
    // then, on its own clock, since the reveal itself ends 0.2 s after the fall
    const splashAt = new Float64Array(n).fill(-1)
    const geos = new Map<string, THREE.BufferGeometry>([[String(REVEAL_CODE.BOOT), catches.geometry]])
    const geoFor = (code: number, coat: string) => {
      const key = code >= REVEAL_CODE.BOOT ? String(code) : `${code}:${coat}`
      let g = geos.get(key)
      if (!g) {
        if (geos.size >= 32) {
          for (const [k, old] of geos) {
            if (old === catches.geometry) continue
            old.dispose()
            geos.delete(k)
          }
        }
        g = catchGeometry(code === REVEAL_CODE.BOOT ? 'boot' : code === REVEAL_CODE.FISH ? 'fish' : 'gift', code, coat)
        geos.set(key, g)
      }
      return g
    }
    const e = new THREE.Euler()
    const toTree = new THREE.Vector3()
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const s = new THREE.Vector3()
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const d = new THREE.Vector3()
    const hand = new THREE.Vector3()
    const tip = new THREE.Vector3()
    const seg = (k: number, from: THREE.Vector3, to: THREE.Vector3, r: number) => {
      d.subVectors(to, from)
      const len = d.length() || 1e-4
      q.setFromUnitVectors(UP, d.multiplyScalar(1 / len))
      rods.setMatrixAt(k, m.compose(from, q, s.set(r, len, r)))
    }
    const none = (k: number) => rods.setMatrixAt(k, m.makeScale(0, 0, 0))
    const collect = (_id: string, _pose: unknown, r: Readonly<Remote>) => {
      const act = r.state.act
      if (act?.k === 'fish' && typeof act.s === 'number' && act.s >= 0 && act.s < n && !occ[act.s]) occ[act.s] = r
    }
    const near = clusters()
    const off = addTick((_dt, t) => {
      const g = root.current
      const show = near.some((c) => (camPos.x - c.x) ** 2 + (camPos.z - c.z) ** 2 < DRAW_WITHIN * DRAW_WITHIN)
      if (g && g.visible !== show) g.visible = show
      if (!show) return
      occ.fill(null)
      forEachRemote(collect)
      const calm = prefersReducedMotion()
      for (let i = 0; i < n; i++) {
        const h = holes[i]
        const mine = run.active && run.hole?.id === h.id
        const other = occ[i]
        const water = h.y + 0.03
        const ph = other ? (other.state.act?.ph ?? 0) : -1
        // a reveal begins (or the catch changes under it): that's the one on show now
        if (ph === PH.LANDED) {
          const v = other?.state.act?.n?.[0]
          const code = typeof v === 'number' && v >= 0 && v <= REVEAL_CODE.FISH ? Math.round(v) : -1
          if (code >= 0 && (lastPh[i] !== PH.LANDED || code !== lastCode[i])) {
            // a new landing (or a boot that became a gift: the bot's fake arrivals) starts over; the same gift turning
            // golden (the tree's answer) only changes its paper, and only while it's still the one on show
            const prev = lastPh[i] === PH.LANDED ? lastCode[i] : -1
            if (prev < 0 || (code < REVEAL_CODE.BOOT) !== (prev < REVEAL_CODE.BOOT)) {
              revHole = i
              revT0 = t
              splashAt[i] = code < REVEAL_CODE.BOOT ? -1 : t + FLIP_T
            }
            if (revHole === i) {
              revCode = code
              catches.geometry = geoFor(code, other?.state.avatar?.coat ?? '#c8324a')
            }
          }
          lastCode[i] = code
        } else lastCode[i] = -1
        lastPh[i] = ph
        // a slow ripple, quicker when someone's fishing; a splash where a boot or a fish fell back in
        const period = other || mine ? 2.2 : 3.6
        let u = calm ? 0.6 : ((t + i * 1.3) % period) / period
        const splash = splashAt[i] >= 0 && !calm ? (t - splashAt[i]) / 0.6 : -1
        if (splash > 0 && splash < 1) u = splash
        else if (splash >= 1) splashAt[i] = -1
        const rr = 0.06 + u * 0.38
        ripples.setMatrixAt(i, m.compose(a.set(h.x, water + 0.004, h.z), q.identity(), s.set(rr, 1, rr)))
        if (mine) {
          for (let k = 0; k < 4; k++) none(i * 4 + k)
          bobbers.setMatrixAt(i, m.makeScale(0, 0, 0))
          continue
        }
        if (other) {
          // held by the remote: from a hand by the seat to a tip over the hole, bowed while reeling
          const fx = -Math.sin(h.face)
          const fz = -Math.cos(h.face)
          hand.set(h.seat[0] + fx * 0.32 + fz * -0.2, h.seatY + 0.42, h.seat[1] + fz * 0.32 - fx * -0.2)
          const ten = Math.min(1.2, Math.max(0, other.state.act?.n?.[0] ?? 0.6))
          const bend = ph === PH.REEL ? 0.12 + 0.3 * ten + (calm ? 0 : Math.sin(t * 9 + i) * 0.03) : ph === PH.BITE ? 0.2 : 0.06
          tip.set(h.x, h.y + 0.62 - bend, h.z)
          d.subVectors(tip, hand).normalize()
          a.copy(hand).addScaledVector(d, -0.22)
          seg(i * 4, a, hand, 0.018)
          seg(i * 4 + 1, hand, tip, 0.012)
          a.copy(hand).addScaledVector(d, 0.1).addScaledVector(UP, -0.035)
          b.copy(a).addScaledVector(d, 0.04)
          seg(i * 4 + 2, a, b, 0.03)
        } else {
          // resting on its forked stick
          a.set(h.butt[0], h.butt[1], h.butt[2])
          tip.set(h.tip[0], h.tip[1], h.tip[2])
          d.subVectors(tip, a).normalize()
          b.copy(a).addScaledVector(d, 0.22)
          seg(i * 4, a, b, 0.018)
          seg(i * 4 + 1, b, tip, 0.011)
          a.copy(b).addScaledVector(d, 0.05).addScaledVector(UP, -0.03)
          b.copy(a).addScaledVector(d, 0.04)
          seg(i * 4 + 2, a, b, 0.028)
        }
        const dip = ph === PH.BITE ? 0.14 : ph === PH.REEL ? 0.05 : 0
        const bob = calm ? 0 : Math.sin(t * 2 + i) * 0.006
        b.set(h.x - 0.06, water + 0.02 - dip + bob, h.z + 0.03)
        // the line and the bobber came up with the catch
        if (ph === PH.LANDED) none(i * 4 + 3)
        else seg(i * 4 + 3, tip, b, 0.0025)
        bobbers.setMatrixAt(i, ph === PH.LANDED ? m.makeScale(0, 0, 0) : m.makeTranslation(b.x, b.y, b.z))
      }
      if (revHole >= 0) {
        const h = holes[revHole]
        const age = devHold.reveal >= 0 ? devHold.reveal : t - revT0
        const y0 = h.y + 0.03
        let k = 1
        if (revCode >= REVEAL_CODE.BOOT) {
          // a boot or a fish: tossed up, over once, and back into the hole
          const f = Math.min(age, FLIP_T)
          a.set(h.x, y0 - 0.05 + TOSS * f - 4.9 * f * f - Math.max(0, age - FLIP_T) * 1.5, h.z)
          e.set(calm ? 0 : (f / FLIP_T) * Math.PI * 2, h.face, 0, 'YXZ')
          if (age > FLIP_T + 0.2) k = 0
        } else {
          // a gift: pops up, hangs a moment, then streaks off to the tree (fades where it is under reduced motion)
          const up = 1 - (1 - Math.min(1, age / 0.3)) ** 3
          a.set(h.x, y0 + up + (calm ? 0 : Math.sin(age * 5) * 0.03 * up), h.z)
          k = 0.6 + 0.4 * up
          const go = age - 0.9
          if (go > 0) {
            if (!calm) {
              toTree.set(-h.x, 0, -h.z).normalize()
              toTree.y = 0.8
              a.addScaledVector(toTree.normalize(), 20 * go * go)
            }
            k *= Math.max(0, 1 - go / (calm ? 0.3 : 0.6))
          }
          e.set(0, h.face + (calm ? 0 : age * 4), 0, 'YXZ')
        }
        if (k > 0.001) {
          catches.setMatrixAt(0, m.compose(a, q.setFromEuler(e), s.setScalar(k)))
          catches.instanceMatrix.needsUpdate = true
        } else revHole = -1
      }
      const up = revHole >= 0
      if (catches.visible !== up) catches.visible = up
      ripples.instanceMatrix.needsUpdate = true
      rods.instanceMatrix.needsUpdate = true
      bobbers.instanceMatrix.needsUpdate = true
    })
    return () => {
      off()
      for (const g of geos.values()) g.dispose()
    }
  }, [parts, holes])

  return (
    <group ref={root} name="lake-hole-dressing">
      <primitive object={parts.group} />
      <Chalkboard />
    </group>
  )
}

/** The chalkboard's live line: "Ice fishing / Catch a gift for the tree / 87 of 120 under the tree". */
function Chalkboard() {
  const count = usePile((s) => s.count)
  const mine = usePile((s) => s.mine)
  const at = useMemo(() => {
    const yaw = faceTreeYaw(1) + CHALK.yaw
    const [x, z] = poiToWorld(CHALK.x + Math.sin(CHALK.yaw) * 0.05, CHALK.z + Math.cos(CHALK.yaw) * 0.05)
    return { pos: [x, poiBaseY() + POI_ICE_Y + CHALK.textY, z] as [number, number, number], yaw }
  }, [])
  return (
    <Text
      name="lake-chalkboard-text"
      font={FONT_DISPLAY}
      position={at.pos}
      rotation={[0, at.yaw, 0]}
      fontSize={0.08}
      lineHeight={1.4}
      maxWidth={1.0}
      textAlign="center"
      anchorX="center"
      anchorY="middle"
      color="#f4efe2"
    >
      {`Ice fishing\nCatch a gift for the tree\n${chalkLine({ count, mine })}`}
    </Text>
  )
}
