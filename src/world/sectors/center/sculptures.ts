/**
 * Twelve ice sculptures, one beside each spoke walkway at r ≈ 60, previewing the land down that path. Each
 * stands on an octagonal ice plinth (top at y 0.5), faces +Z (turned toward its walkway when placed) and
 * stays under 3.4 m; the 6 o'clock one (inside the spawn sightline) is a tiny ice village under 1 m.
 */
import { G, bandsY, type Bake } from './kit'
import { plinth } from './train'

const FROST = '#d4f1ff', ICE = '#9fdbf4', DEEP = '#70bce4', NAVY = '#4b97cc', LIGHT = '#bff4ff'

function swan(b: Bake) {
  plinth(b)
  b.push([0, 0.5, 0])
  b.sph('ice', ICE, [0, 0.52, -0.05], [0.55, 0.4, 0.85], 12)
  b.cone('ice', FROST, [0, 0.78, -0.82], 0.24, 0.5, 6, [-1.05, 0, 0])
  for (const s of [-1, 1]) {
    b.sph('ice', FROST, [s * 0.4, 0.92, -0.12], [0.1, 0.45, 0.72], 10, [0.35, 0, s * -0.55])
    for (let k = 0; k < 3; k++) b.cone('ice', ICE, [s * (0.55 + k * 0.08), 1.2 - k * 0.18, -0.55 - k * 0.12], 0.07, 0.4, 4, [-0.9, 0, s * -0.6])
  }
  b.tube('ice', ICE, [[0, 0.7, 0.5], [0, 1.25, 0.72], [0, 1.78, 0.58], [0, 2.05, 0.7], [0, 2.02, 0.9]], 0.11, 22, 7)
  b.sph('ice', ICE, [0, 2.06, 0.86], [0.13, 0.12, 0.17], 8)
  b.cone('ice', NAVY, [0, 2.02, 1.07], 0.05, 0.2, 6, [Math.PI / 2, 0, 0])
  b.pop()
}

function millWheel(b: Bake) {
  plinth(b)
  b.push([0, 0.5, 0])
  b.box('ice', DEEP, [0, 0.18, 0], [1.9, 0.36, 0.9])
  b.box('ice', LIGHT, [0, 0.37, 0], [1.75, 0.04, 0.76])
  b.box('ice', FROST, [0, 0.95, -0.38], [0.24, 1.6, 0.16])
  b.box('ice', FROST, [0, 1.75, -0.38], [0.5, 0.14, 0.2])
  b.cyl('ice', NAVY, [0, 1.6, -0.15], 0.09, 0.55, 8, [Math.PI / 2, 0, 0])
  b.push([0, 1.6, 0.05])
  b.tor('ice', ICE, [0, 0, 0], 0.92, 0.07, undefined, Math.PI * 2, 6, 24)
  b.tor('ice', ICE, [0, 0, 0], 0.62, 0.05, undefined, Math.PI * 2, 5, 18)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    b.box('ice', FROST, [Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0], [0.92, 0.07, 0.07], [0, 0, a])
  }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    b.box('ice', DEEP, [Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0], [0.1, 0.28, 0.34], [0, 0, a])
  }
  b.cyl('ice', NAVY, [0, 0, 0], 0.16, 0.2, 10, [Math.PI / 2, 0, 0])
  b.pop()
  b.sph('ice', FROST, [0.5, 0.45, 0.25], [0.3, 0.12, 0.25], 6)
  b.sph('ice', FROST, [-0.45, 0.42, 0.2], [0.25, 0.1, 0.22], 6)
  b.pop()
}

