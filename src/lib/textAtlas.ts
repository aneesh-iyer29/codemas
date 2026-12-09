/**
 * A canvas text atlas (FEATURES.md §2.15): fixed-size cells of text drawn once into one CanvasTexture, so many labels
 * (remote name tags and their activity badges, feature labels, halt boards) render as one instanced draw instead of
 * a drei `Text` each. A cell redraws (and the texture uploads) only when its content changes: setting the same lines
 * again costs nothing, so callers may set every cell on every change without diffing.
 *
 * The project's woff files load through FontFace under private names, so the page's own CSS fonts are never
 * touched, and every atlas redraws its cells once they arrive. Georgia and system-ui stand in until then.
 */
import * as THREE from 'three'
import { FONT_BODY, FONT_DISPLAY, FONT_MONO, FONT_STRONG } from '../world/fonts'

export type AtlasFont = 'display' | 'body' | 'strong' | 'mono'
export type AtlasLine = {
  text: string
  font: AtlasFont
  /** Cap size in canvas pixels. */
  px: number
  color: string
  /** Optional outline, for text drawn straight over the world. */
  stroke?: string
  strokeWidth?: number
}
export type AtlasBg = { fill: string; radius?: number; stroke?: string }

const FACES: Record<AtlasFont, { name: string; url: string; weight: string; fallback: string }> = {
  display: { name: 'codemas-atlas-display', url: FONT_DISPLAY, weight: '600', fallback: 'Georgia, serif' },
  body: { name: 'codemas-atlas-body', url: FONT_BODY, weight: '500', fallback: 'system-ui, sans-serif' },
  strong: { name: 'codemas-atlas-strong', url: FONT_STRONG, weight: '600', fallback: 'system-ui, sans-serif' },
  mono: { name: 'codemas-atlas-mono', url: FONT_MONO, weight: '700', fallback: '"Courier New", monospace' },
}

const atlases = new Set<TextAtlas>()
let fontsReady = false
let fontsLoading: Promise<void> | null = null

/** Loads the atlas fonts once (later calls share the promise); every atlas redraws when they land. Never rejects. */
export function loadAtlasFonts(): Promise<void> {
  if (fontsLoading) return fontsLoading
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') return (fontsLoading = Promise.resolve())
  fontsLoading = Promise.all(
    (Object.keys(FACES) as AtlasFont[]).map((k) => {
      const f = FACES[k]
      const face = new FontFace(f.name, `url(${f.url})`, { weight: f.weight, style: 'normal' })
      return face.load().then(
        (loaded) => {
          document.fonts.add(loaded)
        },
        () => {
          /* the fallback stays */
        },
      )
    }),
  ).then(() => {
    fontsReady = true
    atlases.forEach((a) => a.redraw())
  })
  return fontsLoading
}

/** Whether the private atlas fonts have loaded (or failed for good, leaving the fallbacks). */
export function atlasFontsReady(): boolean {
  return fontsReady
}

type Cell = { lines: AtlasLine[]; bg?: AtlasBg; key: string }
const cellKey = (lines: AtlasLine[], bg?: AtlasBg) => JSON.stringify([lines, bg ?? null])

export class TextAtlas {
  readonly texture: THREE.CanvasTexture
  readonly cellW: number
  readonly cellH: number
  readonly cols: number
  readonly rows: number
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly cells = new Map<number, Cell>()
  /** Whether the cells were last drawn with the atlas fonts (a disposed atlas misses the fonts' redraw). */
  private withFonts = false

