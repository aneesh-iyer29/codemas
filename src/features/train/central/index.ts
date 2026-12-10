/**
 * Codemas Central (train.md §4.6, §5.4), built once: four merged meshes (lit with snow on top, lit bare, glowing and
 * glass), its colliders, its clock faces, and where the props the station sector already draws go (the forecourt's
 * tree, sleighs and horses, lamps, benches and snowmen; lamps and benches on the platforms; luggage carts on the
 * concourse; the newsstand and phone boxes in the waiting room). The carts carry mail and cases, never trunks: the old
 * station's hide is among the trunks on its cart. Static: nothing here moves but the clock hands.
 */
import type * as THREE from 'three'
import { buildBuilding, type Buckets, type Clock, type Part } from './building'
import { D, station, toUV, track, sAtV, type Pt } from './frame'
import { Mesh3 } from './kit'
import type { Solid } from './solids'
import { buildYard } from './yard'

/** `sleigh` is the old station's horse and sleigh as one unit: the horse at the origin facing +Z, the sleigh behind. */
export type PropKind = 'tree' | 'sleigh' | 'lamp' | 'bench' | 'snowman' | 'cart-mail' | 'cart-cases' | 'newsstand' | 'phone'
/**
 * A prop at world (x, y, z), turned by yaw (three.js rotation.y; a prop's front is its local +Z) and scaled. Props with
 * the same `group` share one collider round them all (they must be turned alike).
 */
export type Placement = { kind: PropKind; pos: Pt; yaw: number; scale?: number; group?: string }

/**
 * Words on the building, each an 8:1 cell of one text atlas: its text and colour, and its quad's world corners from
 * the reader's bottom left, counter-clockwise as they read it.
 */
export type Sign = { text: string; color: string; pts: [Pt, Pt, Pt, Pt] }

export type Central = {
  snow: THREE.BufferGeometry | null
  bare: THREE.BufferGeometry | null
  glow: THREE.BufferGeometry | null
  glass: THREE.BufferGeometry | null
  /** the bare look, casting no shadow */
  under: THREE.BufferGeometry | null
  solids: Solid[]
  clocks: Clock[]
  props: Placement[]
  signs: Sign[]
  /** triangles in the five meshes */
  tris: number
}

const U = (u: number, y: number, v: number): Pt => station(u, y, v, [0, 0, 0])
/** The yaw that turns a prop's front (+Z) toward world direction (dx, dz). */
const face = (dx: number, dz: number) => Math.atan2(dx, dz)
/** Station-frame directions in world terms. */
const UDIR: [number, number] = [0.5, Math.sqrt(3) / 2]
const VDIR: [number, number] = [-Math.sqrt(3) / 2, 0.5]

