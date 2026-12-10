/**
 * The house's front door as this player sees it (sled.md §3.9), shared by the door in the world (SledDoor.tsx, which
 * runs the latch) and the knock prompt registered at boot (entry.ts). Pure: no three, no React.
 */
import { DOOR, inInterior, PORCH } from '../../world/sectors/mill/anchors'

/**
 * The knock prompt, POI-local: on the porch 1.1 m out from the doorway, 1 m up. That keeps it more than its radius
 * + 1 m from the toy cart's hiding spot behind the front wall (`promptAudit`).
 */
export const KNOCK = { x: DOOR.x, z: DOOR.z + 1.1, y: 1.0, radius: 2.2 }

/** Each leaf's open angle (sled.md §3.8: the leaves swing inward 100° over 1.2 s). */
export const OPEN_ANGLE = (100 * Math.PI) / 180
export const SWING_S = 1.2
/** Opening behind the ride's white veil, the leaves wait this long (s) for it to lift before they swing. */
export const OPEN_WAIT = 0.35
/**
 * Opening, the doorway's shut collider stays up until the drawn leaves pass this angle, where their free edges clear
 * a walking capsule (0.76 m across) in the doorway: about 0.2 s into the swing.
 */
export const CLEAR_ANGLE = (60 * Math.PI) / 180

/**
 * `shut`: the latch (the door is closed for this player). `mounted`: the world's door exists (the knock needs it).
 * `force`: dev `__codemas.sled.door(open)`, over the day record (null follows the record). `veilUntil`: until when
 * (performance.now() ms) the ride's white veil is up after it left by the × or Esc, so an opening waits for it to lift.
 */
export const door = { shut: false, mounted: false, force: null as boolean | null, veilUntil: 0 }

/** Is POI-local (x, z) in the doorway or just by it (the wall's slab there, grown by a capsule's radius and a margin)? */
export function inDoorway(lx: number, lz: number): boolean {
  return Math.abs(lx - DOOR.x) < DOOR.width / 2 + 0.6 && lz > DOOR.z - 0.9 && lz < DOOR.z + 0.6
}

/**
 * The latch (sled.md §3.9 "When the collider is on"). It opens at once when the door is open for this player. An open
 * door shuts only while the player is out of the room by 0.5 m or more and more than 4 m from the doorway, so it never
 * closes on anyone, never shuts anyone in (at the noon roll-over someone inside keeps it open until they leave) and
 * never pushes anyone. `first`: the door has only just appeared (the world mounted with the player already close, say
 * after a teleport), so there is no swing to close on anyone: it starts shut unless they stand in the room or in the
 * doorway itself; otherwise anyone arriving next to it would find it open. `lx, lz`: the player's feet, POI-local.
 */
export function nextShut(shut: boolean, open: boolean, lx: number, lz: number, first = false): boolean {
  // never hold anyone in: someone in the room or the doorway's depth (placed there by a teleport, say) gets the door
  // open whatever the record. The margin stops short of a player outside pressed against the shut door (0.38 m out).
  if (open || inInterior(lx, lz, -0.5)) return false
  if (first) return !inDoorway(lx, lz)
  if (shut) return true
  return Math.hypot(lx - DOOR.x, lz - DOOR.z) > 4
}

/**
 * Is the door open as the ride hands back on the porch (the toast's word)? What the latch makes of it there, 1.3 m out
 * from the doorway (`nextShut` at PORCH, from the latch the ride held): open when it is open for the player (`open`:
 * the record, or dev's override), and also when the ride held it open, since the latch never shuts within 4 m. So a
 * rider who arrived earlier in the day and glides onto the porch after noon is told it's open, as it is, though the new
 * day's record has no arrival. With no door in the world (`door.mounted` false) it follows `open`.
 */
export function openOnPorch(open: boolean): boolean {
  return door.mounted ? !nextShut(door.shut, open, PORCH.x, PORCH.z) : open
}

/**
 * The door from frame to frame: the latch (`shut`); the doorway's collider (`blocked`: the shut collider across the
 * doorway, otherwise each leaf's own at its open pose); the leaves' drawn angle (`ang`, 0 shut) and their swing (`t`
 * −1 when still, `wait` before it starts); the latch's clock (`acc`); `dirty`: the leaves moved.
 */
export type DoorState = { shut: boolean; blocked: boolean; ang: number; from: number; to: number; t: number; wait: number; acc: number; dirty: boolean }

export function doorState(shut: boolean): DoorState {
  return { shut, blocked: shut, ang: shut ? 0 : OPEN_ANGLE, from: 0, to: 0, t: -1, wait: 0, acc: 0, dirty: true }
}

/**
 * One frame of the door. `latch(shut)` gives the latch's next value: it is asked four times a second, never while
 * `riding` (a ride holds the door as it was, so it opens as walking resumes on the porch). Opening, the leaves swing at
 * once, or after OPEN_WAIT while the ride's veil is up (`veiled`), and the shut collider stays until they pass
 * CLEAR_ANGLE, so nobody walks through a door still drawn shut. Closing, the shut collider is back at once (the latch
 * only shuts with the player out of the room and 4 m away) while the leaves swing to. Returns whether `blocked`
 * changed (the colliders to remount).
 */
export function stepDoor(S: DoorState, dt: number, riding: boolean, latch: (shut: boolean) => boolean, veiled: boolean): boolean {
  const was = S.blocked
  S.acc += dt
  if (S.acc >= 0.25 && !riding) {
    S.acc = 0
    const next = latch(S.shut)
    if (next !== S.shut) {
      S.shut = next
      S.from = S.ang
      S.to = next ? 0 : OPEN_ANGLE
      S.t = 0
      S.wait = !next && veiled ? OPEN_WAIT : 0
      if (next) S.blocked = true
    }
  }
  if (S.t >= 0) {
    if (S.wait > 0) S.wait = Math.max(0, S.wait - dt)
    else {
      S.t = Math.min(1, S.t + dt / SWING_S)
      S.ang = S.from + (S.to - S.from) * panelEase(S.t)
      if (S.t >= 1) S.t = -1
      S.dirty = true
    }
  }
  if (!S.shut && S.blocked && S.ang >= CLEAR_ANGLE) S.blocked = false
  return S.blocked !== was
}

/**
 * The toast as the ride hands back on the porch (sled.md §3.8): the door is open (`body`, the finish's line), unless
 * noon passed on the way down and the new day's door is shut (`open` false). `down`: the finish's short line
 * ("Down in 0:52.8.").
 */
export function arrivalToast(open: boolean, body: string, down: string): { title: string; body: string; tone: 'green' | 'plain' } {
  if (open) return { title: 'The door is open', body, tone: 'green' }
  return { title: 'A new day began on your way down', body: `Ride the red sled again to open the door for today. ${down}`, tone: 'plain' }
}

/** cubic-bezier(x1, y1, x2, y2) as an ease of x in [0, 1] (Newton steps, then bisection if they stray). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t
  const sy = (t: number) => ((ay * t + by) * t + cy) * t
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x, d = dx(t)
      if (Math.abs(e) < 1e-6 || Math.abs(d) < 1e-6) break
      t -= e / d
    }
    if (!(t >= 0 && t <= 1) || Math.abs(sx(t) - x) > 1e-4) {
      let a = 0, b = 1
      t = x
      for (let i = 0; i < 30; i++) {
        if (sx(t) < x) a = t
        else b = t
        t = (a + b) / 2
      }
    }
    return sy(t)
  }
}

/** The framework's panel ease (FEATURES §0.8), for the leaves' swing. */
export const panelEase = cubicBezier(0.32, 0.72, 0, 1)
