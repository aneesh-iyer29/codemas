/**
 * The night sky over a stargazer (skyview.md §3.6): one group that follows the camera, in at most five draws: the
 * dome (night colour, airglow, the tree's warm glow on the eastern horizon, the Milky Way), the field stars (7,000,
 * seeded), the portrait's stars, its constellation lines, and the shooting stars. Mounted by the feature's World from
 * the start of a stargaze until night has lifted after it, built hidden and shown once its shaders are warm.
 *
 * Shooting stars: a pool of two. Slot 0 follows the shared schedule (12 s slots on the world clock), so everyone
 * stargazing sees the same ones; slot 1 is the first reveal's scripted one, which ends at the crown. None under
 * reduced motion.
 *
 * Its one frame hook copies `sky` (written by the stargaze activity) into the uniforms. Nothing allocates per frame.
 */
import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { warmPrograms } from '../../activity'
import { worldSec } from '../../lib/worldTime'
import { useTick } from './frame'
import { PORTRAIT_UP, insidePortrait, portraitDir, winkDir, type LoadedPortrait, type PortraitJSON } from './portrait'
import { METEOR_SLOT_S, groupWindow, makeMeteorPath, meteorAt, meteorPath, pathInto, slotMeteor, type MeteorPath, type Timeline } from './reveal'
import { MAX_GROUPS, SKY_R, domeFrag, domeVert, lineFrag, lineVert, meteorFrag, meteorVert, starFrag, starVert } from './skyShaders'
import { liftNight, onSky, setNightGlass, setSkyShow, sky } from './skyState'
import { MILKY_NORMAL, makeStarfield, mulberry32, starColor, type StarBuffers } from './starfield'

const FIELD_SEED = 0xc0de5
const PORTRAIT_TWINKLE = 0.1
const FIELD_TWINKLE = 0.22
/** The constellation lines: #8ff3ff (the observatory's star-crystal cyan), alpha 0.28, 0.42 while drawing. */
const LINE = { color: '#8ff3ff', alpha: 0.28, boost: 0.42, widthPx: 1.5, gapDeg: 0.35 }
/** Shooting stars: a #fff2c8 head at 2.2 (it blooms), the tail fading to cyan-white; the scripted one flies 13°. */
const METEOR = { head: '#fff2c8', headI: 2.2, tail: '#c4ecff', tailI: 0.85, halfPx: 1.7, scriptedDeg: 13 }

// ---- geometry (built once per session, or per portrait) ---------------------------------------------------------------

const fieldCache = new Map<string, StarBuffers>()
/** The field, thinned inside the portrait's ellipse only when there is a portrait. */
function fieldFor(p: PortraitJSON | null): StarBuffers {
  const key = p ? p.aspect.toFixed(3) : 'none'
  let b = fieldCache.get(key)
  if (!b) {
    b = makeStarfield(FIELD_SEED, p ? (d) => insidePortrait(d, p.aspect) : () => false)
    fieldCache.set(key, b)
  }
  return b
}

function starGeometry(dir: Float32Array, props: Float32Array, col: Float32Array, hash: Float32Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(dir, 3))
  g.setAttribute('aProps', new THREE.BufferAttribute(props, 4))
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3))
  g.setAttribute('aHash', new THREE.BufferAttribute(hash, 2))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), SKY_R * 1.5)
  return g
}

const WARM_WHITE = new THREE.Color('#fff4ea')

type Wink = NonNullable<PortraitJSON['wink']>

