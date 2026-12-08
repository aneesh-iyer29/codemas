import { forwardRef, useEffect, useImperativeHandle, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { AvatarPose } from '../activity/types'
import type { Avatar as AvatarLook, HatStyle } from '../lib/types'

/*
 * The avatar (FEATURES.md §2.9): a bundled-up kid in a coat, scarf and hat, about 1.8 m tall, facing −Z, built from
 * six rigid parts: the torso with its scarf, the head with every hat style (the unused ones collapse in the vertex
 * shader), two arms and two legs. The parts are merged with vertex colours and draw with ONE shared material, so
 * every avatar is four instanced draws (torso, head, arm ×2, leg ×2) and any number of remotes share them.
 *
 * Per-vertex `aPart` = (slot + 8·hat, roughness, bend weight, bend pivot y). Slot 0 keeps the vertex colour; slots
 * 1–4 take the instance's coat, hat, scarf and skin colours. Hat ids: 1 beanie, 2 santa, 3 earmuffs. Knees and
 * elbows bend in the shader: vertices below the joint turn about it by the instance's bend angle.
 * Per-instance `iMisc` = (hat style, 0 hides the hat; bend angle; fade 0..1, dithered so avatars stay opaque).
 *
 * Coordinates: the avatar root is where the old model's origin was. A walker's root is the capsule's floor + 0.05
 * (the controller's skin), and `player.pos` is root + 1.6 (the eye). The boot soles sit 0.05 below the root.
 *
 * Pose contact points, as solved (relative to the root, facing −Z, "ahead" is −Z; "seat" is where the bottom of the
 * coat rests; hands are mitten centres, the mitten bottoms 0.09 lower). `__codemas.avatar.anchors()` prints them live.
 * - stand, walk: soles 0.05 below the root; the hands hang at +0.69. A walk swings the legs ±0.5 rad, and the boots
 *   dip up to 2 cm at the ends of the swing.
 * - sit: seat 0.45 above the root, torso forward 0.15 rad; thighs level, knees 0.3 m ahead, shins straight down, so
 *   the soles hang 0.23 above the root; hands rest on the knees at +0.78, 0.33 m ahead (x ±0.21).
 * - ski: soles 0.05 below the root (knees bent about 24°, torso forward 15°); hands forward at +0.73, 0.25 m ahead
 *   (x ±0.48), holding poles. `crouch` tucks: the hips drop up to 0.35 m, the torso folds and the hands come up in
 *   front (+0.52, 0.6 m ahead at crouch 1). `lean` rolls the whole body up to ±40° about the line between the soles:
 *   each boot rests on an edge, and a full lean stops the tuck short.
 * - sled: seat (the deck) 0.15 above the root; legs straight forward, sloping down to rest the heels on the deck
 *   (the boots' lowest point +0.16; the feet anchor +0.32, 0.67 m ahead); hands reach forward to a rope at +0.66,
 *   0.39 m ahead (x ±0.41). `lean` rolls the upper body ±12°.
 * - float: no contact; arms spread (hands +0.97, x ±0.8), knees soft, the soles 0.09 below the root.
 * - soak: seat 0.45 above the root (like sit), legs forward (soles +0.16); arms spread wide on the surface, hands at
 *   +1.04 (x ±0.84). The shoulders are at about +1.15, so a water line there leaves the head out.
 * - feet: sitting on an edge and leaning back 0.72 rad on straight arms: the coat's back edge at +0.43 (an edge top
 *   at +0.45), hands on the edge 0.37 m behind at +0.54 (x ±0.42); legs angled forward and down into the water, the
 *   soles' lowest point +0.06, the feet anchor +0.12, 0.42 m ahead. The head is at about +1.38, 0.55 m behind.
 * - ride: soles 0.05 below the root with the knees soft; both hands up beside the head at +1.66 (the arms' full
 *   reach: a parasol's shaft runs up from there).
 * - glide: the right hand up at +1.67, the left arm out (hand +0.78, x −0.64); legs trail (soles 0.11 below the
 *   root, 0.16 m behind).
 * - fold: the right hand up at +1.65, knees tucked up.
 * - lean: soles 0.05 below the root; the body pitched forward 0.12 rad at the hips and the head down 0.1 rad; hands
 *   together in front at +1.18, 0.42 m ahead (x ±0.10): a spyglass or an eyepiece.
 * - recline: the hips 0.42 above the root and the back reclined 1.4 rad, so the back of the coat lies at +0.15 (a
 *   blanket) and the head's bottom at +0.36 (a bolster; its centre +0.58, 0.95 m behind the root); arms along the
 *   sides on the blanket (hands +0.26, x ±0.5); legs out in front (boots' lowest point +0.16, 0.66 m ahead).
 * `lean` (−1..1, positive leans right) rolls the upper body ±12° in every pose but ski. `crouch` (0..1) folds the
 * torso forward up to 45° (the arms keep their angle to the world), and then depends on how the pose meets the world
 * (CONTACT): stand, walk, ski, ride and lean lower the hips up to 0.35 m with the soles kept on the floor under the
 * root (the hips sit back as the knees come forward; the walk stops swinging); sit, sled, soak, feet and recline
 * only fold, over the seat; float, glide and fold tuck the knees. `headYaw` turns the head (positive left), and
 * `pitch` tilts it up to ±0.5 rad. `hideHat` hides the hat (a towel, say).
 * Prop anchors (`partAnchors`): the hands (mitten centres), the feet (between the sole middles) and the seat.
 */

// ---- the skeleton (standing, relative to the root) ------------------------------------------------------------------
const PELVIS_Y = 0.62
const HIP_X = 0.16
/** Shoulders and neck in the torso's frame (its origin is the pelvis). */
const SHOULDER_X = 0.36
const SHOULDER_Y = 0.56
const NECK_Y = 0.78
const KNEE_Y = -0.3
const ELBOW_Y = -0.25
/** Where the bottom of the coat sits below the pelvis. */
const SEAT_DROP = 0.15

const SLOT_FIXED = 0
const SLOT_COAT = 1
const SLOT_HAT = 2
const SLOT_SCARF = 3
const SLOT_SKIN = 4
export const HAT_IDS: Record<HatStyle, number> = { beanie: 1, santa: 2, earmuffs: 3 }

type PartOpts = {
  slot: number
  hat?: number
  rough: number
  color?: string
  pos?: [number, number, number]
  rot?: [number, number, number]
  /** Joint y in the part's frame, and the band over which the bend fades in below it. */
  bend?: { y: number; band: number }
}

const tmpColor = new THREE.Color()
function piece(g: THREE.BufferGeometry, o: PartOpts): THREE.BufferGeometry {
  const geo = g
  if (o.rot) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.rot)))
  if (o.pos) geo.translate(...o.pos)
  geo.deleteAttribute('uv')
  const n = geo.attributes.position.count
  const col = new Float32Array(n * 3)
  const part = new Float32Array(n * 4)
  tmpColor.set(o.color ?? '#ffffff')
  const pos = geo.attributes.position
  for (let i = 0; i < n; i++) {
    col[i * 3] = tmpColor.r
    col[i * 3 + 1] = tmpColor.g
    col[i * 3 + 2] = tmpColor.b
    part[i * 4] = o.slot + 8 * (o.hat ?? 0)
    part[i * 4 + 1] = o.rough
    let w = 0
    if (o.bend) {
      const t = Math.min(1, Math.max(0, (o.bend.y + o.bend.band / 2 - pos.getY(i)) / o.bend.band))
      w = t * t * (3 - 2 * t)
    }
    part[i * 4 + 2] = w
    part[i * 4 + 3] = o.bend ? o.bend.y : 0
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('aPart', new THREE.BufferAttribute(part, 4))
  return geo
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())
  g.computeBoundingSphere()
  return g
}

