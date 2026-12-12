/**
 * The station sector's instanced families: the prop each one draws (StationSector.tsx names and culls them), and their
 * boxes, by which the layout's pass round Codemas Central measures every item, as `__codemas.rail.conflicts` does.
 */
import * as THREE from 'three'
import type { Prop } from '../scatter'
import type { Fam } from './layout'
import * as P from './props'
import { CROW, PIGEON, RABBIT } from './critters'
import { DOE, FALLEN_LOG, HEDGE, JUNIPER, REEDS, SHEEP, SHEEP_GRAZING, SLEDGE, SNOWMAN, STAG } from './more'
import { KERB, SNOW_FENCE, SNOW_POLE, SNOWBALLS, YOUNG_FIR } from './setpieces'

export const FAMILY_PROP: Record<Fam, Prop> = {
  pole: P.POLE,
  lamp: P.LAMP_POST,
  fence: P.FENCE,
  warn: P.WARNING_SIGN,
  milepost: P.MILE_POST,
  churn: P.MILK_CHURN,
  crate: P.CRATE,
  barrel: P.BARREL,
  coal: P.COAL_PILE,
  sleeperStack: P.SLEEPER_STACK,
  railStack: P.RAIL_STACK,
  logPile: P.LOG_PILE,
  bench: P.BENCH,
  oldSleepers: P.OLD_SLEEPERS,
  oreHeap: P.ORE_HEAP,
  hayrick: P.HAYRICK,
  brazier: P.BRAZIER,
  stump: P.STUMP,
  tuft: P.TUFT,
  scrub: P.SCRUB,
  scrubDark: P.SCRUB_DARK,
  birch: P.BIRCH,
  birchClump: P.BIRCH_CLUMP,
  holly: P.HOLLY,
  bracken: P.BRACKEN,
  stone: P.STONE,
  drift: P.DRIFT,
  fallenLog: FALLEN_LOG,
  reeds: REEDS,
  juniper: JUNIPER,
  snowman: SNOWMAN,
  sledge: SLEDGE,
  stag: STAG,
  doe: DOE,
  sheep: SHEEP,
  sheepGrazing: SHEEP_GRAZING,
  hedge: HEDGE,
  kerb: KERB,
  snowballs: SNOWBALLS,
  snowFence: SNOW_FENCE,
  snowPole: SNOW_POLE,
  youngFir: YOUNG_FIR,
  crow: CROW,
  pigeon: PIGEON,
  rabbit: RABBIT,
}

/** Each family's box: every geometry its prop draws, at scale 1 in the prop's own frame. */
export type FamilyBoxes = Partial<Record<Fam, THREE.Box3>>

export function familyBoxes(): FamilyBoxes {
  const out: FamilyBoxes = {}
  for (const [fam, prop] of Object.entries(FAMILY_PROP) as [Fam, Prop][]) {
    const box = new THREE.Box3()
    for (const g of [prop.solid, prop.glow]) {
      if (!g) continue
      g.computeBoundingBox()
      box.union(g.boundingBox!)
    }
    if (!box.isEmpty()) out[fam] = box
  }
  return out
}
