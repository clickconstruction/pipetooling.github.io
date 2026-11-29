/**
 * New task, when the task's own row landed and a write after it did not (finding 488).
 *
 * Send makes the task, then puts its people on it, then makes its day rows. Until this file the two later writes threw
 * their answers away: a task could land with nobody on it, or on no day, and the window closed as if it were sent. The
 * read of the people's order between them could throw with nothing to catch it, so Send did nothing a person could see.
 *
 * The task is made by then, so the words never say *nothing was saved* and never offer a second Send: they say what is
 * missing, why, and the door that finishes it. An edit's Save writes the people and the day rows again.
 */
import { errorKindOf, formatErrorMessage } from '../../utils/errorHandling'

/** The write that failed after the task's own row landed. */
export type NewTaskHalfSentStep = 'people' | 'days'

/** What else the window held that was not written, because Send stopped at the failure. */
export type NewTaskHalfSentLeft = { photo: boolean; lines: boolean }

const LEAD: Record<NewTaskHalfSentStep, string> = {
  people: 'The task was made, but nobody was put on it.',
  days: 'The task was made, but not all of its days were saved.',
}

/** The door, and the one thing not to do. */
export const NEW_TASK_HALF_SENT_DOOR = 'Open it from Checklist → Manage → Edit and press Save to finish it. Sending again here makes a second task.'

/** A lost signal's reason here. The app's own offline sentence says nothing was saved, and the task was. */
export const NEW_TASK_HALF_SENT_NO_SIGNAL = 'The signal dropped before it finished.'

function endSentence(s: string): string {
  const t = s.trim()
  return /[.!?…]$/.test(t) ? t : `${t}.`
}

function alsoLeft(left: NewTaskHalfSentLeft): string {
  if (left.photo && left.lines) return ' Its photo and its Done when… lines were not saved either.'
  if (left.photo) return ' Its photo was not saved either.'
  if (left.lines) return ' Its Done when… lines were not saved either.'
  return ''
}

/** The words under New task's box when a write after the task's own row failed. */
export function newTaskHalfSentWords(step: NewTaskHalfSentStep, error: unknown, left: NewTaskHalfSentLeft): string {
  const reason = errorKindOf(error) === 'network' ? NEW_TASK_HALF_SENT_NO_SIGNAL : endSentence(formatErrorMessage(error, 'The server gave no reason.'))
  return `${LEAD[step]} ${reason}${alsoLeft(left)} ${NEW_TASK_HALF_SENT_DOOR}`
}
