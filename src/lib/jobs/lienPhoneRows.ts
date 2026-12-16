/**
 * The Lien desk's list as a phone's groups (punch list #352, PR 3; the sections since punch list #460, step E).
 *
 * A phone reads the same sections a computer reads: by what you do on To do (`lienPhoneActGroups`), by the day on Date
 * (`lienPhoneDayGroups`), with *Start here* above either (`lienPhoneStartGroup`). Each head says its soonest day and
 * the money its jobs hold, each job once.
 *
 * Until the clean-up of punch list #460 a list drawn without the sections was pooled by the day each row was due
 * (`lienPhoneGroups`, v2.7222). The desk asked for the sections at every width from v2.9120, so nothing drew it.
 *
 * Pure. It regroups rows the desk already built; it reads nothing and counts no money of its own beyond the sum.
 */
import { isLienFoldRow } from './lienNextUpByBin'
import { lienRowsOwed } from './lienNextUpViews'
import { lienMonthDayWords } from './lienMonthLine'
import type { LienNextUpGroup, LienNextUpRow } from './lienNextUp'
import type { LienActSection, LienDaySection, LienViewSection } from './lienNextUpViews'
import { lienStepTiles, type LienStepAt, type LienStepLadder } from './lienNextUpSteps'

export type LienPhoneTone = 'red' | 'amber' | 'quiet'

export type LienPhoneGroup = {
  /** Unique on the list: `start`, `act:print`, `date:today`. */
  key: string
  /** The desk's group the section stands for, for the head's colour and the reminder's press. */
  group: LienNextUpGroup
  label: string
  tone: LienPhoneTone
  rows: LienNextUpRow[]
  /** The open money on the group's jobs, each job once; null when no row's amount is known. */
  amount: number | null
  /** A section of the list by what you do (`lienPhoneActGroups`): which act, or `start` for *Start here* above it (`lienPhoneStartGroup`). Absent on a section by the day. */
  act?: LienActSection | 'start'
  /** A section of the list by the day, as Date shows it (`lienPhoneDayGroups`): which day. Absent on every other group. */
  day?: LienDaySection
  /** A section's one line that says what it holds. */
  sub?: string
  /** A section's soonest last day, as the head says it: *first day Dec 15*, *first day today*, *first day was Nov 15*. */
  firstDay?: string | null
}

/** Red inside three days or late, amber inside a week: the desk's own lines for a deadline. */
export function lienPhoneTone(daysLeft: number | null): LienPhoneTone {
  if (daysLeft == null) return 'quiet'
  return daysLeft <= 3 ? 'red' : daysLeft <= 7 ? 'amber' : 'quiet'
}

function sumOnce(rows: ReadonlyArray<LienNextUpRow>, amountFor: (row: LienNextUpRow) => number | null): number | null {
  if (rows.some(isLienFoldRow)) return lienRowsOwed(rows, amountFor)
  const byJob = new Map<string, number>()
  for (const r of rows) {
    const n = amountFor(r)
    if (n == null) continue
    // A job with two papers on the same day is one debt: keep it once.
    byJob.set(r.jobId ?? r.key, n)
  }
  if (byJob.size === 0) return null
  let total = 0
  for (const n of byJob.values()) total += n
  return total
}

/** The desk's group a section by act stands for, for the head's colour and the reminder's press. */
const ACT_GROUP: Record<LienActSection, LienNextUpGroup> = { yours: 'mine', print: 'now', record: 'now', send: 'now', answer: 'now', close: 'now', follow: 'reminders', waiting: 'waiting' }

/** *first day Dec 15*: a section's soonest last day, said so nobody reads it as every row's day. */
export function lienPhoneFirstDayWords(firstDay: string | null, rows: ReadonlyArray<Pick<LienNextUpRow, 'dueOn' | 'daysLeft'>>): string | null {
  if (!firstDay) return null
  const daysLeft = rows.find((r) => r.dueOn === firstDay && r.daysLeft != null)?.daysLeft ?? null
  if (daysLeft === 0) return 'first day today'
  return `first day ${daysLeft != null && daysLeft < 0 ? 'was ' : ''}${lienMonthDayWords(firstDay)}`
}

/**
 * A phone's list by what you do (punch list #460, step E): the sections `groupLienNextUpByAct` makes, as the groups a
 * phone draws. A computer has read its list this way since v2.9094; a phone kept its days until now, so the two
 * screens sorted one list two ways. Each section keeps its name, its one line, the money its jobs hold and its
 * soonest day. A row says its own day, since its head no longer does. The tone is the soonest row's.
 */