function placements(): Placement[] {
  const out: Placement[] = []
  const toward = (p: Pt, q: Pt) => face(q[0] - p[0], q[2] - p[2])
  // the forecourt: the tree on the axis, two sleighs and their horses at the kerbs, lamps down both sides, benches
  // round the tree (the axis stays clear from the spoke path to the steps), three snowmen
  // the old station's tree is 9 m to its star; Central's is 12 (train.md §5.4)
  const tree = U(214, 0.06, 0)
  out.push({ kind: 'tree', pos: tree, yaw: 0, scale: 4 / 3 })
  // each horse faces the spoke path, its sleigh behind it toward the steps
  for (const v of [-15.5, 19.5]) out.push({ kind: 'sleigh', pos: U(203, 0.06, v), yaw: face(-UDIR[0], -UDIR[1]) })
  for (const v of [-21, 27]) for (const u of [205, 213, 221, 229]) out.push({ kind: 'lamp', pos: U(u, 0.06, v), yaw: face(VDIR[0] * -Math.sign(v), VDIR[1] * -Math.sign(v)) })
  for (const u of [210, 218]) for (const v of [-7.5, 7.5]) {
    const p = U(u, 0.06, v)
    out.push({ kind: 'bench', pos: p, yaw: toward(p, tree) })
  }
  for (const [u, v] of [[210.5, -19], [225.5, 22.5], [226.5, -18.5]] as const) out.push({ kind: 'snowman', pos: U(u, 0.06, v), yaw: face(-UDIR[0], -UDIR[1]) })
  // the platforms: lamps and benches down P2's middle, clear of its stair; benches along the concourse's back
  const onTrack = (d: number, v: number, y = 0.95): Pt => track(d, y, sAtV(v), [0, 0, 0])
  const mid2 = (D.p2[0] + D.p2[1]) / 2
  // each lamp's arm reaches toward the live track (a lamp's arm is its +Z)
  for (const v of [-30, -18, 15, 27]) {
    const p = onTrack(mid2, v)
    out.push({ kind: 'lamp', pos: p, yaw: toward(p, onTrack(D.p2[0], v)) })
  }
  for (const v of [-24, -12, 9, 21]) {
    const p = onTrack(mid2 - 1.2, v), q = onTrack(D.p2[0], v)
    out.push({ kind: 'bench', pos: p, yaw: toward(p, q) })
  }
  // along the concourse's back wall, past the foot of the mezzanine stairs (|v| 12–20.4): the nearer pair's ends stand
  // 1.3 m clear of the last step, so nobody coming down meets a bench end
  for (const v of [-28, -24, 24, 28]) {
    const p = onTrack(-15.2, v), q = onTrack(0, v)
    out.push({ kind: 'bench', pos: p, yaw: toward(p, q) })
  }
  // the luggage carts near the concourse's ends, clear of the gateways (v −18, 0, 18) and the benches
  out.push({ kind: 'cart-mail', pos: onTrack(-10, -26), yaw: face(VDIR[0], VDIR[1]) }, { kind: 'cart-cases', pos: onTrack(-10, 26), yaw: face(-VDIR[0], -VDIR[1]) })
  // the waiting room: the newsstand and two phone boxes at the clockwise end
  out.push({ kind: 'newsstand', pos: U(255.5, 0.95, 24.6), yaw: face(-VDIR[0], -VDIR[1]) })
  // the phone boxes share a collider: the 0.8 m slot between them runs only to the 0.5 m gap behind them, against the
  // end wall, so it closes nothing anyone could stand in, and it keeps Central inside its 110
  for (const u of [242.6, 244.4]) out.push({ kind: 'phone', pos: U(u, 0.95, 26.2), yaw: face(-VDIR[0], -VDIR[1]), group: 'phones' })
  return out
}

function signs(): Sign[] {
  const out: Sign[] = []
  const quad = (text: string, color: string, a: (t: number, y: number) => Pt, y0: number, y1: number) => {
    const half = ((y1 - y0) * 8) / 2
    out.push({ text, color, pts: [a(-half, y0), a(half, y0), a(half, y1), a(-half, y1)] })
  }
  // On the architrave, facing the forecourt: someone looking along +u has +v on their right. One word in each bay
  // beside the clock (columns at v ±2.6 and ±7.8; the clock's drum covers |v| < 1.2), 3 cm proud of the face (u 233.4).
  // In-world text keeps sentence case (train.md §7.3): "Codemas Central", carved, from the atlas.
  for (const [text, vc] of [['Codemas', -5.2], ['Central', 5.2]] as const) quad(text, '#4f3e26', (t, y) => U(233.37, y, vc + t), 14.02, 14.57)
  // Over the booking office, 2 cm proud of its fascia (front face v −25.6, y 3.1–3.6), facing the hall: someone looking
  // along −v has +u on their right.
  quad('Tickets', '#e6c36a', (t, y) => U(250 + t, y, -25.58), 3.14, 3.56)
  return out
}

let built: Central | null = null

/** Central's geometry, colliders, clocks and prop places (built on the first call). */
export function buildCentral(): Central {
  if (built) return built
  const k: Buckets = { snow: new Mesh3(), bare: new Mesh3(), glow: new Mesh3(), glass: new Mesh3(), under: new Mesh3() }
  const part: Part = { k, solids: [], clocks: [] }
  buildBuilding(part)
  buildYard(part)
  built = {
    snow: k.snow.geometry(),
    bare: k.bare.geometry(),
    glow: k.glow.geometry(),
    glass: k.glass.geometry(),
    under: k.under.geometry(),
    solids: part.solids,
    clocks: part.clocks,
    props: placements(),
    signs: signs(),
    tris: k.snow.tris + k.bare.tris + k.glow.tris + k.glass.tris + k.under.tris,
  }
  return built
}

/** Station frame helpers for the sector and the tests. */
export { toUV }
