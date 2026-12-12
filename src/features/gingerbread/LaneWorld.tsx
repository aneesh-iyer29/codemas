/**
 * Gingerbread Lane (gingerbread.md §3.8, §4.2 and §11; build-gingerbread changes 1, 8 and 14), in the bakery POI's
 * frame beside the tent (place.tsx mounts it):
 * - laneFeed.ts says what stands on each plot, lane3d.ts builds those houses one per idle slice and swaps them, and
 *   laneArt.ts and plates.ts are the fixed dressing and the words on the plates and signs.
 * - The lane starts within 250 m of the bakery and unloads beyond 450 m (houses disposed, the visitor forgotten); the
 *   registry's latch never unmounts the World, so this is how nothing stays loaded far away. Shots always start it.
 * - featuresReady waits for the lane's first full build (holdFeaturesReady), so shots and the census see every house.
 * - Each plate's prompt gives or takes back your heart (§7 "Prompts"); there is none on your own house or on a sample
 *   that takes no hearts. A heart the server refuses rolls back silently.
 * - One useFeatureFrame: the swaps, the pieces' detail and the lane's visibility (by the camera), the plates' fade
 *   beyond 40 m, and the lane's start and unload (by the player).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { holdFeaturesReady, kernel, prefersReducedMotion, registerInteractable, useFeatureFrame, warmPrograms } from '../../activity'
import { SHOT } from '../../lib/devflags'
import { player } from '../../lib/runtime'
import { groundHeight } from '../../world/shape'
import { glowMaterial, StaticColliders, type Shape } from '../../world/sectors/scatter'
import { candy, plain } from '../../world/sectors/bakery/mats'
import { sampleHearts } from './api'
import { plateLines } from './lane'
import { LaneHouses, type WantOpts } from './lane3d'
import { buildLaneArt, textQuads } from './laneArt'
import { laneFeed } from './laneGame'
import { boardLevels, plateGrounds, PLATE_REACH, PLATE_Y } from './laneSite'
import { PlateAtlas, SIGN_CELL, SIGNPOST_CELL } from './plates'
import { POI_X, POI_YAW, POI_Z, PLOTS, poiToWorld } from './plots'

const POI_Y = groundHeight(POI_X, POI_Z)
const COS = Math.cos(POI_YAW)
const SIN = Math.sin(POI_YAW)
/** The lane starts reading and building within START m of the bakery, and unloads beyond STOP m. */
const START = 250
const STOP = 450
/** Plates show within this many metres of the camera. */
const PLATE_FADE = 40
const NONE: Shape[] = []
/** A house the gallery put on the lane for you: built at once, however near you stand (you arrive under a veil). */
const VISITOR: WantOpts = { force: true, instant: true }
/** The mounted lane, for its frame callback. */
let controls: { frame(cam: THREE.Vector3, dt: number): void } | null = null

const idle: (cb: () => void) => void =
  typeof requestIdleCallback === 'function' ? (cb) => void requestIdleCallback(cb, { timeout: 250 }) : (cb) => void setTimeout(cb, 16)

/** The fixed dressing's geometry and colliders (a disposed geometry is uploaded again if a remount draws it). */
function makeDressing() {
  const art = buildLaneArt({
    levels: boardLevels(groundHeight),
    plateGround: plateGrounds(groundHeight),
    groundAt: (x, z) => groundHeight(...poiToWorld(x, z)),
    originY: POI_Y,
    signCell: SIGN_CELL,
    signpostCell: SIGNPOST_CELL,
  })
  return { solid: art.solid, glow: art.glow, frames: art.frames, colliders: art.colliders, boardY: art.boardY }
}

