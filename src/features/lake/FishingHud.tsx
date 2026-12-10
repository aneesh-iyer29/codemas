/**
 * The fishing HUD inside the activity shell (fishing.md §7, build-lake.md change 4): the depth gauge on the right edge
 * (`HudSlot` layer), and the tension meter, the callout, the reveal card and the first casts' tips (`HudSlot` card).
 * Per-frame values go straight into CSS variables and text nodes from one animation frame loop, never through React.
 */
import { useEffect, useRef, useState } from 'react'
import { HudSlot } from '../../activity'
import { PH, TUNING } from './sim'
import { run, useFishUi } from './run'
import './fishing.css'

const TICKS = [0, 4, 8, 12]

export function FishingHud() {
  const phase = useFishUi((s) => s.phase)
  const callout = useFishUi((s) => s.callout)
  const caption = useFishUi((s) => s.caption)
  const card = useFishUi((s) => s.card)
  const tip = useFishUi((s) => s.tip)
  const touch = useFishUi((s) => s.touch)
  const gauge = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const meter = useRef<HTMLDivElement>(null)
  const togo = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState<number | null>(null)

  useEffect(() => {
    let raf = 0
    let lastLine = -1
    let lastGo = -1
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const s = run.sim
      if (!s) return
      const g = gauge.current
      if (g) {
        // the line runs on past the gauge's 12 m while reeling (to depth + 3): the dot stops at the bottom
        g.style.setProperty('--line', Math.min(1, s.line / TUNING.maxDepth).toFixed(4))
        g.style.setProperty('--lo', (s.bandLo / TUNING.maxDepth).toFixed(4))
        g.style.setProperty('--hi', (s.bandHi / TUNING.maxDepth).toFixed(4))
        g.style.setProperty('--esc', (Math.min(1, (s.depth + TUNING.escape) / TUNING.maxDepth)).toFixed(4))
        const l = Math.round(s.line * 10)
        if (l !== lastLine && readout.current) {
          lastLine = l
          readout.current.textContent = `${(l / 10).toFixed(1)} m`
        }
      }
      const m = meter.current
      if (m) {
        m.style.setProperty('--t', Math.min(1, s.tension / 1.2).toFixed(4))
        const zone = s.tension >= TUNING.red ? 'red' : s.tension >= 0.7 ? 'amber' : 'ok'
        if (m.dataset.zone !== zone) m.dataset.zone = zone
        const warn = s.shake > 0 ? '1' : ''
        if ((m.dataset.warn ?? '') !== warn) m.dataset.warn = warn
        const go = Math.round(Math.max(0, s.line) * 10)
        if (go !== lastGo && togo.current) {
          lastGo = go
          togo.current.textContent = `${(go / 10).toFixed(1)} m to go`
        }
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  // a miss shows for 1.6 s; "Strike!" until the strike or the miss
  useEffect(() => {
    if (!callout) return setShown(null)
    setShown(callout.id)
    if (callout.big) return
    const t = setTimeout(() => setShown((id) => (id === callout.id ? null : id)), 1600)
    return () => clearTimeout(t)
  }, [callout])

  if (phase < 0) return null
  const reel = phase === PH.REEL && !card
  return (
    <>
      <HudSlot name="layer">
        <div
          ref={gauge}
          className="fish-gauge lg lg-clear lg-capsule"
          data-phase={phase}
          data-touch={touch ? '' : undefined}
          data-cut={caption ? '' : undefined}
          aria-hidden="true"
        >
          <div className="fish-gauge-track">
            {TICKS.map((d) => (
              <span key={d} className="fish-tick" style={{ top: `${(d / TUNING.maxDepth) * 100}%` }}>
                {d}
              </span>
            ))}
            <div className="fish-band" />
            <div className="fish-esc" />
            <div className="fish-dot">
              <span ref={readout} className="fish-readout">
                0.0 m
              </span>
            </div>
          </div>
        </div>
      </HudSlot>
      <HudSlot name="card">
        <div className="fish-stack">
          {caption && <div className="fish-callout lg lg-thick lg-lens lg-capsule">{caption}</div>}
          {callout && shown === callout.id && !caption && (
            <div key={callout.id} className={`fish-callout lg lg-thick lg-lens lg-capsule${callout.big ? ' is-big' : ''}`}>
              {callout.text}
            </div>
          )}
          {card && (
            <div className={`fish-card lg lg-thick lg-sheen lg-panel is-${card.tone}`}>
              <div className="fish-card-title display">{card.title}</div>
              <div className="fish-card-body">{card.body}</div>
              {card.meta && <div className="fish-card-meta">{card.meta}</div>}
            </div>
          )}
          {reel && !touch && (
            <div ref={meter} className="fish-meter lg lg-clear lg-capsule" data-zone="ok">
              <div className="fish-meter-fill" />
              <div className="fish-meter-red" />
              <span ref={togo} className="fish-togo">
                0.0 m to go
              </span>
            </div>
          )}
          {tip && !card && !caption && <div className="fish-tip">{tip}</div>}
        </div>
        <div className="fish-live" aria-live="polite">
          {caption ?? (card ? `${card.title} ${card.body}` : callout && shown === callout.id ? callout.text : '')}
        </div>
      </HudSlot>
    </>
  )
}
