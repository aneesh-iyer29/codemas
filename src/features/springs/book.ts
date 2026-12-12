/**
 * The visitors' book (springs.md §7.1 and §7.2): the card's state, what E at the shrine does, and the copy. BookCard.tsx
 * draws the card as the springs feature's Hud, outside the activity shell, since the player reads it on foot. The book
 * lies at the hokora by the pond until the chimney's summit is built (sites.ts's BOOK_SITE). entry.ts registers its
 * prompt (`book.prompt()`, E: `book.press(BOOK_SITE)`) and calls `book.reset()` when the player changes; World.tsx's
 * frame calls `book.away(x, z)` and, on coming toward the shrine, `book.arrive()`.
 * - **E at the shrine:** a signed-in player not known to have signed signs (sign_book), and a toast says so; anyone
 *   else reads. The card opens at once and fills when the answer comes. A refusal that is part of play (before Day 1,
 *   no profile yet, signed out meanwhile) reads the book instead; any other failure shows "The book is resting".
 * - **Closing:** E again (the prompt says "Close the visitors' book" while the card is open), 3 m from the shrine, Esc,
 *   the close button, and the player leaving the world on foot (an activity, a window, the menu, the map or a
 *   cinematic: BookCard.tsx).
 * - **`arrive()`** reads the book in the background for a signed-in player coming to the shrine (the SQL review: read
 *   again on arrival, and use sign_book's answer; no Realtime), so the prompt already says "Read" to one who signed
 *   before.
 */
import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { kernel } from '../../activity'
import { useGame, type Toast } from '../../lib/store'
import { bookApi, type BookApi, type BookId, type BookInfo } from './api'

/** The card closes once the player is farther than this from where it was opened at the shrine (m): walking away
 *  (springs.md §3). */
export const BOOK_CLOSE_R = 3

export const BOOK_TITLE = "Visitors' book"
export const BOOK_RESTING = 'The book is resting. Try again in a moment.'
const SIGN = "Sign the visitors' book"
const READ = "Read the visitors' book"
const CLOSE = "Close the visitors' book"

const num = new Intl.NumberFormat('en-US')

/** The shrine's prompt: signing for a signed-in player who hasn't signed (or isn't known to have yet), else reading. */
export function shrinePrompt(signedIn: boolean, mine: boolean | null): string {
  return signedIn && mine !== true ? SIGN : READ
}

/** The card's lines: today, all time, and the newest signers when the book gave names (only to signed-in readers). */
export function bookLines(info: BookInfo): string[] {
  const lines = [`Signed today: ${num.format(info.today)}`, `All time: ${num.format(info.total)}`]
  if (info.recent.length) lines.push(`Recent visitors: ${info.recent.join(', ')}`)
  return lines
}

/** The toast once a signature is in. */
export function signedToast(total: number): Omit<Toast, 'id'> {
  return {
    title: "You signed the visitors' book",
    body: total <= 1 ? "You're the first to make it here." : `${num.format(total)} people have made it here.`,
    tone: 'plain',
  }
}

export interface BookCardState {
  open: boolean
  /** loading: an answer is on its way (the card shows the last one, if there is one); resting: the call failed. */
  status: 'loading' | 'ready' | 'resting'
  /** The latest answer, kept between openings. */
  info: BookInfo | null
  /** Whether this player has signed, as the latest answer said; null before an answer for them. */
  mine: boolean | null
  /** The shrine the card was opened at, for the walk-away rule. */
  at: { x: number; z: number } | null
}

export interface BookDeps {
  api: () => BookApi
  signedIn: () => boolean
  toast: (t: Omit<Toast, 'id'>) => void
  warn?: (message: string) => void
  book?: BookId
}

export interface BookCard {
  use: UseBoundStore<StoreApi<BookCardState>>
  /** The shrine's prompt now: closing while the card is open, else signing or reading. */
  prompt(): string
  /** E at the shrine at (x, z): closes an open card, else opens it and signs or reads. */
  press(at: { x: number; z: number }): void
  close(): void
  /** The player's position, now and then while the card is open: past BOOK_CLOSE_R from the shrine, it closes. */
  away(x: number, z: number): void
  /** On coming to the shrine: reads the book in the background (nothing shows) for a signed-in player, unless the card
   *  or a call is busy. */
  arrive(): void
  /** A change of player: forgets whose signature `mine` was, drops answers on their way, and closes the card. */
  reset(): void
}

/** Refusals to sign that are part of play: the card reads the book instead. */
const READ_INSTEAD = new Set(['NOT_RELEASED', 'NO_PROFILE', 'NOT_SIGNED_IN'])
const codeOf = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function bookCard(deps: BookDeps): BookCard {
  const id = deps.book ?? 'sky-bath'
  const warn = deps.warn ?? ((m: string) => console.warn(m))
  const use = create<BookCardState>(() => ({ open: false, status: 'ready', info: null, mine: null, at: null }))
  /** The latest call (an older answer doesn't fill the card), the player calls are for (reset counts it up), and how
   *  many calls are on their way. */
  let seq = 0
  let epoch = 0
  let pending = 0
  /** The call number of a signature on its way (0: none). E again waits for it rather than signing twice, which would
   *  toast twice. */
  let signing = 0

  const call = async (kind: 'read' | 'sign'): Promise<{ info: BookInfo; signed: boolean }> => {
    if (kind === 'sign') {
      try {
        return { info: await deps.api().sign(id), signed: true }
      } catch (e) {
        if (!READ_INSTEAD.has(codeOf(e))) throw e
      }
    }
    return { info: await deps.api().read(id), signed: false }
  }

  const ask = async (kind: 'read' | 'sign') => {
    const n = ++seq
    const ep = epoch
    pending++
    if (kind === 'sign') signing = n
    const got = await call(kind).catch((e: unknown) => {
      warn(`[codemas] springs: the visitors' book ${kind === 'sign' ? "didn't take the signature" : "didn't open"} (${codeOf(e)})`)
      return null
    })
    pending--
    if (signing === n) signing = 0
    // an answer about a player who has since signed out or changed is nobody's now
    if (ep !== epoch) return
    if (!got) {
      if (n === seq) use.setState({ status: 'resting' })
      return
    }
    if (got.signed) deps.toast(signedToast(got.info.total))
    if (n === seq) use.setState({ info: got.info, mine: got.info.mine, status: 'ready' })
    else if (got.signed) use.setState({ mine: true })
  }

  const close = () => {
    if (use.getState().open) use.setState({ open: false, at: null })
  }

  return {
    use,
    prompt: () => (use.getState().open ? CLOSE : shrinePrompt(deps.signedIn(), use.getState().mine)),
    press(at) {
      const s = use.getState()
      if (s.open) return close()
      use.setState({ open: true, status: 'loading', at: { x: at.x, z: at.z } })
      // a signature still on its way fills the card when it comes
      if (signing !== 0 && signing === seq) return
      void ask(deps.signedIn() && s.mine !== true ? 'sign' : 'read')
    },
    close,
    away(x, z) {
      const { open, at } = use.getState()
      if (open && at && Math.hypot(x - at.x, z - at.z) > BOOK_CLOSE_R) close()
    },
    arrive() {
      if (pending === 0 && !use.getState().open && deps.signedIn()) void ask('read')
    },
    reset() {
      epoch++
      seq++
      signing = 0
      use.setState({ open: false, status: 'ready', info: null, mine: null, at: null })
    },
  }
}

/** The page's book card, on this build's backend (api.ts). */
export const book: BookCard = bookCard({
  api: () => bookApi(),
  signedIn: () => kernel.userId() !== null,
  toast: (t) => useGame.getState().toast(t),
})
