/**
 * The Standing window's own words (findings 585 and 586). Pure.
 *
 *   - Its head: what the person is today, one fact a line. The head read the kind and both days in one line
 *     (*Employee · Oct 1, 2026 to Nov 5, 2026*) above stretches that stand one fact a line.
 *   - The line under each form: what the press adds to the person's Timeline. Recording a stretch added lines there
 *     and the form said nothing of them before the press.
 *
 * The fact strip keeps `standingWords`, in the kernel the dev seat shares. Nothing here changes it.
 */
import { val } from '../valuesInPlace'
import { engagementCovers, engagementDayLabel, engagementKindWords, liveEngagements, type PersonEngagementRow } from './personEngagements'
import { ymdShift } from './personTimeline'

/** One line of the window's head. `workedOut` is a value the app works out, drawn bold; the rest is plain words. */
export type StandingHeadFact = { label: string; value: string; workedOut: boolean }

const worked = (label: string, value: string): StandingHeadFact => ({ label, value, workedOut: true })

/**
 * The window's head, one fact a line, or null with nothing on file. It answers for today: the stretch that covers
 * today, with its last day when one is set. With none covering today it says so, then the stretch that ended last
 * and the one that starts next, each when there is one.
 */
export function standingHeadFacts(rows: ReadonlyArray<PersonEngagementRow>, todayYmd: string): StandingHeadFact[] | null {
  const live = liveEngagements(rows)
  if (live.length === 0) return null
  const today = live.find((e) => engagementCovers(e, todayYmd))
  if (today) {
    const facts = [worked('Today', engagementKindWords(today.kind)), worked('Since', engagementDayLabel(today.startedOn))]
    if (today.endedOn !== null) facts.push(worked('Last day', engagementDayLabel(today.endedOn)))
    return facts
  }
  const facts: StandingHeadFact[] = [{ label: 'Today', value: 'No stretch covers today', workedOut: false }]
  const last = [...live].reverse().find((e) => e.endedOn !== null && e.endedOn < todayYmd)
  if (last && last.endedOn !== null) facts.push(worked('Last stretch', engagementKindWords(last.kind)), worked('Its last day', engagementDayLabel(last.endedOn)))
  const next = live.find((e) => e.startedOn > todayYmd)
  if (next) facts.push(worked('Next stretch', engagementKindWords(next.kind)), worked('Its first day', engagementDayLabel(next.startedOn)))
  return facts
}

export type StandingForm = 'record' | 'change' | 'end'

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * What a form's press adds to the person's Timeline, as a sentence with its count marked (`val`). The Timeline
 * draws a stretch's lines from the stretch itself (`engagementLines`): one on its first day, and one on its last day
 * when no stretch starts the next morning. So the words follow the days typed so far:
 *
 *   - record, no first day yet or days that cannot stand: the rule, in two short sentences.
 *   - record, a first day: one line. A last day too: two lines, or one when the next stretch starts the day after.
 *     A stretch that starts the morning after another's last day takes that last day's line off.
 *   - change and end: one line each, on the day set.
 */
export function stretchTimelineWords(form: StandingForm, personName: string, rows: ReadonlyArray<PersonEngagementRow>, draft: { startedOn: string; endedOn: string }): string {
  const where = personName.trim() ? `${personName.trim()}’s Timeline` : 'the Timeline'
  const one = val('count', 'one line')
  if (form === 'change') return `Changing it adds ${one} to ${where}, on the day you set.`
  if (form === 'end') return `Ending it adds ${one} to ${where}, on its last day.`
  const start = draft.startedOn
  const end = draft.endedOn || null
  const live = liveEngagements(rows)
  const stands = YMD_RE.test(start) && (end === null || (YMD_RE.test(end) && end >= start)) && !live.some((e) => e.startedOn <= (end ?? '9999-12-31') && (e.endedOn ?? '9999-12-31') >= start)
  if (!stands) return `A stretch adds a line to ${where} on its first day. Its last day adds a second.`
  const follows = live.some((e) => e.endedOn !== null && ymdShift(e.endedOn, 1) === start)
  const followed = end !== null && live.some((e) => e.startedOn === ymdShift(end, 1))
  const adds = end !== null && !followed ? `Recording it adds ${val('count', 'two lines')} to ${where}, on its first day and on its last day.` : `Recording it adds ${one} to ${where}, on its first day.`
  const tails: string[] = []
  if (follows) tails.push('The stretch before it ends the day before, so that last day’s line comes off.')
  if (followed) tails.push('The next stretch starts the day after, so this last day gets no line.')
  return [adds, ...tails].join(' ')
}
