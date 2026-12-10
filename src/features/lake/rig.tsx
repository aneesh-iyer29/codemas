/**
 * The fishing session's in-world part (≤ 5 draws): the rod in your mitten, the line, the bobber in the hole, and what
 * comes up (a frosted gift, a boot or a fish), which hangs in front of you for the reveal and then flies off to the tree.
 * World space throughout, from `run`; stepped by the feature's one frame loop.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { prefersReducedMotion } from '../../activity'
import { KIND, PH } from './sim'
import { run } from './run'
import { addTick } from './ticks'
import { catchGeometry, rodGeometry } from './art'
import { WRAP_GOLDEN } from './lakePile'

const UP = new THREE.Vector3(0, 1, 0)
const ROD = { cork: '#c9a07a', blank: '#2b2b30', reel: '#9aa6b2' }
const N_ROD = 7 // cork, mitten, reel, four blank segments

const v = {
  f: new THREE.Vector3(),
  r: new THREE.Vector3(),
  hand: new THREE.Vector3(),
  tip0: new THREE.Vector3(),
  tip: new THREE.Vector3(),
  ctrl: new THREE.Vector3(),
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  d: new THREE.Vector3(),
  bob: new THREE.Vector3(),
  look: new THREE.Vector3(),
  hover: new THREE.Vector3(),
  far: new THREE.Vector3(),
  p: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  s: new THREE.Vector3(),
  m: new THREE.Matrix4(),
  c: new THREE.Color(),
}

/** The point at t along the rod's quadratic curve. */
function bez(out: THREE.Vector3, a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, t: number) {
  const u = 1 - t
  return out.set(u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y, u * u * a.z + 2 * u * t * c.z + t * t * b.z)
}

/** A unit cylinder (base at 0, top at 1) laid from a to b with radius r. */
function segment(m: THREE.Matrix4, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  v.d.subVectors(b, a)
  const len = v.d.length() || 1e-4
  v.q.setFromUnitVectors(UP, v.d.multiplyScalar(1 / len))
  return m.compose(a, v.q, v.s.set(r, len, r))
}