/** The four part geometries, in their pivots' frames, plus the far stand-in. Built once. */
function buildParts() {
  const half = Math.PI / 2
  // torso: origin at the pelvis
  const torso = merge([
    piece(new THREE.CapsuleGeometry(0.3, 0.42, 6, 16), { slot: SLOT_COAT, rough: 0.65, pos: [0, 0.36, 0] }),
    piece(new THREE.TorusGeometry(0.2, 0.07, 8, 20), { slot: SLOT_SCARF, rough: 0.9, pos: [0, 0.74, 0], rot: [half, 0, 0] }),
    piece(new THREE.BoxGeometry(0.12, 0.3, 0.05), { slot: SLOT_SCARF, rough: 0.9, pos: [0.12, 0.58, -0.2], rot: [0.3, 0, 0.15] }),
  ])
  // head: origin at the neck (1.40 above the root standing)
  const hy = (y: number) => y - 1.4
  const hats: THREE.BufferGeometry[] = []
  {
    // santa: the group sat at 1.72
    const sy = hy(1.72)
    const cone = new THREE.ConeGeometry(0.21, 0.42, 16)
    cone.rotateX(0.35)
    cone.translate(0, 0.16, 0.04)
    cone.translate(0, sy, 0)
    hats.push(piece(cone, { slot: SLOT_HAT, hat: 2, rough: 0.7 }))
    hats.push(piece(new THREE.TorusGeometry(0.2, 0.05, 8, 20), { slot: SLOT_FIXED, hat: 2, rough: 1, color: '#f6f2ea', pos: [0, sy, 0], rot: [half, 0, 0] }))
    hats.push(piece(new THREE.SphereGeometry(0.06, 10, 8), { slot: SLOT_FIXED, hat: 2, rough: 1, color: '#f6f2ea', pos: [0, sy + 0.3, 0.2] }))
  }
  {
    // earmuffs: the group sat at 1.6
    const ey = hy(1.6)
    hats.push(piece(new THREE.TorusGeometry(0.24, 0.025, 6, 20, Math.PI), { slot: SLOT_FIXED, hat: 3, rough: 0.6, color: '#2a2f3d', pos: [0, ey, 0], rot: [0, half, 0] }))
    for (const k of [-1, 1]) hats.push(piece(new THREE.SphereGeometry(0.09, 12, 10), { slot: SLOT_HAT, hat: 3, rough: 1, pos: [k * 0.23, ey, 0] }))
  }
  {
    // beanie: the group sat at 1.68
    const by = hy(1.68)
    hats.push(piece(new THREE.SphereGeometry(0.235, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), { slot: SLOT_HAT, hat: 1, rough: 0.9, pos: [0, by, 0] }))
    hats.push(piece(new THREE.TorusGeometry(0.225, 0.045, 8, 20), { slot: SLOT_HAT, hat: 1, rough: 0.9, pos: [0, by, 0], rot: [half, 0, 0] }))
    hats.push(piece(new THREE.SphereGeometry(0.07, 10, 8), { slot: SLOT_SCARF, hat: 1, rough: 1, pos: [0, by + 0.25, 0] }))
  }
  const head = merge([
    piece(new THREE.SphereGeometry(0.22, 20, 16), { slot: SLOT_SKIN, rough: 0.7, pos: [0, hy(1.58), 0] }),
    ...[-1, 1].map((k) => piece(new THREE.SphereGeometry(0.025, 8, 6), { slot: SLOT_FIXED, rough: 1, color: '#1a1a22', pos: [k * 0.075, hy(1.6), -0.2] })),
    piece(new THREE.SphereGeometry(0.035, 8, 6), { slot: SLOT_FIXED, rough: 0.6, color: '#e08a7a', pos: [0, hy(1.54), -0.22] }),
    ...hats,
  ])
  // arm: origin at the shoulder; the elbow bends at −0.25
  const elbow = { y: ELBOW_Y, band: 0.1 }
  const arm = merge([
    piece(new THREE.CapsuleGeometry(0.09, 0.36, 4, 10, 4), { slot: SLOT_COAT, rough: 0.65, pos: [0, -0.25, 0], bend: elbow }),
    piece(new THREE.SphereGeometry(0.09, 10, 8), { slot: SLOT_SCARF, rough: 0.8, pos: [0, -0.5, 0], bend: elbow }),
  ])
  // leg: origin at the hip; the knee bends at −0.3
  const knee = { y: KNEE_Y, band: 0.1 }
  const leg = merge([
    piece(new THREE.CapsuleGeometry(0.11, 0.42, 4, 10, 6), { slot: SLOT_FIXED, rough: 0.8, color: '#2a2f3d', pos: [0, -0.3, 0], bend: knee }),
    piece(new THREE.BoxGeometry(0.2, 0.14, 0.32), { slot: SLOT_FIXED, rough: 0.7, color: '#3a2618', pos: [0, -0.6, -0.05], bend: knee }),
  ])
  // the far stand-in, one low-poly figure with its origin at the pelvis (it follows the torso)
  const far = merge([
    piece(new THREE.CapsuleGeometry(0.31, 0.42, 2, 7), { slot: SLOT_COAT, rough: 0.7, pos: [0, 0.36, 0] }),
    piece(new THREE.SphereGeometry(0.23, 7, 5), { slot: SLOT_SKIN, rough: 0.7, pos: [0, 0.96, 0] }),
    piece(new THREE.ConeGeometry(0.22, 0.26, 7), { slot: SLOT_HAT, rough: 0.9, pos: [0, 1.2, 0] }),
    piece(new THREE.BoxGeometry(0.42, 0.62, 0.24), { slot: SLOT_FIXED, rough: 0.8, color: '#2a2f3d', pos: [0, -0.31, 0] }),
  ])
  return { torso, head, arm, leg, far }
}