/** The portrait's stars: brightness b drives intensity and size; colours lean 10% toward warm white. */
function portraitStars(p: PortraitJSON, w: Wink | null): THREE.BufferGeometry {
  const n = p.stars.length
  const dir = new Float32Array(n * 3)
  const props = new Float32Array(n * 4)
  const col = new Float32Array(n * 3)
  const hash = new Float32Array(n * 2)
  const rand = mulberry32(7)
  const v = new THREE.Vector3()
  const c = new THREE.Color()
  for (let i = 0; i < n; i++) {
    const [x, y, b] = p.stars[i]
    portraitDir(x, y, v)
    dir.set([v.x, v.y, v.z], i * 3)
    props[i * 4] = 0.35 + 1.9 * Math.pow(b, 1.2)
    props[i * 4 + 1] = 1.4 + 3.2 * Math.pow(b, 1.5)
    props[i * 4 + 2] = p.zr[i] ?? 1
    // the file is ordered naked-eye first, each part brightest first: that order is the reveal's
    props[i * 4 + 3] = n > 1 ? i / (n - 1) : 0
    starColor(-0.3 + ((rand() + rand() + rand()) / 3) * 2.1, c).lerp(WARM_WHITE, 0.1)
    col.set([c.r, c.g, c.b], i * 3)
    hash[i * 2] = rand()
    hash[i * 2 + 1] = rand()
  }
  const g = starGeometry(dir, props, col, hash)
  if (w) {
    // the wink: where each star goes with the lid closed, and which star is the eye's own
    const wk = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      winkDir(p, i, v)
      wk.set([v.x, v.y, v.z, i === w.star ? 1 : 0], i * 4)
    }
    g.setAttribute('aWink', new THREE.BufferAttribute(wk, 4))
  }
  return g
}

/** Pulls both ends of a segment in by `gap` radians (none on a segment too short for it). */
function gapEnds(a: THREE.Vector3, b: THREE.Vector3, gap: number, a2: THREE.Vector3, b2: THREE.Vector3) {
  const ang = a.angleTo(b)
  const k = ang > 2.4 * gap ? gap / ang : 0
  a2.copy(a).lerp(b, k).normalize()
  b2.copy(b).lerp(a, k).normalize()
}

/** The lines as screen-space quads, each end pulled in 0.35° (a star chart's gaps at the stars). */
function portraitLines(p: PortraitJSON, w: Wink | null): THREE.BufferGeometry | null {
  if (!p.lines.length) return null
  const m = p.lines.length
  const pos = new Float32Array(m * 4 * 3)
  const far = new Float32Array(m * 4 * 3)
  const corner = new Float32Array(m * 4 * 2)
  const seg = new Float32Array(m * 4 * 3)
  // the wink: both ends again with the lid closed
  const wa = w ? new Float32Array(m * 4 * 3) : null
  const wb = w ? new Float32Array(m * 4 * 3) : null
  const ac = new THREE.Vector3()
  const bc = new THREE.Vector3()
  const ac2 = new THREE.Vector3()
  const bc2 = new THREE.Vector3()
  const index: number[] = []
  // segments per group, and each segment's place within its group, in file order (the drawing order)
  const perGroup = new Map<number, number>()
  for (const [, , g] of p.lines) perGroup.set(g, (perGroup.get(g) ?? 0) + 1)
  const seen = new Map<number, number>()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const a2 = new THREE.Vector3()
  const b2 = new THREE.Vector3()
  const gap = (LINE.gapDeg * Math.PI) / 180
  for (let s = 0; s < m; s++) {
    const [i, j, g] = p.lines[s]
    portraitDir(p.stars[i][0], p.stars[i][1], a)
    portraitDir(p.stars[j][0], p.stars[j][1], b)
    gapEnds(a, b, gap, a2, b2)
    if (w) gapEnds(winkDir(p, i, ac), winkDir(p, j, bc), gap, ac2, bc2)
    const nth = seen.get(g) ?? 0
    seen.set(g, nth + 1)
    const count = perGroup.get(g) ?? 1
    for (let q = 0; q < 4; q++) {
      const v = s * 4 + q
      pos.set([a2.x, a2.y, a2.z], v * 3)
      far.set([b2.x, b2.y, b2.z], v * 3)
      corner.set([q < 2 ? 0 : 1, q % 2 === 0 ? -1 : 1], v * 2)
      seg.set([Math.min(g, MAX_GROUPS - 1), nth / count, 1 / count], v * 3)
      wa?.set([ac2.x, ac2.y, ac2.z], v * 3)
      wb?.set([bc2.x, bc2.y, bc2.z], v * 3)
    }
    const o = s * 4
    index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aB', new THREE.BufferAttribute(far, 3))
  geo.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2))
  geo.setAttribute('aSeg', new THREE.BufferAttribute(seg, 3))
  if (wa && wb) {
    geo.setAttribute('aWa', new THREE.BufferAttribute(wa, 3))
    geo.setAttribute('aWb', new THREE.BufferAttribute(wb, 3))
  }
  geo.setIndex(index)
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), SKY_R * 1.5)
  return geo
}

