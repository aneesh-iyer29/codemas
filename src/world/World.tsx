import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Physics, useRapier } from '@react-three/rapier'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { useClock } from '../lib/clock'
import { CHRISTMAS, currentDay, SHOW_OTHER_PLAYERS } from '../lib/config'
import { player } from '../lib/runtime'
import { grownSegments, useGame } from '../lib/store'
import { BranchPath } from './BranchPath'
import { CameraDirector } from './CameraDirector'
import { Forest } from './Forest'
import { Ground, GroundCollider } from './Ground'
import { MapView } from './MapView'
import { Pois } from './Pois'
import { Player } from './Player'
import { Multiplayer } from './Players'
import { LocalAvatar } from './LocalAvatar'
import { Presents } from './Presents'
import { FOG_DENSITY, HAZE, Sky, SUN_DIR } from './Sky'
import { Mountains } from './Mountains'
import { Snow } from './Snow'
import { Spawn } from './Spawn'
import { HiddenGifts } from './HiddenGifts'
import { ChristmasTree } from './Tree'
import { Details } from './Details'
import { Rehearsal, Sectors } from './sectors'
import { loadSectors } from './sectors/load'
import { Center } from './Center'
import { Safe } from './Safe'
import { GradeEffect } from './GradeEffect'
import { guardBloomInput } from './bloomGuard'
import { bindEnvTarget, EnvDriver } from './EnvDriver'
import { buildRailMask } from './rail/conflicts'
import { SHADOW_FOCUS, SHADOW_HALF } from './sunFocus'
import { FPS, PLAY, RAILMASK, SHOT, shows } from '../lib/devflags'
import { backend } from '../lib/backend'
import { startWorldClock } from '../lib/worldTime'
import { tickRail } from './rail/timetable'
import { endActivity, lifecycle, useActivity } from '../activity/store'
import { ActivityBoundary } from '../activity/hooks'
import { bindCanvas } from '../activity/gestures'
import { bindMouseLook } from '../activity/input'
import { bindRenderer } from '../activity/transitions'
import { FeatureWorlds } from '../features/registry'
import { declineQuality, loadQuality, onQuality, quality, type Quality } from '../lib/quality'
import './dev'
import { groundHeight, smoothstep } from './shape'

/**
 * The sun's shadow box (±SHADOW_HALF, following the player) fades out over its outer 15% instead of stopping at a
 * hard edge, which showed as a dark rectangle from high views (addendum 5). Inside that band nothing changes: the
 * branch is skipped and the shadow is today's. Patched into three's PCF lookup once, before anything compiles.
 */
const EDGE_GLSL = `
				vec2 cmEdge = min( shadowCoord.xy, 1.0 - shadowCoord.xy );
				float cmEdgeD = min( cmEdge.x, cmEdge.y );
				if ( cmEdgeD < 0.15 ) shadow = mix( 1.0, shadow, smoothstep( 0.0, 0.15, cmEdgeD ) );`
if (!THREE.ShaderChunk.shadowmap_pars_fragment.includes('cmEdge')) {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment
  const at = ') * 0.2;'
  if (chunk.split(at).length === 2) THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(at, at + EDGE_GLSL)
  else if (import.meta.env.DEV) console.warn('[world] shadow edge fade: three\'s PCF chunk changed; the box edge stays hard')
}
/**
 * Shadow strength by camera height above the ground: today's up to 150 m (walking, gliding, the lighthouse gallery,
 * drone views), easing to 0.6 by 700 m (the landing orbit and the far views), where the box reads as a patch.
 */
const shadowByHeight = (h: number) => 1 - 0.4 * smoothstep(150, 700, h)

/**
 * Low evening sun whose shadow box follows the player, so shadows stay crisp wherever you walk.
 * It sits a bit higher than the glow in the sky, so shadows are long but not endless.
 */
