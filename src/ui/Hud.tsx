import { useEffect } from 'react'
import { backend } from '../lib/backend'
import { setMuted, SOUND_ENABLED, startAudio } from '../lib/audio'
import { formatCountdown, useClock } from '../lib/clock'
import { currentDay, nextRelease, POIS } from '../lib/config'
import { useGame } from '../lib/store'

export function requestPlay() {
  const canvas = document.querySelector<HTMLCanvasElement>('#world canvas')
  startAudio(useGame.getState().muted)
  void canvas?.requestPointerLock()?.catch?.(() => {})
}

function Key({ children }: { children: React.ReactNode }) {
  return <kbd className="key">{children}</kbd>
}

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
      <div className="brand-chip">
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
        <div className="stat-chip" title="Your total score">
          <span className="mono">{total.toLocaleString()}</span> pts · {Object.keys(solves).length}/12
        </div>
        <div className="stat-chip" title="Other players here right now">
          <span className="live-dot" /> {remoteCount + 1} online
        </div>
        <button className="chip-btn" onClick={() => setMode(mode === 'map' ? 'play' : 'map')} aria-pressed={mode === 'map'}>
          Map <Key>M</Key>
        </button>
        <button className="chip-btn" onClick={() => openModal({ kind: 'leaderboard' })}>
          Scores <Key>L</Key>
        </button>
        {SOUND_ENABLED && (
          <button className="chip-btn icon" onClick={toggleMute} aria-label={muted ? 'Unmute sound' : 'Mute sound'} aria-pressed={!muted}>
            {muted ? (
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M4 9h4l5-4v14l-5-4H4zM17 8.5a5 5 0 010 7M19.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            )}
          </button>
        )}
        {profile && (
          <button className="chip-btn profile" onClick={() => openModal({ kind: 'profile' })} aria-label="Edit profile">
            <span className="dot" style={{ background: profile.avatar.coat }} />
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
    <aside className="map-panel">
      <div className="eyebrow">Map</div>
      <h2>
        {found} of {POIS.length} sites found
      </h2>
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
      <p className="fine">
        Walk into a site to reveal it. Press <Key>M</Key> to go back.
      </p>
    </aside>
  )
}

function Toasts() {
  const toasts = useGame((s) => s.toasts)
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone ?? 'plain'}`}>
          <strong>{t.title}</strong>
          {t.body && <span>{t.body}</span>}
        </div>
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

  return (
    <div className={`hud mode-${mode}`}>
      <TopBar />
      {mode === 'play' && locked && !modal && <div className="crosshair" />}
      {mode === 'play' && prompt && !modal && (
        <div className="prompt">
          <Key>E</Key> {prompt.label}
        </div>
      )}
      {mode === 'play' && !locked && !modal && (
        <button className="resume" onClick={requestPlay}>
          <span className="resume-title">Click to explore</span>
          <span className="resume-sub">
            <Key>W</Key>
            <Key>A</Key>
            <Key>S</Key>
            <Key>D</Key> move, mouse to look, <Key>E</Key> to interact
          </span>
        </button>
      )}
      {mode === 'map' && <MapPanel />}
      {mode === 'cinematic' && (
        <div className="cinematic-caption" key={recovering ? 'r' : 'g'}>
          {recovering ? `The Day ${recovering.day} gift comes home` : 'A new branch grows toward the star'}
        </div>
      )}
      <Toasts />
      {backend.mode === 'local' && <div className="demo-badge" title="No Supabase keys set. Progress is saved in this browser only.">Local demo</div>}
    </div>
  )
}
