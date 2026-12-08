/**
 * More Rail Valley props: village charm (snowmen, sledges, a pillar box, the Christmas tree, door wreaths,
 * the pump and trough, a notice board), wildlife (a stag and a grazing doe, the fox) and extra ground cover
 * (fallen birch logs, frozen bulrushes, junipers). Local +Z is the front.
 */
import * as THREE from 'three'
import { buildProp, type Part, type Prop } from '../scatter'
import { rng } from '../../shape'
import { alongX, B, Co, Cy, Dome, g, Ic, p, Sp } from './parts'

const SNOW = '#f3f5fa', COAL = '#1d1d22'

export const SNOWMAN: Prop = buildProp([
  p(Sp(0.58, 12, 9), SNOW, [0, 0.48, 0], [0, 0, 0], [1, 0.88, 1]),
  p(Sp(0.42, 12, 8), SNOW, [0, 1.2, 0]),
  p(Sp(0.29, 10, 8), SNOW, [0, 1.75, 0]),
  ...[-1, 1].map((s) => p(Sp(0.04, 6, 4), COAL, [s * 0.1, 1.82, 0.26])),
  ...[1.05, 1.2, 1.35].map((y) => p(Sp(0.045, 6, 4), COAL, [0, y, Math.sqrt(0.42 * 0.42 - (y - 1.2) ** 2) + 0.01])),
  p(Co(0.055, 0.3, 6), '#e8742a', [0, 1.76, 0.42], [Math.PI / 2, 0, 0]),
  // red scarf with a hanging end
  p(new THREE.TorusGeometry(0.24, 0.07, 6, 14).rotateX(Math.PI / 2), '#c8302a', [0, 1.52, 0]),
  p(B(0.15, 0.42, 0.06), '#c8302a', [0.13, 1.32, 0.3], [0.25, 0, 0.15]),
  // top hat with a band
  p(Cy(0.32, 0.32, 0.04, 12), '#26262c', [0, 1.98, 0]),
  p(Cy(0.2, 0.21, 0.34, 12), '#26262c', [0, 2.16, 0]),
  p(Cy(0.215, 0.215, 0.06, 12), '#8a2a2a', [0, 2.04, 0]),
  // stick arms reaching out and up, a twig at each tip
  ...[-1, 1].flatMap((s) => [
    p(Cy(0.022, 0.032, 0.78, 5), '#5a4434', [s * 0.66, 1.4, 0], [0, 0, -s * 1.1]),
    p(Cy(0.014, 0.02, 0.26, 4), '#5a4434', [s * 0.97, 1.66, 0.04], [0, 0, -s * 0.35]),
  ]),
])

/** a wooden toboggan with red runners and a tow rope */
export const SLEDGE: Prop = buildProp([
  ...[-1, 1].flatMap((s) => [
    p(B(0.05, 0.06, 1.3), '#b8322a', [s * 0.24, 0.03, 0]),
    p(B(0.05, 0.06, 0.34), '#b8322a', [s * 0.24, 0.13, 0.74], [-0.95, 0, 0]),
    p(B(0.05, 0.24, 0.05), '#8a5a34', [s * 0.24, 0.16, -0.45]),
    p(B(0.05, 0.24, 0.05), '#8a5a34', [s * 0.24, 0.16, 0.38]),
  ]),
  ...[-0.52, -0.26, 0, 0.26, 0.52].map((z) => p(B(0.58, 0.04, 0.18), '#c08a50', [0, 0.29, z])),
  p(Cy(0.012, 0.012, 0.8, 4), '#d8c8a0', [0, 0.18, 1.12], [Math.PI / 2 + 0.25, 0, 0]),
])

