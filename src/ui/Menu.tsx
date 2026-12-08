import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { backend } from '../lib/backend'
import { SOUND_ENABLED, startAudio } from '../lib/audio'
import { formatCountdown, useClock } from '../lib/clock'
import { currentDay, DAY_COUNT, nextRelease, REFERENCE_PDF } from '../lib/config'
import { useGame } from '../lib/store'
import { CheckGlyph, DocGlyph, HelpGlyph, MapGlyph, MenuGlyph, SignOutGlyph, SpeakerGlyph, TrophyGlyph } from './icons'

/**
 * The one control on screen while playing: a glass capsule at the top right that opens an anchored glass panel
 * with the day, your score, and everything else (map, leaderboard, help, profile, sign out).
 */
type MenuState = { open: boolean; focus: 'menu' | 'first' }
export const useMenu = create<MenuState>(() => ({ open: false, focus: 'menu' }))

/**
 * Where focus goes when the menu closes. Only a menu opened from its button with the keyboard hands focus back to
 * the button; otherwise it goes back to the page, so Space and the arrow keys go to the game again.
 */
let returnFocusTo: HTMLElement | null = null

/**
 * Opens the menu, unless something else has the screen (a window, the cinematic, sign-in, the loader) or the mouse
 * is captured, when every key belongs to the game. `focus` says where keyboard focus lands: the menu itself (opened
 * by a click) or its first item. `from` is the button, when the keyboard opened the menu from it.
 */
export function openMenu(focus: MenuState['focus'] = 'menu', from: HTMLElement | null = null) {
  const g = useGame.getState()
  if (g.phase !== 'ready' || !g.worldReady || g.modal || g.mode === 'cinematic' || g.locked || document.pointerLockElement) return
  returnFocusTo = from
  useMenu.setState({ open: true, focus })
}

/** Closes the menu. If focus was inside it, focus goes back where it came from before anything else runs. */
export function closeMenu() {
  if (!useMenu.getState().open) return
  const active = document.activeElement as HTMLElement | null
  if (active?.closest('.menu-panel')) {
    if (returnFocusTo?.isConnected) returnFocusTo.focus({ preventScroll: true })
    else active.blur()
  }
  returnFocusTo = null
  useMenu.setState({ open: false })
}

/** Captures the mouse and starts play (it needs a click or a key press to be allowed). */
export function requestPlay() {
  const canvas = document.querySelector<HTMLCanvasElement>('#world canvas')
  startAudio(useGame.getState().muted)
  // a focused HUD control would otherwise catch Space (jump) and Enter while playing
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  void canvas?.requestPointerLock()?.catch?.(() => {})
}

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Eats the click that ends a press, so the press that closed the menu doesn't also act on what's under it. */
function swallowNextClick() {
  const stop = (e: Event) => {
    e.stopPropagation()
    e.preventDefault()
    done()
  }
  const done = () => {
    document.removeEventListener('click', stop, true)
    clearTimeout(timer)
  }
  const timer = setTimeout(done, 800)
  document.addEventListener('click', stop, true)
}

type Item = {
  id: string
  label: string
  icon: React.ReactNode
  shortcut?: string
  detail?: string
  checked?: boolean
  href?: string
  run?: () => void
}