let PARTS: ReturnType<typeof buildParts> | null = null
const parts = () => (PARTS ??= buildParts())

// ---- the shared material ---------------------------------------------------------------------------------------------
const VERT_PARS = /* glsl */ `
attribute vec4 aPart;
attribute vec3 iCoat;
attribute vec3 iHat;
attribute vec3 iScarf;
attribute vec3 iSkin;
attribute vec3 iMisc;
varying float vFade;
`
/** Decodes aPart and works out the joint bend; declares avHat, avSlot, avC, avS for the rest of main(). */
const VERT_PREP = /* glsl */ `
  float avHat = floor(aPart.x / 8.0 + 0.01);
  float avSlot = aPart.x - avHat * 8.0;
  float avAng = iMisc.y * aPart.z;
  float avC = cos(avAng);
  float avS = sin(avAng);
  vFade = iMisc.z;
`
/** Bends `transformed` about the joint and collapses the hats this instance doesn't wear. */
const VERT_BEND = /* glsl */ `
  {
    vec3 rel = transformed - vec3(0.0, aPart.w, 0.0);
    transformed = vec3(rel.x, avC * rel.y - avS * rel.z, avS * rel.y + avC * rel.z) + vec3(0.0, aPart.w, 0.0);
    if (avHat > 0.5 && abs(avHat - iMisc.x) > 0.5) transformed = vec3(0.0);
  }
`
const FRAG_PARS = /* glsl */ `
varying float vFade;
float avBayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float avBayer4(vec2 a) { return avBayer2(0.5 * a) * 0.25 + avBayer2(a); }
`
const FRAG_FADE = /* glsl */ `
  if (vFade < 0.999 && vFade <= avBayer4(gl_FragCoord.xy) + 0.03) discard;
`

