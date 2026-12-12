/**
 * The pillar line's extras (build-castle.md P1), stepped from World.tsx's one frame hook:
 * - **Chimes.** A twinkle on each pillar landing, with `castle-chime-1..6` rising up the line.
 * - **Frost hint.** While you stand on a top, a faint dotted arc to the next one (from P6, into the hole). Off under
 *   reduced motion.
 * - **Peak moment.** Reaching P6's top swirls sparkles round you and sends `setPresenceFx('peak')`, at most once every
 *   30 s. Other players' peaks swirl round them (deduped by id and t0, and none older than 3 s).
 * All of it draws in one instanced mesh (sparkle.ts) on the glow material.
 */
import * as THREE from 'three'
import { forEachRemote, prefersReducedMotion, registerSfx, type RemotePose, setPresenceFx, sfx, worldNow } from '../../activity'
import type { Remote } from '../../lib/runtime'
import { HALL, type V3 } from '../../world/sectors/castle/hall'
import { glowMaterial } from '../../world/sectors/scatter'
import { type ClimbEvents, ClimbWatch, hintEnds, PEAK } from './climb'
import { castleToWorld, worldToCastle } from './place'
import { Sparkles } from './sparkle'

/** The eye convention: positions are the feet + 1.6 m. */
const EYE = 1.6
/** Other players' peaks show within this far of the hall's middle (castle-local). */
const MID_Z = -14.1, NEAR = 60
/** Others' peak packets fired longer ago than this (ms) are left alone: a sender's fx lasts 2 s. */
const STALE_MS = 3000

// six bell notes up a pentatonic scale, one per pillar
const NOTES = [1047, 1175, 1319, 1568, 1760, 2093]
NOTES.forEach((f, i) =>
  registerSfx(`castle-chime-${i + 1}`, (ac, out) => {
    const t = ac.currentTime
    for (const [m, g, d] of [
      [1, 0.14, 1.1],
      [2.76, 0.04, 0.5],
    ] as const) {
      const o = ac.createOscillator()
      const v = ac.createGain()
      o.frequency.value = f * m
      v.gain.setValueAtTime(0, t)
      v.gain.linearRampToValueAtTime(g, t + 0.005)
      v.gain.exponentialRampToValueAtTime(0.0001, t + d)
      o.connect(v).connect(out)
      o.start(t)
      o.stop(t + d + 0.05)
    }
  }),
)

const _a: V3 = [0, 0, 0], _b: V3 = [0, 0, 0]
const _wa = new THREE.Vector3(), _wb = new THREE.Vector3(), _c = new THREE.Vector3()

export class Extras {
  readonly sparkles: Sparkles
  /** The other players, each frame (presence's forEachRemote; tests give their own). */
  private readonly each: typeof forEachRemote
  private readonly watch = new ClimbWatch()
  private readonly ev: ClimbEvents = { on: -1, landed: -1, peak: false }
  private hint = -1
  private clock = 0
  private frame = 0
  // other players' peaks: the t0 shown for each id, and the frame each id was last seen
  private readonly peakT0 = new Map<string, number>()
  private readonly seen = new Map<string, number>()
  private readonly onRemote = (id: string, _pose: Readonly<RemotePose>, r: Readonly<Remote>) => {
    this.seen.set(id, this.frame)
    const fx = r.state.fx
    if (fx?.k !== 'peak' || this.peakT0.get(id) === fx.t0) return
    this.peakT0.set(id, fx.t0)
    // a packet held over from a while ago (its sender idle since) is no news
    if (worldNow() - fx.t0 > STALE_MS) return
    worldToCastle(r.pos.x, r.pos.y - EYE, r.pos.z, _c)
    if (_c.x * _c.x + (_c.z - MID_Z) ** 2 >= NEAR * NEAR) return
    this.sparkles.swirl(r.pos.x, r.pos.y - EYE, r.pos.z, { reduced: prefersReducedMotion() })
    this.counts.others++
    this.since = 0
  }
  /** What has fired since the page loaded (dev checks read these). */
  readonly counts = { chimes: 0, peaks: 0, others: 0 }
  /** Dev: when above 0, the sparkles stop moving this many seconds after the newest burst (for shots). */
  hold = 0
  private since = Infinity

  constructor(each: typeof forEachRemote = forEachRemote, material: THREE.Material = glowMaterial()) {
    this.each = each
    this.sparkles = new Sparkles(material)
  }

  /**
   * One frame. `feet` is castle-local (heights above the hall floor) and null while the player is out of range;
   * `eye` is player.pos.
   */
  step(dt: number, feet: V3 | null, grounded: boolean, eye: THREE.Vector3): void {
    this.clock += dt
    this.frame++
    if (!feet) {
      this.watch.reset()
      this.showHint(-1)
    } else {
      const ev = this.watch.step(feet, grounded, this.clock, this.ev)
      const reduced = prefersReducedMotion()
      const fy = eye.y - EYE
      if (ev.landed >= 0) {
        this.sparkles.twinkle(eye.x, fy, eye.z, { reduced })
        sfx(`castle-chime-${ev.landed + 1}`)
        this.counts.chimes++
        this.since = 0
      }
      if (ev.peak) {
        this.sparkles.swirl(eye.x, fy, eye.z, { reduced })
        setPresenceFx('peak')
        this.counts.peaks++
        this.since = 0
      }
      this.showHint(reduced ? -1 : ev.on)
      this.each(this.onRemote)
      // drop the remotes that have left
      if (this.frame % 600 === 0) {
        for (const [id, f] of this.seen) {
          if (this.frame - f <= 600) continue
          this.seen.delete(id)
          this.peakT0.delete(id)
        }
      }
    }
    this.since += dt
    if (!(this.hold > 0) || this.since < this.hold) this.sparkles.step(dt)
  }

  private showHint(i: number) {
    if (i === this.hint) return
    this.hint = i
    if (i < 0) return this.sparkles.path(null)
    // hall.ts heights are above the hall floor; castle-local y is above the POI's ground
    hintEnds(i, _a, _b)
    castleToWorld(_a[0], _a[1] + HALL.F, _a[2], _wa)
    castleToWorld(_b[0], _b[1] + HALL.F, _b[2], _wb)
    this.sparkles.path(_wa, _wb, i < PEAK ? 0.7 : 0.25)
  }

  dispose(): void {
    this.sparkles.dispose()
  }
}
