/**
 * What the train's card shows, and what its buttons ask for. The activity writes the card (only when something on it
 * changes: a phase, a choice, a countdown's whole second) and reads the intents once a frame in `update`, so no body
 * or camera ever moves from a DOM handler (FEATURES §2.8).
 */
import { create } from 'zustand'

export type Phase = 'pick' | 'wait' | 'board' | 'ride' | 'alight' | 'leaving'
export type View = 'seat' | 'balcony' | 'footplate'
export const VIEWS: readonly View[] = ['seat', 'balcony', 'footplate']

export interface CardRow {
  j: number
  name: string
  /** The site's name, once discovered. */
  site: string | null
  /** "3:05", or "Now" for the stop the train stands at. */
  time: string
  now: boolean
}

export interface Card {
  phase: Phase
  /** Newsreader title: "Choose a stop" on the platform, the train's name aboard. */
  title: string
  /** The status line (announced politely when its stop or state changes). */
  status: string
  /** The stop key for the live region: changes when the stop or the state does, not every second. */
  statusKey: string
  rows: CardRow[]
  chosen: number
  /** Aboard: the stop list is open. On the platform it always shows while choosing. */
  listOpen: boolean
  /** "Skip the wait" is offered (on the platform, the next train more than 20 s off). */
  skipWait: boolean
  /** Aboard: "Get off at X" (pressed while armed) or "Get off here". */
  primary: { label: string; pressed: boolean } | null
  /** Aboard: "Skip to X" (F). */
  skip: string | null
  /** The 1.5 s auto-alight window: "Stay on". */
  stayOn: boolean
  view: View
  /** Before launch: the picker is shut and says when trains start. */
  locked: string | null
  /** The hint line under the buttons ("Drag to look around. Press V to change view."). */
  hint: string | null
}

export const EMPTY_CARD: Card = {
  phase: 'pick',
  title: 'Choose a stop',
  status: '',
  statusKey: '',
  rows: [],
  chosen: -1,
  listOpen: false,
  skipWait: false,
  primary: null,
  skip: null,
  stayOn: false,
  view: 'seat',
  locked: null,
  hint: null,
}

export const useCard = create<Card>(() => EMPTY_CARD)

export type Intent =
  | { t: 'pick'; j: number }
  | { t: 'change' }
  | { t: 'skipWait' }
  | { t: 'primary' }
  | { t: 'skip' }
  | { t: 'stay' }
  | { t: 'list' }
  | { t: 'view' }

const queue: Intent[] = []
/** From a card button: done at the top of the next frame. */
export function intent(i: Intent) {
  if (queue.length < 8) queue.push(i)
}
/** The activity's update: the next intent, or undefined. */
export function nextIntent(): Intent | undefined {
  return queue.shift()
}
export function clearIntents() {
  queue.length = 0
}
