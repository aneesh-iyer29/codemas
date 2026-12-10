/**
 * The skier (ski.md §3.3–3.8): one fixed 1/120 s substep of a custom integrator on the analytic ride surface.
 * Gravity along the snow, steering that carves or skids, snow friction, drag and a soft speed governor per zone,
 * tuck, pole push, plough and hockey stop, pops and ballistic air, clean, rough and crash landings, obstacle
 * bumps and tumbles, and the assists that carry skiers home along the flat. Pure and allocation-free: node runs it
 * in scripts/ski-sim.mjs, the activity runs it in update() through a Substepper.
 */
import { sampleSurface, surfaceCurvature, surfaceHeight, type SurfaceSample } from './surface'
import { newZone, zoneAt, type ZoneSample } from './zones'
import { SKI } from './tuning'

/** One frame's controls. steer: +1 = right; throttle: +1 = W (tuck / pole), −1 = S (plough / hockey stop). */
export type SkiInput = { steer: number; throttle: number; pop: boolean; crouch: boolean }

/** An obstacle sweep: a ball of radius `SKI.hit.radius` from (x, y, z) along (dx, dy, dz). */
export type CastHit = { toi: number; nx: number; ny: number; nz: number }
export type Caster = (x: number, y: number, z: number, dx: number, dy: number, dz: number, out: CastHit) => boolean

/** Events, OR-ed into `state.ev` by each substep (the caller clears it). */
export const EV = { takeoff: 1, land: 2, rough: 4, crash: 8, bump: 16, slide: 32, recover: 64, pop: 128, skid: 256 } as const

export type SkiState = {
  /** feet position and velocity */
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  /** facing (forward = (−sin yaw, 0, −cos yaw)) */
  yaw: number
  grounded: boolean
  /** seconds in the air, of wobble left (steering weak), of tumbling left */
  air: number
  wobble: number
  tumble: number
  /** visual: crouch 0..1, lean −1..1 (+ = right), and the stance */
  crouch: number
  lean: number
  tuck: boolean
  /** 0 none, 1 plough, 2 hockey stop */
  brake: 0 | 1 | 2
  /** seconds since steering input */
  idle: number
  popCool: number
  /** the governor's cap now (lowered gently toward a slower zone's) */
  capEff: number
  speed: number
  ev: number
  crashes: number
  /** forced to a stop (leaving Pine Peak): the hockey stop whatever the input */
  forceStop: boolean
  /** substeps in a row the sweep found us already touching something, and seconds left of ignoring obstacles (to get out of one) */
  stuck: number
  ghost: number
  zone: ZoneSample
  surf: SurfaceSample
  hit: CastHit
}

export function createSki(x: number, z: number, yaw: number, speed: number): SkiState {
  const surf = sampleSurface(x, z, { h: 0, nx: 0, ny: 1, nz: 0 })
  const zone = zoneAt(x, z, newZone())
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
  return {
    x, y: surf.h, z, vx: fx * speed, vy: 0, vz: fz * speed, yaw,
    grounded: true, air: 0, wobble: 0, tumble: 0, crouch: 0, lean: 0, tuck: false, brake: 0, idle: 1, popCool: 0,
    capEff: zone.cap, speed, ev: 0, crashes: 0, forceStop: false, stuck: 0, ghost: 0, zone, surf, hit: { toi: 1, nx: 0, ny: 0, nz: 0 },
  }
}

/** Puts the skier at a point, standing still (recovery, unload). */
export function placeSki(s: SkiState, x: number, z: number, yaw: number, speed = 0) {
  s.x = x
  s.z = z
  s.y = surfaceHeight(x, z)
  s.yaw = yaw
  s.vx = -Math.sin(yaw) * speed
  s.vy = 0
  s.vz = -Math.cos(yaw) * speed
  s.grounded = true
  s.air = 0
  s.tumble = 0
  s.wobble = 0
  s.speed = speed
  s.stuck = 0
  s.ghost = 0.3
  zoneAt(x, z, s.zone)
  s.capEff = s.zone.cap
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const wrap = (a: number) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI))
const yawOf = (dx: number, dz: number) => Math.atan2(-dx, -dz)