function Sunlight({ mapSize }: { mapSize: number }) {
  const light = useRef<THREE.DirectionalLight>(null)
  const dir = useMemo(() => new THREE.Vector3(SUN_DIR.x, 0.42, SUN_DIR.z).normalize(), [])
  const pinned = useMemo(() => new THREE.Vector3(), [])
  const idle = useMemo(() => new THREE.Vector3(0, 10, 0), [])
  useEffect(() => {
    bindEnvTarget('sun', light.current)
    return () => bindEnvTarget('sun', null)
  }, [])
  useFrame(({ camera }) => {
    const l = light.current!
    const st = useGame.getState()
    const k = shadowByHeight(camera.position.y - groundHeight(camera.position.x, camera.position.z))
    if (l.shadow.intensity !== k) l.shadow.intensity = k
    // dev: a pinned review camera (__codemas.cam) gets shadows around whatever it looks at
    const devCam = import.meta.env.DEV ? (window as unknown as { __codemas?: { cam?: { look: number[] } | null } }).__codemas?.cam : null
    const focus = devCam
      ? pinned.set(devCam.look[0], 0, devCam.look[2])
      : st.phase === 'ready' && st.mode === 'play'
        ? player.pos
        : idle
    // snap to texel-sized steps to avoid shimmering edges
    const snap = 0.5
    const fx = Math.round(focus.x / snap) * snap
    const fz = Math.round(focus.z / snap) * snap
    l.target.position.set(fx, 0, fz)
    l.position.set(fx + dir.x * 180, dir.y * 180, fz + dir.z * 180)
    SHADOW_FOCUS.set(fx, 0, fz)
    l.target.updateMatrixWorld()
  })
  return (
    <directionalLight
      ref={light}
      color="#ffbf8c"
      intensity={2.7}
      castShadow
      shadow-mapSize={[mapSize, mapSize]}
      shadow-camera-left={-SHADOW_HALF}
      shadow-camera-right={SHADOW_HALF}
      shadow-camera-top={SHADOW_HALF}
      shadow-camera-bottom={-SHADOW_HALF}
      shadow-camera-near={10}
      shadow-camera-far={460}
      shadow-bias={-0.0004}
      shadow-normalBias={0.06}
      shadow-radius={4}
    />
  )
}

function DevPhysicsHandle() {
  const { world, rapier, colliderStates } = useRapier()
  const { scene, gl, camera } = useThree()
  if (import.meta.env.DEV) Object.assign((window as unknown as { __codemas: object }).__codemas ?? {}, { world, rapier, colliderStates, scene, gl, camera })
  return null
}

/**
 * The activity framework's hooks into the canvas: gestures and mouse look on the canvas element, the renderer for
 * warmPrograms, and the running activity's World (inside Physics, in its own named group).
 */
function ActivityLayer() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    bindRenderer({ gl, scene, camera })
    const offGestures = bindCanvas(gl.domElement, camera)
    const offLook = bindMouseLook(gl.domElement)
    return () => {
      bindRenderer(null)
      offGestures()
      offLook()
    }
  }, [gl, scene, camera])
  const cur = useActivity((s) => s.current)
  const run = cur && cur.phase !== 'loading' ? lifecycle.running() : null
  const ActWorld = run?.mod.World
  if (!run || !ActWorld) return null
  return (
    <group name={`activity-${run.def.id}`}>
      <ActivityBoundary key={run.since} title={run.def.title} onError={() => endActivity('error')}>
        <ActWorld ctx={run.ctx} />
      </ActivityBoundary>
    </group>
  )
}

/** Dev ?fps=N: steps the frame loop from a timer at exactly N frames a second (the Canvas runs frameloop="never"). */
function FixedRate({ fps }: { fps: number }) {
  const advance = useThree((s) => s.advance)
  useEffect(() => {
    let t = 0
    const id = setInterval(() => {
      t += 1 / fps
      advance(t)
    }, 1000 / fps)
    return () => clearInterval(id)
  }, [advance, fps])
  return null
}

/**
 * Samples the rail clock once at the very start of each frame (before Player's −3), so the driver, the camera rig, the
 * seat and the coaches all read the same `railNow()` (train.md §9.1).
 */
function FrameClock() {
  useFrame(() => {
    tickRail()
  }, -10)
  return null
}

/** Flips worldReady after the first frames render, so the loading screen can fade. */
function ReadySignal() {
  const frames = useRef(0)
  useFrame(() => {
    frames.current++
    if (frames.current === 3) useGame.setState({ worldReady: true })
  })
  return null
}

