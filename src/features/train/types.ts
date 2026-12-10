/**
 * The train activity's start params. The prompt passes `{ stop }`; `?activity=train&stop=central&to=lake` passes the
 * same as strings (every query key becomes a string param), so ids, indices and numeric strings all name a stop.
 */
import type { StopId } from '../../world/rail/timetable'

export interface TrainParams {
  /** The platform you start on. When you aren't standing on it (a dev start), you're placed there first. */
  stop: StopId | number | string
  /** A destination chosen up front (dev, shots): the picker is skipped and you wait for the next train there. */
  to?: StopId | number | string
  /** Dev and shots: the view to ride in ('seat', 'balcony' or 'footplate'). */
  view?: string
  /** Dev (`__codemas.train.ride`): seated in this train at once, wherever it is. */
  ride?: number | string
  /** Dev: the seat for `ride` (0–47, 90 balcony, 95 footplate). */
  seat?: number | string
}
