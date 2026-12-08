import { useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { HudSlotName } from '../../activity/types'

const slots = new Map<HudSlotName, HTMLElement>()
const subs = new Set<() => void>()
let version = 0

/** @internal ActivityHud registers each host element by name. */
export function setSlot(name: HudSlotName, el: HTMLElement | null) {
  if (el) {
    if (slots.get(name) === el) return
    slots.set(name, el)
  } else if (slots.has(name)) slots.delete(name)
  else return
  version++
  subs.forEach((f) => f())
}

const subscribe = (f: () => void) => {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}
const snapshot = () => version

/**
 * Renders children into one of the activity HUD's hosts (a portal): 'card' (bottom centre, above the hint),
 * 'card-expanded' (the capsule's expanded card), 'rail' (a left tool rail), 'dock' (a bottom dock that becomes a
 * bottom sheet on touch or below 900 px), 'panel-right', 'panel-center', and 'layer' (full screen, under the
 * controls, no pointer events unless a child asks). Hosts take no pointer events; buttons, inputs and `.act-hit`
 * elements opt in. Renders nothing while no activity HUD is mounted.
 */
export function HudSlot(p: { name: HudSlotName; children: ReactNode }): ReactNode {
  useSyncExternalStore(subscribe, snapshot, snapshot)
  const el = slots.get(p.name)
  return el ? createPortal(p.children, el) : null
}