/** The pool of two shooting stars: a quad each, its ends placed by the shader from uniforms. */
function meteorGeometry(): THREE.BufferGeometry {
  const q = new Float32Array(8 * 3)
  for (let m = 0; m < 2; m++) for (let k = 0; k < 4; k++) q.set([m, k < 2 ? 0 : 1, k % 2 === 0 ? -1 : 1], (m * 4 + k) * 3)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3))
  g.setAttribute('aQ', new THREE.BufferAttribute(q, 3))
  g.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7])
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), SKY_R * 1.5)
  return g
}

/**
 * The reveal's scripted shooting star: in from the upper left (the face's up and image left, which is north), ending
 * at the crown. Without a portrait it ends where the crown would be.
 */
function scriptedPath(p: PortraitJSON | null): MeteorPath {
  const c = p?.anchors?.crown ?? [0, 1]
  const end = portraitDir(c[0], c[1])
  const toward = end.clone().addScaledVector(PORTRAIT_UP, 0.55).add(new THREE.Vector3(0, 0, -0.83))
  return pathInto(end, toward, (METEOR.scriptedDeg * Math.PI) / 180, 0, 1, makeMeteorPath())
}

/** Each group's window for a timeline; reduced motion shows every line at once (it fades in instead of drawing). */
export function lineWindows(p: PortraitJSON, tl: Timeline, reduced: boolean, out: THREE.Vector2[]) {
  for (let g = 0; g < MAX_GROUPS; g++) {
    const name = p.groups[g] ?? ''
    const w = reduced ? ([0, 0.001] as [number, number]) : groupWindow(tl, name)
    out[g].set(w[0], w[1])
  }
}

// ---- materials ----------------------------------------------------------------------------------------------------

const lin = (hex: string) => new THREE.Color(hex)

function skyMaterial(vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, additive: boolean) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: additive ? THREE.FrontSide : THREE.BackSide,
  })
}

const starUniforms = (twinkle: number) => ({
  uTime: { value: 0 },
  uZoom: { value: 1 },
  uPx: { value: 2 },
  uReveal: { value: 0 },
  uNight: { value: 0 },
  uTwinkle: { value: twinkle },
})

type Built = {
  dome: THREE.ShaderMaterial
  field: THREE.ShaderMaterial
  fieldGeo: THREE.BufferGeometry
  stars: THREE.ShaderMaterial | null
  starsGeo: THREE.BufferGeometry | null
  lines: THREE.ShaderMaterial | null
  linesGeo: THREE.BufferGeometry | null
  windows: THREE.Vector2[]
  meteors: THREE.ShaderMaterial
  meteorsGeo: THREE.BufferGeometry
  scripted: MeteorPath
  /** The portrait's stars and lines are built to wink. */
  wink: boolean
  dispose(): void
}

