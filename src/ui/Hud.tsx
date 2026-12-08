import { useEffect } from 'react'
import { backend } from '../lib/backend'
import { setMuted, SOUND_ENABLED, startAudio } from '../lib/audio'
import { formatCountdown, useClock } from '../lib/clock'
import { currentDay, nextRelease, POIS } from '../lib/config'
import { useGame } from '../lib/store'
import { CheckGlyph, PinGlyph, SpeakerGlyph } from './icons'

export function requestPlay() {
  const canvas = document.querySelector<HTMLCanvasElement>('#world canvas')
  startAudio(useGame.getState().muted)
  void canvas?.requestPointerLock()?.catch?.(() => {})
}

const chip = 'lg lg-thick lg-capsule'

function TopBar() {
  const date = useClock(1)
  const profile = useGame((s) => s.profile)
  const muted = useGame((s) => s.muted)
  const toggleMute = useGame((s) => s.toggleMute)
  const openModal = useGame((s) => s.openModal)
  const setMode = useGame((s) => s.setMode)
  const mode = useGame((s) => s.mode)
  const solves = useGame((s) => s.solves)
  const remoteCount = useGame((s) => s.remoteCount)
  const day = currentDay(date)
  const next = nextRelease(date)
  const total = Object.values(solves).reduce((a, s) => a + s.score, 0)

  useEffect(() => setMuted(muted), [muted])

  return (
    <div className="topbar">
      <div className={`brand-chip ${chip}`}>
        <span className="brand">Codemas</span>
        <span className="sep" />
        <span>{day ? `Day ${day} of 12` : 'Starts Dec 14'}</span>
        {next && (
          <>
            <span className="sep" />
            <span className="muted">
              Day {next.day} in <span className="mono">{formatCountdown(next.at.getTime() - date.getTime())}</span>
            </span>
          </>
        )}
      </div>
      <div className="top-actions">
        <div className={`stat-chip ${chip}`} title="Your total score">
          <span className="mono">{total.toLocaleString()}</span> points, {Object.keys(solves).length}/12 solved
        </div>
        <div className={`stat-chip ${chip}`} title="Other players here right now">
          <span className="live-dot" /> {remoteCount + 1} online
        </div>
        <button className={`chip-btn ${chip}`} onClick={() => setMode(mode === 'map' ? 'play' : 'map')} aria-pressed={mode === 'map'}>
          Map <kbd>M</kbd>
        </button>
        <button className={`chip-btn ${chip}`} onClick={() => openModal({ kind: 'leaderboard' })}>
          Scores <kbd>L</kbd>
        </button>
        {SOUND_ENABLED && (
          <button className={`chip-btn icon ${chip}`} onClick={toggleMute} aria-label={muted ? 'Unmute sound' : 'Mute sound'} aria-pressed={!muted}>
            <SpeakerGlyph muted={muted} />
          </button>
        )}
        {profile && (
          <button className={`chip-btn ${chip}`} onClick={() => openModal({ kind: 'profile' })} aria-label="Edit profile">
            <span className="coat-dot" style={{ background: profile.avatar.coat }} />
            {profile.username}
          </button>
        )}
      </div>
    </div>
  )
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

  return (
    <>
      <div className={`hud mode-${mode}`}>
        <TopBar />
        {mode === 'play' && locked && !modal && <div className="crosshair" />}
        {mode === 'play' && prompt && !modal && (
          <div className="prompt lg lg-thick lg-sheen lg-lens lg-capsule">
            <kbd>E</kbd>
            <span>{prompt.label}</span>
          </div>
        )}
        {mode === 'play' && !locked && !modal && (
          <button className="resume lg lg-thick lg-sheen lg-lens" onClick={requestPlay}>
            <span className="resume-title">Click to explore</span>
            <span className="resume-sub">
              <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd> move, mouse to look, <kbd>E</kbd> to interact
            </span>
          </button>
        )}
        {mode === 'map' && <MapPanel />}
        {mode === 'cinematic' && (
          <div className="cinematic-caption" key={recovering ? 'r' : 'g'}>
            {recovering ? `The Day ${recovering.day} gift comes home` : 'A new branch grows toward the star'}
          </div>
        )}
        {backend.mode === 'local' && (
          <div className={`demo-badge ${chip}`} title="Progress is saved in this browser only.">
            Local test mode
          </div>
        )}
      </div>
      <Toasts />
    </>
  )
}
