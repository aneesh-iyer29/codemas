/**
 * The rail's lettering (train.md §4.4, §7.3): one canvas text atlas for the halts' enamel name boards and the tenders'
 * name plates, and the boards' faces as one textured mesh (both faces of all 11 boards, one draw).
 *
 * The boards' frames and posts are halts.ts's (written into the track chunks); a face sits 3.5 cm off each side of the
 * frame, 3.2 × 0.7 m, its middle 2.6 m over the platform at d 4.6. The back face's letters run the other way along
 * the line, so both read left to right.
 *
 * Browser only: the atlas draws into a canvas.
 */
import * as THREE from 'three'
import { TextAtlas } from '../../lib/textAtlas'
import { PLATFORM_H } from './route'
import { HALT_SPECS } from './halts'
import { newTrackAt, trackAt } from './kit'

/** train.md §7.3's tender plates, in train order (the train feature's TRAIN_NAMES). */
export const TENDER_NAMES: readonly string[] = ['Hollyberry', 'Evergreen', 'Starlight', 'Snowdrop']

const BOARD_W = 3.2, BOARD_H = 0.7, BOARD_D = 4.6, BOARD_Y = PLATFORM_H + 2.6, FACE = 0.035

let atlas: TextAtlas | null = null
/** The rail's atlas: cells 0–10 are the halt boards (HALT_SPECS order), 11–14 the tender plates (`tenderCell`). */
export function railAtlas(): TextAtlas {
  if (atlas) return atlas
  const a = new TextAtlas({ width: 2048, height: 512, cellW: 512, cellH: 112 })
  HALT_SPECS.forEach((h, i) => a.set(i, [{ text: h.name, font: 'display', px: 58, color: '#23352b' }], { fill: '#efe6cf', radius: 16, stroke: '#2f5d45' }))
  TENDER_NAMES.forEach((n, k) => a.set(tenderCell(k), [{ text: n, font: 'display', px: 58, color: '#e3c26a' }], { fill: '#1d1c21', radius: 12, stroke: '#c9a23a' }))
  atlas = a
  return a
}
/** Train k's tender plate cell: 11–14 for the four running trains; the parked ones get cell 15, never drawn, so no plate. */
export const tenderCell = (k: number) => (k >= 0 && k < TENDER_NAMES.length ? 11 + k : 15)

/** Both faces of every halt's board: position, normal, uv (cells from `at`). */
export function boardGeometry(at: TextAtlas): THREE.BufferGeometry {
  const n = HALT_SPECS.length * 2
  const pos = new Float32Array(n * 4 * 3), nor = new Float32Array(n * 4 * 3), uv = new Float32Array(n * 4 * 2)
  const index: number[] = []
  const t = newTrackAt()
  const cell: number[] = [0, 0, 0, 0]
  let q = 0
  HALT_SPECS.forEach((h, i) => {
    trackAt(h.board, t)
    at.uvInto(i, cell)
    const [u0, v0, u1, v1] = cell
    // front: faces the line (−outward), letters along +s; back: faces out, letters along −s
    for (const side of [-1, 1]) {
      const d = BOARD_D + side * FACE
      const cx = t.x + t.ox * d, cz = t.z + t.oz * d, cy = t.bed + BOARD_Y
      const along = -side // +1: u grows along +s
      const corners = [
        [-1, -1, u0, v0],
        [1, -1, u1, v0],
        [1, 1, u1, v1],
        [-1, 1, u0, v1],
      ] as const
      corners.forEach(([a, b, u, v], k) => {
        const o = (q * 4 + k) * 3
        pos[o] = cx + t.fx * a * along * (BOARD_W / 2)
        pos[o + 1] = cy + b * (BOARD_H / 2)
        pos[o + 2] = cz + t.fz * a * along * (BOARD_W / 2)
        nor[o] = t.ox * side
        nor[o + 1] = 0
        nor[o + 2] = t.oz * side
        uv[(q * 4 + k) * 2] = u
        uv[(q * 4 + k) * 2 + 1] = v
      })
      // counter-clockwise seen from the face's side: left-bottom, right-bottom, right-top as the reader sees them
      const b0 = q * 4
      index.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3)
      q++
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeBoundingSphere()
  return g
}

/**
 * The boards' faces as a mesh: the atlas as map, a little of it as emissive, so the names read at dusk. The atlas's
 * enamel plate hugs its name, so the rest of the cell is cut away (alphaTest) and the green frame shows round it.
 */
export function boardMesh(): THREE.Mesh {
  const at = railAtlas()
  const m = new THREE.Mesh(
    boardGeometry(at),
    new THREE.MeshStandardMaterial({ map: at.texture, emissiveMap: at.texture, emissive: '#ffffff', emissiveIntensity: 0.18, roughness: 0.7, alphaTest: 0.5 }),
  )
  m.name = 'halt-boards'
  return m
}
