import { BIOME as b1 } from './lake'
import { BIOME as b2 } from './mill'
import { BIOME as b3 } from './ski'
import { BIOME as b4 } from './library'
import { BIOME as b5 } from './station'
import { BIOME as b6 } from './spawn'
import { BIOME as b7 } from './springs'
import { BIOME as b8 } from './lighthouse'
import { BIOME as b9 } from './observatory'
import { BIOME as b10 } from './bakery'
import { BIOME as b11 } from './castle'
import { BIOME as b12 } from './rushmore'
import type { Biome } from './util'

/** Biome per clock hour (1..12). */
export const BIOMES: Record<number, Biome> = { 1: b1, 2: b2, 3: b3, 4: b4, 5: b5, 6: b6, 7: b7, 8: b8, 9: b9, 10: b10, 11: b11, 12: b12 }
