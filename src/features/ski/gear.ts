/**
 * Where a skier's skis and poles go (build-ski change 14), shared by your own rig (SkiRig.tsx), other skiers'
 * (RemoteSkis.tsx) and the chairlift's dangling pair (LiftRide.tsx), so they can't drift apart. A skier's frame is
 * (x, y, z), the snow under the avatar's root (its root sits SNOW_TO_ROOT over it), the yaw it faces, the snow's normal
 * under the skis (straight up in the air), its lean (−1..1, positive leans right) and its crouch (0..1).
 */
import * as THREE from 'three'
import { makePartMatrices, makeRig, partAnchors, solveAvatar, type PartMatrices } from '../../world/Avatar'

export const SKI_LEN = 1.7
export const POLE_LEN = 1.15
/**
 * The groomed decal sits 5 cm over the ground mesh (Groomed.tsx), so the skis ride on top of it: their centre this far
 * above the snow, 3.5 cm thick; the soles on the bindings and the avatar root 0.05 above the soles.
 */
export const SKI_LIFT = 0.075
export const SNOW_TO_ROOT = SKI_LIFT + 0.0175 + 0.03 + 0.05
/** The avatar's ski lean rolls the whole body about the line between the soles, 40° at a full lean (Avatar.tsx). */
export const LEAN_ROLL = (40 * Math.PI) / 180
/** A seated rider's skis, each under its boot: the avatar's feet sit about 0.4 m apart (Avatar.tsx: hips ±0.16, legs splayed). */
export const SKI_SIDE = 0.2
/** The ski's half-width and half-thickness (drawn 0.095 by 0.035). */
const HW = 0.0475, HT = 0.0175
/**
 * A seated lift rider's skis hang off the boots, tips down: their centres this far under and ahead of the seat point,
 * pitched this much. With the avatar's sit pose (its root 0.45 under the seat) each sole's middle stands 3 cm over its
 * ski's top on the binding, and the tilt is flat enough that the tails stay under the chair's plank.
 */
export const DANGLE = { down: 0.267, ahead: 0.343, tilt: 0.15 }

const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _p = new THREE.Vector3()
const _a = new THREE.Vector3()
const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const Y = new THREE.Vector3(0, 1, 0)

/*
 * The avatar's ski pose, solved onto a grid (lean −1..1 and crouch 0..1, by 0.05 and 0.025; a row of leans the first
 * time its crouch is needed) and read between its points: each sole's middle and each hand, in the body's frame with
 * the root at the origin (x right, y up, z ahead), and how far the root comes down (rootDrop). The skis and grips
 * follow the solved avatar rather than a model of it: its boots don't roll with the body but rest on their edges on a
 * level floor, spread and lead as it leans, and a full lean stops its tuck short.
 */
const NL = 41, NC = 41, PER = 13
let grid: Float32Array | null = null
const built = new Uint8Array(NC)
/** The last lookup: soles L and R (x, y, z ahead), hands L and R, the root's drop; for this lean and crouch. */
const AV = new Float64Array(PER)
let avLean = NaN, avCrouch = NaN
/** At no lean: the sole's middle over its ski's top (with the legs' splay, a little over the binding's 3 cm), and ahead of its centre. */
let GAP = 0, AHEAD = 0
let solver: { rig: ReturnType<typeof makeRig>; solved: PartMatrices; one: PartMatrices; at: Parameters<typeof partAnchors>[1] } | null = null

