/**
 * The pile under the tree (fishing.md §4, §5): 120 fixed slots, five shapes, 10 instanced draws, and one Points draw of
 * golden halos (a soft twinkle 0.6 m over each golden gift, 12 at most). A slot's instance never moves; an empty slot
 * (or one kept clear of an unsolved hide) is scaled to nothing. New gifts land with a little bounce. Hidden beyond
 * 300 m; one bounding sphere for culling. It shares its layout with the tag (pileView.ts).
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from '../../lib/store'
import { prefersReducedMotion } from '../../activity'
import { currentAvoid, pileSlots } from './avoid'
import { usePile } from './pileStore'
import { restHeights, resting, type Slot } from './slots'
import { pileGeometries, pilePaperMaterial, pileRibbonMaterial, SHAPE_DIMS } from './pileArt'
import { GOLDEN_CAP, WRAP_GOLDEN } from './lakePile'
import { addTick } from './ticks'
import { camPos } from './frame'
import { pileLand, pileView } from './pileView'

const HIDE_BEYOND = 300
const ARRIVE_WITHIN = 120
const LAND = 0.35
const UP = new THREE.Vector3(0, 1, 0)
/** The halos' gold (fishing.md §5 glints), their height over a gift's top, and their sprite size (m). */
const HALO = new THREE.Color('#ffd98a')
const HALO_LIFT = 0.6
const HALO_SIZE = 0.55

/** A soft round sprite for the halos: white, its alpha falling off from the middle (no canvas needed). */
function haloSprite(): THREE.DataTexture {
  const n = 32
  const px = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2)
      const a = Math.max(0, 1 - r) ** 2.2
      px.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4)
    }
  }
  const t = new THREE.DataTexture(px, n, n)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

type ShapeMesh = { paper: THREE.InstancedMesh; ribbon: THREE.InstancedMesh; slots: Slot[]; wrap: THREE.InstancedBufferAttribute }

