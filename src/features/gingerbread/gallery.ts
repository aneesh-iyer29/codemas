/**
 * The `gallery` activity (gingerbread.md §1 "Seeing it", §2 "Gallery", §6.1; build-gingerbread changes 6 and 14),
 * loaded lazily from its def in entry.ts: the player reads the Gallery book at the tent's lectern.
 * - enter: the first page of houses (galleryState.ts), the detail and sheets closed.
 * - pose: standing at the lectern, facing it. camera: the tent from the aisle, the cake stand left of the panel (the
 *   showcase model on the stand is P1, change 14).
 * - presence: `act { k: 'gallery' }`; remote name tags read the def's badge, "Browsing houses".
 * - requestExit: Esc closes the overflow menu, the report sheet or the detail first.
 * - "Show me on the lane" (galleryGame.ts) ends it with a fade to the house's plate.
 */
import * as THREE from 'three'
import { aim, type ActivityModule } from '../../activity'
import GalleryPanel from './GalleryPanel'
import { gameGallery } from './galleryGame'
import { LECTERN, POI_X, POI_YAW, POI_Z, SHOWCASE, poiToWorld } from './plots'
import { groundHeight } from '../../world/shape'

export type GalleryParams = null | undefined | Record<string, never>

const POI_Y = groundHeight(POI_X, POI_Z)
/** Where the reader stands (POI-local): on the desk's low side (−X), facing +X. */
const READ_X = LECTERN.x - 0.6
/** The camera: in the aisle, looking across the cake stand at the table (POI-local; heights above the tent floor). */
const EYE: readonly [number, number, number] = [17.2, 1.75, 17.6]
const LOOK: readonly [number, number, number] = [SHOWCASE.x + 0.2, 0.95, SHOWCASE.z - 0.4]
/** How far right of the stand the camera aims (m), so the stand sits left of the panel. */
const AIM_RIGHT = 0.9
const FOV = 50

const w = (p: readonly [number, number, number]) => {
  const [x, z] = poiToWorld(p[0], p[2])
  return new THREE.Vector3(x, POI_Y + p[1], z)
}
const eye = w(EYE)
const target = w(LOOK)
{
  // aim AIM_RIGHT to the right of the stand (screen right is forward × up)
  const fwd = target.clone().sub(eye).setY(0).normalize()
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x)
  target.addScaledVector(right, AIM_RIGHT)
}
const [readX, readZ] = poiToWorld(READ_X, LECTERN.z)
const READ_YAW = POI_YAW + LECTERN.yaw
const feet = new THREE.Vector3()
let running = false

const galleryModule: ActivityModule<GalleryParams> = {
  enter() {
    running = true
    gameGallery().getState().open()
  },

  update() {},

  pose(out) {
    out.pos.set(readX, POI_Y + 1.6, readZ)
    out.yaw = READ_YAW
    out.pitch = -0.3
    out.pose = 'stand'
    out.lean = 0
    out.crouch = 0
    out.vel.set(0, 0, 0)
    out.prop = null
  },

  camera(out) {
    aim(out, eye, target)
    out.fov = FOV
    return true
  },

  presence(out) {
    out.k = 'gallery'
  },

  requestExit() {
    return !gameGallery().getState().escape()
  },

  exit() {
    if (!running) return
    running = false
    try {
      gameGallery().getState().close()
    } catch (e) {
      console.error('[codemas] gingerbread: leaving the gallery failed', e)
    }
  },

  exitPose() {
    return { pos: feet.set(readX, POI_Y, readZ), yaw: READ_YAW, pitch: 0 }
  },

  Hud: GalleryPanel,
}

export default galleryModule
