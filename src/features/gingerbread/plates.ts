/**
 * The words on Gingerbread Lane (gingerbread.md §5 "Name-plate atlas", §7 "Signs and plates"; build-gingerbread change
 * 8): one shared TextAtlas canvas, dark chocolate on the cream icing of each cookie plate, drawn as one mesh of quads
 * (laneArt.ts `textQuads`). Cells 0–6 are the plots' plates in PLOTS order, 7 the lane sign and 8 the tent signpost.
 *
 * A plate reads the house's name (one line, or two when long), then "by {username}", "Your house" or "A bakery
 * sample", then "{n} hearts" where the house takes hearts (lane.ts `plateLines`). The heart count is words, not a
 * glyph: the atlas draws text only. Fonts are the project's own (TextAtlas: Georgia and system-ui until they load,
 * then every cell redraws).
 */
import { TextAtlas, type AtlasLine } from '../../activity'

export const PLATE_CELLS = 7
export const SIGN_CELL = 7
export const SIGNPOST_CELL = 8
/** A cell's size in canvas pixels; quads keep this 8:3 shape. */
export const CELL_W = 512
export const CELL_H = 192

const INK = '#4a2414'
const INK_SOFT = '#7a4a30'
/** Names longer than this break onto two lines. */
const ONE_LINE = 16

/** A long name split at the space nearest its middle (a name with no space stays one line and shrinks to fit). */
export function nameLines(name: string): string[] {
  const n = name.trim()
  if (n.length <= ONE_LINE) return [n]
  const mid = n.length / 2
  let at = -1
  for (let i = 0; i < n.length; i++) if (n[i] === ' ' && (at < 0 || Math.abs(i - mid) < Math.abs(at - mid))) at = i
  return at < 0 ? [n] : [n.slice(0, at), n.slice(at + 1)]
}

/** A plate's lines for the atlas, from lane.ts `plateLines`. */
export function plateText([name, by, hearts]: readonly [string, string, string | null]): AtlasLine[] {
  const names = nameLines(name)
  const px = names.length > 1 ? 40 : 46
  const out: AtlasLine[] = names.map((text) => ({ text, font: 'display', px, color: INK }))
  out.push({ text: by, font: 'body', px: 26, color: INK_SOFT })
  if (hearts) out.push({ text: hearts, font: 'strong', px: 26, color: INK })
  return out
}

export class PlateAtlas {
  readonly atlas = new TextAtlas({ width: CELL_W * 2, height: CELL_H * 5, cellW: CELL_W, cellH: CELL_H, mipmaps: true })

  constructor() {
    this.atlas.set(SIGN_CELL, [
      { text: 'Gingerbread Lane', font: 'display', px: 56, color: INK },
      { text: 'Baked by visitors. Make yours in the Decorating Tent.', font: 'body', px: 21, color: INK_SOFT },
    ])
    this.atlas.set(SIGNPOST_CELL, [{ text: 'Decorating Tent', font: 'display', px: 54, color: INK }])
  }

  /** Plate i's lines, or a blank plate (an empty plot). Unchanged lines cost nothing. */
  plate(i: number, lines: readonly [string, string, string | null] | null): void {
    if (i < 0 || i >= PLATE_CELLS) return
    if (lines) this.atlas.set(i, plateText(lines))
    else this.atlas.clear(i)
  }

  dispose(): void {
    this.atlas.dispose()
  }
}
