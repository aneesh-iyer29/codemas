import { useEffect } from 'react'
import { setMuted, startAudio } from '../lib/audio'
import { POIS } from '../lib/config'
import { useGame } from '../lib/store'
import { CheckGlyph, PinGlyph } from './icons'
import { closeMenu, Menu, useMenu } from './Menu'

export function requestPlay() {
  const canvas = document.querySelector<HTMLCanvasElement>('#world canvas')
  startAudio(useGame.getState().muted)
  // a focused HUD control would otherwise catch Space (jump) and Enter while playing
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  void canvas?.requestPointerLock()?.catch?.(() => {})
}

function MapPanel() {
  const visited = useGame((s) => s.visited)
  const questions = useGame((s) => s.questions)
  const finds = useGame((s) => s.finds)
  const found = POIS.filter((p) => visited.includes(p.id)).length
  return (
    <aside className="map-panel lg lg-thick lg-sheen lg-lens lg-panel" aria-labelledby="map-title">
      <h2 id="map-title">Map</h2>
      <p className="map-count">
        {found} of {POIS.length} sites found
      </p>
      <ul>
        {[...POIS, { id: 'spawn', hour: 6, name: 'Spawn', built: true, blurb: '' }]
          .sort((a, b) => a.hour - b.hour)
          .map((p) => {
            const known = p.id === 'spawn' || visited.includes(p.id)
            const q = questions.find((x) => x.hide.poi === p.id && finds.includes(x.day))
            return (
              <li key={p.id} className={known ? 'known' : ''}>
                <span className="hour">{p.hour}:00</span>
                <span className="name">{known ? p.name : '???'}</span>
                {q && known && <span className="tag">Day {q.day} found here</span>}
              </li>
            )
          })}
      </ul>
      <p className="map-foot">
        Walk into a site to reveal it. Press <kbd>M</kbd> to go back.
      </p>
    </aside>
  )
}

function Toasts() {
  const toasts = useGame((s) => s.toasts)
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => {
        const tone = t.tone ?? 'plain'
        return (
          <div key={t.id} className={`toast lg lg-thick lg-sheen lg-lens lg-capsule ${tone}`}>
            {tone !== 'plain' && <span className="toast-mark">{tone === 'green' ? <PinGlyph size={17} /> : <CheckGlyph size={17} />}</span>}
            <span className="toast-text">
              <strong>{t.title}</strong>
              {t.body && <span>{t.body}</span>}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function Hud() {
  const mode = useGame((s) => s.mode)
  const recovering = useGame((s) => s.recovering)
  const modal = useGame((s) => s.modal)
  const locked = useGame((s) => s.locked)
  const prompt = useGame((s) => s.prompt)
  const muted = useGame((s) => s.muted)
  const menuOpen = useMenu((s) => s.open)

  useEffect(() => setMuted(muted), [muted])
  // anything that takes over the screen closes the menu
  useEffect(() => {
    if (locked || modal || mode === 'cinematic') closeMenu()
  }, [locked, modal, mode])
  useEffect(() => closeMenu, [])

  const free = mode === 'play' && !locked && !modal

  return (
    <>
      <div className={`hud mode-${mode}`}>
        {free && (
          <div
            className="play-surface"
            aria-hidden
            onPointerDown={(e) => {
              if (e.button !== 0) return
              if (useMenu.getState().open) closeMenu()
              else requestPlay()
            }}
          />
        )}
        {mode === 'play' && locked && !modal && <div className="crosshair" />}
        {mode === 'play' && prompt && !modal && (
          <div className="prompt lg lg-thick lg-sheen lg-lens lg-capsule">
            <kbd>E</kbd>
            <span>{prompt.label}</span>
          </div>
        )}
        {free && !menuOpen && (
          <button type="button" className="play-hint lg lg-thick lg-sheen lg-lens lg-capsule" onClick={requestPlay}>
            Click to play
          </button>
        )}
        {mode === 'map' && <MapPanel />}
        {mode === 'cinematic' && (
          <div className="cinematic-caption" key={recovering ? 'r' : 'g'}>
            {recovering ? `The Day ${recovering.day} gift comes home` : 'A new branch grows toward the star'}
          </div>
        )}
        <Menu />
      </div>
      <Toasts />
    </>
  )
}
