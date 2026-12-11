/**
 * Build mode's 3D part (gingerbread.md §2 "Build mode", §3.5, §11: about 12 draws): the player's house at 1:12 on
 * their station's turntable, as the editor holds it, and the pointer on it.
 * - The shell (walls, roof, trims, snow, board; no fixtures) rebuilds when the shell changes, the lines when a line
 *   changes; doors, windows, chimneys and every other piece are one PieceBatcher, refilled on each edit.
 * - The ghost: the piece the place tool would add under the pointer, pale where it may go and red where it can't, with
 *   the reason chip. A line tool's drag draws its line as the ghost.
 * - A ring round the selected piece; the erase tool rings the piece it would take, in red.
 * - A tap places, selects or erases. A drag from the selected piece moves it, a line tool's drag from the house draws
 *   a line, and any other drag turns the table (the module reads it as look).
 * Everything sits in buildState's `model` group, which the module places every frame. No frame hook here: the module's
 * update() asks for a new pick when the table turns under a still pointer.
 */
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { canvasGestures, kernel, type Gesture } from '../../activity'
import { candy, plain } from '../../world/sectors/bakery/mats'
import { glowMaterial } from '../../world/sectors/scatter'
import { PieceBatcher } from './batcher'
import { DEG, model, hooks, noteInput, pick, pickSurface, say, showChip, useBuildUi, view } from './buildState'
import { gameEditor, type EditorState } from './editor'
import {
  CAM,
  UNIT,
  fnvNum,
  footRadius,
  isLine,
  isOpening,
  openingSize,
  sugarOf,
  type HouseBody,
  type PieceV1,
  type ShellV1,
} from './format'
import { Soup } from './mesh'
import { buildLine, pieceTemplates, templateKey, templatePre } from './pieces'
import { buildHouse } from './shell'
import { frameAt, lineEnd, lineLength, newFrame, pieceMatrix, reasonText, type SurfaceHit } from './surfaces'
import { pieceWord, placedText, removedText } from './tray'

const EMPTY = new THREE.BufferGeometry()
const RING_SEL = new THREE.Color(1.6, 1.25, 0.55)
const RING_ERASE = new THREE.Color(1.6, 0.35, 0.35)
/** How long a chip stays after a tap, and how long a tap's ghost flashes on touch (ms). */
const CHIP_MS = 1500
const FLASH_MS = 250

/** White everywhere: the ring's vertex colours (its material tints it). */
function ringGeometry(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(0.86, 1, 40)
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3))
  return g
}

function makeParts() {
  const mats = { candy: candy(), plain: plain(), glow: glowMaterial() }
  const solid = new THREE.Mesh(EMPTY, mats.plain)
  solid.name = 'gingerbread-build-shell'
  solid.receiveShadow = true
  const glow = new THREE.Mesh(EMPTY, mats.glow)
  glow.name = 'gingerbread-build-glow'
  const lines = new THREE.Mesh(EMPTY, mats.plain)
  lines.name = 'gingerbread-build-lines'
  const { lod0, lod1 } = pieceTemplates()
  const batcher = new PieceBatcher(lod0, lod1, mats)
  // unlit vertex colours like the glow material, so the two share a program (only the blending differs)
  const ghostMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
    transparent: true,
    depthWrite: false,
  })
  const ghost = new THREE.Mesh(EMPTY, ghostMat)
  ghost.name = 'gingerbread-build-ghost'
  ghost.matrixAutoUpdate = false
  ghost.renderOrder = 2
  const ringMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
    transparent: true,
    depthWrite: false,
  })
  const ring = new THREE.Mesh(ringGeometry(), ringMat)
  ring.name = 'gingerbread-build-ring'
  ring.matrixAutoUpdate = false
  ring.renderOrder = 3
  for (const o of [solid, glow, lines, ghost, ring]) o.frustumCulled = false
  return { solid, glow, lines, batcher, ghost, ghostMat, ring, ringMat }
}
type Parts = ReturnType<typeof makeParts>

/**
 * The ghost's and the ring's blending is new to the scene: both compile now, under the camera's glide into build mode,
 * not on the first hover.
 */
function warm(parts: Parts, gl: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene) {
  const tpl = pieceTemplates().lod0.values().next().value
  if (tpl) {
    parts.ghost.geometry = tpl.solid
    parts.ring.visible = parts.ghost.visible = true
    try {
      gl.compile(model, camera, scene)
    } catch (e) {
      console.warn('[codemas] gingerbread: warming the build view failed', e)
    }
  }
  parts.ring.visible = parts.ghost.visible = false
}

