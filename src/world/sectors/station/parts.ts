/** Tiny shorthands for building merged props out of coloured primitives (see scatter.buildProp). */
import * as THREE from 'three'
import type { Part } from '../scatter'
import { roughen } from '../../materials'

export type V3 = [number, number, number]

export const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
export const Cy = (rt: number, rb: number, h: number, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg)
export const Sp = (r: number, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h)
export const Co = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg)
export const Ic = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d)
export const Rock = (r: number, seed: number, amt = 0.18, freq = 1.6, d = 1) => roughen(new THREE.IcosahedronGeometry(r, d), amt * r, freq / r, seed)
/** half dome (snow mounds, caps) */
export const Dome = (r: number, w = 10, h = 5) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, Math.PI / 2)

export const p = (geo: THREE.BufferGeometry, color: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: number | V3 = 1): Part => ({ geo, color, pos, rot, scale })
export const g = (geo: THREE.BufferGeometry, color: string, pos: V3 = [0, 0, 0], intensity = 2.4, rot: V3 = [0, 0, 0], scale: number | V3 = 1): Part => ({ geo, color, pos, rot, scale, glow: true, intensity })

/** A cylinder lying along local X (axles, logs, boilers along X). */
export const alongX: V3 = [0, 0, Math.PI / 2]
/** A cylinder lying along local Z. */
export const alongZ: V3 = [Math.PI / 2, 0, 0]

/** A gable roof (two slabs) over a w (along X) × d (along Z) footprint, ridge along X, eaves at height y. */
export function gable(w: number, d: number, y: number, pitch: number, color: string, over = 0.35, thick = 0.18): Part[] {
  const half = d / 2 + over
  const slope = half / Math.cos(pitch)
  const rise = half * Math.tan(pitch)
  return [1, -1].map((s) => p(B(w + over * 2, thick, slope), color, [0, y + rise / 2, (s * half) / 2], [s * pitch, 0, 0]))
}

/** The triangular gable end walls under a gable roof (ridge along X). */
export function gableEnds(w: number, d: number, y: number, pitch: number, color: string): Part[] {
  const sh = new THREE.Shape()
  sh.moveTo(-d / 2, 0)
  sh.lineTo(d / 2, 0)
  sh.lineTo(0, (d / 2) * Math.tan(pitch))
  sh.closePath()
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false })
  return [w / 2 - 0.06, -w / 2 - 0.06].map((x) => p(geo, color, [x, y, 0], [0, Math.PI / 2, 0]))
}

/** Points of a polyline of n+1 samples on a circle arc (used for wheels, arcs, fans). */
export const arcPts = (r: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a0 + ((a1 - a0) * i) / n).map((a) => [Math.cos(a) * r, Math.sin(a) * r] as [number, number])
