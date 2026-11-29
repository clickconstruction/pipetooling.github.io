/**
 * What a hook reads of `components/schedule/scheduleDispatchRemoveBlockModal.tsx`, at home under `src/lib` so the hook reads no component
 * (punch list #434). That file exports it again.
 */
import { MAX_MIN, MIN_MIN, timeInputToPg } from '../dispatchAddBlockTime'
import { scheduleTimeToMinutesFromMidnight, validateJobScheduleBlockMinuteRange } from '../jobScheduleOverlap'

export function validateScheduleDispatchBlockTimeRange(
  timeStart: string,
  timeEnd: string,
): string | null {
  const ts = timeInputToPg(timeStart)
  const te = timeInputToPg(timeEnd)
  const sm = scheduleTimeToMinutesFromMidnight(ts)
  const em = scheduleTimeToMinutesFromMidnight(te)
  return validateJobScheduleBlockMinuteRange({
    startMin: sm,
    endMin: em,
    minWallMin: MIN_MIN,
    maxWallMin: MAX_MIN,
  })
}
