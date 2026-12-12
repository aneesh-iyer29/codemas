/**
 * The gingerbread feature's world at the bakery (build-gingerbread change 2, gingerbread.md §4.1): the Decorating Tent
 * in the bakery POI's frame (world/Pois.tsx puts that group at `poiCenter`, turned by `faceTreeYaw`; plots.ts holds the
 * same frame):
 * - the tent's art (tent.ts `buildTent`): one solid draw and one glow draw, no shadows cast;
 * - the idle stations' wall kits: one instanced draw, a kit on each turntable but the one the player decorates at;
 * - the tent's colliders (poles, table, shelves, lectern, cake stand);
 * - the four stand spots' prompts, which start build mode (§7 "Prompts"), and the lectern's, which opens the gallery;
 *   both chunks load on the way in;
 * - Gingerbread Lane beside it (LaneWorld.tsx), which starts and unloads by the player's distance.
 * Everything here is built once and disposed on unmount.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { prefetchActivity, prefetchNear, registerInteractable, startActivity, useActivity } from '../../activity'
import { player } from '../../lib/runtime'
import { groundHeight } from '../../world/shape'
import { glowMaterial, StaticColliders } from '../../world/sectors/scatter'
import { plain } from '../../world/sectors/bakery/mats'
import GingerbreadLane from './LaneWorld'
import { LECTERN, POI_X, POI_YAW, POI_Z, STAND_X, STATIONS, TURNTABLE_TOP, poiToWorld } from './plots'
import { hasHouse, onTableStation, tableStation } from './table'
import { buildTent, buildWallKit, tentColliders } from './tent'

const POI_Y = groundHeight(POI_X, POI_Z)
/** The prompts' reach round each stand spot (§2 "Interactions"). */
const STATION_R = 1.4
/** The lectern prompt's reach (§2 "Interactions"). */
const LECTERN_R = 1.6

/** Each idle station's wall kit on its turntable; the one at the player's table (table.ts) goes. */
function showKits(kits: THREE.InstancedMesh) {
  const m = new THREE.Matrix4()
  const at = tableStation()
  STATIONS.forEach((st, i) => {
    kits.setMatrixAt(i, i === at - 1 ? m.makeScale(0, 0, 0) : m.makeTranslation(st.x, TURNTABLE_TOP, st.z))
  })
  kits.instanceMatrix.needsUpdate = true
}

/** The stand spots' prompts: E (or a tap) starts build mode at that station; the lectern's opens the gallery. */
function registerPrompts(): () => void {
  // the station whose start is loading: its prompt says so meanwhile
  let opening = 0
  const offs = STATIONS.map((st, i) => {
    const n = i + 1
    const [x, z] = poiToWorld(STAND_X, st.z)
    return registerInteractable({
      id: `gingerbread-station-${n}`,
      pos: new THREE.Vector3(x, POI_Y + 1, z),
      radius: STATION_R,
      when: () => player.grounded,
      label: () => {
        if (opening === n && useActivity.getState().current?.phase === 'loading') {
          return { text: 'Opening the decorating table…', pending: true }
        }
        return hasHouse() ? 'Decorate your gingerbread house' : 'Build a gingerbread house'
      },
      action: () => {
        opening = n
        void startActivity('build', { station: n })
      },
    })
  })
  const [lx, lz] = poiToWorld(LECTERN.x, LECTERN.z)
  offs.push(
    registerInteractable({
      id: 'gingerbread-gallery',
      pos: new THREE.Vector3(lx, POI_Y + 1, lz),
      radius: LECTERN_R,
      when: () => player.grounded,
      label: () => {
        const cur = useActivity.getState().current
        if (cur?.id === 'gallery' && cur.phase === 'loading') return { text: 'Opening the gallery…', pending: true }
        return 'Browse everyone’s houses'
      },
      action: () => {
        opening = 0
        void startActivity('gallery', {})
      },
    }),
  )
  return () => offs.forEach((off) => off())
}

export default function GingerbreadWorld() {
  const art = useMemo(() => {
    const tent = buildTent()
    const solid = new THREE.Mesh(tent.solid, plain())
    solid.name = 'gingerbread-tent'
    solid.receiveShadow = true
    const glow = new THREE.Mesh(tent.glow, glowMaterial())
    glow.name = 'gingerbread-tent-lights'
    const kits = new THREE.InstancedMesh(buildWallKit(), plain(), STATIONS.length)
    kits.name = 'gingerbread-wall-kits'
    const m = new THREE.Matrix4()
    STATIONS.forEach((st, i) => kits.setMatrixAt(i, m.makeTranslation(st.x, TURNTABLE_TOP, st.z)))
    kits.instanceMatrix.needsUpdate = true
    kits.computeBoundingSphere()
    return { solid, glow, kits, shapes: tentColliders() }
  }, [])
  useEffect(
    () => () => {
      art.solid.geometry.dispose()
      art.glow.geometry.dispose()
      art.kits.geometry.dispose()
      art.kits.dispose()
    },
    [art],
  )
  // the player's own house stands on the turntable they decorate at: that kit goes while they do
  useEffect(() => {
    const { kits } = art
    const show = () => showKits(kits)
    show()
    return onTableStation(show)
  }, [art])
  useEffect(() => {
    const off = registerPrompts()
    const [x, z] = poiToWorld(STAND_X, (STATIONS[0].z + STATIONS[STATIONS.length - 1].z) / 2)
    const stop = prefetchNear([{ x, z }], 40, () => {
      void prefetchActivity('build')
      void prefetchActivity('gallery')
    })
    return () => {
      off()
      stop()
    }
  }, [])
  return (
    <>
      <group name="gingerbread-tent-frame" position={[POI_X, POI_Y, POI_Z]} rotation={[0, POI_YAW, 0]}>
        <primitive object={art.solid} />
        <primitive object={art.glow} />
        <primitive object={art.kits} />
        <StaticColliders shapes={art.shapes} tag="gingerbread-tent" />
      </group>
      <GingerbreadLane />
    </>
  )
}
