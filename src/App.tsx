import { useEffect, useState } from 'react'
import { World } from './world/World'
import { Hud } from './ui/Hud'
import { closeMenu, freePointer, noteMapOpen, openMenu, resumePointer, useMenu } from './ui/Menu'
import { Modals } from './ui/Modals'
import { DesktopOnly, Landing, Onboarding } from './ui/Screens'
import { Loading } from './ui/Loading'
import { BetaGate } from './ui/BetaGate'
import { WorldBoundary } from './ui/WorldBoundary'
import { useGame } from './lib/store'
import { interactables, player } from './lib/runtime'
import { startAudio } from './lib/audio'
import { DEFAULT_AVATAR } from './lib/types'
import { CloseGlyph } from './ui/icons'
import { HUD, PLAY, SHOT } from './lib/devflags'
import { activeDef, noteLock, setInterrupt } from './activity/store'
import { escapeActivity } from './activity/driver'
import { clearKeys, keyDown, keyUp, touchLayerOn } from './activity/input'
import './activity/dev'

if (import.meta.env.DEV) { const w = window as unknown as { __codemas?: object }; w.__codemas = { ...w.__codemas, player, interactables, useGame } }

/** A mouse or trackpad, which the game needs; checked apart from the width, so the narrow page can say which is missing. */
const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches
/** Room for the windows and the leaderboard. Zooming in narrows the page too, so this is checked again on resize. */
const wideEnough = () => window.innerWidth >= 900
/** Who gets in: a mouse in a wide enough window, or, while the `touch` feature is on, a phone or tablet (the touch
    layer, at any width). With `touch` off (production until a real phone is checked) only the first. */
const canPlay = () => (finePointer() && wideEnough()) || touchLayerOn()

/**
 * "A new version is ready", over every screen: a deploy replaced a chunk this page needs (`noteNewVersion`). Reload
 * gets the new build; the × puts it away (it comes back at most once a minute).
 */
function NewVersion() {
  const show = useGame((s) => s.newVersion)
  if (!show) return null
  return (
    <div className="toasts new-version">
      <div className="toast lg lg-thick lg-sheen lg-lens lg-capsule plain" role="alert">
        <span className="toast-text">
          <strong>A new version is ready</strong>
        </span>
        <button type="button" className="btn primary" onClick={() => window.location.reload()}>
          Reload
        </button>
        <button type="button" className="close-btn" aria-label="Not now" onClick={() => useGame.setState({ newVersion: false })}>
          <CloseGlyph size={14} />
        </button>
      </div>
    </div>
  )
}

/** When the mouse was last freed, so the Escape that freed it doesn't also open the menu (or end an activity). */
let unlockedAt = 0

/** Keys a running activity always gets (and a focused HUD button never does): Space, Enter, Shift and the arrows. */
const ACTIVITY_KEYS = new Set(['Space', 'Enter', 'NumpadEnter', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

/** WebGL 2, which three.js needs. Without it the world can't start, so the narrow-screen card shows instead. */
const hasWebGL2 = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
})()