/** a red pillar box */
export const POSTBOX: Prop = buildProp([
  p(Cy(0.31, 0.33, 0.1, 12), '#2b2a2e', [0, 0.05, 0]),
  p(Cy(0.26, 0.26, 1.2, 14), '#c42a26', [0, 0.7, 0]),
  p(Cy(0.3, 0.3, 0.08, 14), '#c42a26', [0, 1.33, 0]),
  p(Dome(0.27, 14, 6), '#c42a26', [0, 1.36, 0]),
  p(B(0.22, 0.035, 0.03), COAL, [0, 1.12, 0.255]),
  p(B(0.14, 0.12, 0.02), '#d8b450', [0, 0.85, 0.262]),
])

/** a notice board with a little roof and timetables pinned to it */
export const NOTICE: Prop = buildProp([
  ...[-0.75, 0.75].map((x) => p(B(0.1, 2.0, 0.1), '#5a4434', [x, 1.0, 0])),
  p(B(1.7, 1.0, 0.06), '#2e5b45', [0, 1.45, 0]),
  p(B(1.86, 0.08, 0.4), '#4a3a30', [0, 2.02, 0.02]),
  p(B(0.42, 0.55, 0.01), '#f2ecd8', [-0.45, 1.5, 0.036], [0, 0, 0.05]),
  p(B(0.5, 0.36, 0.01), '#f4d8a0', [0.2, 1.62, 0.036], [0, 0, -0.04]),
  p(B(0.34, 0.3, 0.01), '#e8e8f0', [0.55, 1.25, 0.036]),
  p(B(0.3, 0.34, 0.01), '#d8605a', [0.02, 1.22, 0.036], [0, 0, 0.08]),
])

/** the village pump over a stone trough with ice in it */
export const PUMP: Prop = buildProp([
  p(B(1.6, 0.5, 0.7), '#8a8a90', [0.6, 0.25, 0]),
  p(B(1.4, 0.06, 0.5), '#cfe4f3', [0.6, 0.46, 0]),
  p(Cy(0.12, 0.15, 1.3, 8), '#2e5b45', [-0.45, 0.65, 0]),
  p(Cy(0.17, 0.17, 0.12, 8), '#2e5b45', [-0.45, 1.34, 0]),
  p(Cy(0.04, 0.05, 0.42, 6), '#2e5b45', [-0.24, 1.06, 0], [0, 0, -1.2]),
  p(B(0.05, 0.05, 0.8), '#2e5b45', [-0.45, 1.44, -0.3], [0.5, 0, 0]),
  p(Co(0.03, 0.24, 4), '#e6f2fb', [-0.05, 0.86, 0], [Math.PI, 0, 0]),
  p(Co(0.02, 0.15, 4), '#e6f2fb', [-0.1, 0.9, 0.04], [Math.PI, 0, 0]),
])

/** a door wreath (faces +Z) */
export const WREATH: Prop = buildProp([
  p(new THREE.TorusGeometry(0.22, 0.075, 6, 14), '#24492f'),
  ...[0.6, 2.2, 3.9].map((a) => p(Sp(0.035, 5, 4), '#d4202c', [Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.06])),
  p(B(0.18, 0.1, 0.05), '#c8302a', [0, -0.22, 0.05]),
  ...[-1, 1].map((s) => p(B(0.05, 0.18, 0.03), '#c8302a', [s * 0.06, -0.34, 0.05], [0, 0, s * 0.3])),
])

