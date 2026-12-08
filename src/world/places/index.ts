import type { ComponentType } from 'react'
import type { HidingSpot } from './kit'
import { Lake, SPOTS as LAKE_SPOTS } from './Lake'
import { Mill, SPOTS as MILL_SPOTS } from './Mill'
import { SkiLodge, SPOTS as SKI_SPOTS } from './SkiLodge'
import { Library, SPOTS as LIBRARY_SPOTS } from './Library'
import { Station, SPOTS as STATION_SPOTS } from './Station'
import { HotSprings, SPOTS as SPRINGS_SPOTS } from './HotSprings'
import { Lighthouse, SPOTS as LIGHTHOUSE_SPOTS } from './Lighthouse'
import { Observatory, SPOTS as OBSERVATORY_SPOTS } from './Observatory'
import { Bakery, SPOTS as BAKERY_SPOTS } from './Bakery'
import { IceCastle, SPOTS as CASTLE_SPOTS } from './IceCastle'
import { RUSHMORE_SPOTS } from '../Rushmore'

export type PoiBuild = { Component: ComponentType | null; spots: HidingSpot[] }

/** Every POI's model and its named hiding places. Rushmore renders itself (Pois.tsx), so it has no Component. */
export const POI_BUILDS: Record<string, PoiBuild> = {
  lake: { Component: Lake, spots: LAKE_SPOTS },
  mill: { Component: Mill, spots: MILL_SPOTS },
  ski: { Component: SkiLodge, spots: SKI_SPOTS },
  library: { Component: Library, spots: LIBRARY_SPOTS },
  station: { Component: Station, spots: STATION_SPOTS },
  springs: { Component: HotSprings, spots: SPRINGS_SPOTS },
  lighthouse: { Component: Lighthouse, spots: LIGHTHOUSE_SPOTS },
  observatory: { Component: Observatory, spots: OBSERVATORY_SPOTS },
  bakery: { Component: Bakery, spots: BAKERY_SPOTS },
  castle: { Component: IceCastle, spots: CASTLE_SPOTS },
  rushmore: { Component: null, spots: RUSHMORE_SPOTS },
}

export type { HidingSpot }
