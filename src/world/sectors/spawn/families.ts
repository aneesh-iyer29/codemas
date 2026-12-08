/**
 * Hollyberry Village's instanced prop families: what each one is built from, how it's drawn (snowy or bare),
 * whether it casts shadows and when it's culled. The layout places items per family name; the sector draws one
 * PropInstances per family. Geometry is built once, the first time a family is asked for.
 */
import * as THREE from 'three'
import type { Prop } from '../scatter'
import { type Built, foldProp } from './asm'
import * as B from './buildings'
import * as Pr from './props'

export type FamDef = {
  build: () => Built
  /** fold: bare parts folded into the snowy solid (snow settles on top); bare: everything drawn without snow */
  mode: 'fold' | 'bare'
  shadow?: boolean
  /**
   * merged into the sector's static world-space meshes instead of drawn instanced (buildings, the backdrop
   * farmsteads and the families with only a handful of items: saves a draw call or two each); 'shadow' = into the
   * shadow-casting landmark mesh
   */
  merge?: 'shadow' | 'plain'
  /** small props: drawn in a few bands along the sector, each hidden while the camera is farther than this (m) */
  cull?: number
}

export const FAMILIES = {
  // buildings
  'cottage-a': { build: B.cottageA, mode: 'fold', merge: 'shadow' },
  'cottage-b': { build: B.cottageB, mode: 'fold', merge: 'shadow' },
  'cottage-c': { build: B.cottageC, mode: 'fold', merge: 'shadow' },
  'cottage-d': { build: B.cottageD, mode: 'fold', merge: 'shadow' },
  'cottage-e': { build: B.cottageE, mode: 'fold', merge: 'shadow' },
  'farm-barns': { build: B.farmBarn, mode: 'fold', merge: 'shadow' },
  woodsheds: { build: B.woodshed, mode: 'fold', merge: 'shadow' },
  farmsteads: { build: B.farmstead, mode: 'fold', merge: 'plain' },
  // the Grand Avenue
  hedges: { build: () => Pr.hedge(5), mode: 'fold', cull: 210 },
  'candy-canes': { build: () => Pr.candyCane(), mode: 'bare', cull: 190 },
  'ground-lights': { build: Pr.groundLight, mode: 'bare', cull: 190 },
  'snow-lanterns': { build: Pr.snowLantern, mode: 'fold', cull: 210 },
  'lamp-posts': { build: Pr.lampPost, mode: 'fold' },
  'giant-canes': { build: Pr.giantCane, mode: 'bare', merge: 'plain' },
  nutcrackers: { build: Pr.nutcracker, mode: 'fold', merge: 'plain' },
  // fences, walls, hedgerows
  pickets: { build: Pr.picket, mode: 'fold', cull: 210 },
  'split-rails': { build: Pr.splitRail, mode: 'fold' },
  'field-walls': { build: Pr.fieldWall, mode: 'fold' },
  hedgerows: { build: () => Pr.hedgerow(2), mode: 'fold' },
  // plants
  firs: { build: () => Pr.decoratedFir(3), mode: 'fold', shadow: true },
  'snow-firs': { build: () => Pr.snowFir(8), mode: 'fold', shadow: true },
  'farm-firs': { build: () => Pr.farmFir(2), mode: 'fold' },
  birches: { build: () => Pr.birch(4), mode: 'fold' },
  'small-trees': { build: () => Pr.smallTree(2), mode: 'fold' },
  'holly-bushes': { build: () => Pr.hollyBush(9), mode: 'fold', cull: 220 },
  'red-bushes': { build: () => Pr.redBush(3), mode: 'fold', cull: 180 },
  // snowmen, presents, play
  'snowmen-big': { build: () => Pr.snowman(0), mode: 'fold' },
  'snowmen-mid': { build: () => Pr.snowman(1), mode: 'fold', cull: 240 },
  'snowmen-small': { build: () => Pr.snowman(2), mode: 'fold', cull: 200 },
  sleds: { build: Pr.sled, mode: 'fold', cull: 190 },
  'gift-piles': { build: () => Pr.giftPile(1), mode: 'bare', cull: 200 },
  'giant-gifts': { build: Pr.giantGifts, mode: 'bare', merge: 'plain' },
  'wreath-beds': { build: Pr.wreathBed, mode: 'fold', merge: 'plain' },
  snowballs: { build: Pr.snowballs, mode: 'fold', cull: 170 },
  'fort-red': { build: () => Pr.fortWall('#c62a2f'), mode: 'fold', merge: 'plain' },
  'fort-green': { build: () => Pr.fortWall('#2f8a4a'), mode: 'fold', merge: 'plain' },
  tubes: { build: () => Pr.tube(2), mode: 'bare', merge: 'plain' },
  // garden and street furniture
  mailboxes: { build: Pr.mailbox, mode: 'fold', merge: 'plain' },
  postboxes: { build: Pr.postbox, mode: 'fold', merge: 'plain' },
  benches: { build: Pr.bench, mode: 'fold', cull: 200 },
  woodpiles: { build: Pr.woodpile, mode: 'fold', cull: 230 },
  'garden-arches': { build: Pr.gardenArch, mode: 'fold', merge: 'plain' },
  signposts: { build: Pr.signpost, mode: 'fold', merge: 'plain' },
  'duck-signs': { build: Pr.duckSign, mode: 'fold', merge: 'plain' },
  barrels: { build: Pr.barrel, mode: 'fold', cull: 190 },
  'hand-carts': { build: Pr.handCart, mode: 'fold', cull: 210 },
  'tree-carts': { build: Pr.treeCart, mode: 'fold', merge: 'plain' },
  'bird-feeders': { build: Pr.birdFeeder, mode: 'fold', cull: 190 },
  wells: { build: Pr.well, mode: 'fold', merge: 'plain' },
  crates: { build: Pr.crate, mode: 'fold', cull: 180 },
  'carol-stands': { build: Pr.carolStand, mode: 'fold', merge: 'plain' },
  doghouses: { build: Pr.doghouse, mode: 'fold', merge: 'plain' },
  sawhorses: { build: Pr.sawhorse, mode: 'fold', merge: 'plain' },
  'chopping-blocks': { build: Pr.choppingBlock, mode: 'fold', merge: 'plain' },
  'sled-racks': { build: Pr.sledRack, mode: 'fold', merge: 'plain' },
  braziers: { build: Pr.brazier, mode: 'bare', merge: 'plain' },
  // farm
  'hay-bales': { build: Pr.hayBale, mode: 'fold', cull: 230 },
  'hay-racks': { build: Pr.hayRack, mode: 'fold' },
  haystacks: { build: Pr.haystack, mode: 'fold', merge: 'plain' },
  scarecrows: { build: Pr.scarecrow, mode: 'bare', merge: 'plain' },
  'steam-vents': { build: Pr.steamVent, mode: 'bare', merge: 'plain' },
  // people and animals that stand still
  carollers: { build: Pr.carollers, mode: 'bare', merge: 'plain' },
  kids: { build: () => Pr.kids(), mode: 'bare', merge: 'plain' },
  'kids-red': { build: () => Pr.kids('#c62a2f'), mode: 'bare', merge: 'plain' },
  'kids-green': { build: () => Pr.kids('#2f8a4a'), mode: 'bare', merge: 'plain' },
  postmen: { build: () => Pr.villager(0), mode: 'bare', merge: 'plain' },
  mothers: { build: () => Pr.villager(1), mode: 'bare', merge: 'plain' },
  fathers: { build: () => Pr.villager(2), mode: 'bare', merge: 'plain' },
  woodcutters: { build: () => Pr.villager(3), mode: 'bare', merge: 'plain' },
  children: { build: () => Pr.villager(4), mode: 'bare', merge: 'plain' },
  horses: { build: Pr.horse, mode: 'bare', merge: 'plain' },
  // off the ground: strings of lights between posts, snowballs in mid-flight
  'air-lanterns': { build: Pr.festoon, mode: 'bare' },
  'air-snowballs': { build: Pr.snowball, mode: 'fold' },
  // Candy Lane, the snowman contest, the igloo camp
  gumdrops: { build: () => Pr.gumdrops(3), mode: 'fold', cull: 170 },
  peppermints: { build: Pr.peppermint, mode: 'bare', cull: 150 },
  lollipops: { build: () => Pr.lollipop(0), mode: 'fold', merge: 'plain' },
  'lollipops-b': { build: () => Pr.lollipop(1), mode: 'fold', merge: 'plain' },
  pennants: { build: () => Pr.pennant(1), mode: 'bare', merge: 'plain' },
  igloos: { build: Pr.igloo, mode: 'bare', merge: 'plain' },
  campfires: { build: Pr.campfire, mode: 'bare', merge: 'plain' },
  'advent-wreaths': { build: Pr.adventWreath, mode: 'fold', merge: 'plain' },
  'telegraph-poles': { build: Pr.telegraphPole, mode: 'fold', merge: 'plain' },
  gingerbread: { build: () => Pr.gingerbread(1), mode: 'fold', merge: 'plain' },
} satisfies Record<string, FamDef>

export type Fam = keyof typeof FAMILIES

const built = new Map<Fam, Built>()
const props = new Map<Fam, Prop>()

/** The built layers of a family (cached). */
export function famBuilt(f: Fam): Built {
  let b = built.get(f)
  if (!b) {
    b = (FAMILIES[f] as FamDef).build()
    built.set(f, b)
  }
  return b
}

/** A family as a scatter Prop: solid (snowy or bare, see mode) + glow (cached). */
export function famProp(f: Fam): Prop {
  let p = props.get(f)
  if (!p) {
    p = foldProp(famBuilt(f))
    props.set(f, p)
  }
  return p
}

const boxes = new Map<Fam, THREE.Box3>()
/** Local bounding box of a family (all layers). */
export function famBox(f: Fam): THREE.Box3 {
  let bb = boxes.get(f)
  if (!bb) {
    bb = new THREE.Box3()
    const b = famBuilt(f)
    for (const g of [b.snow, b.bare, b.glow]) {
      if (!g) continue
      if (!g.boundingBox) g.computeBoundingBox()
      bb.union(g.boundingBox!)
    }
    boxes.set(f, bb)
  }
  return bb
}
