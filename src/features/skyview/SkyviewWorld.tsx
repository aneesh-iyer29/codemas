/**
 * Skyview's World (FEATURES.md §2.14), mounted once the player comes near the lighthouse or the observatory: the
 * spyglass and the stargazing blankets, the stations' prompts, how other players look at them, and the night sky while
 * a stargaze runs or its night is still lifting. It also warms what the stations need (the activities' chunks and the
 * portrait) soon after it mounts.
 */
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { activeId, prefetchActivity, registerInteractable, registerPresenceView, startActivity, useFeatureFrame, type Remote, type RemotePose } from '../../activity'
import { player } from '../../lib/runtime'
import { runTicks, useTick } from './frame'
import { NightSky } from './NightSky'
import { loadPortrait } from './portrait'
import { onSky, sky } from './skyState'
import { Spyglass } from './Spyglass'
import { StarBlankets } from './StarBlankets'
import { LOOKOUT_GEO, STATIONS, STATION_IDS, onDeck, type StationId } from './stations'

const PROMPTS: { station: StationId; text: string }[] = [
  { station: 'blanket-l', text: 'Lie back and stargaze' },
  { station: 'blanket-r', text: 'Lie back and stargaze' },
  { station: 'scope', text: 'Look through the telescope' },
]

/**
 * Whether the player stands on the gallery deck (stations.ts `onDeck`). The spyglass's prompt shows only there, so it
 * never shows through the wall from inside the tower, and the long beam mounts only there (or in the lookout).
 */
const onGallery = () => onDeck(player.pos.x, player.pos.y - 1.6, player.pos.z)

function registerPrompts(): () => void {
  const spyglass = registerInteractable({
    id: 'skyview-spyglass',
    pos: LOOKOUT_GEO.pivot,
    radius: 2.2,
    when: () => player.grounded && onGallery(),
    label: () => 'Look through the spyglass',
    action: () => {
      void startActivity('lookout', {})
    },
  })
  const offs = PROMPTS.map(({ station, text }) => {
    const g = STATIONS[station]
    return registerInteractable({
      id: `skyview-${station}`,
      pos: g.prompt,
      radius: g.radius,
      when: () => player.grounded,
      label: () => text,
      action: () => {
        void startActivity('telescope', { station })
      },
    })
  })
  return () => {
    spyglass()
    offs.forEach((off) => off())
  }
}

/** Others at the spyglass: leaning on the eyepiece (the spyglass head follows their aim, Spyglass.tsx). */
const LEAN_YAW = LOOKOUT_GEO.yaw + Math.PI
const lookoutView = {
  pose(_r: Readonly<Remote>, out: RemotePose) {
    out.pos.copy(LOOKOUT_GEO.standRoot)
    out.pos.y += 1.6
    out.yaw = LEAN_YAW
    out.pitch = 0
    out.pose = 'lean'
  },
}

/** Others stargazing: reclined on their blanket, or leaning at the telescope's ladder (`act.s` is the station). */
function stationOfRemote(r: Readonly<Remote>): StationId | null {
  const s = r.state.act?.s
  return typeof s === 'number' && s >= 0 && s < STATION_IDS.length ? STATION_IDS[s] : null
}

const telescopeView = {
  pose(r: Readonly<Remote>, out: RemotePose) {
    const id = stationOfRemote(r)
    if (!id) return
    const g = STATIONS[id]
    out.pos.copy(g.root)
    out.pos.y += 1.6
    out.yaw = g.rootYaw
    out.pitch = 0
    out.pose = id === 'scope' ? 'lean' : 'recline'
  },
  badge(r: Readonly<Remote>) {
    return stationOfRemote(r) === 'scope' ? 'At the telescope' : 'Stargazing'
  },
}

const skyShown = () => sky.show

const LongBeam = lazy(() => import('./LongBeam'))

/** Mounts the long beam while the player is on the gallery (or at the spyglass), and lets it go 1 s after they leave. */
function LongBeamGate() {
  const [on, setOn] = useState(false)
  const st = useRef({ on: false, offAt: 0 })
  useTick(() => {
    const s = st.current
    const now = performance.now()
    if (onGallery() || activeId() === 'lookout') {
      s.offAt = now + 1000
      if (!s.on) setOn((s.on = true))
    } else if (s.on && now > s.offAt) setOn((s.on = false))
  })
  return on ? (
    <Suspense fallback={null}>
      <LongBeam />
    </Suspense>
  ) : null
}

export default function SkyviewWorld() {
  const night = useSyncExternalStore(onSky, skyShown, skyShown)
  // skyview's one frame hook: every part's tick (frame.ts)
  useFeatureFrame(runTicks)

  useEffect(() => registerPrompts(), [])
  useEffect(() => registerPresenceView('telescope', telescopeView), [])
  useEffect(() => registerPresenceView('lookout', lookoutView), [])
  useEffect(() => {
    // what the stations need, fetched while the player walks over
    const id = setTimeout(() => {
      void prefetchActivity('lookout')
      void prefetchActivity('telescope')
      void loadPortrait()
    }, 1500)
    return () => clearTimeout(id)
  }, [])

  return (
    <>
      <Spyglass />
      <StarBlankets />
      <LongBeamGate />
      {night && <NightSky />}
    </>
  )
}