let MATERIAL: THREE.MeshStandardMaterial | null = null
let DEPTH: THREE.MeshDepthMaterial | null = null

/** The one material every avatar part draws with. */
export function avatarMaterial(): THREE.MeshStandardMaterial {
  if (MATERIAL) return MATERIAL
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}\nvarying float vRough;`)
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>\n${VERT_PREP}\n  vRough = aPart.y;\n  if (avSlot > 0.5) vColor.rgb = avSlot < 1.5 ? iCoat : avSlot < 2.5 ? iHat : avSlot < 3.5 ? iScarf : iSkin;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>\n  objectNormal = vec3(objectNormal.x, avC * objectNormal.y - avS * objectNormal.z, avS * objectNormal.y + avC * objectNormal.z);`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BEND}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}\nvarying float vRough;`)
      .replace('void main() {', `void main() {\n${FRAG_FADE}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = vRough;')
  }
  m.customProgramCacheKey = () => 'codemas-avatar'
  return (MATERIAL = m)
}

/** The shadow pass's copy: the same bends, hats and fade. */
export function avatarDepthMaterial(): THREE.MeshDepthMaterial {
  if (DEPTH) return DEPTH
  const m = new THREE.MeshDepthMaterial()
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', `${VERT_PREP}\n#include <begin_vertex>\n${VERT_BEND}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('void main() {', `void main() {\n${FRAG_FADE}`)
  }
  m.customProgramCacheKey = () => 'codemas-avatar-depth'
  return (DEPTH = m)
}

// ---- looks --------------------------------------------------------------------------------------------------------------
/** An avatar's colours in linear space, plus its hat id. */
export type AvatarColors = { coat: THREE.Color; hat: THREE.Color; scarf: THREE.Color; skin: THREE.Color; style: number; key: string }

export function avatarColors(look: AvatarLook, into?: AvatarColors): AvatarColors {
  const key = `${look.coat}${look.hat}${look.scarf}${look.skin}${look.hatStyle}`
  const c = into ?? { coat: new THREE.Color(), hat: new THREE.Color(), scarf: new THREE.Color(), skin: new THREE.Color(), style: 1, key: '' }
  if (c.key === key) return c
  c.coat.set(look.coat)
  c.hat.set(look.hat)
  c.scarf.set(look.scarf)
  c.skin.set(look.skin)
  c.style = HAT_IDS[look.hatStyle] ?? 1
  c.key = key
  return c
}

// ---- poses ----------------------------------------------------------------------------------------------------------------
/** What drives the six part matrices. `root` is the avatar root (feet + 0.05), not the eye. */
export type AvatarRig = {
  root: THREE.Vector3
  yaw: number
  pose: AvatarPose
  /** −1..1, positive leans right. */
  lean: number
  /** 0..1. */
  crouch: number
  /** Radians, positive turns the head left. */
  headYaw: number
  /** Look pitch, radians (positive up); the head follows it by half, up to ±0.5. */
  pitch: number
  hideHat: boolean
  /** The walk cycle's phase (radians) and swing (0..1): the default view drives them from the speed. */
  phase: number
  swing: number
}

export function makeRig(): AvatarRig {
  return { root: new THREE.Vector3(), yaw: 0, pose: 'stand', lean: 0, crouch: 0, headYaw: 0, pitch: 0, hideHat: false, phase: 0, swing: 0 }
}

