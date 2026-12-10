import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { backend } from '../lib/backend'
import { quality } from '../lib/quality'
import type { Remote } from '../lib/runtime'
import type { Avatar, WorldLink } from '../lib/types'
import { useGame } from '../lib/store'
import { TextAtlas, type AtlasLine } from '../lib/textAtlas'
import {
  ACT_FADE,
  acceptState,
  bindWorldLink,
  clearRemotes,
  deadReckonHorizon,
  dropPlayer,
  presenceTick,
  presenceView,
  remoteList,
  resetSender,
  setAnchorRoot,
  sweepRemotes,
  type RemoteRt,
} from '../activity/presence'
import { activityDef } from '../activity/registry'
import { AvatarSet, FarFigures, avatarColors, makePartMatrices, makeRig, partAnchors, solveAvatar, type AvatarColors } from './Avatar'

/*
 * Everyone else (FEATURES.md §2.9). One useFrame for all remotes, no React state per frame and no allocation in it:
 * each remote's pose comes from its activity's registered view (or the default walk view), with a 0.3 s fade when
 * `act` changes. The default view dead-reckons from `vel` across the expected gap between packets (longer when the
 * send planner slows everyone down), then eases to a stop; a new packet's correction glides, and only `tp` snaps.
 * Within 40 m everyone draws in full, nearest first: the nearest 16 within 30 m cast shadows (four instanced draws),
 * the rest don't (four more), up to 48 (32 on the low tier); past that, and out to 160 m, a merged stand-in (one draw).
 * Every name tag and badge, one per remote drawn in full, is one instanced draw from a text atlas.
 */

/** Drawn in full with shadows: the nearest within SHADOW_R. */
const NEAR_MAX = 16
/** Drawn in full at most (the low tier: FULL_MAX_LOW), shadows or not. */
const FULL_MAX = 48
const FULL_MAX_LOW = 32
const FULL_R = 40
/** Someone drawn in full stays so out to this distance, and ranks a little nearer, so the cut doesn't flicker. */
const FULL_R_KEEP = 44
const KEEP_RANK = 0.8
const SHADOW_R = 30
const FAR_R = 160
const FAR_MAX = 128
/** Name tags: one atlas cell per remote drawn in full (1024 × 1024 holds 4 × 12 cells of 256 × 80). */
const TAG_CELLS = FULL_MAX
const TAG_W = 2.2
const TAG_H = (TAG_W * 80) / 256
/** The tag's middle above the neck. */
const TAG_UP = 1.0
/** Dead reckoning: how fast an overdue remote eases to a stop (s), the correction's gain (1/s) and top speed beyond
 *  the remote's own (m/s), how long a jump's vertical speed is trusted (s), and the error past which it snaps (m). */
const STOP_TAU = 0.25
const CORRECT_RATE = 10
const CORRECT_SPEED = 6
const VERTICAL_MAX = 0.25
const SNAP_DIST = 25