export function GiftPile() {
  const built = useMemo(() => {
    const slots = pileSlots()
    const geos = pileGeometries()
    const paperMat = pilePaperMaterial()
    const ribbonMat = pileRibbonMaterial()
    const group = new THREE.Group()
    group.name = 'lake-pile'
    const sphere = new THREE.Sphere(new THREE.Vector3(0, -0.4, 0), 7.5)
    const where = new Map<number, { s: ShapeMesh; k: number }>()
    const shapes: ShapeMesh[] = geos.map((g, shape) => {
      const mine = slots.filter((s) => s.shape === shape)
      const n = Math.max(1, mine.length)
      const wrap = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
      g.paper.setAttribute('aWrap', wrap)
      const paper = new THREE.InstancedMesh(g.paper, paperMat, n)
      const ribbon = new THREE.InstancedMesh(g.ribbon, ribbonMat, n)
      paper.name = `lake-pile-paper-${shape}`
      ribbon.name = `lake-pile-ribbon-${shape}`
      for (const m of [paper, ribbon]) {
        m.boundingSphere = sphere
        m.castShadow = false
        m.receiveShadow = true
        m.count = 0
        group.add(m)
      }
      ribbon.setColorAt(0, new THREE.Color('#ffffff'))
      const sm: ShapeMesh = { paper, ribbon, slots: mine, wrap }
      mine.forEach((s, k) => where.set(s.i, { s: sm, k }))
      return sm
    })
    // the golden halos: one Points draw, its colours (gold × twinkle) set each frame
    const haloGeo = new THREE.BufferGeometry()
    haloGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GOLDEN_CAP * 3), 3))
    haloGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(GOLDEN_CAP * 3), 3))
    haloGeo.setDrawRange(0, 0)
    haloGeo.boundingSphere = sphere
    const halos = new THREE.Points(
      haloGeo,
      new THREE.PointsMaterial({ size: HALO_SIZE, map: haloSprite(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    halos.name = 'lake-pile-halos'
    group.add(halos)
    return { slots, shapes, group, where, halos, heights: new Float32Array(slots.length), shown: new Uint8Array(slots.length) }
  }, [])

  useEffect(() => {
    const { slots, shapes, group, where, halos, heights, shown } = built
    pileView.heights = heights
    pileView.shown = shown
    const haloPos = halos.geometry.getAttribute('position') as THREE.BufferAttribute
    const haloCol = halos.geometry.getAttribute('color') as THREE.BufferAttribute
    let haloN = 0
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const qt = new THREE.Quaternion()
    const p = new THREE.Vector3()
    const sc = new THREE.Vector3()
    const up = new THREE.Vector3()
    const c = new THREE.Color()
    let avoid = new Set<number>()
    /** slot → performance.now() its gift landed, while it's still bouncing */
    const landing = new Map<number, number>()
    let lastArrival = 0

    const isShown = (i: number) => shown[i] === 1
    const place = (s: Slot, k: number, sm: ShapeMesh, grow: number) => {
      const F = s.w / SHAPE_DIMS[s.shape][0]
      const rest = resting(s, isShown)
      q.setFromAxisAngle(UP, s.yaw)
      if (rest && (s.tiltX || s.tiltZ)) {
        up.set(s.tiltX, Math.sqrt(Math.max(0, 1 - s.tiltX * s.tiltX - s.tiltZ * s.tiltZ)), s.tiltZ)
        qt.setFromUnitVectors(UP, up)
        q.premultiply(qt)
      }
      p.set(s.x, heights[s.i], s.z)
      sc.setScalar(F * grow)
      m.compose(p, q, sc)
      sm.paper.setMatrixAt(k, m)
      sm.ribbon.setMatrixAt(k, m)
    }
    const hide = (k: number, sm: ShapeMesh) => {
      m.makeScale(0, 0, 0)
      sm.paper.setMatrixAt(k, m)
      sm.ribbon.setMatrixAt(k, m)
    }
    const grow = (i: number, now: number) => {
      const t0 = landing.get(i)
      if (t0 === undefined) return 1
      // nothing until it starts (a replay can begin a moment from now)
      const u = Math.max(0, (now - t0) / 1000 / LAND)
      if (u >= 1) {
        landing.delete(i)
        return 1
      }
      // 0 → 1.12 → 1
      return u < 0.7 ? (u / 0.7) * 1.12 : 1.12 - ((u - 0.7) / 0.3) * 0.12
    }

    const rebuild = () => {
      const { pile } = usePile.getState()
      const now = performance.now()
      for (const s of slots) shown[s.i] = pile[s.i] && !avoid.has(s.i) ? 1 : 0
      restHeights(slots, isShown, heights)
      for (const sm of shapes) {
        let top = 0
        sm.slots.forEach((s, k) => {
          const g = pile[s.i]
          if (!shown[s.i] || !g) return hide(k, sm)
          top = k + 1
          sm.wrap.setX(k, g.golden ? WRAP_GOLDEN : g.wrap)
          sm.ribbon.setColorAt(k, c.set(g.coat))
          place(s, k, sm, grow(s.i, now))
        })
        sm.paper.count = sm.ribbon.count = top
        sm.paper.instanceMatrix.needsUpdate = sm.ribbon.instanceMatrix.needsUpdate = true
        sm.wrap.needsUpdate = true
        if (sm.ribbon.instanceColor) sm.ribbon.instanceColor.needsUpdate = true
      }
      // a halo over each golden gift that shows
      haloN = 0
      for (const s of slots) {
        if (haloN >= GOLDEN_CAP || !shown[s.i] || !pile[s.i]?.golden) continue
        haloPos.setXYZ(haloN++, s.x, heights[s.i] + s.h + HALO_LIFT, s.z)
      }
      haloPos.needsUpdate = true
      halos.geometry.setDrawRange(0, haloN)
      twinkle(0)
    }

    const twinkle = (t: number) => {
      const calm = prefersReducedMotion()
      for (let k = 0; k < haloN; k++) {
        const w = calm ? 0.6 : 0.42 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2.3 + k * 1.7)) * (0.6 + 0.4 * Math.sin(t * 3.7 + k * 2.9))
        haloCol.setXYZ(k, HALO.r * w, HALO.g * w, HALO.b * w)
      }
      haloCol.needsUpdate = true
    }

    const refreshAvoid = () => {
      const next = new Set(currentAvoid())
      if (next.size === avoid.size && [...next].every((i) => avoid.has(i))) return false
      avoid = next
      return true
    }

    let tickNow = 0
    const bounce = (_t0: number, i: number) => {
      const w = where.get(i)
      if (!w || !shown[i]) {
        landing.delete(i)
        return
      }
      place(slots[i], w.k, w.s, grow(i, tickNow))
      w.s.paper.instanceMatrix.needsUpdate = w.s.ribbon.instanceMatrix.needsUpdate = true
    }

    refreshAvoid()
    rebuild()
    pileLand.play = (i, delay) => {
      if (!shown[i] || prefersReducedMotion()) return
      landing.set(i, performance.now() + delay * 1000)
    }
    const offPile = usePile.subscribe((s, prev) => {
      if (s.version === prev.version) return
      // new arrivals bounce in (unless reduced motion)
      // within 120 m of the tree; farther off the change just applies (fishing.md §6)
      const close = camPos.x * camPos.x + camPos.z * camPos.z < ARRIVE_WITHIN * ARRIVE_WITHIN
      if (close && !prefersReducedMotion())
        for (const a of s.arrivals) if (a.at > lastArrival && a.gift) landing.set(a.slot, a.at)
      lastArrival = s.arrivals.length ? s.arrivals[s.arrivals.length - 1].at : lastArrival
      rebuild()
    })
    const offGame = useGame.subscribe((s, prev) => {
      if (s.questions === prev.questions && s.solves === prev.solves) return
      if (refreshAvoid()) rebuild()
    })
    const offTick = addTick((_dt, t) => {
      // hidden beyond 300 m from the trunk
      const far = camPos.x * camPos.x + camPos.z * camPos.z > HIDE_BEYOND * HIDE_BEYOND
      if (group.visible === far) group.visible = !far
      if (haloN && !far && !prefersReducedMotion()) twinkle(t)
      if (!landing.size || far) return
      tickNow = performance.now()
      landing.forEach(bounce)
    })
    return () => {
      offPile()
      offGame()
      offTick()
      if (pileView.heights === heights) pileView.heights = pileView.shown = null
      pileLand.play = null
    }
  }, [built])

  return <primitive object={built.group} />
}