type PoseSpec = {
  pelvisY: number
  /** Torso pitch about the pelvis: positive leans forward, negative reclines. */
  pitch: number
  legX: number
  legZ: number
  knee: number
  armX: number
  armZ: number
  elbow: number
  /** The right arm, when it differs (glide and fold hold the parasol up). */
  armXR?: number
  armZR?: number
  elbowR?: number
  headPitch?: number
  /** At crouch 1, how much further forward the arms swing and the elbows bend (ski's tuck). */
  tuckArm?: number
  tuckElbow?: number
}
const SPECS: Record<AvatarPose, PoseSpec> = {
  stand: { pelvisY: PELVIS_Y, pitch: 0, legX: 0, legZ: 0, knee: 0, armX: 0, armZ: 0.18, elbow: 0 },
  walk: { pelvisY: PELVIS_Y, pitch: 0, legX: 0, legZ: 0, knee: 0, armX: 0, armZ: 0.18, elbow: 0 },
  sit: { pelvisY: 0.45 + SEAT_DROP, pitch: 0.15, legX: Math.PI / 2, legZ: 0.05, knee: -Math.PI / 2, armX: 0.4, armZ: -0.35, elbow: 0.65 },
  ski: { pelvisY: 0.6, pitch: 0.26, legX: 0, legZ: 0.06, knee: 0, armX: 0.5, armZ: 0.25, elbow: 0.5, tuckArm: 0.7, tuckElbow: 0.7 },
  sled: { pelvisY: 0.15 + SEAT_DROP, pitch: -0.1, legX: 1.52, legZ: 0.08, knee: 0, armX: 0.9, armZ: 0.1, elbow: 0.3 },
  float: { pelvisY: PELVIS_Y, pitch: 0.1, legX: 0.15, legZ: 0.18, knee: -0.35, armX: 0.3, armZ: 1.1, elbow: 0.25 },
  soak: { pelvisY: 0.45 + SEAT_DROP, pitch: -0.15, legX: 1.4, legZ: 0.12, knee: -1.2, armX: -0.2, armZ: 1.35, elbow: 0.25 },
  feet: { pelvisY: 0.47 + SEAT_DROP, pitch: -0.72, legX: 0.97, legZ: 0.06, knee: -0.62, armX: -0.72, armZ: 0.12, elbow: 0, headPitch: -0.5 },
  ride: { pelvisY: PELVIS_Y, pitch: 0, legX: 0, legZ: 0.08, knee: 0, armX: 2.9, armZ: 0.2, elbow: 0.1 },
  glide: { pelvisY: PELVIS_Y, pitch: 0.05, legX: -0.15, legZ: 0.06, knee: -0.3, armX: 0.2, armZ: 0.6, elbow: 0.2, armXR: 2.95, armZR: 0.05, elbowR: 0.05 },
  fold: { pelvisY: PELVIS_Y, pitch: 0.15, legX: 0.6, legZ: 0.08, knee: -0.9, armX: 0.3, armZ: 0.4, elbow: 0.3, armXR: 2.95, armZR: 0.05, elbowR: 0.05 },
  lean: { pelvisY: PELVIS_Y, pitch: 0.12, legX: 0, legZ: 0.02, knee: 0, armX: 1.25, armZ: -0.65, elbow: 0.75, headPitch: -0.1 },
  recline: { pelvisY: 0.42, pitch: -1.4, legX: 1.42, legZ: 0.05, knee: -0.15, armX: -0.4, armZ: 0.28, elbow: 0 },
}

/** The six solved parts: matrices in world (or the parent's) space, and the joint bends. */
export type PartMatrices = {
  torso: THREE.Matrix4
  head: THREE.Matrix4
  arms: [THREE.Matrix4, THREE.Matrix4]
  legs: [THREE.Matrix4, THREE.Matrix4]
  elbows: [number, number]
  knees: [number, number]
}
export function makePartMatrices(): PartMatrices {
  return {
    torso: new THREE.Matrix4(),
    head: new THREE.Matrix4(),
    arms: [new THREE.Matrix4(), new THREE.Matrix4()],
    legs: [new THREE.Matrix4(), new THREE.Matrix4()],
    elbows: [0, 0],
    knees: [0, 0],
  }
}

/**
 * How each pose meets the world. 'ground': the soles stay on the floor (root − 0.05) under the root whatever the
 * crouch or the ski lean: the legs are solved with the shins upright, so the boots sit flat, and the spec's legX and
 * knee are unused. 'seat': the seat carries the body, so crouch only folds the torso. 'air': nothing to touch, so
 * crouch tucks the knees.
 */
const CONTACT: Record<AvatarPose, 'ground' | 'seat' | 'air'> = {
  stand: 'ground', walk: 'ground', ski: 'ground', ride: 'ground', lean: 'ground',
  sit: 'seat', sled: 'seat', soak: 'seat', feet: 'seat', recline: 'seat',
  float: 'air', glide: 'air', fold: 'air',
}
/** The leg: hip → knee, and knee → the boot's flat bottom; the boot's half width; the floor line under the root. */
const THIGH = -KNEE_Y
const SHIN = 0.37
const BOOT_HALF_W = 0.1
const FLOOR_Y = -0.05
/** Crouch at 1: the hips' drop (ground poses), the torso's fold, and the knees' tuck (air poses). */
const CROUCH_DROP = 0.35
const CROUCH_FOLD = 0.785
/** The ski lean's roll at ±1 (40°), about the line between the soles. */
const SKI_ROLL = 0.7
/** The furthest a thigh swings forward to keep a boot on the floor (a deep tuck lifts it a little past level). */
const THIGH_MAX = 2.0

const mRoot = new THREE.Matrix4()
const mPelvis = new THREE.Matrix4()
const mA = new THREE.Matrix4()
const mB = new THREE.Matrix4()
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
/** Per-leg floor heights in the body's frame, and the solved thigh swing and knee bend. */
const floors = [0, 0]
const legXs = [0, 0]
const kneeAngles = [0, 0]

