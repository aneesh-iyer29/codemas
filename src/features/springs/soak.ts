/**
 * The soak (springs.md §3.8; FEATURES §2.3's row: pose, pointer keep, every interrupt continue, presence event, touch
 * look, Get out, badge Soaking). You sink to the chest at a seat with your eye 0.29 m above the water, the view easing
 * in over 0.6 s along a small arc and turning to the seat's facing; the capsule stays where you stood, which is where
 * you climb out (a seat more than 4 m from it, a dev start say, lets you out at the seat's exit point instead).
 *
 * Look: ±105° around the seat's facing, pitch −0.6..+0.9, a 1.5 cm bob. Out: E, Space, any move key (once the ones
 * held on the way in are let go), Get out, the × or a second Esc; the camera eases back to the capsule (the
 * framework's 0.6 s return).
 *
 * Seat races (§3.8): the earlier t0 keeps a seat, a tie goes to the lower id. Losing one slides you over 0.6 s to the
 * nearest free seat of the same pool, or gets you out with "Someone's sitting there".
 */
import * as THREE from 'three'
import { aim, prefersReducedMotion, worldNow, wrapAngle } from '../../activity'
import type { ActivityCtx, ActivityInput, ActivityModule, ActPresence, CameraOut, ExitReason, PoseOut } from '../../activity'
import { player } from '../../lib/runtime'
import { useGame } from '../../lib/store'
import { SOAK_SEATS, seatOf, type SoakSeat } from '../../world/sectors/springs/seats'
import type { SoakParams } from './defs'
import { soakLive } from './live'
import { soakEyeY } from './presence'
import { keepsSeat, nearestFreeSeat, remoteSitters, type Sitter } from './seating'
import SoakHud from './SoakHud'
import { SOAK } from './tuning'

const EYE = 1.6
const SLIDE = 0.6
const E_GUARD = 0.3
const RACE_EVERY = 0.25
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const smooth = (u: number) => u * u * (3 - 2 * u)

const S = {
  seat: SOAK_SEATS[0] as SoakSeat,
  /** The seat a race slides you from, and how far through the slide you are (1 settled). */
  prev: null as SoakSeat | null,
  slide: 1,
  t0: 0,
  age: 0,
  raceT: 0,
  yaw: 0,
  pitch: 0,
  fromEye: new THREE.Vector3(),
  fromYaw: 0,
  fromPitch: 0,
  /** Your feet where you stood: the parked capsule, where you climb out. */
  parked: new THREE.Vector3(),
  /** A move key exits only after the ones held on the way in were let go. */
  armed: false,
  rm: false,
  me: 'local',
}
const sitters: Sitter[] = []
const taken = new Set<string>()
const at = { x: 0, z: 0, water: 0 }
const eye = new THREE.Vector3()
const look = new THREE.Vector3()
const exitFeet = new THREE.Vector3()

/** The seat a dev start without one takes: the nearest to you. */
function nearestSeat(x: number, z: number): SoakSeat {
  let best = SOAK_SEATS[0]
  let bd = Infinity
  for (const s of SOAK_SEATS) {
    const d = Math.hypot(s.x - x, s.z - z)
    if (d < bd) {
      bd = d
      best = s
    }
  }
  return best
}

/** Where the seat is now: settled, or part way through a race's slide. */
function seatNow() {
  const s = S.seat
  const p = S.prev
  if (!p || S.slide >= 1) {
    at.x = s.x
    at.z = s.z
    at.water = s.water
    return at
  }
  const e = smooth(S.slide)
  at.x = p.x + (s.x - p.x) * e
  at.z = p.z + (s.z - p.z) * e
  at.water = p.water + (s.water - p.water) * e
  return at
}

/** Someone who sat down first holds your seat: over to the nearest free one in the pool, or out. */
function race(ctx: ActivityCtx<SoakParams>) {
  remoteSitters(sitters)
  if (keepsSeat({ id: S.me, seat: S.seat.id, t0: S.t0 }, sitters)) return
  taken.clear()
  for (const s of sitters) taken.add(s.seat)
  const next = nearestFreeSeat(S.seat.pool, S.seat.x, S.seat.z, taken)
  if (!next) {
    useGame.getState().toast({ title: "Someone's sitting there", tone: 'plain' })
    ctx.end('done')
    return
  }
  S.prev = S.seat
  S.slide = 0
  S.seat = next
  S.yaw = next.yaw + clamp(wrapAngle(S.yaw - next.yaw), -SOAK.yawRange, SOAK.yawRange)
  soakLive.seat = next.id
}

