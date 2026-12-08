/**
 * The field patchwork of the downs (2 o'clock) and the village hills (6 o'clock), shared by the far land's
 * vertex colours (terrain.ts) and the near range's hills (Mountains.tsx paints the same grid per pixel), so
 * the hills carry the plain's fields up their lower slopes instead of turning into white blobs.
 *
 * Each grid is a slightly rotated lattice of fields (snowy, straw, stubble, green, ploughed earth) with dark
 * hedges along the edges; a field's crop comes from an integer hash of its cell, which the GLSL copy
 * (FIELD_GLSL) reproduces bit for bit.
 */
import * as THREE from 'three'
import { smoothstep } from '../biomes/util'

const C = (hex: string) => new THREE.Color(hex)
export const FIELD = {
  snow: C('#f7f4ec'),
  straw: C('#e2c07a'),
  stubble: C('#cba35f'),
  green: C('#9cae7c'),
  earth: C('#94704f'),
  hedge: C('#3f5d3c'),
}

/** The two grids: [cos, sin] of the lattice's rotation, field size along u and v (m), hedge width (m). */
export const GRIDS = {
  downs: { c: 0.94, s: 0.34, du: 92, dv: 74, hedge: 6.5 },
  village: { c: 0.8, s: -0.6, du: 64, dv: 52, hedge: 4.5 },
} as const
export type GridName = keyof typeof GRIDS

/** Integer hash of a field cell → [0, 1) (same bits as the GLSL fieldPick). */
export function fieldPick(cu: number, cv: number) {
  let h = Math.imul(cu, 374761393) ^ Math.imul(cv, 668265263) ^ 0x2545f491
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** How strongly a hedge runs through (x, z) on a grid (0..1), from the last fieldColor call. */
export const FIELDS = { hedge: 0 }

/** The field colour at (x, z): `snowy` 0..1 how much snow lies over the crops (n2 is a noise in −1..1). */
export function fieldColor(grid: GridName, x: number, z: number, n2: number, snowy: number, out: THREE.Color) {
  const g = GRIDS[grid]
  const u = x * g.c + z * g.s, v = -x * g.s + z * g.c
  const fu = u / g.du, fv = v / g.dv
  const cu = Math.floor(fu), cv = Math.floor(fv)
  const pick = fieldPick(cu, cv)
  out.copy(pick < 0.36 ? FIELD.snow : pick < 0.56 ? FIELD.straw : pick < 0.72 ? FIELD.stubble : pick < 0.88 ? FIELD.green : FIELD.earth)
  out.lerp(FIELD.snow, snowy * (0.3 + 0.25 * smoothstep(-0.3, 0.6, n2)))
  const eu = Math.min(fu - cu, 1 - (fu - cu)) * g.du, ev = Math.min(fv - cv, 1 - (fv - cv)) * g.dv
  FIELDS.hedge = smoothstep(g.hedge + 1.5, g.hedge * 0.4, Math.min(eu, ev))
  return out.lerp(FIELD.hedge, FIELDS.hedge * 0.7)
}

const glsl = (c: THREE.Color) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`

/** GLSL (WebGL 2): `vec4 fieldColorG(vec2 p, float grid, float snowy)` → rgb (grid 1 downs, 2 village; snowy 0..1
 *  how much snow lies over the crops), and the hedge strength in a. */
export const FIELD_GLSL = /* glsl */ `
float fieldPick(int cu, int cv) {
  uint h = uint(cu) * 374761393u ^ uint(cv) * 668265263u ^ 0x2545f491u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float(h ^ (h >> 16u)) / 4294967296.0;
}
vec4 fieldColorG(vec2 p, float grid, float snowy) {
  bool vil = grid > 1.5;
  vec2 cs = vil ? vec2(${GRIDS.village.c}, ${GRIDS.village.s}) : vec2(${GRIDS.downs.c}, ${GRIDS.downs.s});
  vec2 dd = vil ? vec2(${GRIDS.village.du.toFixed(1)}, ${GRIDS.village.dv.toFixed(1)}) : vec2(${GRIDS.downs.du.toFixed(1)}, ${GRIDS.downs.dv.toFixed(1)});
  float hw = vil ? ${GRIDS.village.hedge.toFixed(1)} : ${GRIDS.downs.hedge.toFixed(1)};
  vec2 uv = vec2(p.x * cs.x + p.y * cs.y, -p.x * cs.y + p.y * cs.x) / dd;
  vec2 cell = floor(uv);
  float pick = fieldPick(int(cell.x), int(cell.y));
  vec3 c = pick < 0.36 ? ${glsl(FIELD.snow)} : pick < 0.56 ? ${glsl(FIELD.straw)} : pick < 0.72 ? ${glsl(FIELD.stubble)} : pick < 0.88 ? ${glsl(FIELD.green)} : ${glsl(FIELD.earth)};
  c = mix(c, ${glsl(FIELD.snow)}, snowy);
  vec2 e = min(uv - cell, 1.0 - (uv - cell)) * dd;
  float aa = max(fwidth(uv.x) * dd.x, fwidth(uv.y) * dd.y);
  float hedge = 1.0 - smoothstep(hw * 0.4, hw + 1.5 + aa, min(e.x, e.y));
  return vec4(mix(c, ${glsl(FIELD.hedge)}, hedge * 0.7), hedge);
}
`