/** Solves a rig into part matrices. Allocation-free. */
export function solveAvatar(rig: AvatarRig, out: PartMatrices): PartMatrices {
  const s = SPECS[rig.pose] ?? SPECS.stand
  const contact = CONTACT[rig.pose] ?? 'ground'
  const c = clamp(rig.crouch, 0, 1)
  const lean = clamp(rig.lean, -1, 1)
  // a crouched walk doesn't swing: a bent leg swung back would dip its boot into the floor
  const walking = rig.pose === 'walk' && c === 0 ? rig.swing : 0
  const swing = Math.sin(rig.phase) * 0.5 * walking
  const roll = rig.pose === 'ski' ? -lean * SKI_ROLL : 0
  const pitch = s.pitch + CROUCH_FOLD * c
  // the arms keep their angle to the world as crouch folds the torso, plus the pose's tuck
  const armFold = c * (CROUCH_FOLD + (s.tuckArm ?? 0))
  const elbowFold = c * (s.tuckElbow ?? 0)
  let pelvisY = s.pelvisY
  let pelvisZ = 0

  if (contact === 'ground') {
    // the floor in the body's frame: tilted by the ski lean, so each boot (out at its splayed foot) meets it with its
    // inner edge, and the splay tips each boot onto its outer edge a little
    const t = Math.tan(roll)
    const footX = HIP_X + 0.6 * Math.sin(Math.abs(s.legZ))
    const edge = BOOT_HALF_W * (Math.abs(t) + Math.sin(Math.abs(s.legZ)))
    floors[0] = FLOOR_Y + footX * t + edge
    floors[1] = FLOOR_Y - footX * t + edge
    // crouch lowers the hips, as far as the higher foot can fold under them and no lower than lets the lower foot
    // still reach its floor (a full ski lean limits the tuck)
    const lowest = Math.max(floors[0], floors[1]) + SHIN + THIGH * Math.cos(THIGH_MAX)
    const highest = Math.min(floors[0], floors[1]) + SHIN + THIGH
    pelvisY = Math.min(highest, Math.max(lowest, s.pelvisY - CROUCH_DROP * c))
    for (let i = 0; i < 2; i++) {
      // the thigh swings forward until the knee is a shin's length above the floor; the shin stays upright
      const a = Math.min(THIGH_MAX, Math.acos(clamp((pelvisY - floors[i] - SHIN) / THIGH, -1, 1)))
      legXs[i] = a
      kneeAngles[i] = -a
    }
    // the hips sit back as the knees come forward, so the boots stay under the root
    pelvisZ = (THIGH * (Math.sin(legXs[0]) + Math.sin(legXs[1]))) / 2
  } else {
    const tuck = contact === 'air' ? c : 0
    legXs[0] = legXs[1] = s.legX + 0.6 * tuck
    kneeAngles[0] = kneeAngles[1] = s.knee - 1.2 * tuck
  }

  // the root: position, heading, and for skiing the whole-body roll about the line between the soles
  mRoot.makeRotationY(rig.yaw).setPosition(rig.root)
  if (roll) mRoot.multiply(mA.makeTranslation(0, FLOOR_Y, 0)).multiply(mA.makeRotationZ(roll)).multiply(mA.makeTranslation(0, -FLOOR_Y, 0))
  // the pelvis carries the torso (pitch and the upper-body roll) and the legs (no pitch)
  mPelvis.copy(mRoot).multiply(mA.makeTranslation(0, pelvisY, pelvisZ))
  out.torso.copy(mPelvis).multiply(mA.makeRotationX(-pitch))
  if (!roll && lean) out.torso.multiply(mA.makeRotationZ(-lean * 0.21))
  // head: from the neck, turned and tilted
  const headPitch = (s.headPitch ?? 0) + clamp(rig.pitch * 0.5, -0.5, 0.5)
  out.head.copy(out.torso).multiply(mA.makeTranslation(0, NECK_Y, 0)).multiply(mA.makeRotationY(rig.headYaw)).multiply(mB.makeRotationX(headPitch))
  for (let i = 0; i < 2; i++) {
    const k = i === 0 ? -1 : 1
    const right = k > 0
    const ax = (right ? s.armXR : undefined) ?? s.armX
    const az = (right ? s.armZR : undefined) ?? s.armZ
    out.elbows[i] = ((right ? s.elbowR : undefined) ?? s.elbow) + elbowFold
    out.arms[i]
      .copy(out.torso)
      .multiply(mA.makeTranslation(k * SHOULDER_X, SHOULDER_Y, 0))
      .multiply(mA.makeRotationX(ax + armFold - k * swing * 0.8))
      .multiply(mB.makeRotationZ(k * az))
    out.knees[i] = kneeAngles[i]
    out.legs[i]
      .copy(mPelvis)
      .multiply(mA.makeTranslation(k * HIP_X, 0, 0))
      .multiply(mA.makeRotationX(legXs[i] + k * swing))
      .multiply(mB.makeRotationZ(k * s.legZ))
  }
  return out
}

