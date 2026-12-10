/**
 * Codemas Central's departure board as the train feature draws it (train.md §5.4, §7.3; build-central.md change 8), on
 * the dark panel Central carries on the waiting room's concourse wall. One canvas texture, without mipmaps, redrawn
 * only when its text changes (the minute, the status, the next train) and only while the camera is within 60 m and the
 * board is in view (board.ts `BoardDriver` holds those rules). "Boarding" blinks by a shutter quad over the status
 * word, with no upload, and a row whose value changes "flips": a dark bar drops off it over 0.12 s, top first, like a
 * falling flap (not under reduced motion).
 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { prefersReducedMotion, useFeatureFrame } from '../../activity'
import { FONT_MONO } from '../../world/fonts'
import { railNow } from '../../world/rail/timetable'
import { boardBlinkOff, BoardDriver, BOARD_H, BOARD_W, drawBoard, ROW_BANDS, shownTrain, STATUS_BOX } from './board'
import { BOARD, station } from './central/frame'

/** Redraw only within this of the board. */
const RANGE = 60
/** In front of the panel's face (u − 0.11), toward the benches. */
const PROUD = 0.13
const MONO = '"codemas-board-mono", "Courier New", monospace'
/** The shutters' height off the board: several depth steps even at 60 m (near 0.1, 24-bit depth: about 2 mm there). */
const LIFT = 0.012

let monoLoad: Promise<void> | null = null
/** Courier Prime under a private name (the page's own fonts are never touched); never rejects. */
function loadMono(): Promise<void> {
  if (monoLoad) return monoLoad
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return (monoLoad = Promise.resolve())
  const face = new FontFace('codemas-board-mono', `url(${FONT_MONO})`, { weight: '700', style: 'normal' })
  monoLoad = face.load().then(
    (f) => {
      document.fonts.add(f)
    },
    () => {
      /* Courier New stands in */
    },
  )
  return monoLoad
}

const _frustum = new THREE.Frustum()
const _pm = new THREE.Matrix4()
const _st = { k: 0, until: 0 }

export function DepartureBoard() {
  const b = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = BOARD_W
    canvas.height = BOARD_H
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.generateMipmaps = false
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    const c = station(BOARD.u - PROUD, BOARD.y, BOARD.v, [0, 0, 0])
    const shutter = new THREE.MeshBasicMaterial({ color: '#0b0906', toneMapped: false })
    // one bar per row band, shown only while that row flips: a unit-high plane scaled to what is left of the bar,
    // standing on the band's bottom edge
    const flips = ROW_BANDS.map((r) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, 1).translate(0, 0.5, 0), shutter)
      m.position.set(0, (0.5 - r.y1 / BOARD_H) * BOARD.h, LIFT)
      m.visible = false
      return { m, h: ((r.y1 - r.y0) / BOARD_H) * BOARD.h }
    })
    return {
      g: canvas.getContext('2d'),
      tex,
      face: new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      shutter,
      flips,
      pos: c,
      // facing the benches (−u): three.js yaw of local +Z
      yaw: Math.atan2(-0.5, -Math.sqrt(3) / 2),
      sphere: new THREE.Sphere(new THREE.Vector3(c[0], c[1], c[2]), Math.hypot(BOARD.w, BOARD.h) / 2),
      // the shutter over the status word, in the board's plane
      sx: ((STATUS_BOX.x0 + STATUS_BOX.x1) / 2 - 0.5) * BOARD.w,
      sy: (0.5 - (STATUS_BOX.y0 + STATUS_BOX.y1) / 2) * BOARD.h,
      sw: (STATUS_BOX.x1 - STATUS_BOX.x0) * BOARD.w,
      sh: (STATUS_BOX.y1 - STATUS_BOX.y0) * BOARD.h,
    }
  }, [])
  useEffect(
    () => () => {
      b.tex.dispose()
      b.face.dispose()
      b.shutter.dispose()
      for (const f of b.flips) f.m.geometry.dispose()
    },
    [b],
  )
  const shutterRef = useRef<THREE.Mesh>(null)
  const drv = useMemo(() => new BoardDriver(), [])
  // the in-view test the driver asks for only when it would redraw: made once, reading this frame's camera
  const camRef = useRef<THREE.Camera | null>(null)
  const inView = useMemo(
    () => () => {
      const cam = camRef.current
      return !!cam && _frustum.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsSphere(b.sphere)
    },
    [b],
  )
  useEffect(() => {
    let live = true
    void loadMono().then(() => {
      if (live) drv.fontsReady()
    })
    return () => {
      live = false
    }
  }, [drv])
  useFeatureFrame(({ camera }) => {
    const sh = shutterRef.current
    const now = performance.now() / 1000
    const near = camera.position.distanceToSquared(b.sphere.center) <= RANGE * RANGE
    const t = railNow()
    camRef.current = camera
    const c = drv.tick(t, now, near, inView, prefersReducedMotion)
    if (c && b.g) {
      drawBoard(b.g, c, MONO)
      b.tex.needsUpdate = true
    }
    if (sh) sh.visible = near && drv.drawn && boardBlinkOff(t, shownTrain(t, _st))
    for (let i = 0; i < b.flips.length; i++) {
      const f = b.flips[i]
      const k = near ? drv.flip(i, now) : 0
      f.m.visible = k > 0
      if (k > 0) f.m.scale.y = k * f.h
    }
  })
  return (
    <group name="train-board" position={b.pos} rotation={[0, b.yaw, 0]}>
      <mesh material={b.face}>
        <planeGeometry args={[BOARD.w, BOARD.h]} />
      </mesh>
      <mesh ref={shutterRef} material={b.shutter} position={[b.sx, b.sy, LIFT * 1.3]} visible={false}>
        <planeGeometry args={[b.sw, b.sh]} />
      </mesh>
      {b.flips.map((f, i) => (
        <primitive key={i} object={f.m} />
      ))}
    </group>
  )
}