/** One substep of length dt. `cast` sweeps for obstacles (none in the sim). */
export function stepSki(s: SkiState, inp: SkiInput, dt: number, cast?: Caster) {
  const Z = zoneAt(s.x, s.z, s.zone)
  s.popCool = Math.max(0, s.popCool - dt)
  s.wobble = Math.max(0, s.wobble - dt)
  s.crouch += ((inp.crouch ? 1 : 0) - s.crouch) * Math.min(1, dt * 12)
  s.idle = Math.abs(inp.steer) > 0.05 ? 0 : s.idle + dt
  // the governor's cap: up at once, down gently
  s.capEff = Z.cap >= s.capEff ? Z.cap : Math.max(Z.cap, s.capEff - SKI.capDrop * dt)

  if (s.tumble > 0) tumbleStep(s, dt, cast)
  else if (s.grounded) groundStep(s, inp, dt, Z, cast)
  else airStep(s, inp, dt, cast)

  let v2 = s.vx * s.vx + s.vy * s.vy + s.vz * s.vz
  if (v2 > SKI.hardMax * SKI.hardMax) {
    const k = SKI.hardMax / Math.sqrt(v2)
    s.vx *= k
    s.vy *= k
    s.vz *= k
    v2 = SKI.hardMax * SKI.hardMax
  }
  s.speed = Math.sqrt(v2)
}

