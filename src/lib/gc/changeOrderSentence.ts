import { changeOrderDays, daysWords } from './ownerBilling'
import type { ChangeOrder } from './types'

/**
 * What a change order does to the schedule as a whole sentence, for the words the office sends from its own email
 * (finding 1094). The row's phrase, `changeOrderScheduleWords`, was written after *It*, which read "It no days
 * added." on a change order that adds no days and "It schedule: …" on one whose schedule is in its own words.
 *
 * Its own file, apart from `ownerBilling.ts`: that kernel is copied into the edge functions, and a sentence only
 * the page draws must not put their copy out of step.
 */
export function changeOrderScheduleSentence(co: ChangeOrder): string {
  const days = changeOrderDays(co)
  if (days > 0) return `It adds ${daysWords(days)} to the job.`
  const own = co.schedule.trim().replace(/[.\s]+$/, '')
  return co.schedule === 'none' || !own ? 'It adds no days to the job.' : `On the schedule: ${own}.`
}
