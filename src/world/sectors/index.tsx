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
import { SpawnSector } from './SpawnSector'
import { Safe } from '../Safe'
import { CastleSector } from './CastleSector'

/** Every themed sector's dressing. Rendered once inside the physics world. */
export function Sectors() {
  return (
    <>
      <Safe name="LakeSector">
        <LakeSector />
      </Safe>
      <Safe name="MillSector">
        <MillSector />
      </Safe>
      <Safe name="SkiSector">
        <SkiSector />
      </Safe>
      <Safe name="LibrarySector">
        <LibrarySector />
      </Safe>
      <Safe name="StationSector">
        <StationSector />
      </Safe>
      <Safe name="SpringsSector">
        <SpringsSector />
      </Safe>
      <Safe name="LighthouseSector">
        <LighthouseSector />
      </Safe>
      <Safe name="ObservatorySector">
        <ObservatorySector />
      </Safe>
      <Safe name="BakerySector">
        <BakerySector />
      </Safe>
      <Safe name="CastleSector">
        <CastleSector />
      </Safe>
      <Safe name="RushmoreSector">
        <RushmoreSector />
      </Safe>
      <Safe name="SpawnSector">
        <SpawnSector />
      </Safe>
    </>
  )
}
