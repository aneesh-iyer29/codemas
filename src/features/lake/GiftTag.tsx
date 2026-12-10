/**
 * The pile's tag at the tree (fishing.md §7 "Pile tag"; build-lake change 7, the feature's Hud). Playing on foot within
 * 14 m of the trunk, the gift nearest the middle of the screen (within 5° and 9 m, picked ten times a second) gets a
 * small glass capsule after 250 ms: a dot in the catcher's coat, "Caught by frostbyte" (your own: "Your catch", as is
 * every gift in production's local mode) and "Fished up Dec 16" (golden: "Golden, fished up Dec 16"). It rides 14 px
 * above the gift's top through `style.transform` from the feature's frame loop; React renders only when the tag shows,
 * hides or changes gift. Hidden in an activity, a window, the menu, the map and cinematics.
 */
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { kernel, useActivity } from '../../activity'
import { useGame } from '../../lib/store'
import { useMenu } from '../../ui/Menu'
import { pileSlots } from './avoid'
import { camPos } from './frame'
import { pileView, view } from './pileView'
import { usePile, yourGiftsOnly } from './pileStore'
import { addTick } from './ticks'
import './gifttag.css'

type Tag = { coat: string; title: string; meta: string }

/** Shows within this distance of the trunk's axis (m). */
const NEAR_TRUNK = 14
/** A gift is a candidate within this distance of the camera (m) and this angle of the middle of the screen. */
const REACH = 9
const CONE = Math.cos((5 * Math.PI) / 180)
/** The pick runs this often (s); the tag shows once the pick has held this long (s). */
const PICK_EVERY = 0.1
const DWELL = 0.25
/** The tag's gap above the gift's top (CSS px). */
const LIFT = 14

const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })

/** The tag's lines for the gift in `slot` (fishing.md §7 copy), or null when the slot is empty. */
export function giftTag(slot: number): Tag | null {
  const g = usePile.getState().pile[slot]
  if (!g) return null
  const when = day.format(new Date(g.caughtAt))
  return {
    coat: g.coat,
    title: yourGiftsOnly() || g.userId === kernel.userId() ? 'Your catch' : `Caught by ${g.username}`,
    meta: g.golden ? `Golden, fished up ${when}` : `Fished up ${when}`,
  }
}

/** On foot in the world: no window, menu, map, cinematic or activity. */
function playing(): boolean {
  const g = useGame.getState()
  return g.phase === 'ready' && g.mode === 'play' && !g.modal && !useMenu.getState().open && !useActivity.getState().current
}

export default function GiftTag() {
  const el = useRef<HTMLDivElement>(null)
  const [tag, setTag] = useState<Tag | null>(null)
  const [on, setOn] = useState(false)

  useEffect(() => {
    const slots = pileSlots()
    const fwd = new THREE.Vector3()
    const to = new THREE.Vector3()
    const top = new THREE.Vector3()
    let wait = 0
    /** The gift the view is on (-1 none), and for how long (s). */
    let aim = -1
    let held = 0
    /** The gift whose tag shows (-1 none), and where it was last put (px). */
    let showing = -1
    let x = NaN
    let y = NaN
    const show = (slot: number) => {
      if (slot === showing) return
      showing = slot
      const t = slot >= 0 ? giftTag(slot) : null
      if (t) setTag(t)
      else showing = -1
      x = y = NaN
      setOn(showing >= 0)
    }
    const offTick = addTick((dt) => {
      const cam = view.camera
      const { heights, shown } = pileView
      if (!cam || !heights || !shown || !playing() || camPos.x * camPos.x + camPos.z * camPos.z > NEAR_TRUNK * NEAR_TRUNK) {
        aim = -1
        held = 0
        wait = 0
        show(-1)
        return
      }
      wait -= dt
      if (wait <= 0) {
        wait = PICK_EVERY
        cam.getWorldDirection(fwd)
        const pile = usePile.getState().pile
        let best = -1
        let bestCos = CONE
        for (let k = 0; k < slots.length; k++) {
          const s = slots[k]
          if (!shown[s.i] || !pile[s.i]) continue
          to.set(s.x - camPos.x, heights[s.i] + s.h / 2 - camPos.y, s.z - camPos.z)
          const d = to.length()
          if (d > REACH || d < 0.01) continue
          const c = to.dot(fwd) / d
          if (c > bestCos) {
            bestCos = c
            best = s.i
          }
        }
        if (best !== aim) {
          aim = best
          held = 0
          if (showing !== aim) show(-1)
        }
      }
      if (aim < 0) return
      held += dt
      if (held >= DWELL) show(aim)
      const node = el.current
      if (showing < 0 || !node) return
      const s = slots[showing]
      top.set(s.x, heights[showing] + s.h, s.z).project(cam)
      // behind the camera
      if (top.z > 1) return show(-1)
      const nx = ((top.x + 1) / 2) * view.w
      const ny = ((1 - top.y) / 2) * view.h - LIFT
      // (written as "not within" so the first frame, when x and y are NaN, writes too)
      if (!(Math.abs(nx - x) <= 0.25 && Math.abs(ny - y) <= 0.25)) {
        x = nx
        y = ny
        node.style.transform = `translate3d(${nx.toFixed(1)}px, ${ny.toFixed(1)}px, 0) translate(-50%, -100%)`
      }
    })
    // a catch can take the shown gift's place under the tag: keep its lines current
    const offPile = usePile.subscribe((s, prev) => {
      if (showing < 0 || s.pile[showing] === prev.pile[showing]) return
      const t = giftTag(showing)
      if (t) setTag(t)
      else show(-1)
    })
    return () => {
      offTick()
      offPile()
    }
  }, [])

  return (
    <div ref={el} className={`gift-tag lg lg-capsule${on ? ' is-on' : ''}`} aria-hidden>
      {tag && (
        <>
          <span className="gift-tag-dot" style={{ background: tag.coat }} />
          <span>
            <span className="gift-tag-title">{tag.title}</span>
            <span className="gift-tag-meta">{tag.meta}</span>
          </span>
        </>
      )}
    </div>
  )
}