const M16 = new Float64Array(16)
const _pre = new THREE.Matrix4()
const F = newFrame()
const _t = new THREE.Vector3()
const _b = new THREE.Vector3()
const _n = new THREE.Vector3()
const _z = new THREE.Vector3()

/** The view's own bookkeeping: what each mesh was last built from. */
class View {
  private shell: ShellV1 | null = null
  private seed = -1
  /** Bumped when the shell rebuilds: lines follow its surfaces. */
  private shellN = 0
  private lineKey = ''
  private ghostKey = ''
  private ghostLine: THREE.BufferGeometry | null = null
  private flash = 0
  private readonly parts: Parts
  constructor(parts: Parts) {
    this.parts = parts
  }

  house(h: HouseBody, seed: number) {
    const { solid, glow, lines, batcher } = this.parts
    if (h.shell !== this.shell || seed !== this.seed) {
      this.shell = h.shell
      this.seed = seed
      this.shellN++
      const m = buildHouse({ v: 1, shell: h.shell, pieces: [] }, { fixtures: false, seed })
      if (solid.geometry !== EMPTY) solid.geometry.dispose()
      solid.geometry = m.solid
      if (glow.geometry !== EMPTY) glow.geometry.dispose()
      glow.geometry = m.glow ?? EMPTY
      glow.visible = !!m.glow
    }
    let key = `${this.shellN};`
    for (const p of h.pieces) if (isLine(p[0])) key += `${p.join(',')};`
    if (key !== this.lineKey) {
      this.lineKey = key
      const s = new Soup()
      for (const p of h.pieces) if (isLine(p[0])) buildLine(s, h.shell, p, 0)
      if (lines.geometry !== EMPTY) lines.geometry.dispose()
      const g = s.geometry()
      lines.geometry = g ?? EMPTY
      lines.visible = !!g
    }
    batcher.set([{ house: h, matrix: null, skipFixtures: false }])
  }

  /** The ghost of `p` (null hides it), pale where it may go and red where it can't. */
  ghost(h: HouseBody, p: PieceV1 | null, ok: boolean) {
    const { ghost, ghostMat } = this.parts
    if (!p) {
      ghost.visible = false
      return
    }
    if (isLine(p[0])) {
      const key = `${this.shellN};${p.join(',')}`
      if (key !== this.ghostKey) {
        this.ghostKey = key
        const s = new Soup()
        buildLine(s, h.shell, p, 0)
        this.ghostLine?.dispose()
        this.ghostLine = s.geometry()
      }
      if (!this.ghostLine) return void (ghost.visible = false)
      ghost.geometry = this.ghostLine
      ghost.matrix.identity()
    } else {
      const tpl = pieceTemplates().lod0.get(templateKey(p[0], p[1], p[6] ?? 0))
      if (!tpl || !pieceMatrix(h.shell, p, M16)) return void (ghost.visible = false)
      ghost.geometry = tpl.solid
      ghost.matrix.fromArray(M16)
      const pre = templatePre(p[0], p[1])
      if (pre) ghost.matrix.multiply(_pre.fromArray(pre))
    }
    ghostMat.color.setRGB(ok ? 1 : 1.4, ok ? 1 : 0.3, ok ? 1 : 0.3)
    ghostMat.opacity = ok ? 0.5 : 0.65
    ghost.matrixWorldNeedsUpdate = true
    ghost.visible = true
  }

  /** On touch there's no hover: a tap's piece shows for a moment. */
  flashGhost(h: HouseBody, p: PieceV1 | null, ok: boolean) {
    this.ghost(h, p, ok)
    clearTimeout(this.flash)
    this.flash = window.setTimeout(() => (this.parts.ghost.visible = false), FLASH_MS)
  }

  /** A ring round piece i (−1 hides it). */
  ring(h: HouseBody, i: number, erase: boolean) {
    const { ring, ringMat } = this.parts
    const p = h.pieces[i]
    if (!p) return void (ring.visible = false)
    let u = p[2] * UNIT
    let v = p[3] * UNIT
    let r = footRadius(p[0], p[1], p[6] ?? 0)
    // the ring's half-height along v, where it isn't round
    let rv = 0
    if (isLine(p[0])) {
      // round the line's middle
      const [eu, ev] = lineEnd(p)
      u = (u + eu) / 2
      v = (v + ev) / 2
      r = lineLength(p[6] ?? 4) / 2
    } else if (isOpening(p[0])) {
      // a door or window is anchored at its bottom centre: round its middle, as wide and as tall as it is
      const [w, oh] = openingSize(p[0], p[6] ?? 0)
      v += oh / 2
      r = w / 2
      rv = oh / 2
    }
    if (!frameAt(h.shell, p[1], u, v, F)) return void (ring.visible = false)
    _t.set(F.t.x, F.t.y, F.t.z)
    _b.set(F.b.x, F.b.y, F.b.z)
    _n.set(F.n.x, F.n.y, F.n.z)
    const k = r * 1.15 + 0.1
    const kv = rv ? rv * 1.15 + 0.1 : k
    ring.matrix.makeBasis(_t.multiplyScalar(k), _b.multiplyScalar(kv), _z.copy(_n).multiplyScalar(k))
    ring.matrix.setPosition(F.p.x + _n.x * 0.04, F.p.y + _n.y * 0.04, F.p.z + _n.z * 0.04)
    ringMat.color.copy(erase ? RING_ERASE : RING_SEL)
    ringMat.opacity = 0.95
    ring.matrixWorldNeedsUpdate = true
    ring.visible = true
  }