function skis(b: Bake) {
  plinth(b)
  b.push([0, 0.5, 0])
  b.dome('ice', FROST, [0, 0, 0], [1.05, 0.55, 0.85], 12)
  for (const [s, c] of [[-1, ICE], [1, DEEP]] as const) {
    b.push([0, 1.32, 0.08 * s], [0, 0, s * 0.32])
    b.box('ice', c, [0, 0, 0], [0.17, 2.25, 0.06])
    b.box('ice', c, [0, 1.16, 0.06], [0.17, 0.24, 0.06], [0.6, 0, 0])
    b.box('ice', FROST, [0, -0.15, 0.04], [0.19, 0.32, 0.08])
    b.pop()
  }
  for (const s of [-1, 1]) {
    b.cyl('ice', NAVY, [s * 0.72, 0.95, 0.35], 0.03, 1.75, 5, [0.1, 0, s * -0.22])
    b.tor('ice', ICE, [s * 0.55, 0.32, 0.31], 0.1, 0.018, [Math.PI / 2, 0, 0], Math.PI * 2, 3, 10)
    b.sph('ice', FROST, [s * 0.9, 1.8, 0.43], 0.05, 5)
  }
  b.pop()
}

function book(b: Bake) {
  plinth(b)
  b.push([0, 0.5, 0])
  b.box('ice', DEEP, [0, 0.07, 0], [0.9, 0.14, 0.8])
  b.cyl('ice', ICE, [0, 0.6, 0], 0.17, 0.95, 8)
  b.box('ice', DEEP, [0, 1.08, 0], [0.5, 0.1, 0.4])
  b.push([0, 1.3, 0], [-0.55, 0, 0])
  for (const s of [-1, 1]) {
    b.box('ice', NAVY, [s * 0.44, 0, 0], [0.86, 0.06, 1.05], [0, 0, s * 0.14])
    b.box('ice', FROST, [s * 0.41, 0.07, 0], [0.78, 0.09, 0.96], [0, 0, s * 0.14])
    for (let k = 0; k < 5; k++) b.box('glow', '#c8f4ff', [s * 0.41, 0.125 + s * 0.41 * 0.14 * 0, -0.3 + k * 0.15], [0.55, 0.01, 0.03], [0, 0, s * 0.14], 1.4)
  }
  for (const t of [0.7, 1.15, 1.7, 2.2]) b.box('ice', FROST, [Math.cos(t) * 0.36, 0.08 + Math.sin(t) * 0.36, 0], [0.72, 0.012, 0.92], [0, 0, t])
  b.pop()
  // a quill in an inkpot
  b.cyl('ice', NAVY, [0.75, 0.12, 0.35], 0.12, 0.24, 8)
  b.cone('ice', FROST, [0.82, 0.62, 0.35], 0.08, 0.85, 5, [0, 0, -0.18])
  b.pop()
}

function locomotive(b: Bake) {
  plinth(b, 1.7)
  b.push([0, 0.5, 0])
  b.box('ice', DEEP, [0, 0.36, 0], [2.6, 0.18, 0.86])
  for (const x of [-0.8, 0, 0.8]) for (const s of [-1, 1]) {
    b.cyl('ice', ICE, [x, 0.33, s * 0.47], 0.3, 0.08, 14, [Math.PI / 2, 0, 0])
    b.cyl('ice', NAVY, [x, 0.33, s * 0.52], 0.08, 0.04, 8, [Math.PI / 2, 0, 0])
  }
  b.box('ice', FROST, [0, 0.33, 0.53], [1.7, 0.05, 0.03])
  b.cyl('ice', FROST, [0.3, 0.95, 0], 0.42, 1.8, 14, [0, 0, Math.PI / 2])
  for (const x of [-0.25, 0.45, 1.0]) b.cyl('ice', DEEP, [x, 0.95, 0], 0.435, 0.06, 14, [0, 0, Math.PI / 2])
  b.cyl('ice', NAVY, [1.24, 0.95, 0], 0.44, 0.1, 14, [0, 0, Math.PI / 2])
  b.cyl('ice', ICE, [0.95, 1.6, 0], 0.11, 0.55, 8, undefined, 1.25)
  b.cyl('ice', ICE, [0.95, 1.92, 0], 0.17, 0.1, 8)
  b.sph('ice', ICE, [0.15, 1.4, 0], 0.16, 8)
  b.box('ice', ICE, [-0.95, 1.2, 0], [0.8, 1.2, 1.0])
  b.box('ice', NAVY, [-0.95, 1.85, 0], [0.96, 0.08, 1.15])
  for (const s of [-1, 1]) b.box('glow', '#c8f4ff', [-0.95, 1.35, s * 0.505], [0.42, 0.36, 0.02], undefined, 1.5)
  b.cone('ice', DEEP, [1.45, 0.32, 0], 0.4, 0.35, 4, [0, 0, -Math.PI / 2])
  b.sph('glow', '#e8fbff', [1.33, 1.28, 0], 0.09, 8, undefined, 2.4)
  b.sph('ice', FROST, [1.0, 2.15, 0], 0.2, 8)
  b.sph('ice', FROST, [0.72, 2.34, 0.05], 0.24, 8)
  b.sph('ice', FROST, [0.38, 2.42, -0.05], 0.26, 8)
  b.pop()
}