/**
 * `tier` is the quality now (a decline mid-session drops N8AO and snow); `lowAtLoad` is the tier the page loaded
 * with, which the shadow map and multisampling keep until a reload (FEATURES.md §2.10).
 */
function Scene({ tier, lowAtLoad }: { tier: Quality; lowAtLoad: boolean }) {
  // read first, before anything below renders: Sectors renders only in a pass that began with every chunk in
  const sectorsReady = loadSectors().done
  const date = useClock(30)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const overworld = useRef<THREE.Group>(null)
  useEffect(() => {
    bindEnvTarget('hemi', hemi.current)
    bindEnvTarget('overworld', overworld.current)
    return () => {
      bindEnvTarget('hemi', null)
      bindEnvTarget('overworld', null)
    }
  }, [])
  const railMask = useMemo(() => (RAILMASK ? buildRailMask() : null), [])
  // one element for the page: drei's EnvironmentPortal re-runs its scene effect whenever its children change identity
  // (inline Lightformers do on every render), and that effect's cleanup and re-run put environmentIntensity back to 1,
  // undoing the env's night ×0.3 (EnvDriver also re-asserts it each frame); it no longer re-renders the cube either
  const environment = useMemo(
    () => (
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.4} color="#ffc69a" position={[-8, 3, -10]} scale={[16, 5, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#8fa2ff" position={[0, 14, 0]} rotation-x={Math.PI / 2} scale={[30, 30, 1]} />
        <Lightformer form="ring" intensity={3} color="#fff1d6" position={[8, 10, 6]} scale={4} />
        <Lightformer form="rect" intensity={0.8} color="#ece8f6" position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[30, 30, 1]} />
      </Environment>
    ),
    [],
  )
  const progress = useGame((s) => s.progress)
  const solves = useGame((s) => s.solves)
  const profile = useGame((s) => s.profile)
  const phase = useGame((s) => s.phase)
  const growing = useGame((s) => s.growing)

  const solvedEarly = Object.keys(solves).filter((d) => Number(d) <= 11).length
  const grown = useMemo(
    () => grownSegments(profile?.id ?? '', growing ? Math.max(0, solvedEarly - 1) : solvedEarly, null),
    [profile?.id, solvedEarly, growing],
  )
  // Lights on the tree: a few always on, more as everyone solves (eases toward fully lit around ~2,500 solves).
  const litFraction = 0.14 + 0.86 * (1 - Math.exp(-progress.solves / 900))
  const starLit = date.getTime() >= CHRISTMAS.getTime()
  const day = currentDay(date)

  return (
    <>
      <color attach="background" args={[HAZE]} />
      <fogExp2 attach="fog" args={[HAZE, FOG_DENSITY]} />
      {/* shadows take the cool sky colour; snow bounces light back up */}
      <hemisphereLight ref={hemi} args={['#7f8fe0', '#e4dcef', 0.85]} />
      <Sunlight mapSize={lowAtLoad ? 1024 : 4096} />
      {environment}

      <EnvDriver fogColor={HAZE} fogDensity={FOG_DENSITY} background={HAZE} />
      <FrameClock />

      {/* one variable step per frame, right after Player (−3) moves the body and before CameraDirector (−1) */}
      <Physics gravity={[0, -26, 0]} timeStep="vary" updatePriority={-2}>
        {/* the world an activity can hide (env hideWorld): its colliders stay */}
        <group name="overworld" ref={overworld}>
          <Sky />
          <Mountains />
          <Snow intensity={Math.min(1, 0.15 + day / 12)} scale={tier === 'low' ? 0.35 : 1} />
          <Ground />
          <Forest />
          <ChristmasTree litFraction={litFraction} starLit={starLit} />
          <BranchPath grown={grown} growing={growing} />
          <Presents topReady={grown.size >= 11 && !growing} />
          {shows(6) && (
            <group name="spawn">
              <Safe name="Spawn">
                <Spawn />
              </Safe>
            </group>
          )}
          {shows('center') && (
            <group name="center">
              <Safe name="Center">
                <Center />
              </Safe>
            </group>
          )}
          {shows('frontier') && (
            <group name="frontier">
              <Safe name="Details">
                <Details />
              </Safe>
            </group>
          )}
          <Sectors ready={sectorsReady} />
          <Pois />
          {railMask && <primitive object={railMask} />}
          {/* last, so the terrain's collider (its box covers the whole world) is made after the rest of the overworld's:
              Rapier's first step costs far less that way (Ground.tsx) */}
          <GroundCollider />
        </group>
        <HiddenGifts />
        {phase === 'ready' && (!SHOT || PLAY) && <Player />}
        <ActivityLayer />
        {/* features: outside the overworld group; each in its own Safe and Suspense, so none holds up the loader */}
        <FeatureWorlds />
        <DevPhysicsHandle />
        {/* last inside Physics: throws away the first pass that renders the sectors and all after them (sectors/index.tsx) */}
        {sectorsReady && <Rehearsal />}
      </Physics>
      {SHOW_OTHER_PLAYERS && phase === 'ready' && <Multiplayer />}
      {phase === 'ready' && <LocalAvatar />}

      <CameraDirector />
      <ReadySignal />
      <MapView />

      <EffectComposer multisampling={lowAtLoad ? 0 : 4} enableNormalPass={false}>
        {tier === 'high' ? <N8AO aoRadius={2} intensity={1.1} distanceFalloff={0.8} halfRes quality="performance" color="#3b3f7a" /> : <></>}
        <Bloom ref={guardBloomInput} mipmapBlur intensity={0.9} luminanceThreshold={0.9} luminanceSmoothing={0.25} radius={0.8} />
        <GradeEffect />
        <Vignette offset={0.3} darkness={0.42} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </>
  )
}

