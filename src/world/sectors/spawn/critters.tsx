/**
 * Everything that moves in Hollyberry Village, driven by ONE useFrame: grazing reindeer (one with a glowing red
 * nose) and one wandering between the paddock and the green, robins hopping on the paddock rails, ducks paddling in
 * the hole in the pond ice, children skating on the rink, cats on windowsills and a dog by its kennel looking
 * about, birds wheeling overhead, chimney smoke and spring steam drifting up, presents riding the workshop conveyor,
 * sledders on the three toboggan runs and the carousel turning.
 *
 * Every group is posed once at load (so nothing waits at the world origin for the camera to come near); after
 * that a group only moves while the camera is within ~240 m of it. Smoke: about once a second the 12 sources
 * nearest the camera (within 200 m) are picked and only those puff (3 opaque, flat-shaded puffs each, 36 in all).
 * Nothing allocates per frame.
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { glowMaterial, propMaterial, propMaterialBare } from '../scatter'
import type { Critters as Data, V3 } from './layout'
import * as Pr from './props'

const NEAR = 240 * 240
/** smoke and steam only puff within this distance of the camera */
const NEAR_SMOKE = 200 * 200
/** how many sources puff at once, and puffs per source */
const SMOKERS = 12
const PUFFS = 3
const _o = new THREE.Object3D()
const _m = new THREE.Matrix4()
const _n = new THREE.Matrix4()
const _v = new THREE.Vector3()
const _c = new THREE.Color()
const fract = (x: number) => x - Math.floor(x)

function setAt(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, ry = 0, s = 1, rx = 0, rz = 0) {
  _o.position.set(x, y, z)
  _o.rotation.set(rx, ry, rz, 'YXZ')
  _o.scale.setScalar(s)
  _o.updateMatrix()
  mesh.setMatrixAt(i, _o.matrix)
}

/** point and heading at distance d along a polyline (world [x, y, z]) */
function along(pts: V3[], lens: number[], d: number, out: { x: number; z: number; yaw: number }) {
  let i = 0
  while (i < lens.length - 1 && d > lens[i]) {
    d -= lens[i]
    i++
  }
  const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)]
  const t = lens[i] > 0 ? Math.min(1, d / lens[i]) : 0
  out.x = a[0] + (b[0] - a[0]) * t
  out.z = a[2] + (b[2] - a[2]) * t
  out.yaw = Math.atan2(b[0] - a[0], b[2] - a[2])
}