function groundStep(s: SkiState, inp: SkiInput, dt: number, Z: ZoneSample, cast?: Caster) {
  const g = SKI.g
  const S = sampleSurface(s.x, s.z, s.surf)
  const nx = S.nx, ny = S.ny, nz = S.nz
  let vx = s.vx, vy = s.vy, vz = s.vz
  // keep the velocity in the surface plane
  const vn0 = vx * nx + vy * ny + vz * nz
  vx -= vn0 * nx
  vy -= vn0 * ny
  vz -= vn0 * nz
  let speed = Math.sqrt(vx * vx + vy * vy + vz * vz)

  // gravity along the snow (the fall line); the zone's extra pull comes in above walking pace, so a skier who
  // stops still holds an edge on the real slope
  const gp = g * (1 + (Z.pull - 1) * clamp((speed - 1) / 3, 0, 1))
  let ax = gp * ny * nx, ay = gp * (ny * ny - 1), az = gp * ny * nz

  // forward and side on the snow
  let fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw)
  const fd = fx * nx + fz * nz
  fx -= fd * nx
  let fy = -fd * ny
  fz -= fd * nz
  const fl = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1
  fx /= fl
  fy /= fl
  fz /= fl
  // side = f × n (points to the skier's right)
  const sx = fy * nz - fz * ny, sy = fz * nx - fx * nz, sz = fx * ny - fy * nx

  // stance: W tucks at speed (poles below), S ploughs slow or hockey-stops fast
  const braking = s.forceStop || inp.throttle < -0.2
  s.tuck = !braking && inp.throttle > 0.2 && speed >= SKI.tuckAbove
  s.brake = braking ? (speed >= SKI.brake.skidAbove ? 2 : 1) : 0
  if (s.brake === 2) s.ev |= EV.skid

  // steering: slower when fast, in a tuck or wobbling; none while hockey-stopping
  if (!s.forceStop) {
    const rate = (SKI.steer.rate / (1 + speed / SKI.steer.falloff)) * (s.tuck ? SKI.steer.tuck : 1) * (s.wobble > 0 ? SKI.steer.wobble : 1)
    s.yaw = wrap(s.yaw - inp.steer * rate * dt)
  }
  s.lean += (clamp(inp.steer * Math.min(1, speed / 8), -1, 1) - s.lean) * Math.min(1, dt * 6)

  const vf = vx * fx + vy * fy + vz * fz
  // never slide backward: below walking pace the skis pivot to follow the motion; at a standstill facing uphill
  // they kick-turn across the slope
  if (vf < 0 && speed > 0.3) {
    const target = yawOf(vx, vz)
    s.yaw = wrap(s.yaw + clamp(wrap(target - s.yaw), -4 * dt, 4 * dt))
  } else if (speed < 0.5) {
    const hl = Math.hypot(nx, nz)
    if (hl > 0.03) {
      const fall = yawOf(nx, nz)
      const d = wrap(s.yaw - fall)
      if (Math.abs(d) > (100 * Math.PI) / 180) {
        const across = fall + Math.sign(d) * (Math.PI / 2)
        s.yaw = wrap(s.yaw + clamp(wrap(across - s.yaw), -1.5 * dt, 1.5 * dt))
      }
    }
  }

  // edge grip: remove sideways speed up to grip·n_y·dt; carving returns most of it forward, skidding loses it
  const vs = vx * sx + vy * sy + vz * sz
  const lim = Z.grip * ny * dt
  const dvs = clamp(vs, -lim, lim)
  vx -= dvs * sx
  vy -= dvs * sy
  vz -= dvs * sz
  const beta = Math.atan2(Math.abs(vs), Math.max(0.01, Math.abs(vf)))
  const C = SKI.carve
  const eta = beta < C.beta0 ? C.eta : Math.max(0, C.eta * (1 - (beta - C.beta0) / (C.beta1 - C.beta0)))
  // (η of the sideways energy taken goes into forward speed: a carve keeps its speed, a skid scrubs it)
  const lost = vs * vs - (vs - dvs) * (vs - dvs)
  if (lost > 0) {
    const vf2 = Math.sqrt(vf * vf + eta * lost) * (vf >= 0 ? 1 : -1)
    const back = vf2 - vf
    vx += back * fx
    vy += back * fy
    vz += back * fz
  }

  // pole push (W below tuck speed on gentle snow)
  if (!braking && inp.throttle > 0.2 && speed < SKI.push.below && ny > Math.cos(SKI.push.maxSlope)) {
    const p = SKI.push.accel * (1 - speed / SKI.push.below)
    ax += p * fx
    ay += p * fy
    az += p * fz
  }

  // the virtual glide: on the flat way home, top the real grade along (gx, gz) up to the virtual one
  if (Z.glide > 0) {
    const vu = vx * Z.gx + vz * Z.gz
    const facing = fx * Z.gx + fz * Z.gz
    if (vu > 0 || (speed < 0.5 && facing > 0.3)) {
      const grade = (nx * Z.gx + nz * Z.gz) / ny // the real downhill grade along u
      const a = g * (Z.glide - Math.max(0, grade))
      if (a > 0) {
        // along u, in the surface plane
        let ux = Z.gx, uy = 0, uz = Z.gz
        const ud = ux * nx + uz * nz
        ux -= ud * nx
        uy -= ud * ny
        uz -= ud * nz
        const ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1
        ax += (a * ux) / ul
        ay += (a * uy) / ul
        az += (a * uz) / ul
      }
    }
  }

  // lane assist: after a moment without steering, line up with the lane and drift to its centre
  if (Z.lane > 0 && s.idle >= SKI.laneAssist.idle && !s.forceStop) {
    const tgt = yawOf(Z.gx, Z.gz)
    const d = wrap(tgt - s.yaw)
    if (Math.abs(d) < Math.PI / 2) s.yaw = wrap(s.yaw + Math.sign(d) * Math.min(Math.abs(d), SKI.laneAssist.yawRate * Z.lane * dt))
    const c = -SKI.laneAssist.centre * Z.lane * clamp(Z.lat / 6, -1, 1)
    ax += c * Z.lx
    az += c * Z.lz
  }

  // resistances along −v̂: snow friction, drag, the governor, the hockey stop
  speed = Math.sqrt(vx * vx + vy * vy + vz * vz)
  let mu = Z.mu
  if (Z.mogul > 0) mu += Z.mogul * (SKI.mogulMu.upright + (SKI.mogulMu.crouched - SKI.mogulMu.upright) * s.crouch)
  if (s.brake === 1) mu += SKI.brake.ploughMu
  const k = (s.tuck ? SKI.drag.tuck : SKI.drag.upright) + Z.powder * SKI.drag.powder
  const cap = s.capEff + (s.tuck ? SKI.tuckCapBonus : 0)
  let res = mu * g * ny + k * speed * speed
  if (speed > cap) res += SKI.capK * (speed - cap) * (speed - cap)
  if (s.brake === 2) res += SKI.brake.skidDecel
  if (s.forceStop && s.brake === 1) res += SKI.brake.skidDecel * 0.6

  // edge hold (ski.md §3.3): nearly stopped with no push, or braking, the edges park the skis on slopes up to ~19°;
  // W sets off again (after a recovery too, so nobody slides away before they're ready), and a hop still goes
  if (speed < 0.3 && (inp.throttle <= 0.2 || braking) && !(inp.pop && s.popCool <= 0) && Math.sqrt(1 - ny * ny) < SKI.brake.holdMu * ny) {
    s.vx = s.vy = s.vz = 0
    s.y = surfaceHeight(s.x, s.z)
    return
  }

  vx += ax * dt
  vy += ay * dt
  vz += az * dt
  const sp = Math.sqrt(vx * vx + vy * vy + vz * vz)
  if (sp > 1e-6) {
    const dv = Math.min(res * dt, sp)
    vx -= (vx / sp) * dv
    vy -= (vy / sp) * dv
    vz -= (vz / sp) * dv
  }

  // pop (Space): a hop off the snow
  if (inp.pop && s.popCool <= 0) {
    vx += nx * SKI.pop.up
    vy += ny * SKI.pop.up
    vz += nz * SKI.pop.up
    s.popCool = SKI.pop.cooldown
    s.ev |= EV.pop | EV.takeoff
    s.vx = vx
    s.vy = vy
    s.vz = vz
    s.grounded = false
    s.air = 0
    move(s, dt, cast)
    return
  }

  s.vx = vx
  s.vy = vy
  s.vz = vz
  if (!move(s, dt, cast)) return

  const h = surfaceHeight(s.x, s.z)
  // more than SKI.step up in one substep is a kicker's side under the hip cast's reach (half a metre), not snow to
  // ride up onto: step back and bounce off it as off a wall, facing down the rise
  if (h - s.y > SKI.step) {
    s.x -= s.vx * dt
    s.y -= s.vy * dt
    s.z -= s.vz * dt
    const e = 0.3
    const wx = surfaceHeight(s.x - e, s.z) - surfaceHeight(s.x + e, s.z), wz = surfaceHeight(s.x, s.z - e) - surfaceHeight(s.x, s.z + e)
    const wl = Math.hypot(wx, wz)
    // (a face it can't make out: straight back along the path)
    const back = Math.hypot(s.vx, s.vz) || 1
    if (wl > 1e-6) hitWall(s, wx / wl, wz / wl)
    else hitWall(s, -s.vx / back, -s.vz / back)
    s.y = surfaceHeight(s.x, s.z)
    return
  }

  // stay on the snow, or take off over a lip or a crest that falls away faster than gravity
  let off = s.y - h > SKI.takeoffGap
  const hv = Math.hypot(s.vx, s.vz)
  if (!off && hv > SKI.crestAbove) {
    const ux = s.vx / hv, uz = s.vz / hv
    const kappa = surfaceCurvature(s.x, s.z, ux, uz)
    // only where one more substep of flight would clear the snow: the curvature's ±0.75 m stencil reaches onto a
    // kicker (and past its lip) while the snow under the skis is still rising, and took off there for a substep
    if (kappa * hv * hv < -g * ny && s.y + s.vy * dt - 0.5 * g * dt * dt > surfaceHeight(s.x + s.vx * dt, s.z + s.vz * dt)) off = true
  }
  if (off) {
    s.grounded = false
    s.air = 0
    s.ev |= EV.takeoff
    return
  }
  s.y = h
  const S2 = sampleSurface(s.x, s.z, s.surf)
  const vn = s.vx * S2.nx + s.vy * S2.ny + s.vz * S2.nz
  if (vn < 0) {
    s.vx -= vn * S2.nx
    s.vy -= vn * S2.ny
    s.vz -= vn * S2.nz
  }
}