/** the 6 o'clock one: a tiny ice village, all under 1 m (it sits in the spawn sightline) */
function village(b: Bake) {
  b.add('ice', G.cyl(10), DEEP, [0, 0.08, 0], undefined, [1.7, 0.16, 1.7])
  b.cyl('snow', '#f6f8fc', [0, 0.17, 0], 1.62, 0.03, 10)
  const houses: [number, number, number, number][] = [[-0.7, -0.2, 0.3, 1], [0.35, -0.55, -0.4, 0.85], [0.6, 0.55, 0.9, 0.75]]
  for (const [x, z, yaw, k] of houses) {
    b.push([x, 0.18, z], yaw, k)
    b.box('ice', ICE, [0, 0.22, 0], [0.62, 0.44, 0.48])
    for (const s of [-1, 1]) b.box('ice', FROST, [s * 0.18, 0.55, 0], [0.42, 0.06, 0.58], [0, 0, -s * 0.72])
    b.box('ice', NAVY, [0.16, 0.66, 0], [0.08, 0.16, 0.08])
    b.box('glow', '#ffd890', [-0.12, 0.24, 0.245], [0.12, 0.12, 0.02], undefined, 2)
    b.box('glow', '#ffd890', [0.14, 0.24, 0.245], [0.12, 0.12, 0.02], undefined, 2)
    b.pop()
  }
  for (const [x, z, h] of [[-0.2, 0.75, 0.62], [0.95, -0.1, 0.5], [-1.15, 0.45, 0.55], [-0.15, -1.05, 0.48]] as const) {
    b.cone('ice', DEEP, [x, 0.18 + h * 0.5, z], h * 0.32, h, 6)
    b.cone('ice', FROST, [x, 0.18 + h * 0.75, z], h * 0.18, h * 0.45, 6)
  }
}

function monkeyBath(b: Bake) {
  plinth(b)
  b.push([0, 0.5, 0])
  b.cyl('ice', DEEP, [0, 0.34, 0], 0.88, 0.68, 16)
  b.tor('ice', ICE, [0, 0.68, 0], 0.86, 0.07, [Math.PI / 2, 0, 0], Math.PI * 2, 5, 20)
  b.cyl('glow', '#b8f0ff', [0, 0.62, 0], 0.8, 0.02, 16, undefined, 1, 1.25)
  b.sph('ice', FROST, [0, 0.85, -0.05], [0.42, 0.42, 0.36], 10)
  b.sph('ice', FROST, [0, 1.42, 0.02], 0.3, 10)
  b.sph('ice', '#eefaff', [0, 1.38, 0.2], [0.2, 0.19, 0.14], 8)
  for (const s of [-1, 1]) {
    b.sph('ice', ICE, [s * 0.29, 1.47, 0], [0.08, 0.1, 0.06], 6)
    b.sph('ice', NAVY, [s * 0.075, 1.43, 0.32], 0.03, 5)
    b.sph('ice', FROST, [s * 0.5, 0.82, 0.32], [0.12, 0.1, 0.32], 7, [0.3, s * 0.6, 0])
  }
  b.box('ice', LIGHT, [0, 1.72, 0.02], [0.36, 0.08, 0.3], [0, 0.3, 0.08])
  b.box('ice', LIGHT, [0.02, 1.79, 0.02], [0.28, 0.06, 0.24], [0, 0.5, 0.08])
  for (let i = 0; i < 4; i++) b.sph('ice', '#eefaff', [Math.cos(i * 1.7) * 0.55, 0.72 + i * 0.02, Math.sin(i * 1.7) * 0.55], 0.08, 5)
  b.pop()
}