  dispose() {
    const { solid, glow, lines, batcher, ghostMat, ring, ringMat } = this.parts
    for (const m of [solid, glow, lines]) if (m.geometry !== EMPTY) m.geometry.dispose()
    this.ghostLine?.dispose()
    clearTimeout(this.flash)
    batcher.dispose()
    ghostMat.dispose()
    ring.geometry.dispose()
    ringMat.dispose()
  }
}

export default function BuildView() {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const parts = useMemo(() => makeParts(), [])

  useEffect(() => {
    const ed = gameEditor()
    const v = new View(parts)
    const seed = () => fnvNum(kernel.userId() ?? '')
    model.add(parts.solid, parts.glow, parts.lines, parts.batcher.group, parts.ghost, parts.ring)
    v.house(ed.getState().house, seed())
    warm(parts, gl, camera, scene)
    hooks.anchor = parts.ring

    const pointer = { x: 0, y: 0, alt: false, in: false }
    const lineStart: SurfaceHit = { surface: 0, u: 0, v: 0, t: 0 }
    const lineTo: SurfaceHit = { surface: 0, u: 0, v: 0, t: 0 }
    let lineHas = false
    const at: SurfaceHit = { surface: 0, u: 0, v: 0, t: 0 }
    let moving = -1

    /** The ring: round the selection, or (the erase tool) round the piece under the pointer. */
    const ringNow = (s: EditorState, hovered = -1) => {
      if (s.tool === 'erase') v.ring(s.house, hovered, true)
      else v.ring(s.house, s.selected ?? -1, false)
    }

    const hover = () => {
      const s = ed.getState()
      if (!pointer.in || view.drag || s.loading || s.sheet === 'name' || s.sheet === 'draft') {
        if (!view.drag) {
          v.ghost(s.house, null, true)
          showChip(null)
        }
        return
      }
      const pk = pick(s.house, pointer.x, pointer.y)
      if (s.tool === 'erase') {
        v.ghost(s.house, null, true)
        ringNow(s, pk.piece)
        showChip(null)
        return
      }
      if (!pk.surface) {
        v.ghost(s.house, null, true)
        showChip(null)
        return
      }
      const r = s.preview(pk.hit, pointer.alt)
      v.ghost(s.house, r.piece, r.check.ok)
      showChip(r.check.ok ? null : reasonText(r.check.reason, s.kind), pointer.x, pointer.y)
    }

    const local = (e: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect()
      pointer.x = e.clientX - rect.left
      pointer.y = e.clientY - rect.top
      pointer.alt = e.altKey
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      local(e)
      pointer.in = true
      noteInput()
      if (useBuildUi.getState().touch) useBuildUi.setState({ touch: false })
      if (!view.drag) hover()
    }
    const onLeave = () => {
      pointer.in = false
      if (!view.drag) hover()
    }

    /** A tap (or Enter at the reticle): place, select or erase. */
    const act = (x: number, y: number, alt = false, touch = false) => {
      const s = ed.getState()
      if (s.loading || s.failed) return
      if (s.sheet === 'colour' || s.sheet === 'startOver') return s.setSheet(null)
      if (s.sheet) return
      const pk = pick(s.house, x, y)
      if (s.tool === 'erase') {
        if (pk.piece < 0) return
        const p = s.house.pieces[pk.piece]
        s.remove(pk.piece)
        say(removedText(p))
        return hover()
      }
      if (pk.piece >= 0) return s.select(pk.piece)
      if (!pk.surface || s.selected !== null) return s.select(null)
      const hit = { ...pk.hit }
      const seen = s.preview(hit, alt)
      const r = s.place(hit, alt)
      if (r.ok) {
        const h = ed.getState().house
        say(placedText(h.pieces[h.pieces.length - 1], sugarOf(h)))
        if (touch) v.flashGhost(h, seen.piece, true)
      } else {
        if (touch) v.flashGhost(s.house, seen.piece, false)
        showChip(reasonText(r.reason, s.kind), x, y, CHIP_MS)
      }
    }
    hooks.act = (x, y) => act(x ?? gl.domElement.clientWidth / 2, y ?? gl.domElement.clientHeight / 2)

    const onGesture = (g: Gesture) => {
      noteInput()
      const touch = g.pointerType === 'touch'
      if (useBuildUi.getState().touch !== touch) useBuildUi.setState({ touch })
      const s = ed.getState()
      switch (g.type) {
        case 'tap':
          if (g.button === 0) act(g.x, g.y, g.alt, touch)
          return
        case 'twodrag':
          // two fingers always turn and tilt (one finger's drag may be drawing or moving)
          view.spin += g.dx * CAM.spin
          view.tilt = Math.min(CAM.tilt[1] * DEG, Math.max(CAM.tilt[0] * DEG, view.tilt + g.dy * CAM.tiltRate))
          return
        case 'longpress': {
          if (s.loading || s.sheet || s.tool !== 'place') return
          const pk = pick(s.house, g.x, g.y)
          if (pk.piece < 0) return
          s.select(pk.piece)
          navigator.vibrate?.(8)
          return
        }
        case 'dragstart': {
          view.drag = 'spin'
          if (g.button !== 0 || s.loading || s.failed || s.sheet || s.tool !== 'place') return
          const pk = pick(s.house, g.x, g.y)
          if (s.selected !== null && pk.piece === s.selected) {
            view.drag = 'move'
            moving = s.selected
            v.ghost(s.house, null, true)
          } else if (isLine(s.kind) && pickSurface(s.house, g.x, g.y, lineStart)) {
            view.drag = 'line'
            lineHas = false
            s.select(null)
          }
          showChip(null)
          return
        }
        case 'drag':
          if (view.drag === 'move') {
            if (!pickSurface(s.house, g.x, g.y, at)) return
            const r = s.move(moving, at, g.alt)
            const p = s.house.pieces[moving]
            showChip(r.ok || !p ? null : reasonText(r.reason, p[0]), g.x, g.y)
          } else if (view.drag === 'line') {
            if (!pickSurface(s.house, g.x, g.y, lineTo)) return
            lineHas = true
            const r = s.preview(lineStart, g.alt, lineTo)
            v.ghost(s.house, r.piece, r.check.ok)
            showChip(r.check.ok ? null : reasonText(r.check.reason, s.kind), g.x, g.y)
          }
          return
        case 'dragend': {
          const was = view.drag
          view.drag = null
          if (was === 'move') {
            s.commitMove()
            const p = ed.getState().house.pieces[moving]
            if (p) say(`Moved ${pieceWord(p[0])}.`)
            showChip(null)
          } else if (was === 'line') {
            const r = s.place(lineStart, g.alt, lineHas ? lineTo : undefined)
            v.ghost(s.house, null, true)
            if (r.ok) {
              const h = ed.getState().house
              say(placedText(h.pieces[h.pieces.length - 1], sugarOf(h)))
              showChip(null)
            } else showChip(reasonText(r.reason, s.kind), g.x, g.y, CHIP_MS)
          }
          moving = -1
          if (!touch) hover()
          return
        }
      }
    }

    hooks.repick = () => {
      if (pointer.in && !view.drag) hover()
    }

    const off = ed.subscribe((s, prev) => {
      if (s.house !== prev.house) v.house(s.house, seed())
      // a reopen replaces the house a drag was working on: the rest of that drag does nothing (the store already
      // put a move back)
      if (s.loading && !prev.loading) {
        if (view.drag === 'move' || view.drag === 'line') view.drag = 'dropped'
        v.ghost(s.house, null, true)
        showChip(null)
      }
      if (s.house !== prev.house || s.selected !== prev.selected || s.tool !== prev.tool) ringNow(s)
      const aimed = s.kind !== prev.kind || s.extra !== prev.extra || s.rot !== prev.rot || s.tool !== prev.tool
      if ((aimed || s.sheet !== prev.sheet || s.house !== prev.house) && !view.drag) hover()
    })
    const el = gl.domElement
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    const offGestures = canvasGestures.on(onGesture)
    ringNow(ed.getState())
    return () => {
      off()
      offGestures()
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
      hooks.repick = hooks.act = hooks.anchor = null
      showChip(null)
      model.remove(parts.solid, parts.glow, parts.lines, parts.batcher.group, parts.ghost, parts.ring)
      v.dispose()
    }
  }, [parts, gl, camera, scene])

  return <primitive object={model} />
}