export function lienPhoneActGroups(sections: ReadonlyArray<LienViewSection<LienActSection>>, amountFor: (row: LienNextUpRow) => number | null): LienPhoneGroup[] {
  return sections.map((s) => {
    const soonest = s.rows.find((r) => r.dueOn === s.firstDay && r.daysLeft != null)?.daysLeft ?? null
    return { key: `act:${s.key}`, group: ACT_GROUP[s.key], label: s.label, tone: lienPhoneTone(soonest), rows: [...s.rows], amount: sumOnce(s.rows, amountFor), act: s.key, sub: s.sub, firstDay: lienPhoneFirstDayWords(s.firstDay, s.rows) }
  })
}

/**
 * *Start here* on a phone (v2.9343, punch list #460, call 2): the band `lienStartHere` lifts, as the first group a
 * phone draws. Its rows are today's and the ones whose day has passed, so its tone is always red. A row says its own
 * day, as under any section.
 */
export function lienPhoneStartGroup(start: LienViewSection<'start'>, amountFor: (row: LienNextUpRow) => number | null): LienPhoneGroup {
  return { key: 'start', group: 'now', label: start.label, tone: 'red', rows: [...start.rows], amount: sumOnce(start.rows, amountFor), act: 'start', sub: start.sub, firstDay: lienPhoneFirstDayWords(start.firstDay, start.rows) }
}

type Owed = { jobId: string; openBalance: number }

/**
 * What each row's job still owes, from the entries the desk already holds: an affidavit row reads the affidavit's
 * entry, a retainage row the retainage entry, a notice row the notice's. A run row stands for many jobs and has no
 * one amount. A job with nothing open reads as no amount, not as $0.
 */
export function lienPhoneAmounts(input: { notices: ReadonlyArray<Owed>; affidavits: ReadonlyArray<Owed>; retainage: ReadonlyArray<Owed> }): (row: Pick<LienNextUpRow, 'kind' | 'jobId'>) => number | null {
  const map = (list: ReadonlyArray<Owed>) => new Map(list.map((e) => [e.jobId, e.openBalance]))
  const notices = map(input.notices)
  const affidavits = map(input.affidavits)
  const retainage = map(input.retainage)
  return (row) => {
    // A release row's job is paid (v2.9163): it shows no amount owed.
    if (!row.jobId || row.kind === 'release') return null
    const own = row.kind === 'affidavit' ? affidavits : row.kind === 'retainage' ? retainage : notices
    const n = own.get(row.jobId) ?? notices.get(row.jobId) ?? affidavits.get(row.jobId) ?? retainage.get(row.jobId)
    return n != null && n > 0 ? n : null
  }
}

/**
 * The step a row stands on, in words, beside its four dots: *File · you*, *Approve · leader*. On a phone the dots
 * take the place of four named tiles, and these words keep what the tiles said: the step's name and whose it is.
 */
export function lienPhoneStepWords(at: LienStepAt | null, ladder: LienStepLadder, viewerIsLeader: boolean): string {
  const now = lienStepTiles(at, ladder, viewerIsLeader)?.find((t) => t.state === 'now')
  if (!now) return ''
  return now.who ? `${now.label} · ${now.who}` : now.label
}

/**
 * The list by the day as a phone's groups (v2.9337, punch list #460: Date shows the same rows by the day): *Today*,
 * *This week*, *By* the next legal day, *Later*, *The day has passed*, *No legal day*. A day holds its rows to act
 * on, then the ones that wait on someone else, so every row of the list is under exactly one head. *Today* and
 * *By* a day already say their day, so their heads give no first day.
 */
export function lienPhoneDayGroups(sections: ReadonlyArray<LienViewSection<LienDaySection>>, amountFor: (row: LienNextUpRow) => number | null): LienPhoneGroup[] {
  return sections.map((s) => {
    const rows = [...s.rows, ...s.waiting]
    const soonest = rows.find((r) => r.dueOn === s.firstDay && r.daysLeft != null)?.daysLeft ?? null
    return { key: `date:${s.key}`, group: 'now', label: s.label, tone: lienPhoneTone(soonest), rows, amount: sumOnce(rows, amountFor), day: s.key, sub: s.sub, firstDay: s.key === 'today' || s.key === 'next' ? null : lienPhoneFirstDayWords(s.firstDay, rows) }
  })
}