function lighthouse(b: Bake) {
  plinth(b)
  b.push([0, 0.5, 0])
  for (let i = 0; i < 6; i++) b.add('ice', G.dodec(), i % 2 ? DEEP : NAVY, [Math.cos(i * 1.05) * 0.85, 0.15, Math.sin(i * 1.05) * 0.85], [i, i * 2, 0], 0.32)
  b.add('ice', G.cyl(12, 0.66, false, 5), bandsY(ICE, DEEP, 0.2, 0.1), [0, 1.05, 0], undefined, [0.5, 2.0, 0.5])
  b.cyl('ice', NAVY, [0, 2.08, 0], 0.46, 0.08, 12)
  b.tor('ice', ICE, [0, 2.22, 0], 0.43, 0.02, [Math.PI / 2, 0, 0], Math.PI * 2, 3, 16)
  b.cyl('glow', '#d8f8ff', [0, 2.3, 0], 0.27, 0.36, 10, undefined, 1, 2.2)
  b.cone('ice', ICE, [0, 2.65, 0], 0.37, 0.34, 10)
  b.sph('ice', FROST, [0, 2.86, 0], 0.06, 6)
  b.box('glow', '#c8f4ff', [0, 1.0, 0.43], [0.16, 0.28, 0.02], undefined, 1.6)
  b.pop()
}

function telescope(b: Bake) {
  plinth(b)
  b.push([0, 0.5, 0])
  for (let k = 0; k < 3; k++) {
    b.push([0, 0, 0], -(k / 3) * Math.PI * 2 - 0.4)
    b.cyl('ice', NAVY, [0.3, 0.65, 0], 0.04, 1.45, 6, [0, 0, 0.43])
    b.pop()
  }
  b.sph('ice', DEEP, [0, 1.32, 0], 0.11, 8)
  b.push([0, 1.38, 0], [0, 0, -0.95])
  b.cyl('ice', ICE, [0, 0.3, 0], 0.14, 1.55, 12, undefined, 1.2)
  b.cyl('ice', DEEP, [0, 1.06, 0], 0.18, 0.14, 12)
  b.cyl('ice', DEEP, [0, -0.4, 0], 0.07, 0.25, 8)
  b.cyl('ice', FROST, [0, 0.4, 0], 0.15, 0.06, 12)
  b.pop()
  b.add('glow', G.star(5, 0.45, 0.08), '#c8f4ff', [1.18, 2.48, 0.05], undefined, 0.24, 2.6)
  for (const [x, y] of [[0.7, 2.6], [1.5, 2.15], [1.45, 2.75]] as const) b.add('glow', G.oct(), '#c8f4ff', [x, y, 0], undefined, 0.05, 2.4)
  b.pop()
}

