import * as THREE from 'three'
import { rng } from './shape'

// Procedural textures painted on canvases at startup: no image files to download or license.

const cache = new Map<string, THREE.Texture>()
function once<T extends THREE.Texture>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key) as T
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

/** Vertical bark furrows. */
export function barkTexture() {
  return once('bark', () => {
    const [c, g] = canvas(256, 512)
    const rand = rng(5)
    g.fillStyle = '#4a3324'
    g.fillRect(0, 0, 256, 512)
    for (let i = 0; i < 260; i++) {
      const x = rand() * 256
      const w = 2 + rand() * 7
      const l = 40 + rand() * 200
      const y = rand() * 512
      const v = rand()
      g.fillStyle = v < 0.5 ? `rgba(30,20,13,${0.4 + v})` : `rgba(110,84,62,${(v - 0.5) * 0.7})`
      g.beginPath()
      g.ellipse(x, y, w / 2, l / 2, (rand() - 0.5) * 0.08, 0, Math.PI * 2)
      g.fill()
    }
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  })
}

/** Normal map of wind-packed snow: soft ripples plus fine grain. Tiles seamlessly. */
export function snowNormal() {
  return once('snowNormal', () => {
    const N = 512
    const h = new Float32Array(N * N)
    const rand = rng(9)
    const waves = Array.from({ length: 7 }, () => ({ fx: (Math.floor(rand() * 4) + 1) * (rand() < 0.5 ? 1 : -1), fy: Math.floor(rand() * 6) + 1, p: rand() * 6.28, a: 0.4 + rand() }))
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let v = 0
        for (const w of waves) v += w.a * Math.sin(((x * w.fx + y * w.fy) / N) * Math.PI * 2 + w.p)
        h[y * N + x] = v * 0.6 + (rand() - 0.5) * 1.1
      }
    const [c, g] = canvas(N, N)
    const img = g.createImageData(N, N)
    const at = (x: number, y: number) => h[((y + N) % N) * N + ((x + N) % N)]
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5
        const dy = (at(x, y + 1) - at(x, y - 1)) * 0.5
        const n = new THREE.Vector3(-dx, -dy, 2.2).normalize()
        const i = (y * N + x) * 4
        img.data[i] = (n.x * 0.5 + 0.5) * 255
        img.data[i + 1] = (n.y * 0.5 + 0.5) * 255
        img.data[i + 2] = (n.z * 0.5 + 0.5) * 255
        img.data[i + 3] = 255
      }
    g.putImageData(img, 0, 0)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    return t
  })
}

type Pattern = 'stripes' | 'dots' | 'snowflakes' | 'plaid' | 'stars' | 'plain'
const PATTERNS: Pattern[] = ['snowflakes', 'stripes', 'dots', 'plaid', 'stars', 'snowflakes', 'plain', 'dots', 'stripes', 'plaid', 'stars', 'snowflakes']

/** Wrapping paper for a present: a pattern over the base colour, slightly glossy-looking. */
export function wrappingPaper(day: number, base: string, accent: string) {
  return once(`wrap-${day}-${base}`, () => {
    const S = 512
    const [c, g] = canvas(S, S)
    const rand = rng(day * 101)
    g.fillStyle = base
    g.fillRect(0, 0, S, S)
    const pattern = PATTERNS[(day - 1) % PATTERNS.length]
    g.fillStyle = accent
    g.strokeStyle = accent
    if (pattern === 'stripes') {
      g.lineWidth = 22
      for (let i = -S; i < S * 2; i += 64) {
        g.beginPath()
        g.moveTo(i, 0)
        g.lineTo(i + S, S)
        g.stroke()
      }
    } else if (pattern === 'dots') {
      for (let y = 0; y < S; y += 64) for (let x = 0; x < S; x += 64) {
        g.beginPath()
        g.arc(x + ((y / 64) % 2) * 32 + 16, y + 16, 9, 0, Math.PI * 2)
        g.fill()
      }
    } else if (pattern === 'plaid') {
      g.globalAlpha = 0.35
      for (let i = 0; i < S; i += 96) {
        g.fillRect(i, 0, 34, S)
        g.fillRect(0, i, S, 34)
      }
      g.globalAlpha = 0.8
      for (let i = 48; i < S; i += 96) {
        g.fillRect(i, 0, 4, S)
        g.fillRect(0, i, S, 4)
      }
      g.globalAlpha = 1
    } else if (pattern === 'snowflakes' || pattern === 'stars') {
      for (let k = 0; k < 26; k++) {
        const x = rand() * S
        const y = rand() * S
        const r = 12 + rand() * 18
        g.save()
        g.translate(x, y)
        g.rotate(rand())
        g.lineWidth = 3
        if (pattern === 'snowflakes') {
          for (let a = 0; a < 6; a++) {
            g.rotate(Math.PI / 3)
            g.beginPath()
            g.moveTo(0, 0)
            g.lineTo(0, r)
            g.moveTo(0, r * 0.55)
            g.lineTo(r * 0.25, r * 0.75)
            g.moveTo(0, r * 0.55)
            g.lineTo(-r * 0.25, r * 0.75)
            g.stroke()
          }
        } else {
          g.beginPath()
          for (let i = 0; i < 10; i++) {
            const rr = i % 2 ? r * 0.42 : r
            const a = (i / 10) * Math.PI * 2
            g.lineTo(Math.sin(a) * rr, -Math.cos(a) * rr)
          }
          g.closePath()
          g.fill()
        }
        g.restore()
      }
    }
    // paper grain
    const img = g.getImageData(0, 0, S, S)
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (rand() - 0.5) * 14
      img.data[i] += n
      img.data[i + 1] += n
      img.data[i + 2] += n
    }
    g.putImageData(img, 0, 0)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  })
}