function solveRow(g: Float32Array, j: number) {
  const { rig, solved, one, at } = (solver ??= (() => {
    const solved = makePartMatrices()
    const one = { ...solved, legs: [solved.legs[0], solved.legs[0]] as PartMatrices['legs'], knees: [0, 0] as PartMatrices['knees'] }
    return { rig: makeRig(), solved, one, at: { handL: new THREE.Vector3(), handR: new THREE.Vector3(), feet: new THREE.Vector3(), seat: new THREE.Vector3() } }
  })())
  rig.pose = 'ski'
  rig.crouch = j / (NC - 1)
  for (let i = 0; i < NL; i++) {
    rig.lean = -1 + (2 * i) / (NL - 1)
    solveAvatar(rig, solved)
    const o = (j * NL + i) * PER
    for (let k = 0; k < 2; k++) {
      // one sole's middle: partAnchors gives the mean of the two, so it gets this leg twice
      one.legs[0] = one.legs[1] = solved.legs[k]
      one.knees[0] = one.knees[1] = solved.knees[k]
      partAnchors(one, at)
      g[o + 3 * k] = at.feet.x
      g[o + 3 * k + 1] = at.feet.y
      g[o + 3 * k + 2] = -at.feet.z
    }
    partAnchors(solved, at)
    g[o + 6] = at.handL.x
    g[o + 7] = at.handL.y
    g[o + 8] = -at.handL.z
    g[o + 9] = at.handR.x
    g[o + 10] = at.handR.y
    g[o + 11] = -at.handR.z
  }
  const flat = (j * NL + (NL - 1) / 2) * PER
  if (j === 0) {
    GAP = SNOW_TO_ROOT + (g[flat + 1] + g[flat + 4]) / 2 - SKI_LIFT - HT
    AHEAD = (g[flat + 2] + g[flat + 5]) / 2
  }
  // the drop: rolled onto their edges the boots rise more than the skis' tops under them (whose low edges stay on the
  // snow), so the root comes down by the difference, none with no lean
  for (let i = 0; i < NL; i++) {
    const o = (j * NL + i) * PER
    const th = (-1 + (2 * i) / (NL - 1)) * LEAN_ROLL
    const rise = (g[o + 1] + g[o + 4] - g[flat + 1] - g[flat + 4]) / 2
    g[o + 12] = rise - (HW * Math.abs(Math.sin(th)) - (2 * HT + GAP) * (1 - Math.cos(th)))
  }
  built[j] = 1
}

/** Fills AV for this lean and crouch, read between the grid's points. */
function avatarAt(lean: number, crouch: number) {
  if (lean === avLean && crouch === avCrouch) return
  avLean = lean
  avCrouch = crouch
  const g = (grid ??= new Float32Array(NL * NC * PER))
  const fl = ((Math.min(1, Math.max(-1, lean)) + 1) / 2) * (NL - 1), fc = Math.min(1, Math.max(0, crouch)) * (NC - 1)
  const i = Math.min(NL - 2, Math.floor(fl)), j = Math.min(NC - 2, Math.floor(fc))
  if (!built[0]) solveRow(g, 0)
  if (!built[j]) solveRow(g, j)
  if (!built[j + 1]) solveRow(g, j + 1)
  const u = fl - i, w = fc - j
  const a = (j * NL + i) * PER, b = a + PER, c = a + NL * PER, d = c + PER
  for (let k = 0; k < PER; k++) AV[k] = (g[a + k] * (1 - u) + g[b + k] * u) * (1 - w) + (g[c + k] * (1 - u) + g[d + k] * u) * w
}

/**
 * How far the avatar's root comes down under SNOW_TO_ROOT at this lean and crouch (none with no lean, about 5.5 cm at
 * a full lean), so its boots stand on the skis' bindings with the skis' low edges on the snow. The ski activity draws
 * its avatar this much lower, and remoteGear finds another skier's snow from its root by adding it back.
 */
export function rootDrop(lean: number, crouch: number) {
  avatarAt(lean, crouch)
  return AV[12]
}

/**
 * Ski `side` (−1 left, 1 right) on the snow: forward is the facing laid onto the snow, and it rolls onto its edge about
 * that line with the boots, LEAN_ROLL at a full lean (a right lean puts the tops to the right). It sits under its boot
 * (across and along, as the boot spreads and leads in a lean), with its low edge on the snow. (Plain arithmetic into the
 * matrix: drawn for 48 skiers a frame, it makes no garbage.)
 */
