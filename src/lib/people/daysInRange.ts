/**
 * What a hook reads of `components/people/peopleHoursTabShared.ts`, at home under `src/lib` so the hook reads no component
 * (punch list #434). That file exports it again.
 */
import { localCalendarDayKey } from '../../utils/dateUtils'

/** Inclusive list of en-CA date strings between start and end (chronologically sortable). */
export function getDaysInRange(start: string, end: string): string[] {
  const days: string[] = []
  const d = new Date(start + 'T12:00:00')
  const endD = new Date(end + 'T12:00:00')
  while (d <= endD) {
    days.push(localCalendarDayKey(d))
    d.setDate(d.getDate() + 1)
  }
  return days
}