/** Rough wood planks for the notice board and posts. */
export function woodTexture() {
  return once('wood', () => {
    const [c, g] = canvas(512, 512)
    const rand = rng(17)
    g.fillStyle = '#6a4529'
    g.fillRect(0, 0, 512, 512)
    for (let row = 0; row < 6; row++) {
      const y0 = row * 86
      g.fillStyle = `rgba(0,0,0,${0.08 + rand() * 0.1})`
      g.fillRect(0, y0, 512, 86)
      for (let i = 0; i < 60; i++) {
        g.strokeStyle = `rgba(${rand() < 0.5 ? '40,24,12' : '140,100,68'},${0.15 + rand() * 0.25})`
        g.lineWidth = 1 + rand() * 2
        const y = y0 + rand() * 86
        g.beginPath()
        g.moveTo(0, y)
        g.bezierCurveTo(170, y + (rand() - 0.5) * 8, 340, y + (rand() - 0.5) * 8, 512, y + (rand() - 0.5) * 6)
        g.stroke()
      }
      g.fillStyle = 'rgba(20,12,6,0.7)'
      g.fillRect(0, y0 + 84, 512, 3)
    }
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    return t
  })
}

/** Grey-scale conifer needles in a herringbone, multiplied over vertex colours. Tiles seamlessly. */
function drawNeedles(g: CanvasRenderingContext2D, ox: number, oy: number, w: number, h: number, seed: number) {
  const rand = rng(seed)
  g.save()
  g.beginPath()
  g.rect(ox, oy, w, h)
  g.clip()
  g.fillStyle = '#c4c4c4'
  g.fillRect(ox, oy, w, h)
  g.lineCap = 'round'
  for (let i = 0; i < (w * h) / 26; i++) {
    const x = rand() * w
    const y = rand() * h
    const side = rand() < 0.5 ? -1 : 1
    const ang = side * (0.45 + rand() * 0.45)
    const len = 7 + rand() * 13
    const v = rand()
    g.strokeStyle = v < 0.55 ? `rgba(70,70,70,${0.25 + v * 0.5})` : `rgba(255,255,255,${(v - 0.55) * 1.2})`
    g.lineWidth = 1 + rand() * 1.4
    const dx = Math.sin(ang) * len
    const dy = -Math.cos(ang) * len
    for (const sx of [-w, 0, w])
      for (const sy of [-h, 0, h]) {
        g.beginPath()
        g.moveTo(ox + x + sx, oy + y + sy)
        g.lineTo(ox + x + sx + dx, oy + y + sy + dy)
        g.stroke()
      }
  }
  g.restore()
}

export function needleTexture() {
  return once('needles', () => {
    const [c, g] = canvas(256, 256)
    drawNeedles(g, 0, 0, 256, 256, 31)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    return t
  })
}

/** Atlas for the forest pines: bark on the left quarter, needles on the rest. See PINE_UV. */
export const PINE_UV = { bark: [0.0, 0.24] as const, needles: [0.27, 0.99] as const }
export function pineAtlas() {
  return once('pineAtlas', () => {
    const [c, g] = canvas(1024, 256)
    const bark = barkTexture().image as HTMLCanvasElement
    g.drawImage(bark, 0, 0, 256, 256)
    g.fillStyle = '#c4c4c4'
    g.fillRect(256, 0, 768, 256)
    drawNeedles(g, 276, 0, 740, 256, 47)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  })
}
