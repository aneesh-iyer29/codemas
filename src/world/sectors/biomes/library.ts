/** Biome for the library sector (4 o'clock): terrain shape, ground colour and pine density. */
import { type Biome, snow } from './util'

export const BIOME: Biome = {
  pines: 1,
  rocks: 1,
  height: () => 0,
  color: (x, z, _r, _off, out) => snow(x, z, out),
}