function gingerbread(b: Bake) {
  plinth(b)
  b.push([0, 0.5, 0])
  for (const s of [-1, 1]) {
    b.sph('ice', ICE, [s * 0.27, 0.45, 0], [0.2, 0.47, 0.14], 9, [0, 0, s * 0.25])
    b.sph('ice', ICE, [s * 0.62, 1.42, 0], [0.42, 0.17, 0.14], 9, [0, 0, s * 0.35])
    b.tor('ice', FROST, [s * 0.36, 0.2, 0.02], 0.13, 0.025, [0, 0, s * 0.25], Math.PI, 3, 8)
    b.tor('ice', FROST, [s * 0.92, 1.53, 0.02], 0.1, 0.025, [0, Math.PI / 2, s * 0.35], Math.PI * 2, 3, 8)
    b.sph('ice', NAVY, [s * 0.12, 2.1, 0.14], 0.045, 5)
  }
  b.sph('ice', ICE, [0, 1.2, 0], [0.47, 0.55, 0.16], 10)
  b.sph('ice', ICE, [0, 2.03, 0], [0.37, 0.35, 0.15], 10)
  for (const y of [1.45, 1.22, 0.99]) b.sph('ice', FROST, [0, y, 0.15], 0.07, 6)
  b.tor('ice', FROST, [0, 1.98, 0.13], 0.14, 0.022, [0, 0, Math.PI], Math.PI, 3, 10)
  b.pop()
}

function castle(b: Bake) {
  plinth(b, 1.6)
  b.push([0, 0.5, 0])
  b.box('ice', ICE, [0, 0.38, 0], [1.8, 0.76, 1.8])
  for (let i = 0; i < 4; i++)
    for (let k = -2; k <= 2; k++) {
      const a = (i * Math.PI) / 2
      const x = Math.cos(a) * 0.86 - Math.sin(a) * k * 0.32, z = Math.sin(a) * 0.86 + Math.cos(a) * k * 0.32
      b.box('ice', FROST, [x, 0.84, z], [0.16, 0.16, 0.16], a)
    }
  for (const [x, z] of [[0.9, 0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]]) {
    b.cyl('ice', DEEP, [x, 0.66, z], 0.27, 1.32, 10)
    b.cone('ice', NAVY, [x, 1.56, z], 0.34, 0.5, 10)
  }
  b.box('ice', FROST, [0, 1.1, 0], [0.9, 0.95, 0.9])
  b.cyl('ice', ICE, [0, 1.78, 0], 0.32, 0.7, 10)
  b.cone('ice', NAVY, [0, 2.38, 0], 0.4, 0.56, 10)
  b.cyl('ice', FROST, [0, 2.72, 0], 0.015, 0.2, 3)
  b.box('glow', '#c8f4ff', [0.1, 2.76, 0], [0.18, 0.1, 0.01], undefined, 2)
  b.box('glow', '#c8f4ff', [0, 0.28, 0.91], [0.36, 0.48, 0.02], undefined, 1.6)
  for (const s of [-1, 1]) b.box('glow', '#c8f4ff', [s * 0.22, 1.25, 0.46], [0.12, 0.2, 0.02], undefined, 1.6)
  b.pop()
}

function mountain(b: Bake) {
  plinth(b, 1.7)
  b.push([0, 0.5, 0])
  b.cone('ice', DEEP, [0, 1.2, 0], 1.35, 2.4, 6, 0.3)
  b.cone('ice', ICE, [0.75, 0.75, 0.25], 0.78, 1.5, 6, 0.8)
  b.cone('ice', NAVY, [-0.78, 0.68, -0.15], 0.74, 1.36, 5, 1.3)
  b.cone('ice', FROST, [0, 2.03, 0], 0.52, 0.74, 6, 0.3)
  b.cone('ice', FROST, [0.75, 1.27, 0.25], 0.3, 0.46, 6, 0.8)
  // four little faces on the front, a nod to the carved mountain
  for (let i = 0; i < 4; i++) {
    const x = -0.42 + i * 0.28
    b.sph('ice', FROST, [x, 1.05 + (i % 2) * 0.06, 0.88 - Math.abs(x) * 0.25], [0.12, 0.15, 0.1], 7)
  }
  b.pop()
}

/** sculpture builders per clock hour; `tall` is the highest point above the ground (for the checks) */
export const SCULPTURES: Record<number, (b: Bake) => void> = {
  1: swan, 2: millWheel, 3: skis, 4: book, 5: locomotive, 6: village, 7: monkeyBath, 8: lighthouse, 9: telescope, 10: gingerbread, 11: castle, 12: mountain,
}
