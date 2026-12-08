import { FarLand } from './sectors/frontier/FarLand'
import { Landmarks } from './sectors/frontier/FarLandmarks'

/**
 * The far world beyond the hills (r > 860) and the sky above it: the far land ring with its frozen sea and
 * forests, a landmark per clock direction, and the sky life (flocks, eagles, clouds, aurora, smoke).
 * Rendered once inside the physics world, in the `frontier` group. No colliders, lights or shadows.
 */
export function Details() {
  return (
    <>
      <FarLand />
      <Landmarks />
    </>
  )
}