function build(portrait: LoadedPortrait | null): Built {
  const p = portrait?.data ?? null
  // the wink's attributes and shader code exist only when it's switched on and the file has one
  const w = p && sky.winkOn && p.wink ? p.wink : null
  const dome = skyMaterial(
    domeVert,
    domeFrag,
    {
      uNight: { value: 0 },
      uMilky: { value: 0 },
      uZenith: { value: lin('#05070f') },
      uHorizon: { value: lin('#1a2142') },
      uWarm: { value: lin('#3a2a1c') },
      uMilkyCol: { value: new THREE.Color(0.1, 0.11, 0.14) },
      uMilkyN: { value: MILKY_NORMAL.clone() },
    },
    false,
  )
  const f = fieldFor(p)
  const fieldGeo = starGeometry(f.dir, f.props, f.col, f.hash)
  const field = skyMaterial(starVert, starFrag, starUniforms(FIELD_TWINKLE), true)
  const starsGeo = p ? portraitStars(p, w) : null
  const stars = p ? skyMaterial(starVert, starFrag, { ...starUniforms(PORTRAIT_TWINKLE), uWink: { value: 0 } }, true) : null
  if (stars && w) stars.defines = { WINK: '' }
  const linesGeo = p ? portraitLines(p, w) : null
  const windows = Array.from({ length: MAX_GROUPS }, () => new THREE.Vector2(1e9, 1e9 + 1))
  const lines = linesGeo
    ? skyMaterial(
        lineVert,
        lineFrag,
        {
          uRes: { value: new THREE.Vector2(1, 1) },
          uHalf: { value: 2 },
          uT: { value: 0 },
          uWin: { value: windows },
          uColor: { value: lin(LINE.color) },
          uAlpha: { value: LINE.alpha },
          uBoost: { value: LINE.boost },
          uEdge: { value: 0.5 },
          uNight: { value: 0 },
          uWink: { value: 0 },
        },
        true,
      )
    : null
  if (lines && w) lines.defines = { WINK: '' }
  // the quads are built around each segment's screen direction, so they all wind the same way: draw both faces
  if (lines) lines.side = THREE.DoubleSide
  const meteors = skyMaterial(
    meteorVert,
    meteorFrag,
    {
      uHead: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] },
      uTail: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] },
      uI: { value: [0, 0] },
      uRes: { value: new THREE.Vector2(1, 1) },
      uPx: { value: 2 },
      uHeadCol: { value: lin(METEOR.head).multiplyScalar(METEOR.headI) },
      uTailCol: { value: lin(METEOR.tail).multiplyScalar(METEOR.tailI) },
      uNight: { value: 0 },
    },
    true,
  )
  meteors.side = THREE.DoubleSide
  const meteorsGeo = meteorGeometry()
  return {
    dome,
    field,
    fieldGeo,
    stars,
    starsGeo,
    lines,
    linesGeo,
    windows,
    meteors,
    meteorsGeo,
    scripted: scriptedPath(p),
    wink: w !== null,
    dispose() {
      // the field's arrays are cached for the session; their GPU copies go with the geometry
      for (const m of [dome, field, stars, lines, meteors]) m?.dispose()
      for (const g of [fieldGeo, starsGeo, linesGeo, meteorsGeo]) g?.dispose()
    },
  }
}

const SPHERE = new THREE.SphereGeometry(1, 48, 24)
const _res = new THREE.Vector2()

/** Draws reported by `__codemas.skyview.check()`: the dome, the field, the shooting stars, and the portrait's stars and
 *  lines when present; and each shooting star's brightness this frame. */
export const nightSkyStats = { draws: 0, fieldStars: 0, portraitStars: 0, lines: 0, meteors: [0, 0] }

/** The shared schedule's current slot and its meteor, if it has one (rebuilt every 12 s, never per frame). */
const slot = { k: NaN, has: false, path: makeMeteorPath() }
/** Dev only (`__codemas.skyview.meteor`): hold a sample shooting star at this point of its flight (0..1.25), or null. */
export const devMeteor = { hold: null as number | null, path: meteorPath({ start: 0, az: (100 * Math.PI) / 180, el: (58 * Math.PI) / 180, heading: (25 * Math.PI) / 180, len: (12 * Math.PI) / 180, dur: 1 }, makeMeteorPath()) }

const skyVersion = () => sky.version

