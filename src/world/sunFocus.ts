import * as THREE from 'three'

/** Half-width of the sun's square shadow box, in metres. */
export const SHADOW_HALF = 85

/**
 * Where the sun's shadow box is centred this frame: written by the sunlight, read by things that only need
 * to cast shadows near it (the forest drops shadow casters it can neither see nor shade the view with).
 */
export const SHADOW_FOCUS = new THREE.Vector3()

/**
 * How far from the focus a tree or rock out of view can still throw a shadow into it: the box's half-width,
 * its corner, and the length of a tall tree's shadow in a low evening sun.
 */
export const SHADOW_REACH = 135