const TAG_VERT = /* glsl */ `
attribute vec4 iUv;
varying vec2 vUv;
void main() {
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  mv.xy += position.xy * size;
  gl_Position = projectionMatrix * mv;
  vUv = vec2(mix(iUv.x, iUv.z, uv.x), mix(iUv.y, iUv.w, uv.y));
}
`
const TAG_FRAG = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.04) discard;
  gl_FragColor = c;
  #include <colorspace_fragment>
}
`

/** Every remote's name tag (and activity badge) as camera-facing quads: one draw. */
class NameTags {
  readonly mesh: THREE.InstancedMesh
  private readonly atlas = new TextAtlas({ width: 1024, height: 1024, cellW: 256, cellH: 80 })
  private readonly uv: THREE.InstancedBufferAttribute
  private readonly cells = new Map<string, { i: number; name: string; badge: string | null; used: number }>()
  private readonly free: number[] = []
  private readonly m = new THREE.Matrix4()
  private readonly cap: number
  private n = 0
  private frame = 0

  constructor(cap: number) {
    this.cap = cap
    const geo = new THREE.PlaneGeometry(1, 1)
    this.uv = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)
    this.uv.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('iUv', this.uv)
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.atlas.texture } },
      vertexShader: TAG_VERT,
      fragmentShader: TAG_FRAG,
      transparent: true,
      depthWrite: false,
    })
    this.mesh = new THREE.InstancedMesh(geo, mat, cap)
    this.mesh.name = 'name-tags'
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 10
    this.mesh.count = 0
    this.mesh.visible = false
    for (let i = Math.min(TAG_CELLS, this.atlas.capacity) - 1; i >= 0; i--) this.free.push(i)
  }

  begin(frame: number) {
    this.n = 0
    this.frame = frame
  }

  add(id: string, name: string, badge: string | null, x: number, y: number, z: number) {
    if (this.n >= this.cap || (!name && !badge)) return
    let c = this.cells.get(id)
    if (!c) {
      const i = this.take()
      if (i < 0) return
      c = { i, name: '\u0000', badge: null, used: 0 }
      this.cells.set(id, c)
    }
    if (c.name !== name || c.badge !== badge) {
      c.name = name
      c.badge = badge
      const lines: AtlasLine[] = []
      if (name) lines.push({ text: name, font: 'strong', px: 30, color: '#ffffff', stroke: '#0b1430', strokeWidth: 6 })
      if (badge) lines.push({ text: badge, font: 'body', px: 21, color: '#dce9ff', stroke: '#0b1430', strokeWidth: 5 })
      this.atlas.set(c.i, lines)
    }
    c.used = this.frame
    const k = this.n++
    this.atlas.uvInto(c.i, this.uv.array as Float32Array, k * 4)
    this.mesh.setMatrixAt(k, this.m.makeScale(TAG_W, TAG_H, 1).setPosition(x, y, z))
  }

  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (this.n > 0) {
      this.mesh.instanceMatrix.needsUpdate = true
      this.uv.needsUpdate = true
    }
  }

  dispose() {
    this.atlas.dispose()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
    this.mesh.dispose()
  }

  /** A free cell, or the least recently shown one not shown this frame. */
  private take(): number {
    const f = this.free.pop()
    if (f !== undefined) return f
    let oldest: string | null = null
    let at = Infinity
    this.cells.forEach((c, id) => {
      if (c.used < this.frame && c.used < at) {
        at = c.used
        oldest = id
      }
    })
    if (oldest === null) return -1
    const c = this.cells.get(oldest)!
    this.cells.delete(oldest)
    return c.i
  }
}

// ---- the per-frame solve (module scratch, so the frame allocates nothing) --------------------------------------------------
const rig = makeRig()
const parts = makePartMatrices()
const anchorPts = { handL: new THREE.Vector3(), handR: new THREE.Vector3(), feet: new THREE.Vector3(), seat: new THREE.Vector3() }
/** In the anchor's child order: hand-l, hand-r, feet, seat. */
const anchorOrder = [anchorPts.handL, anchorPts.handR, anchorPts.feet, anchorPts.seat]
/** Each remote's colours, redone only when its avatar object changes. */
const looks = new WeakMap<Remote, { c: AvatarColors; src: Avatar }>()
/** This frame's full-detail picks, best first, and their rank keys (squared distance, less for last frame's picks). */
const nearArr: RemoteRt[] = []
const nearKey: number[] = []
let nearN = 0
let nearCap = FULL_MAX
const target = new THREE.Vector3()
const camPos = new THREE.Vector3()
const local = new THREE.Vector3()
let frameNo = 0

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Keeps the best `nearCap` remotes for full detail, best first. */
function considerNear(rt: RemoteRt, key: number) {
  let i: number
  if (nearN < nearCap) i = nearN++
  else if (key < nearKey[nearCap - 1]) i = nearCap - 1
  else return
  while (i > 0 && nearKey[i - 1] > key) {
    nearArr[i] = nearArr[i - 1]
    nearKey[i] = nearKey[i - 1]
    i--
  }
  nearArr[i] = rt
  nearKey[i] = key
}

/** One remote's pose this frame: the default walk view, then its activity's view; the fade on `act` changes. */
function resolve(rt: RemoteRt, dt: number, now: number, horizon: number) {
  const r = rt.r
  const age = Math.max(0, (now - r.last) / 1000)
  // dead reckoning across the expected gap, then an ease to a stop; a jump's vertical speed only briefly
  let t = age
  let still = 1
  if (age > horizon) {
    const over = age - horizon
    still = Math.exp(-over / STOP_TAU)
    t = horizon + STOP_TAU * (1 - still)
  }
  const p = r.state.p
  target.set(p[0] + r.vel.x * t, p[1] + r.vel.y * Math.min(age, VERTICAL_MAX), p[2] + r.vel.z * t)
  const speed = Math.hypot(r.vel.x, r.vel.z) * still
  const gap = r.pos.distanceTo(target)
  if (rt.snap || gap > SNAP_DIST) {
    r.pos.copy(target)
    r.yaw = r.state.yaw
    rt.snap = false
  } else {
    if (gap > 1e-5) {
      // a soft correction: exponential, but never faster than the remote's own speed plus CORRECT_SPEED
      const step = Math.min(gap * (1 - Math.exp(-dt * CORRECT_RATE)), (speed + CORRECT_SPEED) * dt)
      r.pos.lerp(target, step / gap)
    }
    r.yaw = wrap(r.yaw + wrap(r.state.yaw - r.yaw) * (1 - Math.exp(-dt * 12)))
  }
  rt.phase = (rt.phase + dt * Math.min(14, speed * 1.1)) % (Math.PI * 2)
  const half = ACT_FADE / 2
  const out = rt.pose
  if (rt.holdOld && rt.fadeT < half) {
    // the old activity's pose fades out where it was
    rt.fade = 1 - rt.fadeT / half
  } else {
    out.pos.copy(r.pos)
    out.yaw = r.yaw
    out.pitch = r.state.pitch ?? 0
    out.pose = speed > 0.5 ? 'walk' : 'stand'
    out.lean = 0
    out.crouch = 0
    out.headYaw = 0
    out.hide = false
    out.prop = null
    const view = presenceView(r.state.act?.k)
    if (view) {
      try {
        view.pose(r, out, dt)
      } catch (e) {
        if (!viewThrew.has(view)) console.error('[codemas] presence view threw', e)
        viewThrew.add(view)
      }
    }
    rt.fade = rt.fadeT >= ACT_FADE ? 1 : rt.holdOld ? (rt.fadeT - half) / half : rt.fadeT / ACT_FADE
  }
  rt.fadeT += dt
  const swingTo = out.pose === 'walk' ? Math.min(1, speed / 2) : 0
  rt.swing += (swingTo - rt.swing) * (1 - Math.exp(-dt * 8))
}
const viewThrew = new WeakSet<object>()

function badgeOf(rt: RemoteRt): string | null {
  const k = rt.r.state.act?.k
  if (!k) return null
  const view = presenceView(k)
  if (view?.badge) {
    try {
      const b = view.badge(rt.r)
      if (b != null) return b
    } catch {
      /* the def's badge, then */
    }
  }
  return activityDef(k)?.badge ?? null
}

/** Solves `rt` into `parts` (world space). */
function solve(rt: RemoteRt) {
  const p = rt.pose
  rig.root.set(p.pos.x, p.pos.y - 1.6, p.pos.z)
  rig.yaw = p.yaw
  rig.pose = p.pose
  rig.lean = p.lean
  rig.crouch = p.crouch
  rig.headYaw = p.headYaw
  rig.pitch = p.pitch
  rig.hideHat = p.hide
  rig.phase = rt.phase
  rig.swing = rt.swing
  solveAvatar(rig, parts)
}

function placeAnchor(rt: RemoteRt, solved: boolean) {
  const a = rt.anchor
  if (!a) return
  const p = rt.pose
  a.position.set(p.pos.x, p.pos.y - 1.6, p.pos.z)
  a.rotation.set(0, p.yaw, 0)
  // the documented contract (activity/index.ts): hidden while its remote isn't drawn, so props hung on it hide and
  // instanced props skip it
  a.visible = solved
  if (!solved) return
  partAnchors(parts, anchorPts)
  for (let i = 0; i < 4 && i < a.children.length; i++) {
    // world → the anchor's frame (its yaw only)
    local.copy(anchorOrder[i]).sub(a.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -p.yaw)
    a.children[i].position.copy(local)
  }
}

/** Joins the shared world: sends your presence and draws everyone else. Mounted only while SHOW_OTHER_PLAYERS is on. */
export function Multiplayer() {
  const profile = useGame((s) => s.profile)
  const camera = useThree((s) => s.camera)
  const scene = useMemo(() => {
    const root = new THREE.Group()
    root.name = 'players'
    const near = new AvatarSet(NEAR_MAX, { shadows: true, name: 'avatars-near' })
    const mid = new AvatarSet(FULL_MAX, { shadows: false, name: 'avatars-mid' })
    const far = new FarFigures(FAR_MAX, 'avatars-far')
    const tags = new NameTags(TAG_CELLS)
    const anchors = new THREE.Group()
    anchors.name = 'remote-anchors'
    root.add(near.group, mid.group, far.mesh, tags.mesh, anchors)
    return { root, near, mid, far, tags, anchors }
  }, [])
  // the link lives as long as the user id: a new name or avatar is said over it (setMe), never by rejoining
  const id = profile?.id ?? null
  const username = profile?.username ?? ''
  const avatar = profile?.avatar ?? null
  const who = useMemo(() => (id && avatar ? { id, username, avatar } : null), [id, username, avatar])
  const me = useRef(who)
  const link = useRef<WorldLink | null>(null)

  useEffect(() => {
    me.current = who
    if (who) link.current?.setMe(who)
  }, [who])

  useEffect(() => {
    setAnchorRoot(scene.anchors)
    return () => {
      setAnchorRoot(null)
      scene.near.dispose()
      scene.mid.dispose()
      scene.far.dispose()
      scene.tags.dispose()
    }
  }, [scene])

  useEffect(() => {
    const first = me.current
    if (!id || !first) return
    const l = backend.joinWorld(first, (s) => acceptState(s), dropPlayer)
    link.current = l
    bindWorldLink(l)
    const sweep = setInterval(() => sweepRemotes(performance.now()), 2000)
    return () => {
      clearInterval(sweep)
      link.current = null
      bindWorldLink(null)
      l.leave()
      clearRemotes()
      resetSender()
    }
  }, [id])

  // priority -0.5 (FEATURES.md §2.2): after CameraDirector (-1), so ranking by distance reads this frame's camera, and
  // before every feature frame (0), so a feature reading a remote's pose or anchor (sled, skis) sees this frame's,
  // and an anchor's `visible`, whatever order things mounted in
  useFrame((_, dt) => {
    if (me.current) presenceTick(dt, me.current)
    const list = remoteList()
    const { near, mid, far, tags } = scene
    near.begin()
    mid.begin()
    far.begin()
    tags.begin(++frameNo)
    if (!list.length) {
      near.end()
      mid.end()
      far.end()
      tags.end()
      return
    }
    const now = performance.now()
    const step = Math.min(dt, 0.1)
    const horizon = deadReckonHorizon()
    camPos.setFromMatrixPosition(camera.matrixWorld)
    nearN = 0
    nearCap = quality() === 'low' ? FULL_MAX_LOW : FULL_MAX
    for (let i = 0; i < list.length; i++) {
      const rt = list[i]
      resolve(rt, step, now, horizon)
      rt.d2 = rt.pose.pos.distanceToSquared(camPos)
      const kept = rt.nearFrame === frameNo - 1
      if (rt.d2 <= FULL_R * FULL_R || (kept && rt.d2 <= FULL_R_KEEP * FULL_R_KEEP)) considerNear(rt, kept ? rt.d2 * KEEP_RANK : rt.d2)
    }
    // in full, nearest first: the nearest within SHADOW_R cast shadows
    let shadows = 0
    for (let i = 0; i < nearN; i++) {
      const rt = nearArr[i]
      rt.nearFrame = frameNo
      solve(rt)
      const lit = shadows < NEAR_MAX && rt.d2 <= SHADOW_R * SHADOW_R
      if (lit) shadows++
      ;(lit ? near : mid).add(parts, lookOf(rt), rt.fade, rt.pose.hide)
      if (rt.fade > 0.5) {
        const e = parts.head.elements
        tags.add(rt.id, rt.r.state.username, badgeOf(rt), e[12], e[13] + TAG_UP, e[14])
      }
      placeAnchor(rt, true)
    }
    // everyone else out to FAR_R: the merged stand-in
    for (let i = 0; i < list.length; i++) {
      const rt = list[i]
      if (rt.nearFrame === frameNo) continue
      if (rt.d2 > FAR_R * FAR_R) {
        placeAnchor(rt, false)
        continue
      }
      solve(rt)
      far.add(parts.torso, lookOf(rt), rt.fade)
      placeAnchor(rt, true)
    }
    near.end()
    mid.end()
    far.end()
    tags.end()
  }, -0.5)

  return <primitive object={scene.root} />
}

/** A remote's colours, redone only when its avatar object changes. */
function lookOf(rt: RemoteRt): AvatarColors {
  const want = rt.r.state.avatar
  let lk = looks.get(rt.r)
  if (!lk) looks.set(rt.r, (lk = { c: avatarColors(want), src: want }))
  else if (lk.src !== want) {
    avatarColors(want, lk.c)
    lk.src = want
  }
  return lk.c
}