const v1 = new THREE.Vector3()
/** Prop anchors from solved parts, in the same space: hands (mitten centres), feet (between the soles), seat. */
export function partAnchors(m: PartMatrices, out: { handL: THREE.Vector3; handR: THREE.Vector3; feet: THREE.Vector3; seat: THREE.Vector3 }) {
  for (let i = 0; i < 2; i++) {
    const e = m.elbows[i]
    const hand = i === 0 ? out.handL : out.handR
    hand.set(0, ELBOW_Y - 0.25 * Math.cos(e), -0.25 * Math.sin(e)).applyMatrix4(m.arms[i])
  }
  out.feet.set(0, 0, 0)
  for (let i = 0; i < 2; i++) {
    // the sole's middle (0.37 below the knee, 0.05 forward), turned about the bent knee
    const c = Math.cos(m.knees[i])
    const s = Math.sin(m.knees[i])
    v1.set(0, KNEE_Y - 0.37 * c + 0.05 * s, -0.37 * s - 0.05 * c).applyMatrix4(m.legs[i])
    out.feet.addScaledVector(v1, 0.5)
  }
  out.seat.set(0, -SEAT_DROP, 0).applyMatrix4(m.torso)
}

// ---- instanced sets -----------------------------------------------------------------------------------------------------
type PartKey = 'torso' | 'head' | 'arm' | 'leg'
const PER: Record<PartKey, number> = { torso: 1, head: 1, arm: 2, leg: 2 }

/** One InstancedMesh per part type for up to `capacity` avatars: four draws however many are shown. */
export class AvatarSet {
  readonly group = new THREE.Group()
  readonly capacity: number
  private readonly meshes: Record<PartKey, THREE.InstancedMesh>
  private readonly attrs: Record<PartKey, { coat: Float32Array; hat: Float32Array; scarf: Float32Array; skin: Float32Array; misc: Float32Array; list: THREE.InstancedBufferAttribute[] }>
  private n = 0

  constructor(capacity: number, o: { shadows: boolean; name: string }) {
    this.capacity = capacity
    this.group.name = o.name
    const g = parts()
    const mat = avatarMaterial()
    const depth = avatarDepthMaterial()
    const make = (key: PartKey, base: THREE.BufferGeometry) => {
      const cap = capacity * PER[key]
      const geo = new THREE.BufferGeometry()
      geo.setIndex(base.index)
      for (const name of ['position', 'normal', 'color', 'aPart']) geo.setAttribute(name, base.attributes[name])
      geo.boundingSphere = base.boundingSphere
      const mk = (size: number) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size)
        a.setUsage(THREE.DynamicDrawUsage)
        return a
      }
      const coat = mk(3)
      const hat = mk(3)
      const scarf = mk(3)
      const skin = mk(3)
      const misc = mk(3)
      geo.setAttribute('iCoat', coat)
      geo.setAttribute('iHat', hat)
      geo.setAttribute('iScarf', scarf)
      geo.setAttribute('iSkin', skin)
      geo.setAttribute('iMisc', misc)
      const mesh = new THREE.InstancedMesh(geo, mat, cap)
      mesh.name = `${o.name}-${key}`
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.count = 0
      mesh.visible = false
      // instance matrices move every frame, so the cached bounds would cull wrongly
      mesh.frustumCulled = false
      mesh.castShadow = o.shadows
      mesh.receiveShadow = false
      mesh.customDepthMaterial = depth
      this.group.add(mesh)
      return {
        mesh,
        attrs: { coat: coat.array as Float32Array, hat: hat.array as Float32Array, scarf: scarf.array as Float32Array, skin: skin.array as Float32Array, misc: misc.array as Float32Array, list: [coat, hat, scarf, skin, misc] },
      }
    }
    const t = make('torso', g.torso)
    const h = make('head', g.head)
    const a = make('arm', g.arm)
    const l = make('leg', g.leg)
    this.meshes = { torso: t.mesh, head: h.mesh, arm: a.mesh, leg: l.mesh }
    this.attrs = { torso: t.attrs, head: h.attrs, arm: a.attrs, leg: l.attrs }
  }

  /** Starts a frame's list. */
  begin() {
    this.n = 0
  }

  get count() {
    return this.n
  }

  /** Adds one avatar from solved parts. Returns false when the set is full. */
  add(m: PartMatrices, look: AvatarColors, fade: number, hideHat: boolean): boolean {
    if (this.n >= this.capacity) return false
    const i = this.n++
    const style = hideHat ? 0 : look.style
    this.write('torso', i, m.torso, look, style, 0, fade)
    this.write('head', i, m.head, look, style, 0, fade)
    this.write('arm', i * 2, m.arms[0], look, style, m.elbows[0], fade)
    this.write('arm', i * 2 + 1, m.arms[1], look, style, m.elbows[1], fade)
    this.write('leg', i * 2, m.legs[0], look, style, m.knees[0], fade)
    this.write('leg', i * 2 + 1, m.legs[1], look, style, m.knees[1], fade)
    return true
  }

  /** Ends the frame: counts, uploads, and hides the meshes when empty (an empty InstancedMesh still costs a draw). */
  end() {
    for (const key of ['torso', 'head', 'arm', 'leg'] as PartKey[]) {
      const mesh = this.meshes[key]
      const n = this.n * PER[key]
      mesh.count = n
      mesh.visible = n > 0
      if (n > 0) {
        mesh.instanceMatrix.needsUpdate = true
        for (const a of this.attrs[key].list) a.needsUpdate = true
      }
    }
  }

  /**
   * Frees the GPU side only (the per-set geometry; the base attributes and the material are shared). The meshes stay
   * in the group and three uploads them again if they draw again, so React's dev double-effects are harmless.
   */
  dispose() {
    for (const key of ['torso', 'head', 'arm', 'leg'] as PartKey[]) {
      const mesh = this.meshes[key]
      mesh.geometry.dispose()
      mesh.dispose()
    }
  }

  private write(key: PartKey, i: number, m: THREE.Matrix4, look: AvatarColors, style: number, bend: number, fade: number) {
    this.meshes[key].setMatrixAt(i, m)
    const a = this.attrs[key]
    const o = i * 3
    a.coat[o] = look.coat.r
    a.coat[o + 1] = look.coat.g
    a.coat[o + 2] = look.coat.b
    a.hat[o] = look.hat.r
    a.hat[o + 1] = look.hat.g
    a.hat[o + 2] = look.hat.b
    a.scarf[o] = look.scarf.r
    a.scarf[o + 1] = look.scarf.g
    a.scarf[o + 2] = look.scarf.b
    a.skin[o] = look.skin.r
    a.skin[o + 1] = look.skin.g
    a.skin[o + 2] = look.skin.b
    a.misc[o] = style
    a.misc[o + 1] = bend
    a.misc[o + 2] = fade
  }
}

