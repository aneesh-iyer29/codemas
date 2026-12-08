import { useEffect, useState } from 'react'
import { World } from './world/World'
import { Hud } from './ui/Hud'
import { closeMenu, openMenu, requestPlay, useMenu } from './ui/Menu'
import { Modals } from './ui/Modals'
import { DesktopOnly, Landing, Onboarding } from './ui/Screens'
import { Loading } from './ui/Loading'
import { useGame } from './lib/store'
import { interactables, keys, player } from './lib/runtime'
import { startAudio } from './lib/audio'
import { SHOT } from './lib/devflags'

if (import.meta.env.DEV) { const w = window as unknown as { __codemas?: object }; w.__codemas = { ...w.__codemas, player, interactables, useGame } }

/** A mouse or trackpad, which the game needs; checked apart from the width, so the narrow page can say which is missing. */
const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches
/** Room for the windows and the leaderboard. Zooming in narrows the page too, so this is checked again on resize. */
const wideEnough = () => window.innerWidth >= 900

/** When the mouse was last freed, so the Escape that freed it doesn't also open the menu. */
let unlockedAt = 0

export default function App() {
  const phase = useGame((s) => s.phase)
  const [desktop, setDesktop] = useState(() => finePointer() && wideEnough())
  // widening the window or zooming out lets the player in without a reload (a narrower window later doesn't send
  // them back out: the world and the session stay as they are)
  useEffect(() => {
    if (desktop) return
    const onResize = () => finePointer() && wideEnough() && setDesktop(true)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [desktop])

  useEffect(() => {
    void useGame.getState().boot()
    const refresh = setInterval(() => void useGame.getState().refresh(), 60_000)
    return () => clearInterval(refresh)
  }, [])

  // pointer lock state
  useEffect(() => {
    const onChange = () => {
      const locked = !!document.pointerLockElement
      if (!locked) unlockedAt = performance.now()
      useGame.getState().setLocked(locked)
    }
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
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
      // nothing answers keys until the world is up: until then the loader covers everything
      if (st.phase !== 'ready' || !st.worldReady) return
      // while the mouse is captured, Tab would only wander off into the page behind the game
      if (e.code === 'Tab' && document.pointerLockElement) return e.preventDefault()
      const menuOpen = useMenu.getState().open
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
      keys.add(e.code)
      if (e.code === 'Space') e.preventDefault()
      if (e.repeat || st.mode === 'cinematic') return
      if (e.code === 'KeyM') {
        if (st.mode === 'map') {
          st.setMode('play')
          requestPlay()
        } else {
          document.exitPointerLock()
          st.setMode('map')
        }
      }
      if (e.code === 'KeyL') st.openModal({ kind: 'leaderboard' })
      if (e.code === 'KeyE' && st.mode === 'play' && st.prompt) interactables.get(st.prompt.id)?.action()
    }
    const up = (e: KeyboardEvent) => keys.delete(e.code)
    const blur = () => keys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])

  if (SHOT) return <World />
  if (!desktop) return <DesktopOnly tooNarrow={finePointer()} />

  return (
    <>
      <World />
      {phase === 'ready' && <Hud />}
      {phase === 'signed-out' && <Landing />}
      {phase === 'onboarding' && <Onboarding />}
      <Modals />
      <Loading />
    </>
  )
}