export function FishingRig() {
  const parts = useMemo(() => {
    const unit = rodGeometry()
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.6 })
    const rod = new THREE.InstancedMesh(unit, mat, N_ROD)
    rod.name = 'fish-rod'
    rod.frustumCulled = false
    rod.castShadow = false
    const cols = [ROD.cork, run.coat, ROD.reel, ROD.blank, ROD.blank, ROD.blank, ROD.blank]
    cols.forEach((c, i) => rod.setColorAt(i, v.c.set(c)))
    const lineGeo = new THREE.BufferGeometry()
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#eef3f6' }))
    line.name = 'fish-line'
    line.frustumCulled = false
    const bobber = new THREE.Mesh(catchGeometry('bobber', 0, run.coat), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }))
    bobber.name = 'fish-bobber'
    bobber.frustumCulled = false
    const item = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }))
    item.name = 'fish-catch'
    item.frustumCulled = false
    item.visible = false
    const frost = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#eaf6ff', emissive: '#bfe3ff', emissiveIntensity: 0.35, roughness: 0.25, transparent: true, opacity: 0.88, depthWrite: false }),
    )
    frost.name = 'fish-frost'
    frost.frustumCulled = false
    frost.visible = false
    const group = new THREE.Group()
    group.add(rod, line, bobber, item, frost)
    return { group, rod, line, bobber, item, frost, built: -1, size: new THREE.Vector3(0.32, 0.28, 0.32) }
  }, [])

  useEffect(() => {
    const { group, rod, line, bobber, item, frost } = parts
    const pos = line.geometry.attributes.position as THREE.BufferAttribute
    const off = addTick((_dt, t) => {
      const s = run.sim
      const h = run.hole
      if (!run.active || !s || !h) {
        group.visible = false
        return
      }
      group.visible = true
      const calm = prefersReducedMotion()
      // body frame: forward toward the hole, right, and the hand low on the right
      v.f.set(-Math.sin(run.body), 0, -Math.cos(run.body))
      v.r.set(Math.cos(run.body), 0, -Math.sin(run.body))
      v.hand.copy(run.eye).addScaledVector(v.r, 0.24).addScaledVector(UP, -0.5).addScaledVector(v.f, 0.5)
      // the tip over the hole, bowed by the tension, shaking on a telegraph or a tug
      const ux = h.seat[0] - h.x
      const uz = h.seat[1] - h.z
      const ul = Math.hypot(ux, uz) || 1
      v.tip0.set(h.x + (ux / ul) * 0.12, h.y + 0.62, h.z + (uz / ul) * 0.12)
      const tension = s.phase === PH.REEL ? s.tension : s.phase === PH.BITE ? 0.45 : 0.05
      const bend = run.reveal ? 0.02 : (0.15 + 0.55 * Math.min(1.2, tension)) * 0.42
      v.tip.copy(v.tip0).addScaledVector(UP, -bend)
      if (!calm && s.shake > 0 && !run.reveal) v.tip.addScaledVector(v.r, Math.sin(t * 42) * 0.025 * s.shake)
      v.ctrl.addVectors(v.hand, v.tip0).multiplyScalar(0.5).addScaledVector(UP, 0.14)
      // cork behind the hand, the mitten round it, the reel under it, then four blank segments
      v.d.subVectors(v.tip, v.hand).normalize()
      v.a.copy(v.hand).addScaledVector(v.d, -0.24)
      rod.setMatrixAt(0, segment(v.m, v.a, v.hand, 0.014))
      v.a.copy(v.hand).addScaledVector(v.d, -0.045)
      v.b.copy(v.hand).addScaledVector(v.d, 0.045)
      rod.setMatrixAt(1, segment(v.m, v.a, v.b, 0.034))
      v.a.copy(v.hand).addScaledVector(v.d, 0.1).addScaledVector(UP, -0.035)
      v.b.copy(v.a).addScaledVector(v.r, 0.04)
      rod.setMatrixAt(2, segment(v.m, v.a, v.b, 0.022))
      for (let k = 0; k < 4; k++) {
        bez(v.a, v.hand, v.ctrl, v.tip, k / 4)
        bez(v.b, v.hand, v.ctrl, v.tip, (k + 1) / 4)
        rod.setMatrixAt(3 + k, segment(v.m, v.a, v.b, 0.011 - k * 0.0018))
      }
      rod.instanceMatrix.needsUpdate = true
      // the bobber floats in the hole, dips on a nibble, dives on the bite, rides low on the reel
      const water = h.y + 0.03
      v.bob.set(h.x, water + 0.02 - s.dip * 0.14, h.z)
      if (!calm && s.phase === PH.WAIT) v.bob.y += Math.sin(t * 2.1) * 0.006
      bobber.position.copy(v.bob)
      bobber.visible = !run.reveal
      // the line, trembling with the tension
      const tr = calm ? 0 : 0.004 * tension
      pos.setXYZ(0, v.tip.x, v.tip.y, v.tip.z)
      pos.setXYZ(1, v.bob.x + Math.sin(t * 71) * tr, v.bob.y + 0.06, v.bob.z + Math.cos(t * 67) * tr)
      pos.needsUpdate = true
      line.visible = !run.reveal || run.revealT < 0.3
      // the catch: up out of the water, hanging in front of you, then off to the tree
      if (run.reveal) {
        // built for each catch, and again when the tree makes it golden (still under the frost, so the swap never shows)
        const key = run.catchId * 2 + (run.golden ? 1 : 0)
        if (parts.built !== key) {
          parts.built = key
          item.geometry.dispose()
          const kind = run.kind === KIND.GIFT ? 'gift' : run.kind === KIND.BOOT ? 'boot' : 'fish'
          item.geometry = catchGeometry(kind, run.golden ? WRAP_GOLDEN : run.wrap, run.coat)
          item.geometry.computeBoundingBox()
          item.geometry.boundingBox!.getSize(parts.size)
        }
        const yaw = run.body + run.yaw
        const cp = Math.cos(run.pitch)
        v.look.set(-Math.sin(yaw) * cp, Math.sin(run.pitch), -Math.cos(yaw) * cp)
        v.hover.copy(run.eye).addScaledVector(v.look, 0.85).addScaledVector(UP, -0.08)
        const rise = Math.min(1, run.revealT / 0.45)
        const e = run.reveal === 1 ? 1 - Math.pow(1 - rise, 3) : 1
        v.p.set(h.x, water, h.z).lerp(v.hover, e)
        let scale = 0.35 + 0.65 * e
        if (run.flyT > 0.5) {
          // off to the tree: up and away toward the trunk, shrinking
          const f = Math.min(1, (run.flyT - 0.5) / 1.6)
          v.far.set(-v.p.x, 0, -v.p.z).normalize().multiplyScalar(26).add(v.p).setY(v.p.y + 16)
          v.ctrl.copy(v.p).addScaledVector(UP, 6)
          bez(v.a, v.p, v.ctrl, v.far, f * f)
          v.p.copy(v.a)
          scale *= 1 - 0.8 * f
          item.visible = f < 1
        } else item.visible = true
        item.position.copy(v.p)
        item.rotation.set(0.25, calm ? 0.6 : t * 0.9, 0.12)
        item.scale.setScalar(scale)
        // the frost holds until the card, then flies apart
        const frosty = run.kind === KIND.GIFT
        const shatter = run.reveal === 2 ? Math.min(1, run.revealT / 0.25) : 0
        frost.visible = frosty && shatter < 1
        if (frost.visible) {
          frost.position.copy(item.position)
          frost.rotation.copy(item.rotation)
          frost.scale.copy(parts.size).multiplyScalar(scale * (1.1 + shatter * 0.5))
          ;(frost.material as THREE.MeshStandardMaterial).opacity = 0.88 * (1 - shatter)
        }
      } else {
        item.visible = false
        frost.visible = false
      }
    })
    return () => {
      off()
      // R3F doesn't dispose a <primitive>, and the World remounts for every session: free what this rig built
      rod.dispose()
      for (const o of [rod, line, bobber, item, frost]) {
        o.geometry.dispose()
        ;(o.material as THREE.Material).dispose()
      }
    }
  }, [parts])

  return <primitive object={parts.group} />
}