function airStep(s: SkiState, inp: SkiInput, dt: number, cast?: Caster) {
  const g = SKI.g
  s.air += dt
  s.vy -= g * dt
  const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz)
  const k = SKI.drag.upright * sp * dt
  s.vx -= s.vx * k
  s.vy -= s.vy * k
  s.vz -= s.vz * k
  s.yaw = wrap(s.yaw - inp.steer * SKI.steer.air * dt)
  s.lean += (0 - s.lean) * Math.min(1, dt * 4)
  if (!move(s, dt, cast)) return
  const h = surfaceHeight(s.x, s.z)
  if (s.y <= h) land(s, h)
}

/** Landing (ski.md §3.6): clean, rough or a crash, by the speed into the snow and the slip angle. */
function land(s: SkiState, h: number) {
  const S = sampleSurface(s.x, s.z, s.surf)
  const vN = -(s.vx * S.nx + s.vy * S.ny + s.vz * S.nz)
  const hv = Math.hypot(s.vx, s.vz)
  const slip = hv > 0.5 ? Math.abs(wrap(yawOf(s.vx, s.vz) - s.yaw)) : 0
  const L = SKI.land
  const mul = 1 + (L.crouchMul - 1) * s.crouch
  s.y = h
  s.grounded = true
  s.ev |= EV.land
  // velocity onto the snow
  if (vN > 0) {
    s.vx += vN * S.nx
    s.vy += vN * S.ny
    s.vz += vN * S.nz
  }
  if (vN >= L.crash * mul || (slip > L.slip && hv > L.slipAbove)) {
    crash(s)
    return
  }
  if (vN >= L.rough * mul) {
    s.vx *= L.roughKeep
    s.vy *= L.roughKeep
    s.vz *= L.roughKeep
    s.wobble = Math.max(s.wobble, L.wobble)
    s.ev |= EV.rough
    return
  }
  const keep = 1 - L.loss * Math.max(0, vN)
  s.vx *= keep
  s.vy *= keep
  s.vz *= keep
}

