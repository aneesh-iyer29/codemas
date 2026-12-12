import { useEffect, useState } from 'react'
import { setMuted } from '../lib/audio'
import { POIS } from '../lib/config'
import { interactables } from '../lib/runtime'
import { useGame, type Prompt, type Toast } from '../lib/store'
import { activityDef } from '../activity/registry'
import { useActivity } from '../activity/store'
import { poiActivityLine } from '../features/flags'
import { FeatureHuds } from '../features/registry'
import { touchLayerOn } from '../activity/input'
import { warpTo } from '../world/warp'
import { ActivityHud, Ring } from './activity/ActivityHud'
import { TouchControls } from './activity/TouchControls'
import { Veil } from './activity/Veil'
import { CheckGlyph, CloseGlyph, PinGlyph } from './icons'
import { closeMenu, Menu, requestPlay, resumePointer, useMenu } from './Menu'
import { usePresence } from './presence'

/** Back to the world from the map, the way M does it: the mouse is captured again (unless an activity says otherwise). */
function leaveMap() {
  useGame.getState().setMode('play')
  resumePointer()
}

/** The "press E" prompt. On touch it is a button: tap to act. */
function PromptCapsule({ prompt, touch }: { prompt: NonNullable<Prompt>; touch: boolean }) {
  const cls = `prompt lg lg-thick lg-sheen lg-lens lg-capsule${prompt.disabled ? ' is-disabled' : ''}${prompt.pending ? ' is-pending' : ''}`
  const body = (
    <>
      <kbd>{prompt.key ?? 'E'}</kbd>
      <span>{prompt.label}</span>
      {prompt.ring && <Ring />}
    </>
  )
  if (!touch) return <div className={cls}>{body}</div>
  return (
    <button
      type="button"
      className={`${cls} prompt-btn`}
      disabled={prompt.disabled || prompt.pending}
      onClick={() => interactables.get(prompt.id)?.action()}
    >
      {body}
    </button>
  )
}

/** The map's side panel. It shares the menu's anchor under the button, so the two trade places without a jump. */
function MapPanel({ closing }: { closing: boolean }) {
  const visited = useGame((s) => s.visited)
  const questions = useGame((s) => s.questions)
  const finds = useGame((s) => s.finds)
  const found = POIS.filter((p) => visited.includes(p.id)).length
  return (
    <aside
      className="map-panel lg lg-thick lg-sheen lg-lens lg-panel"
      aria-labelledby="map-title"
      data-state={closing ? 'closed' : 'open'}
      inert={closing}
    >
      {/* the glass stays put and this scrolls inside it (in a short window), so the sheen and the rim keep to its edges */}
      <div className="map-scroll">
        <header className="map-head">
          <div>
            <h2 id="map-title">Map</h2>
            <p className="map-count">
              {found} of {POIS.length} sites found
            </p>
          </div>
          <button type="button" className="close-btn" onClick={leaveMap} aria-label="Close the map">
            <CloseGlyph size={16} />
          </button>
        </header>
        <ul>
          {[...POIS, { id: 'spawn', hour: 6, name: 'Spawn', built: true, blurb: '' }]
            .sort((a, b) => a.hour - b.hour)
            .map((p) => {
              const known = p.id === 'spawn' || visited.includes(p.id)
              const q = questions.find((x) => x.hide.poi === p.id && finds.includes(x.day))
              const line = known ? poiActivityLine(p.id) : null
              return (
                <li key={p.id} className={known ? 'known' : ''}>
                  <span className="hour">{p.hour}:00</span>
                  {known ? (
                    <button type="button" className="name map-row-warp" onClick={() => void warpTo(p.id)} title={`Travel to ${p.name}`}>
                      {p.name}
                    </button>
                  ) : (
                    <span className="name">???</span>
                  )}
                  {q && known && <span className="tag">Day {q.day} found here</span>}
                  {line && <span className="activity">{line}</span>}
                </li>
              )
            })}
        </ul>
        <p className="map-foot">
          Walk into a site to reveal it. Click a place you've been to travel there. Press <kbd>M</kbd> to go back.
        </p>
        <button type="button" className="map-tree-btn lg lg-thick lg-capsule" onClick={() => void warpTo('tree')}>
          Travel to the tree
        </button>
      </div>
    </aside>
  )
}

