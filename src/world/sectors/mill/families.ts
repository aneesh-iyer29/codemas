/**
 * The mill sector's prop families: how each one is built (its seed), and each one's geometry box, which the railway
 * corridor's pass in ./layout.ts (section 13) measures instances by. MillSector draws from BUILD;
 * tests/sled/corridor.test.ts builds the same.
 */
import type * as THREE from 'three'
import type { Prop } from '../scatter'
import { propBox } from './corridor'
import { FAMILIES, type Family } from './layout'
import * as P from './props'

export const BUILD: Record<Family, () => Prop> = {
  hedge: () => P.hedge(11),
  hedgeFar: () => P.hedge(12, true),
  wall: () => P.wall(13),
  fence: () => P.fence(14),
  gate: () => P.gate(15),
  stile: () => P.stile(16),
  hurdle: () => P.hurdle(17),
  oakA: () => P.oak(21, false),
  oakB: () => P.oak(22, true),
  oakC: () => P.oak(23, false),
  appleA: () => P.apple(31),
  appleB: () => P.apple(32),
  appleC: () => P.apple(33),
  willowA: () => P.willow(41),
  willowB: () => P.willow(42),
  birchA: () => P.birch(51),
  birchB: () => P.birch(52),
  holly: () => P.bush(61, true),
  hazel: () => P.bush(62, false),
  bale: () => P.bale(71),
  haystack: () => P.haystack(72),
  feeder: () => P.feeder(73),
  cart: () => P.cart(74, false),
  cartBroken: () => P.cart(75, true),
  reedsA: () => P.reeds(81),
  reedsB: () => P.reeds(82),
  tuft: () => P.tuft(83),
  stones: () => P.stones(84),
  stepStone: () => P.steppingStone(85),
  trough: () => P.trough(91),
  churns: () => P.churns(92),
  barrow: () => P.wheelbarrow(93),
  plough: () => P.plough(94),
  signpost: () => P.signpost(95),
  beehive: () => P.beehive(96),
  pumpkins: () => P.pumpkins(97),
  woodpile: () => P.woodpile(98),
  log: () => P.log(99),
  lamp: () => P.lamp(100),
  sacks: () => P.sacks(101),
  drift: () => P.drift(102),
  furrow: () => ({ solid: null, glow: null }),
  crowPerched: () => P.crowPerched(103),
  crowPerchedAir: () => P.crowPerched(104),
  horse: () => P.horseBody(105),
  baleStack: () => P.baleStack(106),
  baleDouble: () => P.baleDouble(107),
}

/** Each family's geometry box, for buildLayout's corridor pass (the furrows are drawn with the ridge strip). */
export function familyBoxes(props: Record<Family, Prop>, strip: THREE.BufferGeometry): Record<Family, THREE.Box3 | null> {
  const boxes = Object.fromEntries(FAMILIES.map((f) => [f, propBox(props[f])])) as Record<Family, THREE.Box3 | null>
  boxes.furrow = propBox({ solid: strip, glow: null })
  return boxes
}