/** the village Christmas tree: a tubbed fir with a star, baubles and a spiral of fairy lights */
export const XMAS_TREE: Prop = (() => {
  const tiers: [number, number, number][] = [
    [1.8, 1.9, 1.0],
    [1.45, 1.7, 2.1],
    [1.1, 1.5, 3.1],
    [0.72, 1.25, 4.05],
  ]
  const parts: Part[] = [p(Cy(0.16, 0.22, 1.2, 6), '#5a4434', [0, 0.6, 0]), p(B(1.0, 0.55, 1.0), '#8a3a2a', [0, 0.27, 0]), p(B(1.08, 0.08, 1.08), '#c8a050', [0, 0.52, 0])]
  tiers.forEach(([r, h, y], i) => parts.push(p(Co(r, h, 9), i % 2 ? '#2a5238' : '#24492f', [0, y + h / 2, 0], [0, i * 0.35, 0])))
  // radius of the tree's outline at height y
  const rAt = (y: number) => Math.max(0, ...tiers.map(([r, h, y0]) => (y >= y0 && y <= y0 + h ? r * (1 - (y - y0) / h) : 0)))
  parts.push(g(Ic(0.26, 0), '#ffe080', [0, 5.42, 0], 3.6))
  const LIGHTS = ['#ffd060', '#ff5a48', '#70c8ff', '#fff4e0']
  for (let i = 0; i < 30; i++) {
    const t = i / 30
    const y = 5.0 - t * 3.8
    const a = t * Math.PI * 7.5
    const r = rAt(y) * 0.92 + 0.04
    parts.push(g(Sp(0.065, 5, 4), LIGHTS[i % 4], [Math.cos(a) * r, y, Math.sin(a) * r], 3.0))
  }
  const rand = rng(12)
  for (let i = 0; i < 16; i++) {
    const y = 1.3 + rand() * 3.4
    const a = rand() * Math.PI * 2
    const r = rAt(y) * 0.85
    parts.push(p(Sp(0.12, 7, 5), i % 3 === 0 ? '#c8a040' : i % 3 === 1 ? '#b0202a' : '#d8d8e8', [Math.cos(a) * r, y, Math.sin(a) * r]))
  }
  return buildProp(parts)
})()
/** height of the Christmas tree's star (for a sparkle) */
export const XMAS_STAR_Y = 5.42

// ---------------------------------------------------------------------------------------------------------
// wildlife

function deerProp(stag: boolean, grazing: boolean): Prop {
  const fur = stag ? '#7a4e34' : '#8e6444', dark = '#4e3424', pale = '#efe6d6'
  const parts: Part[] = [
    p(Sp(0.5, 10, 8), fur, [0, 1.12, 0], [0, 0, 0], [0.42, 0.5, 1.0]),
    p(Sp(0.3, 8, 6), pale, [0, 0.98, -0.05], [0, 0, 0], [0.36, 0.4, 0.78]),
    p(Sp(0.12, 6, 5), '#f4efe6', [0, 1.2, -0.5]),
  ]
  for (const [x, z] of [[-0.15, 0.34], [0.15, 0.34], [-0.15, -0.34], [0.15, -0.34]] as const) {
    parts.push(p(Cy(0.045, 0.065, 0.62, 5), fur, [x, 0.68, z]), p(Cy(0.03, 0.042, 0.42, 5), dark, [x, 0.2, z]))
  }
  const neck = grazing ? { c: [0, 0.82, 0.62], th: 2.63, len: 0.9 } : { c: [0, 1.52, 0.5], th: 0.49, len: 0.62 }
  parts.push(p(Cy(0.08, 0.13, neck.len, 6), fur, neck.c as [number, number, number], [neck.th, 0, 0]))
  const head: [number, number, number] = grazing ? [0, 0.4, 0.86] : [0, 1.8, 0.66]
  const hth = grazing ? 1.2 : 0.3
  parts.push(p(Sp(0.15, 8, 6), fur, head, [hth, 0, 0], [0.8, 0.8, 1.45]))
  const snout: [number, number, number] = [head[0], head[1] - Math.sin(hth) * 0.19, head[2] + Math.cos(hth) * 0.19]
  parts.push(p(Sp(0.06, 6, 4), dark, snout))
  for (const s of [-1, 1]) parts.push(p(Co(0.05, 0.17, 4), fur, [s * 0.11, head[1] + 0.14, head[2] - 0.06], [-0.2, 0, -s * 0.7]))
  if (stag && !grazing) {
    for (const s of [-1, 1]) {
      const bx = s * 0.08, by = head[1] + 0.12, bz = head[2] - 0.04
      parts.push(p(Cy(0.018, 0.03, 0.62, 4), '#d8c8a8', [bx + s * 0.14, by + 0.26, bz - 0.06], [-0.25, 0, -s * 0.5]))
      for (let k = 0; k < 3; k++) {
        const f = 0.3 + k * 0.25
        parts.push(p(Cy(0.012, 0.018, 0.24, 4), '#d8c8a8', [bx + s * (0.05 + f * 0.28), by + f * 0.52 + 0.08, bz + 0.06], [0.5, 0, -s * 0.15]))
      }
    }
  }
  return buildProp(parts)
}
export const STAG = deerProp(true, false)
export const DOE = deerProp(false, true)

