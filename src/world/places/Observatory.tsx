import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { glowMaterial, propMaterial, propMaterialBare, StaticColliders, type Prop } from '../sectors/scatter'
import { ICO1 } from '../sectors/observatory/geo'
import { MAIN, OBSERVATORY, PLAZA } from '../sectors/observatory/poi'
import { SPOT_LIST } from '../sectors/observatory/spots'
import { Detail, FONT_BODY, FONT_DISPLAY, type HidingSpot } from './kit'

/*
 * The Starfall Observatory: a hilltop campus in the POI's local frame (+Z toward the tree, where players
 * arrive). The geometry is built once in sectors/observatory/poi.ts and merged by material:
 *   - the great observatory at (0, -9): a white stone drum 14 m across under a silver dome whose shutter
 *     stands open, the great telescope looking out through the slit; the dome sweeps slowly to and fro;
 *   - inside: the telescope pier, the astronomer's desk, a globe, bookshelves, a spiral stair up to a
 *     gallery, a chalkboard, a star chart, and the plan chest (back right) with its deep top drawer pulled right out;
 *   - the star plaza in front, with the great orrery turning at its heart; the annex (left, smoking
 *     chimney, glazed walkway to the drum), the indigo planetarium (right), the telescope deck (front
 *     right), the visitor telescope on its plinth (front left), the sextant, the radio mast, the campus wall.
 */

/** Hiding places for a locked gift, in this POI's local frame (defined in sectors/observatory/spots.ts). */
export const SPOTS: HidingSpot[] = SPOT_LIST

let metalMat: THREE.MeshStandardMaterial | null = null
/** polished metal (the dome, the telescopes, the orrery's brass): vertex coloured, shiny, no snow */
const metalMaterial = () => (metalMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.3 }))
let smokeMat: THREE.MeshStandardMaterial | null = null
const smokeMaterial = () => (smokeMat ??= new THREE.MeshStandardMaterial({ color: '#e9e8f0', roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }))
let beaconMat: THREE.MeshBasicMaterial | null = null
const beaconMaterial = () => (beaconMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))

/** A built prop as one lit mesh plus its glowing parts. */
function Merged({ name, prop, mat, shadow = true }: { name: string; prop: Prop; mat: THREE.Material; shadow?: boolean }) {
  return (
    <>
      {prop.solid && <mesh name={name} geometry={prop.solid} material={mat} castShadow={shadow} receiveShadow />}
      {prop.glow && <mesh name={`${name}~glow`} geometry={prop.glow} material={glowMaterial()} />}
    </>
  )
}

/** woodsmoke puffs over the annex chimney */
const PUFFS = 9
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()

export function Observatory() {
  const b = OBSERVATORY()
  const dome = useRef<THREE.Group>(null)
  const orbits = useRef<(THREE.Group | null)[]>([])
  const smoke = useRef<THREE.InstancedMesh>(null)

  // the one loop: the dome's sweep, the orrery, the mast's beacons and the annex chimney's woodsmoke
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    // the dome (and the telescope in it) sweeps slowly to and fro across the sky
    if (dome.current) dome.current.rotation.y = 0.3 * Math.sin(t * 0.055)
    // the orrery's planets turn, the inner ones faster
    for (let i = 0; i < b.orbits.length; i++) {
      const g = orbits.current[i]
      if (g) g.rotation.y = t * b.orbits[i].speed + i * 1.7
    }
    // the radio mast's beacons blink
    beaconMaterial().color.setScalar(t % 1.8 < 0.55 ? 1 : 0.1)
    // woodsmoke curling up from the annex chimney
    const mesh = smoke.current
    if (mesh) {
      const at = b.smoke
      for (let i = 0; i < PUFFS; i++) {
        const u = (t * 0.11 + i / PUFFS) % 1
        const sway = Math.sin(t * 0.6 + i * 1.9) * 0.3 * u
        _p.set(at[0] + u * 2.6 + sway, at[1] + u * 7.5, at[2] + u * 1.3 - sway * 0.5)
        const sc = (0.32 + u * 1.45) * Math.min(1, (1 - u) * 5)
        _s.set(sc, sc * 0.82, sc)
        _m.compose(_p, _q, _s)
        mesh.setMatrixAt(i, _m)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group>
      <Merged name="obs-exterior" prop={b.ext} mat={propMaterial()} />
      <Merged name="obs-plaza" prop={b.pave} mat={propMaterialBare()} shadow={false} />
      <Merged name="obs-metal" prop={b.metal} mat={metalMaterial()} />
      <group ref={dome} position={[MAIN[0], 0, MAIN[2]]}>
        <Merged name="obs-dome" prop={b.dome} mat={metalMaterial()} />
        <Merged name="obs-dome-inside" prop={b.domeIn} mat={propMaterialBare()} shadow={false} />
      </group>
      {b.beacon.glow && <mesh name="obs-beacons~glow" geometry={b.beacon.glow} material={beaconMaterial()} />}
      {b.orbits.map((o, i) => (
        <group
          key={i}
          ref={(g) => {
            orbits.current[i] = g
          }}
          position={[PLAZA[0], 0, PLAZA[1]]}
        >
          <Merged name={`obs-planet-${i}`} prop={o.prop} mat={metalMaterial()} shadow={false} />
        </group>
      ))}
      <Detail>
        <Merged name="obs-interior" prop={b.inside} mat={propMaterialBare()} shadow={false} />
      </Detail>
      <instancedMesh ref={smoke} name="air-smoke" args={[ICO1, smokeMaterial(), PUFFS]} frustumCulled={false} />
      {/* at 0.4 the title's ink stays within 1.2 m of the sign's centre, inside its posts (inner faces 1.35 m out,
          standing 0.12 m proud of the lettering), so the posts don't clip it from the ramp foot or the walk */}
      <Text
        name="obs-sign-text"
        font={FONT_DISPLAY}
        fontSize={0.4}
        color="#ffe7a8"
        outlineWidth={0.012}
        outlineColor="#0e1630"
        position={[b.signText.pos[0], b.signText.pos[1] + 0.08, b.signText.pos[2]]}
        rotation={[0, b.signText.rotY, 0]}
        anchorY="middle"
        maxWidth={2.9}
        textAlign="center"
      >
        Observatory
      </Text>
      <Text
        name="obs-sign-sub"
        font={FONT_BODY}
        fontSize={0.15}
        letterSpacing={0.18}
        color="#9fd8ff"
        position={[b.signText.pos[0], b.signText.pos[1] - 0.27, b.signText.pos[2]]}
        rotation={[0, b.signText.rotY, 0]}
        anchorY="middle"
      >
        STARFALL HIGHLANDS
      </Text>
      <Text
        name="obs-planetarium-text"
        font={FONT_DISPLAY}
        fontSize={0.2}
        letterSpacing={0.12}
        color="#3b3a6b"
        position={b.planetText.pos}
        rotation={[0, b.planetText.rotY, 0]}
        anchorY="middle"
      >
        PLANETARIUM
      </Text>
      <pointLight position={b.light} color="#ffd9a0" intensity={9} distance={13} decay={1.6} />
      <StaticColliders shapes={b.colliders} />
    </group>
  )
}