export default function App() {
  const phase = useGame((s) => s.phase)
  const [desktop, setDesktop] = useState(canPlay)
  // widening the window or zooming out lets the player in without a reload (a narrower window later doesn't send
  // them back out: the world and the session stay as they are)
  useEffect(() => {
    if (desktop) return
    const onResize = () => canPlay() && setDesktop(true)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [desktop])

  // phones and tablets: index.css lays the HUD out around the touch controls and stacks the narrow windows
  useEffect(() => {
    if (!touchLayerOn()) return
    const root = document.documentElement
    root.setAttribute('data-touch-layer', '')
    return () => root.removeAttribute('data-touch-layer')
  }, [])

  useEffect(() => {
    if (SHOT) useGame.setState({ loaderGone: true }) // no loader in a shot
    if (PLAY) {
      // ?shot=1&play=1: a local player `shot`, signed in for this page only (nothing saved, so later shots stay
      // signed out)
      const id = 'local-shot'
      useGame.setState({ user: { id, name: 'shot' }, profile: { id, full_name: 'Shot', username: 'shot', avatar: DEFAULT_AVATAR }, phase: 'ready' })
      void useGame.getState().refresh()
    } else void useGame.getState().boot()
    const refresh = setInterval(() => void useGame.getState().refresh(), 60_000)
    return () => clearInterval(refresh)
  }, [])

  // pointer lock state; losing it is an activity's 'unlock' interrupt
  useEffect(() => {
    const onChange = () => {
      const locked = !!document.pointerLockElement
      if (!locked) unlockedAt = performance.now()
      useGame.getState().setLocked(locked)
      noteLock(locked)
    }
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])
  // the other activity interrupts from outside the world: a hidden tab, and the menu
  useEffect(() => {
    const onVisibility = () => setInterrupt('hidden', document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    const offMenu = useMenu.subscribe((m) => setInterrupt('menu', m.open))
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      offMenu()
    }
  }, [])
  // leaving the world (signed out here or in another tab) hands the mouse back to the page
  useEffect(() => {
    if (phase !== 'ready' && document.pointerLockElement) document.exitPointerLock()
  }, [phase])

  // keyboard
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
    }
    const down = (e: KeyboardEvent) => {
      const st = useGame.getState()
      // nothing answers keys until the loader is gone: until then it covers everything (and the HUD under it is
      // inert, so a menu opened now would sit there without focus)
      if (st.phase !== 'ready' || !st.worldReady || !st.loaderGone) return
      const menuOpen = useMenu.getState().open
      const def = activeDef()
      // Tab is a running activity's when it lists it (the lookout cycles labels with it, locked or not); otherwise,
      // while the mouse is captured, Tab would only wander off into the page behind the game
      if (e.code === 'Tab') {
        if (def?.keys?.includes('Tab') && !menuOpen && !st.modal && !typing(e)) {
          e.preventDefault()
          keyDown('Tab', e.repeat)
          return
        }
        if (document.pointerLockElement) return e.preventDefault()
      }
      if (typing(e)) {
        // a text field keeps its keys, except Escape, which still closes the window (or menu) it sits in
        if (e.code !== 'Escape' || !(menuOpen || st.modal)) return
        ;(e.target as HTMLElement).blur()
      }
      startAudio(st.muted)
      if (e.code === 'Escape') {
        if (e.repeat) return
        if (menuOpen) closeMenu()
        else if (st.modal) st.closeModal()
        else if (st.mode === 'map') st.setMode('play')
        // then a running activity: it may veto one Esc, else it ends (not the Escape that just freed the mouse)
        else if (def) {
          if (performance.now() - unlockedAt > 400) escapeActivity()
        }
        // Escape while playing frees the mouse (the browser does that); once it's free, Escape opens the menu.
        // Only a real key press opens it: a scripted Escape (tools resetting the UI) is for dismissing things.
        else if (e.isTrusted && st.mode === 'play' && !document.pointerLockElement && performance.now() - unlockedAt > 400) openMenu('first')
        return
      }
      // the open menu has the keyboard: no walking, but its shortcuts still work
      if (menuOpen) {
        if (e.code !== 'KeyM' && e.code !== 'KeyL') return
        closeMenu()
      }
      // so does an open window: Space and Enter go to its buttons, and only L (the leaderboard) still toggles, though
      // never over a window holding input (a typed answer, profile edits), which it would throw away
      if (st.modal) {
        if (e.code === 'KeyL' && !e.repeat) {
          if (st.modal.kind === 'leaderboard') st.closeModal()
          else if (st.modal.kind === 'board' || st.modal.kind === 'present') st.openModal({ kind: 'leaderboard' })
        }
        return
      }
      if (def) {
        // a running activity swallows its blocked keys, and gets Space, Enter, Shift, the arrows and its own keys,
        // never a focused HUD button (the paused sheet included: Enter there is the driver's Resume, or the
        // activity's own input.confirmPressed when it raised the sheet)
        if (def.blockKeys?.includes(e.code)) return e.preventDefault()
        if (ACTIVITY_KEYS.has(e.code) || def.keys?.includes(e.code)) e.preventDefault()
      }
      keyDown(e.code, e.repeat)
      if (e.code === 'Space') e.preventDefault()
      if (e.repeat || st.mode === 'cinematic') return
      if (e.code === 'KeyM') {
        if (st.mode === 'map') {
          st.setMode('play')
          resumePointer()
        } else {
          noteMapOpen()
          freePointer()
          st.setMode('map')
        }
      }
      if (e.code === 'KeyL') st.openModal({ kind: 'leaderboard' })
      if (e.code === 'KeyE' && st.mode === 'play' && st.prompt && !st.prompt.disabled && !st.prompt.pending) interactables.get(st.prompt.id)?.action()
    }
    const up = (e: KeyboardEvent) => keyUp(e.code)
    const blur = () => clearKeys()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  if (SHOT)
    return (
      <>
        <World />
        {HUD && phase === 'ready' && <Hud />}
        {HUD && <NewVersion />}
      </>
    )
  if (!desktop || !hasWebGL2)
    return (
      <>
        <DesktopOnly tooNarrow={finePointer()} noWebGL={!hasWebGL2} />
        <NewVersion />
      </>
    )

  // the new-version notice sits outside the boundary, so it still shows over the fallback
  return (
    <>
      <WorldBoundary fallback={<DesktopOnly noWebGL />}>
        <World />
        {phase === 'ready' && <Hud />}
        {phase === 'signed-out' && <Landing />}
        {phase === 'onboarding' && <Onboarding />}
        <BetaGate />
        <Modals />
        <Loading />
      </WorldBoundary>
      <NewVersion />
    </>
  )
}
