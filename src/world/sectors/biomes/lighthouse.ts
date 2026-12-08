/** Biome for the lighthouse sector (8 o'clock): terrain shape, ground colour and pine density. */
import { type Biome, snow } from './util'

export const BIOME: Biome = {
  pines: 1,
  rocks: 1,
  height: () => 0,
  color: (x, z, _r, _off, out) => snow(x, z, out),
}
