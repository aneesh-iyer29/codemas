import { LakeSector } from './LakeSector'
import { MillSector } from './MillSector'
import { SkiSector } from './SkiSector'
import { LibrarySector } from './LibrarySector'
import { StationSector } from './StationSector'
import { SpringsSector } from './SpringsSector'
import { LighthouseSector } from './LighthouseSector'
import { ObservatorySector } from './ObservatorySector'
import { BakerySector } from './BakerySector'
import { RushmoreSector } from './RushmoreSector'
import { CastleSector } from './CastleSector'

/** Every themed sector's dressing. Rendered once inside the physics world. */
export function Sectors() {
  return (
    <>
      <LakeSector />
      <MillSector />
      <SkiSector />
      <LibrarySector />
      <StationSector />
      <SpringsSector />
      <LighthouseSector />
      <ObservatorySector />
      <BakerySector />
      <CastleSector />
      <RushmoreSector />
    </>
  )
}