export function skiMatrix(out: THREE.Matrix4, side: number, x: number, y: number, z: number, yaw: number, nx: number, ny: number, nz: number, lean: number, crouch: number) {
  avatarAt(lean, crouch)
  const o = side < 0 ? 0 : 3
  const th = lean * LEAN_ROLL, sn = Math.sin(th), cs = Math.cos(th)
  // up: the snow's normal; forward: the facing laid onto the snow; right = forward × up
  const nl = Math.sqrt(nx * nx + ny * ny + nz * nz)
  const ux = nx / nl, uy = ny / nl, uz = nz / nl
  const hx = -Math.sin(yaw), hz = -Math.cos(yaw), d = hx * ux + hz * uz
  let fx = hx - d * ux, fy = -d * uy, fz = hz - d * uz
  const fl = Math.sqrt(fx * fx + fy * fy + fz * fz)
  fx /= fl
  fy /= fl
  fz /= fl
  const rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux
  // the top's normal, rolled about forward (a = u cos + r sin), and the ski's across (b = forward × a = r cos − u sin)
  const ax = ux * cs + rx * sn, ay = uy * cs + ry * sn, az = uz * cs + rz * sn
  const bx = rx * cs - ux * sn, by = ry * cs - uy * sn, bz = rz * cs - uz * sn
  // the sole's middle GAP over the ski's top along its rolled normal, and AHEAD of its centre as with no lean
  const across = AV[o] - (HT + GAP) * sn, along = AV[o + 2] - AHEAD, up = SKI_LIFT + HW * Math.abs(sn) - HT * (1 - cs)
  const e = out.elements
  e[0] = bx * 0.095
  e[1] = by * 0.095
  e[2] = bz * 0.095
  e[3] = 0
  e[4] = ax * 0.035
  e[5] = ay * 0.035
  e[6] = az * 0.035
  e[7] = 0
  e[8] = -fx * SKI_LEN
  e[9] = -fy * SKI_LEN
  e[10] = -fz * SKI_LEN
  e[11] = 0
  e[12] = x + rx * across + fx * along + ux * up
  e[13] = y + ry * across + fy * along + uy * up
  e[14] = z + rz * across + fz * along + uz * up
  e[15] = 1
  return out
}

/**
 * Pole `side` from the avatar's hand back and down to the snow, tucked under the arm in a tuck. The body faces yaw,
 * upright, its root rootDrop under SNOW_TO_ROOT; (nx, ny, nz) is the snow's normal under it, which the tip doesn't go
 * through (the slope behind rises, and a lean brings the inside hand down): it swings back to rest on the snow.
 */
export function poleMatrix(out: THREE.Matrix4, side: number, x: number, y: number, z: number, yaw: number, lean: number, crouch: number, nx: number, ny: number, nz: number) {
  avatarAt(lean, crouch)
  const o = side < 0 ? 6 : 9
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
  const rx = Math.cos(yaw), rz = -Math.sin(yaw) // the body's right, flat
  const hx = rx * AV[o] + fx * AV[o + 2], hy = AV[o + 1] + SNOW_TO_ROOT - AV[12], hz = rz * AV[o] + fz * AV[o + 2]
  // down and back (behind = −forward), at phi below level
  const dUp = -0.86 + 0.6 * crouch, dBack = 0.5 + 0.45 * crouch
  let phi = Math.atan2(-dUp, dBack)
  const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
  const g = (hx * nx + hy * ny + hz * nz) / nl, b = -(fx * nx + fz * nz) / nl, c = ny / nl
  // the tip's height over the snow's plane is g + L (b cos phi − c sin phi) = g + L R cos(phi + delta)
  const L = POLE_LEN - 0.08
  if (g + L * (b * Math.cos(phi) - c * Math.sin(phi)) < 0) {
    const R = Math.sqrt(b * b + c * c)
    phi = Math.max(-0.3, Math.acos(Math.min(1, Math.max(-1, -g / (L * R)))) - Math.atan2(c, b))
  }
  const cp = Math.cos(phi), sp = Math.sin(phi)
  _a.set(-fx * cp, -sp, -fz * cp)
  _p.set(x + hx, y + hy, z + hz).addScaledVector(_a, POLE_LEN * 0.5 - 0.08)
  _q.setFromUnitVectors(Y, _a)
  _s.set(0.028, POLE_LEN, 0.028)
  return out.compose(_p, _q, _s)
}

/** A seated rider's ski `side`, hanging tips down: from the seat point (sx, sy, sz) of a rider facing `yaw`. */
export function danglingSkiMatrix(out: THREE.Matrix4, side: number, sx: number, sy: number, sz: number, yaw: number) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
  const rx = Math.cos(yaw), rz = -Math.sin(yaw)
  _p.set(sx + fx * DANGLE.ahead + rx * side * SKI_SIDE, sy - DANGLE.down, sz + fz * DANGLE.ahead + rz * side * SKI_SIDE)
  // the rider faces −z: pitching by −tilt about x puts the tips (ahead) down
  _q.setFromEuler(_e.set(-DANGLE.tilt, yaw, 0))
  _s.set(0.095, 0.035, SKI_LEN)
  return out.compose(_p, _q, _s)
}