export function NightSky() {
  const { gl } = useThree()
  const group = useRef<THREE.Group>(null)
  const version = useSyncExternalStore(onSky, skyVersion)
  // (version stands for sky.portrait: it bumps whenever the portrait changes)
  const b = useMemo(() => build(sky.portrait), [version])
  const seen = useRef({ version: -1, tl: null as Timeline | null, reduced: false })
  // the night glass never outlives the sky
  useLayoutEffect(
    () => () => {
      setNightGlass(0)
      nightSkyStats.draws = nightSkyStats.fieldStars = nightSkyStats.portraitStars = nightSkyStats.lines = 0
      nightSkyStats.meteors[0] = nightSkyStats.meteors[1] = 0
    },
    [],
  )

  useLayoutEffect(() => {
    const g = group.current
    if (!g) return
    nightSkyStats.draws = 3 + (b.stars ? 1 : 0) + (b.lines ? 1 : 0)
    nightSkyStats.fieldStars = b.fieldGeo.attributes.position.count
    nightSkyStats.portraitStars = b.starsGeo?.attributes.position.count ?? 0
    nightSkyStats.lines = b.linesGeo ? b.linesGeo.attributes.position.count / 4 : 0
    // build hidden, warm the programs, then show (night starts at 0, so the wait never shows)
    g.visible = false
    let live = true
    void warmPrograms(g).then(() => {
      if (live) g.visible = true
    })
    return () => {
      live = false
      b.dispose()
    }
  }, [b])

  useTick(({ camera, clock }) => {
    const g = group.current
    if (!g) return
    const night = sky.active ? sky.night : liftNight(performance.now())
    setNightGlass(night)
    if (!sky.active && night <= 0.001) {
      setSkyShow(false)
      return
    }
    // the sky has no parallax: it sits on the camera (the feature group has no transform of its own)
    g.position.copy(camera.position)
    const p = sky.portrait?.data ?? null
    if (p && b.lines && (seen.current.version !== sky.version || seen.current.tl !== sky.tl || seen.current.reduced !== sky.reduced)) {
      lineWindows(p, sky.tl, sky.reduced, b.windows)
      seen.current = { version: sky.version, tl: sky.tl, reduced: sky.reduced }
    }
    const dpr = gl.getPixelRatio()
    const t = clock.elapsedTime
    b.dome.uniforms.uNight.value = night
    b.dome.uniforms.uMilky.value = sky.milky
    const fu = b.field.uniforms
    fu.uTime.value = t
    fu.uZoom.value = sky.zoom
    fu.uPx.value = dpr * 2.2
    fu.uReveal.value = sky.field
    fu.uNight.value = night
    if (b.stars) {
      const su = b.stars.uniforms
      su.uTime.value = t
      su.uZoom.value = sky.zoom
      su.uPx.value = dpr * 2.2
      su.uReveal.value = sky.stars
      su.uNight.value = night
      su.uWink.value = b.wink ? sky.wink : 0
    }
    if (b.lines) {
      const lu = b.lines.uniforms
      gl.getDrawingBufferSize(_res)
      ;(lu.uRes.value as THREE.Vector2).copy(_res)
      const w = LINE.widthPx * dpr
      lu.uHalf.value = w / 2 + dpr
      lu.uEdge.value = w / 2 / (w / 2 + dpr)
      lu.uT.value = sky.t
      lu.uWink.value = b.wink ? sky.wink : 0
      // reduced motion: the lines fade in with the portrait's stars instead of drawing
      lu.uNight.value = night * (sky.reduced ? Math.min(1, Math.max(0, sky.stars - 0.5) * 2) : 1)
    }
    // shooting stars: none under reduced motion, and the scripted one stays dark when the reveal is skipped past it
    const mu = b.meteors.uniforms
    const I = mu.uI.value as number[]
    const head = mu.uHead.value as THREE.Vector3[]
    const tail = mu.uTail.value as THREE.Vector3[]
    I[0] = I[1] = 0
    if (sky.active && !sky.reduced) {
      if (import.meta.env.DEV && devMeteor.hold !== null) I[0] = meteorAt(devMeteor.path, devMeteor.hold, head[0], tail[0])
      else {
        const ws = worldSec()
        const k = Math.floor(ws / METEOR_SLOT_S)
        if (k !== slot.k) {
          slot.k = k
          const m = slotMeteor(k)
          slot.has = m !== null
          if (m) meteorPath(m, slot.path)
        }
        if (slot.has) I[0] = meteorAt(slot.path, ws, head[0], tail[0])
      }
      const w = sky.tl.meteor
      if (w && !sky.skipped) {
        b.scripted.start = w[0]
        b.scripted.dur = w[1] - w[0]
        I[1] = meteorAt(b.scripted, sky.t, head[1], tail[1])
      }
    }
    nightSkyStats.meteors[0] = I[0]
    nightSkyStats.meteors[1] = I[1]
    if (I[0] > 0 || I[1] > 0) {
      ;(mu.uRes.value as THREE.Vector2).copy(gl.getDrawingBufferSize(_res))
      mu.uPx.value = METEOR.halfPx * dpr
      mu.uNight.value = night
    }
  })

  return (
    <group ref={group} name="skyview-night">
      <mesh geometry={SPHERE} material={b.dome} scale={SKY_R * 0.9} renderOrder={-9} frustumCulled={false} />
      <points geometry={b.fieldGeo} material={b.field} renderOrder={-8} frustumCulled={false} />
      {b.starsGeo && b.stars && <points geometry={b.starsGeo} material={b.stars} renderOrder={-8} frustumCulled={false} />}
      {b.linesGeo && b.lines && <mesh geometry={b.linesGeo} material={b.lines} renderOrder={-7} frustumCulled={false} />}
      <mesh geometry={b.meteorsGeo} material={b.meteors} renderOrder={-6} frustumCulled={false} />
    </group>
  )
}