/** The far stand-in: one low-poly figure per avatar, one draw for all of them, no shadows. */
export class FarFigures {
  readonly mesh: THREE.InstancedMesh
  readonly capacity: number
  private readonly coat: Float32Array
  private readonly hat: Float32Array
  private readonly skin: Float32Array
  private readonly misc: Float32Array
  private readonly list: THREE.InstancedBufferAttribute[]
  private n = 0

  constructor(capacity: number, name: string) {
    this.capacity = capacity
    const base = parts().far
    const geo = new THREE.BufferGeometry()
    geo.setIndex(base.index)
    for (const k of ['position', 'normal', 'color', 'aPart']) geo.setAttribute(k, base.attributes[k])
    const mk = (size: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size)
      a.setUsage(THREE.DynamicDrawUsage)
      return a
    }
    const coat = mk(3)
    const hat = mk(3)
    const scarf = mk(3)
    const skin = mk(3)
    const misc = mk(3)
    geo.setAttribute('iCoat', coat)
    geo.setAttribute('iHat', hat)
    geo.setAttribute('iScarf', scarf)
    geo.setAttribute('iSkin', skin)
    geo.setAttribute('iMisc', misc)
    this.coat = coat.array as Float32Array
    this.hat = hat.array as Float32Array
    this.skin = skin.array as Float32Array
    this.misc = misc.array as Float32Array
    this.list = [coat, hat, skin, misc]
    this.mesh = new THREE.InstancedMesh(geo, avatarMaterial(), capacity)
    this.mesh.name = name
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.count = 0
    this.mesh.visible = false
    this.mesh.frustumCulled = false
  }

  begin() {
    this.n = 0
  }

  /** Adds one figure at the torso's matrix (the figure's origin is the pelvis). */
  add(torso: THREE.Matrix4, look: AvatarColors, fade: number): boolean {
    if (this.n >= this.capacity) return false
    const i = this.n++
    this.mesh.setMatrixAt(i, torso)
    const o = i * 3
    this.coat[o] = look.coat.r
    this.coat[o + 1] = look.coat.g
    this.coat[o + 2] = look.coat.b
    this.hat[o] = look.hat.r
    this.hat[o + 1] = look.hat.g
    this.hat[o + 2] = look.hat.b
    this.skin[o] = look.skin.r
    this.skin[o + 1] = look.skin.g
    this.skin[o + 2] = look.skin.b
    this.misc[o] = 0
    this.misc[o + 1] = 0
    this.misc[o + 2] = fade
    return true
  }

  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (this.n > 0) {
      this.mesh.instanceMatrix.needsUpdate = true
      for (const a of this.list) a.needsUpdate = true
    }
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.dispose()
  }
}

// ---- one avatar as a component (the profile previews) ---------------------------------------------------------------
/** A stylized bundled-up kid in a coat, scarf and hat. About 1.8 units tall, feet at y=0, facing -Z. Four draws. */
export const AvatarModel = forwardRef<THREE.Group, { look: AvatarLook; legPhase?: number; pose?: AvatarPose; lean?: number }>(function AvatarModel(
  { look, legPhase = 0, pose, lean = 0 },
  ref,
) {
  const set = useMemo(() => new AvatarSet(1, { shadows: false, name: 'avatar-model' }), [])
  useImperativeHandle(ref, () => set.group, [set])
  useEffect(() => () => set.dispose(), [set])
  const colors = useMemo(() => avatarColors(look), [look])
  useEffect(() => {
    const rig = makeRig()
    rig.pose = pose ?? (legPhase ? 'walk' : 'stand')
    rig.phase = legPhase
    rig.swing = 1
    rig.lean = lean
    set.begin()
    set.add(solveAvatar(rig, makePartMatrices()), colors, 1, false)
    set.end()
  }, [set, colors, legPhase, pose, lean])
  return <primitive object={set.group} />
})
