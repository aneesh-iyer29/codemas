/**
 * The gingerbread feature's world at the bakery (build-gingerbread change 2, gingerbread.md §4.1): the Decorating Tent
 * in the bakery POI's frame (world/Pois.tsx puts that group at `poiCenter`, turned by `faceTreeYaw`; plots.ts holds the
 * same frame):
 * - the tent's art (tent.ts `buildTent`): one solid draw and one glow draw, no shadows cast;
 * - the idle stations' wall kits: one instanced draw, a kit on each turntable;
 * - the tent's colliders (poles, table, shelves, lectern, cake stand).
 * Everything here is built once and disposed on unmount.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { groundHeight } from '../../world/shape'
import { glowMaterial, StaticColliders } from '../../world/sectors/scatter'
import { plain } from '../../world/sectors/bakery/mats'
import { POI_X, POI_YAW, POI_Z, STATIONS, TURNTABLE_TOP } from './plots'
import { buildTent, buildWallKit, tentColliders } from './tent'

const POI_Y = groundHeight(POI_X, POI_Z)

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
  return (
    <group name="gingerbread-tent-frame" position={[POI_X, POI_Y, POI_Z]} rotation={[0, POI_YAW, 0]}>
      <primitive object={art.solid} />
      <primitive object={art.glow} />
      <primitive object={art.kits} />
      <StaticColliders shapes={art.shapes} tag="gingerbread-tent" />
    </group>
  )
}