/**
 * Declines count only once the world has been ready a few seconds (shader compiles and decoding while it loads aren't
 * the device being slow), and are remembered for the next load only once it has run a while.
 */
const SETTLE_MS = 5000
const REMEMBER_AFTER_MS = 20_000
/**
 * PerformanceMonitor's [decline below, incline at or above] for its measured frame rate. drei counts N frames over
 * N − 1 intervals, so it reads about 10% high at 40 fps: 45 declines below a true ~41 fps on a 60 Hz display, 55 below
 * a true ~50 on 120 Hz. It never inclines: drei reads a steady 60 as 64, so an incline fired every 2.5 s on any
 * machine that kept up, and raising dpr past what the page loaded with could push a capable machine into a decline.
 */
const monitorBounds = (refreshRate: number): [number, number] => (refreshRate > 100 ? [55, Infinity] : [45, Infinity])

export function World() {
  // every sector's chunk at once, before the scene first renders (sectors/load.ts)
  loadSectors()
  useEffect(() => startWorldClock(backend.mode === 'supabase' ? () => backend.serverTime() : undefined), [])
  const lowAtLoad = loadQuality() === 'low'
  const [tier, setTier] = useState<Quality>(quality)
  const [dpr, setDpr] = useState(lowAtLoad ? 1 : 1.5)
  const readyAt = useRef(0)
  useEffect(() => onQuality(setTier), [])
  useEffect(
    () =>
      useGame.subscribe((st) => {
        if (st.worldReady && !readyAt.current) readyAt.current = performance.now()
      }),
    [],
  )
  return (
    <Canvas
      id="world"
      shadows="percentage"
      frameloop={FPS ? 'never' : 'always'}
      dpr={dpr}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 72, near: 0.1, far: 7000, position: [0, 30, 90] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NoToneMapping // the ToneMapping effect does it after bloom
        gl.domElement.tabIndex = -1 // focus returns here after an activity
      }}
    >
      {FPS > 0 && <FixedRate fps={FPS} />}
      <PerformanceMonitor
        bounds={monitorBounds}
        onDecline={() => {
          // ?fps=N steps frames from a timer, so its frame rate says nothing about the device
          const since = readyAt.current > 0 ? performance.now() - readyAt.current : 0
          if (FPS > 0 || since < SETTLE_MS) return
          if (declineQuality(since > REMEMBER_AFTER_MS && !SHOT)) setDpr(1)
        }}
      />
      <Suspense fallback={null}>
        <Scene tier={tier} lowAtLoad={lowAtLoad} />
      </Suspense>
    </Canvas>
  )
}