function MenuStatus() {
  const date = useClock(1)
  const solves = useGame((s) => s.solves)
  const remoteCount = useGame((s) => s.remoteCount)
  const day = currentDay(date)
  const next = nextRelease(date)
  const total = Object.values(solves).reduce((a, s) => a + s.score, 0)
  return (
    <div className="menu-status" id="menu-status">
      <div className="menu-day">{day ? `Day ${day} of ${DAY_COUNT}` : 'Starts Dec 14'}</div>
      <div className="menu-next">
        {next ? `Day ${next.day} unwraps in ${formatCountdown(next.at.getTime() - date.getTime())}` : 'All twelve days are out'}
      </div>
      <dl className="menu-stats">
        <div>
          <dt>Points</dt>
          <dd>{total.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Solved</dt>
          <dd>
            {Object.keys(solves).length}/{DAY_COUNT}
          </dd>
        </div>
        <div>
          <dt>Online</dt>
          <dd>{remoteCount + 1}</dd>
        </div>
      </dl>
    </div>
  )
}

export function Menu() {
  const open = useMenu((s) => s.open)
  const focusTarget = useMenu((s) => s.focus)
  const profile = useGame((s) => s.profile)
  const mode = useGame((s) => s.mode)
  const muted = useGame((s) => s.muted)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  // stay mounted for the closing animation
  const [rendered, setRendered] = useState(open)
  if (open && !rendered) setRendered(true)
  useEffect(() => {
    if (open) return
    const t = setTimeout(() => setRendered(false), reducedMotion() ? 0 : 160)
    return () => clearTimeout(t)
  }, [open])

  const items = (): HTMLElement[] => [...(listRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]

  // focus moves into the menu when it opens (closeMenu hands it back)
  useEffect(() => {
    if (!open) return
    const target = focusTarget === 'first' ? items()[0] : listRef.current
    target?.focus({ preventScroll: true })
  }, [open, focusTarget])

  // a press outside closes the menu and does nothing else: the first click only dismisses it
  useEffect(() => {
    if (!open) return
    const inside = (t: EventTarget | null) => t instanceof Node && (panelRef.current?.contains(t) || buttonRef.current?.contains(t))
    const onDown = (e: PointerEvent) => {
      if (inside(e.target)) return
      // a right or middle press never ends in a click, so there's nothing to swallow: it only closes the menu
      if (e.button !== 0) return closeMenu()
      e.stopPropagation()
      e.preventDefault()
      swallowNextClick()
      closeMenu()
    }
    const onBlur = () => closeMenu()
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [open])

  if (!profile) return null

  const choose = (item: Item) => {
    closeMenu() // hands focus back first, so a window the item opens returns it to the same place when it closes
    item.run?.()
  }

  const st = () => useGame.getState()
  const list: (Item | 'sep')[] = [
    {
      id: 'map',
      label: 'Map',
      icon: <MapGlyph size={16} />,
      shortcut: 'M',
      checked: mode === 'map',
      run: () => {
        if (st().mode === 'map') {
          st().setMode('play')
          requestPlay()
        } else {
          document.exitPointerLock()
          st().setMode('map')
        }
      },
    },
    { id: 'leaderboard', label: 'Leaderboard', icon: <TrophyGlyph size={16} />, shortcut: 'L', run: () => st().openModal({ kind: 'leaderboard' }) },
    { id: 'help', label: 'How to play', icon: <HelpGlyph size={16} />, run: () => st().openModal({ kind: 'board' }) },
    { id: 'reference', label: 'Reference sheet', icon: <DocGlyph size={16} />, href: REFERENCE_PDF },
    'sep',
    {
      id: 'profile',
      label: 'Your codebuster',
      icon: <span className="coat-dot" style={{ background: profile.avatar.coat }} />,
      detail: profile.username,
      run: () => st().openModal({ kind: 'profile' }),
    },
    ...(SOUND_ENABLED ? [{ id: 'sound', label: 'Sound', icon: <SpeakerGlyph size={16} muted={muted} />, checked: !muted, run: () => st().toggleMute() }] : []),
    {
      id: 'signout',
      label: 'Sign out',
      icon: <SignOutGlyph size={16} />,
      run: () => {
        if (document.pointerLockElement) document.exitPointerLock()
        void backend.signOut()
      },
    },
  ]

  const onListKey = (e: React.KeyboardEvent) => {
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => all[(i + all.length) % all.length]?.focus({ preventScroll: true })
    switch (e.key) {
      case 'ArrowDown':
        go(at < 0 ? 0 : at + 1)
        break
      case 'ArrowUp':
        go(at < 0 ? -1 : at - 1)
        break
      case 'Home':
        go(0)
        break
      case 'End':
        go(-1)
        break
      case 'Enter':
      case ' ':
        if (at >= 0) all[at].click()
        break
      case 'Tab':
        closeMenu()
        break
      default:
        return
    }
    e.preventDefault()
    e.stopPropagation() // keep arrows and Space from also walking or jumping the player
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-qa="menu"
        className="menu-button lg lg-thick lg-sheen lg-lens lg-capsule"
        aria-label="Menu"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? 'game-menu' : undefined}
        // a press doesn't leave focus parked on the button, where Space and the arrows would reopen the menu
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          if (open) return closeMenu()
          // a click with no pointer behind it (a screen reader, the keyboard) lands on the first item and comes back here
          const keyboard = e.detail === 0
          openMenu(keyboard ? 'first' : 'menu', keyboard ? e.currentTarget : null)
        }}
        onKeyDown={(e) => {
          // Enter and Space open it, and only with keyboard focus on the button; the arrows always walk the player
          if (open || !e.currentTarget.matches(':focus-visible')) return
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            e.stopPropagation()
            openMenu('first', e.currentTarget)
          }
        }}
      >
        <span className="coat-dot" style={{ background: profile.avatar.coat }} />
        <MenuGlyph size={18} />
      </button>
      {rendered && (
        <div
          ref={panelRef}
          className="menu-panel lg lg-thick lg-sheen lg-lens"
          data-state={open ? 'open' : 'closed'}
          onMouseDown={(e) => {
            // a press on the panel's text (the status, the keys, the note) leaves the keyboard in the menu
            if ((e.target as Element).closest('.menu-item')) return
            e.preventDefault()
            if (!panelRef.current?.contains(document.activeElement)) listRef.current?.focus({ preventScroll: true })
          }}
        >
          <MenuStatus />
          <div className="menu-sep" role="presentation" />
          <div
            ref={listRef}
            id="game-menu"
            role="menu"
            aria-label="Menu"
            aria-describedby="menu-status"
            tabIndex={-1}
            className="menu-list"
            onKeyDown={onListKey}
            onPointerLeave={() => {
              // the pointer leaving unhighlights the row; a closing panel (it stops taking the pointer) keeps its hands off focus
              if (useMenu.getState().open && panelRef.current?.contains(document.activeElement)) listRef.current?.focus({ preventScroll: true })
            }}
          >
            {list.map((item, i) =>
              item === 'sep' ? (
                <div key={`sep-${i}`} className="menu-sep" role="separator" />
              ) : (
                <MenuRow key={item.id} item={item} onChoose={choose} />
              ),
            )}
          </div>
          <div className="menu-sep" role="presentation" />
          <ul className="menu-keys" aria-label="Controls">
            <li>
              <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd>
              <span>Walk</span>
            </li>
            <li>
              <kbd>E</kbd>
              <span>Interact</span>
            </li>
            <li>
              <kbd>Shift</kbd>
              <span>Run</span>
            </li>
            <li>
              <kbd>Space</kbd>
              <span>Jump</span>
            </li>
          </ul>
          {backend.mode === 'local' && <p className="menu-note">Local test mode: progress is saved in this browser only.</p>}
        </div>
      )}
    </>
  )
}