export default function GingerbreadLane() {
  const dressing = useMemo(() => makeDressing(), [])
  const host = useRef<THREE.Group>(null)
  const [shapes, setShapes] = useState<Shape[][]>(() => PLOTS.map(() => NONE))

  useEffect(() => {
    const at = host.current
    if (!at) return
    const f = laneFeed()
    // everything with a life of its own is made here and disposed in the cleanup, so a remount (StrictMode's, in dev)
    // starts afresh
    const root = new THREE.Group()
    root.name = 'gingerbread-lane'
    const solid = new THREE.Mesh(dressing.solid, plain())
    solid.name = 'gingerbread-lane-dressing'
    solid.receiveShadow = true
    root.add(solid)
    if (dressing.glow) {
      const glow = new THREE.Mesh(dressing.glow, glowMaterial())
      glow.name = 'gingerbread-lane-dressing~glow'
      root.add(glow)
    }
    const atlas = new PlateAtlas()
    const wordsMat = new THREE.MeshStandardMaterial({ map: atlas.atlas.texture, alphaTest: 0.45, roughness: 0.85, metalness: 0 })
    const words = new THREE.Mesh(
      textQuads(dressing.frames, (c) => atlas.atlas.uv(c)),
      wordsMat,
    )
    words.name = 'gingerbread-lane-words'
    root.add(words)
    const houses = new LaneHouses(PLOTS, dressing.boardY, { plain: plain(), glow: glowMaterial(), candy: candy() }, (i, s) =>
      setShapes((prev) => prev.map((x, k) => (k === i ? s : x))),
    )
    root.add(houses.group)
    root.visible = false
    at.add(root)

    let disposed = false
    let active = false
    let pumping = false
    let retry = 0
    let release: ((failed?: boolean) => void) | null = null

    const settle = () => {
      if (release && active && f.loaded() && !houses.busy()) {
        release()
        release = null
      }
    }
    const pump = () => {
      if (pumping || disposed || !active) return
      pumping = true
      idle(() => {
        pumping = false
        if (disposed || !active) return
        let built = -1
        try {
          built = houses.buildOne(player.pos.x, player.pos.z, SHOT || prefersReducedMotion())
        } catch (e) {
          console.error('[codemas] gingerbread lane: building a house failed', e)
        }
        if (built >= 0) pump()
        else if (houses.busy()) {
          clearTimeout(retry)
          retry = window.setTimeout(pump, 400)
        }
        settle()
      })
    }
    const show = () => {
      const rows = f.rows()
      const demo = !!kernel.demo
      const takes = sampleHearts()
      rows.forEach((row, i) => {
        houses.want(i, row, row?.reason === 'visitor' ? VISITOR : undefined)
        atlas.plate(i, row ? plateLines(row, demo, takes) : null)
      })
      pump()
      settle()
    }
    const offFeed = f.subscribe(show)

    const begin = () => {
      if (active) return
      active = true
      release = holdFeaturesReady('gingerbread-lane')
      // warm the dressing's and the words' programs before they show (the houses share the bakery's materials)
      void warmPrograms(root)
      f.start()
      show()
    }
    const end = () => {
      if (!active) return
      active = false
      clearTimeout(retry)
      f.stop()
      houses.unload()
      release?.()
      release = null
    }
    // shots, and a player who arrives already close, start at once (the hold then covers the first build)
    if (SHOT || Math.hypot(player.pos.x - POI_X, player.pos.z - POI_Z) < START) begin()

    controls = {
      frame(cam, dt) {
        const d = Math.hypot(player.pos.x - POI_X, player.pos.z - POI_Z)
        if (!active && (SHOT || d < START)) begin()
        else if (active && !SHOT && d > STOP) end()
        root.visible = active
        if (!active) return
        houses.frame(dt, cam.x, cam.z)
        // the camera in the POI frame (plots.ts worldToPoi, without its array)
        const dx = cam.x - POI_X
        const dz = cam.z - POI_Z
        const cx = COS * dx - SIN * dz
        const cz = SIN * dx + COS * dz
        let near = Infinity
        for (const p of PLOTS) near = Math.min(near, Math.hypot(cx - p.plate[0], cz - p.plate[1]))
        words.visible = near < PLATE_FADE
      },
    }

    // the plates' prompts: give or take back your heart
    const offs = PLOTS.map((p, i) => {
      const [x, z] = poiToWorld(p.plate[0], p.plate[1])
      return registerInteractable({
        id: `gingerbread-plate-${p.id}`,
        pos: new THREE.Vector3(x, groundHeight(x, z) + PLATE_Y, z),
        radius: PLATE_REACH,
        when: () => active && f.takesHeart(i),
        label: () => {
          const row = f.rows()[i]
          if (!row || !f.takesHeart(i)) return null
          return row.hearted ? 'Take back your heart' : `Give ${row.name} a heart`
        },
        action: () => {
          f.heart(i).catch((e) => console.warn('[codemas] gingerbread lane: the heart was refused', e))
        },
      })
    })

    return () => {
      disposed = true
      controls = null
      offFeed()
      offs.forEach((off) => off())
      end()
      houses.onColliders = () => {}
      houses.dispose()
      at.remove(root)
      words.geometry.dispose()
      wordsMat.dispose()
      atlas.dispose()
      dressing.solid.dispose()
      dressing.glow?.dispose()
    }
  }, [dressing])

  useFeatureFrame((state, dt) => controls?.frame(state.camera.position, dt))

  return (
    <group ref={host} name="gingerbread-lane-frame" position={[POI_X, POI_Y, POI_Z]} rotation={[0, POI_YAW, 0]}>
      <StaticColliders shapes={dressing.colliders} tag="gingerbread-lane" />
      {PLOTS.map((p, i) => (
        <group key={p.id} position={[p.x, dressing.boardY[i], p.z]} rotation={[0, p.yaw, 0]}>
          <StaticColliders shapes={shapes[i]} tag="gingerbread-lane" />
        </group>
      ))}
    </group>
  )
}