/** A toast arrives, sits still while it's read, and leaves just before the store drops it (5.2 s). */
function ToastItem({ t }: { t: Toast }) {
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setLeaving(true), 4900)
    return () => clearTimeout(id)
  }, [])
  const tone = t.tone ?? 'plain'
  return (
    <div className={`toast lg lg-thick lg-sheen lg-lens lg-capsule ${tone} ${leaving ? 'leaving' : ''}`}>
      {tone !== 'plain' && <span className="toast-mark">{tone === 'green' ? <PinGlyph size={16} /> : <CheckGlyph size={16} />}</span>}
      <span className="toast-text">
        <strong>{t.title}</strong>
        {t.body && <span>{t.body}</span>}
      </span>
    </div>
  )
}

function Toasts() {
  const toasts = useGame((s) => s.toasts)
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <ToastItem key={t.id} t={t} />
      ))}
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
  const worldReady = useGame((s) => s.worldReady)
  const loaderGone = useGame((s) => s.loaderGone)
  const menuOpen = useMenu((s) => s.open)
  const actCur = useActivity((s) => s.current)
  const actHint = useActivity((s) => !!s.hud.hint)
  const act = !!actCur && actCur.phase !== 'loading'
  const actDef = act ? activityDef(actCur.id) : undefined
  const touch = touchLayerOn()

  useEffect(() => setMuted(muted), [muted])
  // anything that takes over the screen closes the menu
  useEffect(() => {
    if (locked || modal || mode === 'cinematic') closeMenu()
  }, [locked, modal, mode])
  useEffect(() => closeMenu, [])

  const free = mode === 'play' && !locked && !modal
  // one input surface: during an activity, or with the touch layer on, clicks and taps reach the canvas
  const surface = free && !act && !touch
  // the menu opens in the same corner, so the map panel steps aside while it's open; both animate out
  const mapShown = mode === 'map' && !menuOpen
  const mapRendered = usePresence(mapShown, 140)

  return (
    <>
      {/* Nothing here can be clicked, tabbed to or read out under an open window, under the loader, or while the mouse
          is captured (Tab would otherwise reach the menu button, and the walk and jump keys would work it). */}
      <div className={`hud mode-${mode}`} inert={!!modal || locked || !worldReady || !loaderGone} data-preload={loaderGone ? undefined : ''}>
        {surface && (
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
        {mode === 'play' && !modal && (act ? !!actDef?.crosshair : locked) && <div className="crosshair" />}
        {/* the open menu has the keyboard, so E wouldn't work: the prompt steps aside like Click to play. An
            activity's hint takes the prompt's place. */}
        {mode === 'play' && prompt && !modal && !menuOpen && !(act && actHint) && <PromptCapsule prompt={prompt} touch={touch} />}
        {surface && !menuOpen && (
          <button type="button" className="play-hint lg lg-thick lg-sheen lg-lens lg-capsule" onClick={requestPlay}>
            Click to play
          </button>
        )}
        {mapRendered && <MapPanel closing={!mapShown} />}
        {mode === 'cinematic' && (
          <p className="cinematic-caption display" key={recovering ? 'r' : 'g'}>
            {recovering ? `The Day ${recovering.day} gift comes home` : 'A new branch grows toward the star'}
          </p>
        )}
        <Menu />
      </div>
      {touch && <TouchControls />}
      <Veil />
      <ActivityHud />
      {/* Feature Huds (FeatureEntry.Hud): not drawn under the loader, the map or a cinematic, and never clickable
          under an open window. Not inert under pointer lock, so their live regions still announce. */}
      <div
        className="feature-huds"
        inert={!!modal || !worldReady || !loaderGone || mode !== 'play'}
        data-hidden={!loaderGone || mode !== 'play' ? '' : undefined}
      >
        <FeatureHuds />
      </div>
      <Toasts />
    </>
  )
}