/** a black-faced sheep (local +Z forward), at the rack with its head up or grazing with it down */
function sheepProp(grazing: boolean): Prop {
  const wool = '#ece5d6', woolDark = '#dcd2c0', face = '#2b2725'
  const parts: Part[] = [p(Sp(0.5, 9, 7), wool, [0, 0.66, 0], [0, 0, 0], [0.74, 0.62, 1.08]), p(Sp(0.08, 5, 4), wool, [0, 0.68, -0.56])]
  const lumps: [number, number, number][] = [[0.2, 0.86, 0.2], [-0.22, 0.84, -0.1], [0.05, 0.92, -0.3], [-0.08, 0.9, 0.32], [0.27, 0.7, -0.28], [-0.28, 0.68, 0.22]]
  lumps.forEach((q, i) => parts.push(p(Ic(0.2, 0), i % 2 ? wool : woolDark, q, [i, i * 2, 0])))
  for (const [x, z] of [[-0.16, 0.3], [0.16, 0.3], [-0.16, -0.3], [0.16, -0.3]] as const) parts.push(p(Cy(0.035, 0.04, 0.44, 5), face, [x, 0.22, z]))
  const head: [number, number, number] = grazing ? [0, 0.3, 0.72] : [0, 0.86, 0.64]
  const tilt = grazing ? 1.15 : 0.3
  if (grazing) parts.push(p(Cy(0.1, 0.13, 0.42, 6), wool, [0, 0.5, 0.6], [0.55, 0, 0]))
  parts.push(p(Sp(0.14, 8, 6), face, head, [tilt, 0, 0], [0.78, 0.85, 1.35]))
  parts.push(p(Sp(0.1, 6, 5), wool, [0, head[1] + (grazing ? 0.06 : 0.11), head[2] - (grazing ? 0.1 : 0.06)]))
  for (const s of [-1, 1]) parts.push(p(B(0.15, 0.045, 0.07), face, [s * 0.13, head[1] + (grazing ? 0.02 : 0.06), head[2] - 0.05], [0, 0, s * (grazing ? -0.4 : 0.3)]))
  return buildProp(parts)
}
export const SHEEP = sheepProp(false)
export const SHEEP_GRAZING = sheepProp(true)

/** the fox (animated: it trots little loops), local +Z forward */
export const FOX: Prop = buildProp([
  p(Sp(0.3, 8, 6), '#d0622a', [0, 0.42, 0], [0, 0, 0], [0.55, 0.55, 1.15]),
  p(Sp(0.18, 6, 5), '#f2ece2', [0, 0.36, 0.22], [0, 0, 0], [0.6, 0.6, 0.8]),
  p(Sp(0.15, 8, 6), '#d0622a', [0, 0.58, 0.38]),
  p(Co(0.07, 0.2, 5), '#f2ece2', [0, 0.54, 0.55], [Math.PI / 2, 0, 0]),
  p(Sp(0.026, 4, 3), COAL, [0, 0.545, 0.65]),
  ...[-1, 1].map((s) => p(Co(0.05, 0.14, 4), '#2b2020', [s * 0.08, 0.74, 0.36], [0, 0, -s * 0.25])),
  ...([[-0.08, 0.2], [0.08, 0.2], [-0.08, -0.2], [0.08, -0.2]] as const).map(([x, z]) => p(Cy(0.025, 0.03, 0.3, 4), '#2b2020', [x, 0.15, z])),
  p(Sp(0.14, 8, 6), '#d0622a', [0, 0.45, -0.48], [-0.35, 0, 0], [0.75, 0.75, 1.9]),
  p(Sp(0.08, 6, 4), '#f2ece2', [0, 0.36, -0.72]),
])

