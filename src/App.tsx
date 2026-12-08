import { useEffect, useState } from 'react'
import { World } from './world/World'
import { Hud, requestPlay } from './ui/Hud'
import { Modals } from './ui/Modals'
import { DesktopOnly, Landing, Onboarding } from './ui/Screens'
import { Loading } from './ui/Loading'
import { WorldBoundary } from './ui/WorldBoundary'
import { useGame } from './lib/store'
import { interactables, keys, player } from './lib/runtime'
import { startAudio } from './lib/audio'

if (import.meta.env.DEV) { const w = window as unknown as { __codemas?: object }; w.__codemas = { ...w.__codemas, player, interactables, useGame } }

const isDesktop = () => window.matchMedia('(pointer: fine)').matches && window.innerWidth >= 900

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
  const [desktop] = useState(isDesktop)

  useEffect(() => {
    void useGame.getState().boot()
    const refresh = setInterval(() => void useGame.getState().refresh(), 60_000)
    return () => clearInterval(refresh)
  }, [])

  // pointer lock state
  useEffect(() => {
    const onChange = () => useGame.getState().setLocked(!!document.pointerLockElement)
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])

  // keyboard
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
    }
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return
      const st = useGame.getState()
      if (st.phase !== 'ready') return
      startAudio(st.muted)
      keys.add(e.code)
      if (e.code === 'Space') e.preventDefault()
      if (e.repeat) return
      if (e.code === 'Escape') {
        if (st.modal) st.closeModal()
        else if (st.mode === 'map') st.setMode('play')
        return
      }
      if (st.mode === 'cinematic') return
      if (e.code === 'KeyM' && !st.modal) {
        if (st.mode === 'map') {
          st.setMode('play')
          requestPlay()
        } else {
          document.exitPointerLock()
          st.setMode('map')
        }
      }
      if (e.code === 'KeyL') {
        if (st.modal?.kind === 'leaderboard') st.closeModal()
        else st.openModal({ kind: 'leaderboard' })
      }
      if (e.code === 'KeyE' && st.mode === 'play' && !st.modal && st.prompt) {
        interactables.get(st.prompt.id)?.action()
      }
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

  if (!desktop || !hasWebGL2) return <DesktopOnly noWebGL={!hasWebGL2} />

  return (
    <WorldBoundary fallback={<DesktopOnly noWebGL />}>
      <World />
      {phase === 'ready' && <Hud />}
      {phase === 'signed-out' && <Landing />}
      {phase === 'onboarding' && <Onboarding />}
      <Modals />
      <Loading />
    </WorldBoundary>
  )
}
