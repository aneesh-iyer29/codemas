/**
 * What the pile's tag (GiftTag) reads each frame from the feature's other parts: the camera and canvas size, set by
 * the World's frame loop, and the pile as GiftPile last laid it out. Plain objects, written in place: no allocation.
 */
import type * as THREE from 'three'

/** The camera this frame and the canvas's size in CSS pixels (the World's frame loop sets them). */
export const view: { camera: THREE.Camera | null; w: number; h: number } = { camera: null, w: 1, h: 1 }

/** Each slot's resting base height (m) and 1 where its gift shows, as GiftPile laid them out; null until it mounts. */
export const pileView: { heights: Float32Array | null; shown: Uint8Array | null } = { heights: null, shown: null }

/** Plays slot `slot`'s landing again after `delay` s (the first-catch cutaway); GiftPile sets it while mounted. */
export const pileLand: { play: ((slot: number, delay: number) => void) | null } = { play: null }