function crash(s: SkiState) {
  s.tumble = SKI.tumble.time
  s.crashes++
  s.ev |= EV.crash
  s.tuck = false
  s.brake = 0
}

/** Tumbling: sliding on the snow with heavy friction, no control; then back on your skis facing downhill. */
function tumbleStep(s: SkiState, dt: number, cast?: Caster) {
  const g = SKI.g
  s.tumble -= dt
  if (!s.grounded) {
    s.vy -= g * dt
    if (move(s, dt, cast)) {
      const h = surfaceHeight(s.x, s.z)
      if (s.y <= h) {
        s.y = h
        s.grounded = true
      }
    }
  } else {
    const S = sampleSurface(s.x, s.z, s.surf)
    const ax = g * S.ny * S.nx, ay = g * (S.ny * S.ny - 1), az = g * S.ny * S.nz
    let vx = s.vx + ax * dt, vy = s.vy + ay * dt, vz = s.vz + az * dt
    const sp = Math.sqrt(vx * vx + vy * vy + vz * vz)
    if (sp > 1e-6) {
      const dv = Math.min((SKI.tumble.mu * g * S.ny + SKI.drag.upright * sp * sp) * dt, sp)
      vx -= (vx / sp) * dv
      vy -= (vy / sp) * dv
      vz -= (vz / sp) * dv
    }
    s.vx = vx
    s.vy = vy
    s.vz = vz
    if (move(s, dt, cast)) {
      s.y = surfaceHeight(s.x, s.z)
      const S2 = sampleSurface(s.x, s.z, s.surf)
      const vn = s.vx * S2.nx + s.vy * S2.ny + s.vz * S2.nz
      s.vx -= vn * S2.nx
      s.vy -= vn * S2.ny
      s.vz -= vn * S2.nz
    }
  }
  if (s.tumble <= 0) {
    // back on your skis, standing, facing down the fall line
    s.tumble = 0
    const S = sampleSurface(s.x, s.z, s.surf)
    if (Math.hypot(S.nx, S.nz) > 0.03) s.yaw = yawOf(S.nx, S.nz)
    s.vx = s.vy = s.vz = 0
    s.grounded = true
    s.y = surfaceHeight(s.x, s.z)
    s.ev |= EV.recover
  }
}