export function Critters({ data }: { data: Data }) {
  const g = useMemo(() => {
    const nose = new THREE.SphereGeometry(0.065, 8, 6)
    nose.setAttribute('color', new THREE.Float32BufferAttribute(new Array(nose.attributes.position.count).fill(0).flatMap(() => [3.2, 0.25, 0.2]), 3))
    return {
      body: Pr.reindeerBody().bare!,
      head: Pr.reindeerHead().bare!,
      nose,
      robin: Pr.robin().bare!,
      duck: Pr.duck().bare!,
      skater: Pr.skater('#ffffff', '#ffffff').bare!,
      cat: Pr.cat().bare!,
      dog: Pr.dog().bare!,
      bird: Pr.skyBird().bare!,
      puff: Pr.puff().bare!,
      present: Pr.present().bare!,
      sledder: Pr.sledder().bare!,
      carousel: Pr.carouselTop(),
    }
  }, [])
  const nDeer = data.reindeer.length + 1 // + the wanderer
  const red = Math.max(0, data.reindeer.findIndex((r) => r.red))
  const sources = useMemo(() => [...data.smoke, ...data.steam], [data])
  const runs = useMemo(
    () =>
      data.runs.map((pts) => {
        const lens: number[] = []
        let total = 0
        for (let i = 0; i < pts.length - 1; i++) {
          const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][2] - pts[i][2])
          lens.push(l)
          total += l
        }
        return { pts, lens, total, probe: pts[Math.min(8, pts.length - 1)] }
      }),
    [data],
  )

  const bodies = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<THREE.InstancedMesh>(null)
  const nose = useRef<THREE.Mesh>(null)
  const robins = useRef<THREE.InstancedMesh>(null)
  const ducks = useRef<THREE.InstancedMesh>(null)
  const skaters = useRef<THREE.InstancedMesh>(null)
  const cats = useRef<THREE.InstancedMesh>(null)
  const dog = useRef<THREE.Mesh>(null)
  const birds = useRef<THREE.InstancedMesh>(null)
  const puffs = useRef<THREE.InstancedMesh>(null)
  const presents = useRef<THREE.InstancedMesh>(null)
  const sledders = useRef<THREE.InstancedMesh>(null)
  const carousel = useRef<THREE.Group>(null)

  /** poses everything for time t; `force` ignores the distance checks (the first, static pose) */
  const tick = useMemo(() => {
    const at = { x: 0, z: 0, yaw: 0 }
    const pick = new Int16Array(SMOKERS).fill(-1)
    const pickD = new Float32Array(SMOKERS)
    let picked = -10
    let puffing = false
    const near = (cx: number, cz: number, x: number, z: number) => (cx - x) ** 2 + (cz - z) ** 2 < NEAR
    return (t: number, cx: number, cz: number, force: boolean) => {
      // reindeer: heads graze and look up; the wanderer walks its loop
      const b = bodies.current, h = heads.current
      if (b && h) {
        const W = data.wander
        const wa = t * 0.11
        const wx = W.x + Math.cos(wa) * W.rx, wz = W.z + Math.sin(wa) * W.rz
        const wnear = force || near(cx, cz, wx, wz)
        if (wnear) {
          const wyaw = Math.atan2(-Math.sin(wa) * W.rx, Math.cos(wa) * W.rz)
          const wy = groundHeight(wx, wz) - 0.04 + Math.abs(Math.sin(t * 3.4)) * 0.04
          setAt(b, nDeer - 1, wx, wy, wz, wyaw)
          b.instanceMatrix.needsUpdate = true
        }
        const r0 = data.reindeer[0]
        if (wnear || (r0 && near(cx, cz, r0.x, r0.z))) {
          for (let i = 0; i < nDeer; i++) {
            const r = i < nDeer - 1 ? data.reindeer[i] : null
            const ph = r ? r.phase : 1.7
            const graze = r ? Math.max(0, Math.sin(t * 0.45 + ph)) : 0.15
            const pitch = -0.95 * Math.min(1, graze * 1.6) + Math.sin(t * 2.1 + ph) * 0.05
            const turn = Math.sin(t * 0.3 + ph * 2) * 0.35 * (1 - graze)
            b.getMatrixAt(i, _m)
            _o.position.set(0, 1.6, 0.8)
            _o.rotation.set(pitch, turn, 0, 'YXZ')
            _o.scale.setScalar(1)
            _o.updateMatrix()
            _n.multiplyMatrices(_m, _o.matrix)
            h.setMatrixAt(i, _n)
            if (i === red && nose.current) {
              _v.set(0, 0, 0.5).applyMatrix4(_n)
              nose.current.position.copy(_v)
            }
          }
          h.instanceMatrix.needsUpdate = true
        }
      }

      // robins hop and turn on the rails
      const rb = robins.current
      const R = data.robins
      if (rb && R.length && (force || near(cx, cz, R[0].x, R[0].z))) {
        for (let i = 0; i < R.length; i++) {
          const r = R[i]
          const hop = Math.pow(Math.max(0, Math.sin(t * 2.6 + r.phase * 3)), 10) * 0.09
          setAt(rb, i, r.x, r.y + hop, r.z, r.ry + Math.sin(t * 0.8 + r.phase) * 1.2 + (Math.sin(t * 0.23 + r.phase) > 0.6 ? Math.PI : 0))
        }
        rb.instanceMatrix.needsUpdate = true
      }

      // ducks paddle round the hole in the ice
      const dk = ducks.current
      const D = data.ducks
      if (dk && (force || near(cx, cz, D.x, D.z))) {
        for (let i = 0; i < 4; i++) {
          const a = t * 0.28 + (i * Math.PI) / 2 + (i % 2) * 0.4
          const r = D.r * (0.7 + (i % 2) * 0.35)
          setAt(dk, i, D.x + Math.cos(a) * r, D.y + Math.sin(t * 2 + i) * 0.015 - 0.1, D.z + Math.sin(a) * r, Math.atan2(-Math.sin(a), Math.cos(a)), i === 3 ? 0.8 : 1)
        }
        dk.instanceMatrix.needsUpdate = true
      }

      // children skating loops on the rink
      const sk = skaters.current
      const S = data.skaters
      if (sk && (force || near(cx, cz, S.x, S.z))) {
        for (let i = 0; i < 3; i++) {
          const dir = i === 1 ? -1 : 1
          const a = dir * t * (0.42 + i * 0.07) + i * 2.1
          const rx = S.r * (1 - i * 0.18), rz = S.r * 0.75 * (1 - i * 0.12)
          const x = S.x + Math.cos(a) * rx, z = S.z + Math.sin(a) * rz
          const yaw = Math.atan2(-Math.sin(a) * rx * dir, Math.cos(a) * rz * dir)
          setAt(sk, i, x, S.y, z, yaw, 1, 0, Math.sin(t * 1.6 + i) * 0.12 - dir * 0.1)
        }
        sk.instanceMatrix.needsUpdate = true
      }

      // the cats and the dog look about
      const ct = cats.current
      const C = data.cats
      if (ct && C.length && (force || near(cx, cz, C[0].x, C[0].z))) {
        for (let i = 0; i < C.length; i++) setAt(ct, i, C[i].x, C[i].y, C[i].z, C[i].ry + Math.sin(t * 0.37 + i * 2) * 0.5)
        ct.instanceMatrix.needsUpdate = true
      }
      const dg = dog.current
      if (dg && (force || near(cx, cz, data.dog.x, data.dog.z))) dg.rotation.y = data.dog.ry + Math.sin(t * 0.5) * 0.45 + Math.sin(t * 1.7) * 0.08

      // birds wheel over the village in three little flocks
      const bd = birds.current
      if (bd) {
        let i = 0
        for (let k = 0; k < data.birds.length; k++) {
          const f = data.birds[k]
          const dir = k % 2 ? -1 : 1
          for (let j = 0; j < 4; j++, i++) {
            const a = dir * t * (0.16 + j * 0.012) + j * 0.42 + k
            const r = f.r * (1 - j * 0.08)
            setAt(bd, i, f.x + Math.cos(a) * r, f.y + Math.sin(t * 0.7 + j) * 1.6, f.z + Math.sin(a) * r, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), 1.2, 0, dir * 0.35 + Math.sin(t * 7 + j * 1.3) * 0.25)
          }
        }
        bd.instanceMatrix.needsUpdate = true
      }

      // chimney smoke and spring steam: the nearest sources (re-picked about once a second) puff lumps of smoke
      // that rise, swell and shrink away to nothing
      const pf = puffs.current
      if (pf) {
        if (t - picked > 1 || t < picked) {
          picked = t
          pick.fill(-1)
          pickD.fill(NEAR_SMOKE)
          for (let k = 0; k < sources.length; k++) {
            const s = sources[k]
            const d = (cx - s[0]) ** 2 + (cz - s[2]) ** 2
            if (d >= pickD[SMOKERS - 1]) continue
            let j = SMOKERS - 1
            while (j > 0 && pickD[j - 1] > d) {
              pickD[j] = pickD[j - 1]
              pick[j] = pick[j - 1]
              j--
            }
            pickD[j] = d
            pick[j] = k
          }
        }
        const any = pick[0] >= 0
        if (any || puffing) {
          const nSmoke = data.smoke.length
          for (let j = 0; j < SMOKERS; j++) {
            const k = pick[j]
            for (let i = 0; i < PUFFS; i++) {
              const slot = j * PUFFS + i
              if (k < 0) {
                setAt(pf, slot, 0, -500, 0, 0, 0)
                continue
              }
              const s = sources[k]
              const steamy = k >= nSmoke
              const f = fract(t * (steamy ? 0.24 : 0.15) + i / PUFFS + k * 0.37)
              const rise = steamy ? 3.0 : 5.0
              const size = (steamy ? 0.62 : 0.5) * Math.pow(Math.sin(Math.PI * Math.min(1, f * 1.08)), 0.7) * (0.75 + f * 0.9)
              setAt(pf, slot, s[0] + f * f * 2.0 + Math.sin(t * 0.7 + k) * 0.12, s[1] + f * rise, s[2] + f * f * 1.3, f * 2.4 + k, size)
            }
          }
          pf.instanceMatrix.needsUpdate = true
          puffing = any
        }
      }

      // presents ride the workshop's conveyor
      const pr = presents.current
      const cv = data.conveyor
      if (pr && (force || near(cx, cz, cv.a[0], cv.a[2]))) {
        const a = cv.a, e = cv.b
        const yaw = Math.atan2(e[0] - a[0], e[2] - a[2])
        const pitch = Math.atan2(a[1] - e[1], Math.hypot(e[0] - a[0], e[2] - a[2]))
        for (let i = 0; i < 5; i++) {
          const f = fract(t * 0.09 + i / 5)
          setAt(pr, i, a[0] + (e[0] - a[0]) * f, a[1] + (e[1] - a[1]) * f, a[2] + (e[2] - a[2]) * f, yaw, f > 0.97 ? (1 - f) * 33 : f < 0.03 ? f * 33 : 1, pitch)
        }
        pr.instanceMatrix.needsUpdate = true
      }

      // sledders whoosh down the runs, one on each
      const sl = sledders.current
      if (sl && runs.length && (force || near(cx, cz, runs[0].probe[0], runs[0].probe[2]))) {
        for (let k = 0; k < runs.length; k++) {
          const run = runs[k]
          const f = fract(t / 11 + k * 0.37)
          along(run.pts, run.lens, run.total * Math.min(1, f * f * 1.25), at)
          const y0 = groundHeight(at.x, at.z)
          const y1 = groundHeight(at.x + Math.sin(at.yaw), at.z + Math.cos(at.yaw))
          setAt(sl, k, at.x, y0 + 0.02, at.z, at.yaw, f > 0.94 ? 0 : 1, Math.atan2(y0 - y1, 1))
        }
        sl.instanceMatrix.needsUpdate = true
      }

      // the carousel turns
      if (carousel.current) carousel.current.rotation.y = t * 0.45
    }
  }, [data, nDeer, red, sources, runs])

  // static placements and colours, then the first pose of everything, once
  useLayoutEffect(() => {
    const b = bodies.current
    if (b) {
      for (let i = 0; i < data.reindeer.length; i++) {
        const r = data.reindeer[i]
        setAt(b, i, r.x, r.y, r.z, r.ry)
      }
      b.instanceMatrix.needsUpdate = true
    }
    const sk = skaters.current
    if (sk) {
      ;['#c1272d', '#2e5d9a', '#2f6e46'].forEach((col, i) => sk.setColorAt(i, _c.set(col)))
      if (sk.instanceColor) sk.instanceColor.needsUpdate = true
    }
    const p = presents.current
    if (p) {
      ;['#c1272d', '#2f6e46', '#2e5d9a', '#e8b04a', '#f2efe8'].forEach((col, i) => p.setColorAt(i, _c.set(col)))
      if (p.instanceColor) p.instanceColor.needsUpdate = true
    }
    const pf = puffs.current
    if (pf) for (let i = 0; i < pf.count; i++) setAt(pf, i, 0, -500, 0, 0, 0)
    tick(0, 0, 0, true)
    // the meshes move: bounds that never cull them by mistake
    for (const m of [bodies.current, heads.current, robins.current, ducks.current, skaters.current, cats.current, birds.current, puffs.current, presents.current, sledders.current]) if (m) m.frustumCulled = false
  }, [data, tick])

  useFrame(({ camera, clock }) => tick(clock.elapsedTime, camera.position.x, camera.position.z, false))

  const bare = propMaterialBare()
  const glow = glowMaterial()
  const smokeMat = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#2b2118' }), [])
  return (
    <group>
      <instancedMesh ref={bodies} name="reindeer" args={[g.body, bare, nDeer]} />
      <instancedMesh ref={heads} name="air-reindeer-heads" args={[g.head, bare, nDeer]} />
      <mesh ref={nose} name="rudolph~glow" geometry={g.nose} material={glow} position={[0, -100, 0]} />
      {data.robins.length > 0 && <instancedMesh ref={robins} name="air-robins" args={[g.robin, bare, data.robins.length]} />}
      <instancedMesh ref={ducks} name="ducks" args={[g.duck, bare, 4]} />
      <instancedMesh ref={skaters} name="skaters" args={[g.skater, bare, 3]} />
      {data.cats.length > 0 && <instancedMesh ref={cats} name="air-cats" args={[g.cat, bare, data.cats.length]} />}
      <mesh ref={dog} name="dog" geometry={g.dog} material={bare} position={[data.dog.x, data.dog.y, data.dog.z]} rotation={[0, data.dog.ry, 0]} />
      <instancedMesh ref={birds} name="air-birds" args={[g.bird, bare, data.birds.length * 4]} />
      <instancedMesh ref={puffs} name="air-smoke" args={[g.puff, smokeMat, SMOKERS * PUFFS]} />
      <instancedMesh ref={presents} name="air-conveyor" args={[g.present, bare, 5]} />
      <instancedMesh ref={sledders} name="air-sledders" args={[g.sledder, bare, Math.max(1, runs.length)]} />
      <group ref={carousel} name="air-carousel" position={data.carousel}>
        {g.carousel.snow && <mesh geometry={g.carousel.snow} material={propMaterial()} />}
        {g.carousel.bare && <mesh geometry={g.carousel.bare} material={bare} />}
        {g.carousel.glow && <mesh geometry={g.carousel.glow} material={glow} />}
      </group>
    </group>
  )
}
