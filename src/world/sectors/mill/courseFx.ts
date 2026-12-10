/**
 * Live state the sled activity sets and the course art reads every frame (no imports, so the activity's chunk stays
 * small): the start ribbon dropping at the push-off.
 */
export const courseFx = {
  /** 0: the start ribbon hangs across the start line; 1: dropped (after the push-off). The art eases toward it. */
  ribbonDown: 0,
}
