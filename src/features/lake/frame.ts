/** Per-frame values the feature's frame loop shares with its parts: the camera's position this frame. */
import * as THREE from 'three'

export const camPos = new THREE.Vector3()

/** Dev (screenshots): pins the age of someone else's catch as it comes up, in s; -1 lets it run. */
export const devHold = { reveal: -1 }