  /**
   * A `width` × `height` canvas cut into `cellW` × `cellH` cells, numbered row by row from the top left. `mipmaps: false`
   * for text read close up and square on (a departure board): sharper, and cheaper to upload.
   */
  constructor(o: { width: number; height: number; cellW: number; cellH: number; mipmaps?: boolean }) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = o.width
    this.canvas.height = o.height
    const ctx = this.canvas.getContext('2d')
    if (!ctx) throw new Error('TextAtlas: no 2d context')
    this.ctx = ctx
    this.cellW = o.cellW
    this.cellH = o.cellH
    this.cols = Math.max(1, Math.floor(o.width / o.cellW))
    this.rows = Math.max(1, Math.floor(o.height / o.cellH))
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    const mips = o.mipmaps ?? true
    this.texture.generateMipmaps = mips
    this.texture.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
    this.texture.anisotropy = mips ? 4 : 1
    atlases.add(this)
    void loadAtlasFonts()
  }

  /** How many cells fit. */
  get capacity(): number {
    return this.cols * this.rows
  }

  /**
   * Draws cell `i`: the lines stacked and centred, over an optional rounded background. A line too wide for the cell
   * is scaled down to fit rather than clipped. The same content as the cell already has does nothing.
   */
  set(i: number, lines: AtlasLine[], bg?: AtlasBg): void {
    if (i < 0 || i >= this.capacity) return
    atlases.add(this)
    const key = cellKey(lines, bg)
    if (this.cells.get(i)?.key === key && !(fontsReady && !this.withFonts)) return
    this.cells.set(i, { lines: lines.map((l) => ({ ...l })), bg: bg ? { ...bg } : undefined, key })
    if (fontsReady && !this.withFonts) this.redraw()
    else this.draw(i)
    this.texture.needsUpdate = true
  }

  /** Empties cell `i`. */
  clear(i: number): void {
    if (!this.cells.delete(i)) return
    const [x, y] = this.origin(i)
    this.ctx.clearRect(x, y, this.cellW, this.cellH)
    this.texture.needsUpdate = true
  }

  /** Cell `i`'s rectangle in texture space: [u0, v0, u1, v1], v0 at the bottom. */
  uv(i: number): [number, number, number, number] {
    const out: [number, number, number, number] = [0, 0, 0, 0]
    this.uvInto(i, out)
    return out
  }

  /** `uv(i)` written into `out` from `offset` on (four numbers), for per-frame callers that mustn't allocate. */
  uvInto(i: number, out: Float32Array | number[], offset = 0): void {
    const x = (i % this.cols) * this.cellW
    const y = Math.floor(i / this.cols) * this.cellH
    const W = this.canvas.width
    const H = this.canvas.height
    out[offset] = x / W
    out[offset + 1] = 1 - (y + this.cellH) / H
    out[offset + 2] = (x + this.cellW) / W
    out[offset + 3] = 1 - y / H
  }

  /** Redraws every cell (the fonts arrived). */
  redraw(): void {
    this.withFonts = fontsReady
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.cells.forEach((_, i) => this.draw(i))
    this.texture.needsUpdate = true
  }

  /** Frees the texture on the GPU. The cells stay: a later `set` (or use) brings it back. */
  dispose(): void {
    atlases.delete(this)
    this.texture.dispose()
  }

  private origin(i: number): [number, number] {
    return [(i % this.cols) * this.cellW, Math.floor(i / this.cols) * this.cellH]
  }

  private draw(i: number) {
    const cell = this.cells.get(i)
    if (!cell) return
    const ctx = this.ctx
    const [x, y] = this.origin(i)
    const w = this.cellW
    const h = this.cellH
    ctx.clearRect(x, y, w, h)
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w, h)
    ctx.clip()
    // measure first, so a background can hug the text
    const heights = cell.lines.map((l) => l.px * 1.25)
    const total = heights.reduce((a, b) => a + b, 0)
    if (cell.bg) {
      let widest = 0
      for (const l of cell.lines) {
        ctx.font = fontOf(l)
        widest = Math.max(widest, ctx.measureText(l.text).width)
      }
      const padX = (cell.lines[0]?.px ?? 16) * 0.6
      const bw = Math.min(w - 2, widest + padX * 2)
      const bh = Math.min(h - 2, total + (cell.lines[0]?.px ?? 16) * 0.5)
      const r = Math.min(cell.bg.radius ?? bh / 2, bh / 2)
      ctx.beginPath()
      ctx.roundRect(x + (w - bw) / 2, y + (h - bh) / 2, bw, bh, r)
      ctx.fillStyle = cell.bg.fill
      ctx.fill()
      if (cell.bg.stroke) {
        ctx.lineWidth = 1.5
        ctx.strokeStyle = cell.bg.stroke
        ctx.stroke()
      }
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    let cy = y + (h - total) / 2
    cell.lines.forEach((l, k) => {
      ctx.font = fontOf(l)
      const mid = cy + heights[k] / 2
      // shrink a line that would overflow the cell rather than clip it
      const width = ctx.measureText(l.text).width
      const fit = width > w - 8 ? (w - 8) / width : 1
      ctx.save()
      ctx.translate(x + w / 2, mid)
      if (fit < 1) ctx.scale(fit, fit)
      if (l.stroke) {
        ctx.lineWidth = l.strokeWidth ?? Math.max(2, l.px * 0.18)
        ctx.strokeStyle = l.stroke
        ctx.strokeText(l.text, 0, 0)
      }
      ctx.fillStyle = l.color
      ctx.fillText(l.text, 0, 0)
      ctx.restore()
      cy += heights[k]
    })
    ctx.restore()
  }
}

function fontOf(l: AtlasLine): string {
  const f = FACES[l.font]
  return `${f.weight} ${l.px}px "${f.name}", ${f.fallback}`
}