function MenuRow({ item, onChoose }: { item: Item; onChoose: (item: Item) => void }) {
  const hover = (e: React.PointerEvent<HTMLElement>) => {
    if (document.activeElement !== e.currentTarget) e.currentTarget.focus({ preventScroll: true })
  }
  const trailing = item.checked || item.detail || item.shortcut || item.href
  const body = (
    <>
      <span className="icon">{item.icon}</span>
      <span className="label">{item.label}</span>
      {item.href && <span className="sr-only"> (opens in a new tab)</span>}
      {trailing && (
        <span className="trail">
          {item.checked && <CheckGlyph size={14} className="check" />}
          {item.detail && <span className="detail">{item.detail}</span>}
          {item.shortcut && (
            <span className="shortcut" aria-hidden>
              {item.shortcut}
            </span>
          )}
          {item.href && (
            <span className="shortcut" aria-hidden>
              ↗
            </span>
          )}
        </span>
      )}
    </>
  )
  if (item.href) {
    return (
      <a
        role="menuitem"
        tabIndex={-1}
        className="menu-item"
        href={item.href}
        target="_blank"
        rel="noreferrer"
        onPointerMove={hover}
        onClick={() => onChoose(item)}
      >
        {body}
      </a>
    )
  }
  return (
    <button
      type="button"
      role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
      aria-checked={item.checked}
      aria-keyshortcuts={item.shortcut}
      tabIndex={-1}
      className="menu-item"
      onPointerMove={hover}
      onClick={() => onChoose(item)}
    >
      {body}
    </button>
  )
}