/**
 * Moves by v·dt, sweeping for obstacles first: a glancing touch slides along, a firmer one bumps (speed ×0.6, a
 * wobble), a square hit at 7 m/s or more tumbles. Returns false when an obstacle stopped the move short.
 */
const _slide: CastHit = { toi: 1, nx: 0, ny: 0, nz: 0 }

/**
 * Meets a wall whose face points (nx, nz) (horizontal, unit): the speed into it goes, and by how much that was the skier
 * crashes, bumps off (keeping bumpKeep of their speed, wobbling) or slides along it.
 */
function hitWall(s: SkiState, nx: number, nz: number) {
  const vN = -(s.vx * nx + s.vz * nz)
  if (vN <= 0) return
  s.vx += vN * nx
  s.vz += vN * nz
  if (s.tumble > 0) {
    // already tumbling: slide
  } else if (vN >= SKI.hit.crash) {
    crash(s)
  } else if (vN >= SKI.hit.slide) {
    s.vx *= SKI.hit.bumpKeep
    s.vy *= SKI.hit.bumpKeep
    s.vz *= SKI.hit.bumpKeep
    s.wobble = Math.max(s.wobble, SKI.hit.wobble)
    s.ev |= EV.bump
  } else s.ev |= EV.slide
}

function move(s: SkiState, dt: number, cast?: Caster): boolean {
  const dx = s.vx * dt, dy = s.vy * dt, dz = s.vz * dt
  if (s.ghost > 0) s.ghost = Math.max(0, s.ghost - dt)
  else if (cast && s.speed > 1) {
    const H = s.hit
    if (cast(s.x, s.y + SKI.hit.hip, s.z, dx, dy, dz, H)) {
      // already inside something (a placement, a recovery): after a few substeps, ignore obstacles long enough to leave
      if (H.toi < 1e-3 && ++s.stuck >= 4) {
        s.stuck = 0
        s.ghost = 0.3
      }
      const t = Math.max(0, H.toi - 0.02)
      s.x += dx * t
      s.y += dy * t
      s.z += dz * t
      // the hit normal, horizontal (posts and walls); a flat or missing one pushes back along our own path
      let nx = H.nx, nz = H.nz
      let hl = Math.hypot(nx, nz)
      if (hl < 0.3) {
        nx = -s.vx
        nz = -s.vz
        hl = Math.hypot(nx, nz) || 1
      }
      hitWall(s, nx / hl, nz / hl)
      // the rest of the step slides along the obstacle (a skier brushing a fence keeps going), if that way is clear
      const rest = 1 - t
      const rx = s.vx * dt * rest, ry = s.vy * dt * rest, rz = s.vz * dt * rest
      if (rx * rx + rz * rz > 1e-8 && !cast(s.x, s.y + SKI.hit.hip, s.z, rx, ry, rz, _slide)) {
        s.x += rx
        s.y += ry
        s.z += rz
      }
      if (s.grounded) s.y = surfaceHeight(s.x, s.z)
      return false
    }
  }
  s.stuck = 0
  s.x += dx
  s.y += dy
  s.z += dz
  return true
}