const soak: ActivityModule<SoakParams> = {
  enter(ctx) {
    const p: NonNullable<SoakParams> = ctx.params ?? {}
    S.seat = seatOf(p.seat) ?? nearestSeat(player.pos.x, player.pos.z)
    S.prev = null
    S.slide = 1
    S.t0 = worldNow()
    S.age = 0
    // the first frame checks the seat at once
    S.raceT = RACE_EVERY
    S.fromEye.copy(player.pos)
    S.fromYaw = player.yaw
    S.fromPitch = player.pitch
    S.parked.set(player.pos.x, player.pos.y - EYE, player.pos.z)
    S.yaw = S.seat.yaw
    S.pitch = 0
    S.armed = false
    S.rm = prefersReducedMotion()
    S.me = useGame.getState().profile?.id ?? 'local'
    soakLive.on = true
    soakLive.seat = S.seat.id
    soakLive.t0 = S.t0
  },

  update(ctx, dt, i: Readonly<ActivityInput>) {
    S.age += dt
    // the look, around the seat's facing (pose mode turns nothing for you)
    // (the delta after the wrap: a big one in a slow frame stops at the limit instead of coming round the other side)
    const facing = S.seat.yaw
    S.yaw = facing + clamp(wrapAngle(S.yaw - facing) - i.lookDX, -SOAK.yawRange, SOAK.yawRange)
    S.pitch = clamp(S.pitch - i.lookDY, SOAK.pitchMin, SOAK.pitchMax)
    if (S.slide < 1) S.slide = Math.min(1, S.slide + dt / SLIDE)
    // out: E, Space, or a move key once the keys held on the way in are let go
    const mv = Math.hypot(i.moveX, i.moveY)
    if (!S.armed && mv < 0.1) S.armed = true
    if (S.age > E_GUARD && (i.secondaryPressed || i.primaryPressed || (S.armed && mv > 0.5))) {
      ctx.end('done')
      return
    }
    S.raceT += dt
    if (S.raceT >= RACE_EVERY) {
      S.raceT = 0
      race(ctx)
    }
  },

  pose(out: PoseOut) {
    const s = seatNow()
    // the avatar's hips at water − 0.55, so the water line meets its shoulders (as others see you)
    out.pos.set(s.x, soakEyeY(s.water), s.z)
    out.yaw = S.yaw
    out.pitch = S.pitch
    out.pose = 'soak'
    out.lean = 0
    out.crouch = 0
    out.vel.set(0, 0, 0)
    out.prop = null
  },

  camera(out: CameraOut) {
    const s = seatNow()
    eye.set(s.x, s.water + SOAK.eye, s.z)
    if (!S.rm) eye.y += SOAK.bob * Math.sin(S.age * Math.PI * 2 * SOAK.bobHz)
    // the way in: from your eye where you stood, along an arc that rises 0.25 m half way (reduced motion: a cut)
    const k = S.rm ? 1 : clamp(S.age / SOAK.easeIn, 0, 1)
    let yaw = S.yaw
    let pitch = S.pitch
    if (k < 1) {
      const e = smooth(k)
      eye.lerpVectors(S.fromEye, eye, e)
      eye.y += 0.25 * Math.sin(Math.PI * k)
      yaw = S.fromYaw + wrapAngle(S.yaw - S.fromYaw) * e
      pitch = S.fromPitch + (S.pitch - S.fromPitch) * e
    }
    const cp = Math.cos(pitch)
    look.set(eye.x - Math.sin(yaw) * cp, eye.y + Math.sin(pitch), eye.z - Math.cos(yaw) * cp)
    aim(out, eye, look)
    out.blend = 0
    out.showSelf = false
    return true
  },

  presence(out: ActPresence) {
    out.o = S.seat.id
    out.t0 = S.t0
  },

  exit(_reason: ExitReason) {
    if (!soakLive.on) return
    soakLive.on = false
    soakLive.left = worldNow()
    soakLive.lastSeat = S.seat.id
    soakLive.lastT0 = S.t0
  },

  exitPose() {
    const s = S.seat
    // near enough: out where you got in (the parked capsule)
    if (Math.hypot(S.parked.x - s.x, S.parked.z - s.z) <= SOAK.farExit && Math.abs(S.parked.y - s.water) < 3) return null
    return { pos: exitFeet.set(s.exit.x, s.exit.y, s.exit.z), yaw: S.yaw, pitch: 0 }
  },

  Hud: SoakHud,
}

export default soak

/** Dev: the soak's state. */
export function soakState() {
  return {
    on: soakLive.on,
    seat: S.seat.id,
    t0: S.t0,
    age: +S.age.toFixed(2),
    slide: +S.slide.toFixed(2),
    yaw: +S.yaw.toFixed(3),
    pitch: +S.pitch.toFixed(3),
    facing: +S.seat.yaw.toFixed(3),
    parked: [+S.parked.x.toFixed(2), +S.parked.y.toFixed(2), +S.parked.z.toFixed(2)],
  }
}
