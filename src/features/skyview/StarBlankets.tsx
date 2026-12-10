/**
 * The two stargazing blankets on the observatory's star plaza (skyview.md §5): tartan blankets with cream bolsters
 * across their −Z ends, a mug beside blanket A, and a small brass star set into the tile past each foot that glows at
 * night. One merged lit mesh and one glow mesh (2 draws), drawn within 110 m. No colliders: they are flat.
 */
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFeatureFrame } from '../../activity'
import { buildProp, glowMaterial, propMaterialBare, type Part } from '../../world/sectors/scatter'
import { BLANKET_LOCAL, OBSERVATORY, toWorld } from './stations'

const RANGE = 110
const BOX = new THREE.BoxGeometry(1, 1, 1)
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14)
const STAR = new THREE.OctahedronGeometry(1, 0)

const RED = '#a8443a'
const NAVY = '#2e3466'
const CREAM = '#efe3c8'

function blanket(x: number, y: number, z: number, base: string, along: string, across: string, mug: boolean): Part[] {
  const top = y + 0.03
  const parts: Part[] = [{ geo: BOX, color: base, pos: [x, y + 0.015, z], scale: [1.0, 0.03, 2.0] }]
  // tartan: three stripes lengthwise (0.08 m), four across (0.05 m), just proud of the wool
  for (const dx of [-0.3, 0, 0.3]) parts.push({ geo: BOX, color: along, pos: [x + dx, top + 0.002, z], scale: [0.08, 0.004, 1.98] })
  for (const dz of [-0.5, -0.1, 0.3, 0.7]) parts.push({ geo: BOX, color: across, pos: [x, top + 0.003, z + dz], scale: [0.98, 0.004, 0.05] })
  // the bolster across the head end
  parts.push({ geo: CYL, color: CREAM, pos: [x, top + 0.12, z - 0.86], rot: [0, 0, Math.PI / 2], scale: [0.12, 0.75, 0.12] })
  // the brass star set into the tile 0.25 m past the foot: a rim that is lit, a face that glows
  parts.push({ geo: CYL, color: '#8a6a22', pos: [x, y + 0.004, z + 1.25], scale: [0.16, 0.008, 0.16] })
  parts.push({ geo: STAR, color: '#ffd27a', glow: true, intensity: 1.8, pos: [x, y + 0.01, z + 1.25], rot: [0, Math.PI / 4, 0], scale: [0.125, 0.03, 0.125] })
  if (mug) {
    // an enamel mug on the outer side, by the bolster
    const mx = x + Math.sign(x) * 0.68
    parts.push({ geo: CYL, color: '#3b5f8a', pos: [mx, y + 0.0475, z - 0.45], scale: [0.045, 0.095, 0.045] })
    parts.push({ geo: CYL, color: '#e9e4d8', pos: [mx, y + 0.096, z - 0.45], scale: [0.04, 0.004, 0.04] })
    parts.push({ geo: BOX, color: '#3b5f8a', pos: [mx, y + 0.05, z - 0.45 + 0.055], scale: [0.012, 0.055, 0.025] })
  }
  return parts
}

function buildBlankets() {
  const [ax, ay, az] = BLANKET_LOCAL['blanket-l']
  const [bx, by, bz] = BLANKET_LOCAL['blanket-r']
  // A: red with navy stripes and the mug; B: navy with cream and red
  return buildProp([...blanket(ax, ay, az, RED, NAVY, NAVY, true), ...blanket(bx, by, bz, NAVY, CREAM, RED, false)])
}

/** The plaza between the blankets (world), for the draw range. */
const MID = toWorld(OBSERVATORY, 0, 0, BLANKET_LOCAL['blanket-l'][2])

export function StarBlankets() {
  const prop = useMemo(buildBlankets, [])
  const g = useRef<THREE.Group>(null)
  useFeatureFrame(({ camera }) => {
    if (g.current) g.current.visible = camera.position.distanceToSquared(MID) < RANGE * RANGE
  })
  return (
    <group ref={g} name="skyview-blankets" position={[OBSERVATORY.cx, OBSERVATORY.cy, OBSERVATORY.cz]} rotation={[0, OBSERVATORY.yaw, 0]}>
      {prop.solid && <mesh geometry={prop.solid} material={propMaterialBare()} receiveShadow />}
      {prop.glow && <mesh geometry={prop.glow} material={glowMaterial()} />}
    </group>
  )
}