// ---------------------------------------------------------------------------------------------------------
// ground cover

/** a fallen birch trunk with snow along its top and a broken branch */
export const FALLEN_LOG: Prop = buildProp([
  p(Cy(0.2, 0.24, 3.4, 8), '#e8e4dc', [0, 0.2, 0], alongX),
  ...[-1.1, -0.3, 0.6, 1.3].map((x) => p(Cy(0.215, 0.235, 0.06, 8), '#2b2828', [x, 0.2, 0], alongX)),
  p(Cy(0.21, 0.21, 0.04, 8), '#c8a878', [1.71, 0.2, 0], alongX),
  p(Cy(0.03, 0.05, 0.9, 5), '#6e5458', [-0.6, 0.45, 0.2], [0.7, 0, 0.4]),
  p(Dome(0.3, 8, 4), '#f6f8fd', [0.15, 0.34, 0], [0, 0, 0], [5.0, 0.42, 0.72]),
])

/** frozen bulrushes for the stream banks */
export const REEDS: Prop = buildProp(
  Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4, d = 0.1 + (i % 3) * 0.12
    const h = 0.9 + (i % 4) * 0.22
    const lean = 0.12
    return [
      p(Cy(0.012, 0.018, h, 4), '#a08850', [Math.cos(a) * d, h / 2, Math.sin(a) * d], [Math.sin(a) * lean, 0, -Math.cos(a) * lean]),
      p(Cy(0.035, 0.03, 0.22, 5), '#6a4a2a', [Math.cos(a) * (d + h * lean), h, Math.sin(a) * (d + h * lean)]),
    ]
  }).flat(),
)

/** a 3 m length of hedgerow (holly and hawthorn), its top holding the snow */
export const HEDGE: Prop = (() => {
  const rand = rng(23)
  const parts: Part[] = []
  const tones = ['#2c4632', '#33503a', '#284030', '#3a4a34']
  for (let i = 0; i < 6; i++) {
    const x = -1.35 + i * 0.54 + (rand() - 0.5) * 0.2
    const r = 0.5 + rand() * 0.18
    parts.push(p(Ic(r, 0), tones[i % 4], [x, 0.55 + rand() * 0.15, (rand() - 0.5) * 0.2], [rand(), rand() * 3, rand()], [1.1, 1.0, 0.9]))
  }
  for (let i = 0; i < 7; i++) parts.push(p(Sp(0.05, 5, 4), '#c42a2a', [-1.3 + rand() * 2.6, 0.5 + rand() * 0.6, (rand() > 0.5 ? 1 : -1) * 0.45]))
  return buildProp(parts)
})()

/** a low juniper: dark blue-green spires */
export const JUNIPER: Prop = (() => {
  const rand = rng(17)
  const parts: Part[] = []
  const tones = ['#2c4a44', '#264240', '#33504a']
  for (let i = 0; i < 5; i++) {
    const a = rand() * Math.PI * 2, d = i === 0 ? 0 : 0.18 + rand() * 0.2
    const h = (i === 0 ? 1.8 : 1.0) + rand() * 0.5, r = 0.36 + rand() * 0.16
    parts.push(p(Co(r, h, 6), tones[i % 3], [Math.cos(a) * d, h / 2, Math.sin(a) * d], [rand() * 0.12, rand() * 3, rand() * 0.12]))
  }
  return buildProp(parts)
})()
