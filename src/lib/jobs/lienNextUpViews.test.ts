import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { lienNextUpCount, lienRowWaits, type LienNextUpRow } from './lienNextUp'
import { LIEN_START_HERE_WORDS, groupLienNextUpByAct, groupLienNextUpByDay, lienActSectionOf, lienDayCountWords, lienDaySectionOf, lienRowPapers, lienRowStartsHere, lienRowsOwed, lienSendLeaderName, lienStartHere, lienStartHereWords, lienViewCountWords, lienViewRowKeys } from './lienNextUpViews'

// Every job, GC, day and amount here is made up. Today is 2026-11-30.
const row = (over: Partial<LienNextUpRow>): LienNextUpRow => ({
  key: 'notice:j1', kind: 'notice', jobId: 'j1', gcId: null, title: '701 · Elm Park Retail', sub: 'To send', dueOn: '2026-12-15', daysLeft: 15, severity: 'amber', group: 'coming', action: 'draft', button: 'Open the notice', target: { open: 'notices', jobId: 'j1', pile: 'to_draft' }, ...over,
})

const rows: LienNextUpRow[] = [
  row({}),
  row({ key: 'run:gc1', jobId: null, gcId: 'gc1', title: 'Northgate Builders', action: 'send_run', button: 'Print and mail 1', target: { open: 'run', gcId: 'gc1' } }),
  row({ key: 'run:printed', jobId: null, title: '6 notices printed', action: 'record_mailing', button: 'Enter mail numbers', target: { open: 'run', gcId: null }, jobs: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ jobId: id, title: id, dueOn: '2026-12-15' })) }),
  row({ key: 'notice:j2', jobId: 'j2', title: '702 · Juniper Flats', action: 'find_owner', button: 'Find the owner' }),
  row({ key: 'notice:j3', jobId: 'j3', title: '703 · Fir Ridge', action: 'approve', button: null, sub: 'Waiting on the leader' }),
  row({ key: 'notice:j4', jobId: 'j4', title: '704 · Garnet Lane', action: 'review_hold', button: 'Review the hold', dueOn: '2026-12-05', daysLeft: 5 }),
  row({ key: 'notice:j5', jobId: 'j5', title: '705 · Birch Street', action: 'note_missed', button: 'Note it', dueOn: '2026-11-15', daysLeft: -15 }),
  row({ key: 'affidavit:j6', kind: 'affidavit', jobId: 'j6', title: '706 · Alder Court', action: 'record_service', serveStage: 'print', button: 'Print the copies to mail', dueOn: '2026-11-30', daysLeft: 0, target: { open: 'affidavits', jobId: 'j6' } }),
  row({ key: 'affidavit:j7', kind: 'affidavit', jobId: 'j7', title: '707 · Cedar Hollow', action: 'fix_property', button: 'Fix the property', dueOn: '2027-01-15', daysLeft: 46, target: { open: 'affidavits', jobId: 'j7' } }),
  row({ key: 'retainage:j8', kind: 'retainage', jobId: 'j8', title: '708 · Fir Ridge', action: 'record_retainage', button: 'Record the retainage', dueOn: null, daysLeft: null, target: { open: 'retainage_unrecorded', jobId: 'j8' } }),
  row({ key: 'notice:j9', jobId: 'j9', title: '709 · Dogwood Lofts', action: 'courtesy', button: 'Send the courtesy notice', dueOn: null, daysLeft: null }),
]
const amount = (r: Pick<LienNextUpRow, 'jobId'>) => ({ j1: 2850, j2: 4200, j3: 6120, j4: 3300, j5: 1310, j6: 9870, j7: 18400, j8: 2300, j9: 2640, a: 1000, b: 1000, c: 1000, d: 1000, e: 1000, f: 1000 })[r.jobId ?? ''] ?? null

describe('To do by what you do (punch list #460, step C)', () => {
  it('puts every action under the act a person does, and a row with no press under waiting', () => {
    const of = (action: LienNextUpRow['action'], over: Partial<LienNextUpRow> = {}) => lienActSectionOf({ action, button: 'x', ...over })
    expect((['send', 'send_run', 'file_affidavit', 'record_service'] as const).map((a) => of(a))).toEqual(['print', 'print', 'print', 'print'])
    // A filed lien's copies are printed first, then their mail numbers go in.
    expect(of('record_service', { serveStage: 'record' })).toBe('record')
    expect((['record_mailing', 'add_tracking'] as const).map((a) => of(a))).toEqual(['record', 'record'])
    expect((['draft', 'draft_late'] as const).map((a) => of(a))).toEqual(['send', 'send'])
    expect((['find_owner', 'fix_property', 'send_notice', 'review_hold', 'mail_needs_you', 'record_retainage'] as const).map((a) => of(a))).toEqual(['answer', 'answer', 'answer', 'answer', 'answer', 'answer'])
    expect(of('note_missed')).toBe('close')
    expect((['courtesy', 'letter_two', 'promise', 'call_counsel'] as const).map((a) => of(a))).toEqual(['follow', 'follow', 'follow', 'follow'])
    // The leader's own, and the same rows for anyone else.
    expect((['approve', 'sign', 'confirm_pen'] as const).map((a) => of(a))).toEqual(['yours', 'yours', 'yours'])
    expect((['approve', 'sign', 'find_owner'] as const).map((a) => of(a, { button: null }))).toEqual(['waiting', 'waiting', 'waiting'])
  })

  it('reads in the order a person works a stack, each section with its papers, its money and its first day', () => {
    const view = groupLienNextUpByAct(rows, { amount, leader: 'Sam' })
    expect(view.map((s) => [s.key, s.label, s.rows.length, s.papers, s.total, s.firstDay])).toEqual([
      ['print', 'Print and mail', 2, 2, 9870, '2026-11-30'],
      ['record', 'Record what was mailed', 1, 6, 6000, '2026-12-15'],
      ['send', 'Send to Sam for approval', 1, 1, 2850, '2026-12-15'],
      ['answer', 'Answer what the app found', 4, 4, 28200, '2026-12-05'],
      ['close', 'Close out what passed', 1, 1, 1310, '2026-11-15'],
      ['follow', 'Follow up and release', 1, 1, 2640, null],
      ['waiting', 'Waiting on someone else', 1, 1, 6120, '2026-12-15'],
    ])
    // Inside a section the soonest day leads, and a row with no day comes last.
    expect(view.find((s) => s.key === 'print')!.rows.map((r) => r.key)).toEqual(['affidavit:j6', 'run:gc1'])
    expect(view.find((s) => s.key === 'answer')!.rows.map((r) => r.key)).toEqual(['notice:j4', 'notice:j2', 'affidavit:j7', 'retainage:j8'])
    // By act a section holds no waiting rows of its own: they are the last section's.
    expect(view.every((s) => s.waiting.length === 0)).toBe(true)
  })

  it('leads with the leader’s own rows, and names the leader when no name is given', () => {
    const mine = [row({ key: 'notice:j3', jobId: 'j3', action: 'approve', button: 'Approve' }), row({})]
    expect(groupLienNextUpByAct(mine).map((s) => [s.key, s.label])).toEqual([
      ['yours', 'Approve and sign'],
      ['send', 'Send to the leader for approval'],
    ])
    expect(groupLienNextUpByAct([])).toEqual([])
  })
})

describe('a head counts its rows, as the tab does (v2.9130, finding 739)', () => {
  // The walk of 2026-12-01: the tab read 20, the heads added to 25 and the rows' own words to 30.
  const run = row({ key: 'run:gc2', jobId: null, gcId: 'gc2', title: 'Harbor Row Builders', action: 'send_run', button: 'Print and mail 4', target: { open: 'run', gcId: 'gc2' }, papers: 4 })

  it('a row that stands for several papers is a stack, and a head says stacks when it holds one', () => {
    expect(lienRowPapers(row({}))).toBe(1)
    expect(lienRowPapers(run)).toBe(4)
    expect(lienRowPapers(rows[2]!)).toBe(6)
    expect(lienViewCountWords([row({})])).toBe('1 paper')
    expect(lienViewCountWords([row({}), row({ key: 'notice:j2', jobId: 'j2' })])).toBe('2 papers')
    expect(lienViewCountWords([run])).toBe('1 stack')
    expect(lienViewCountWords([run, row({})])).toBe('2 stacks')
    expect(lienViewCountWords([])).toBe('0 papers')
  })

  it('each head says how many rows it holds, and the heads outside Waiting add to the tab’s number', () => {
    const list = [...rows, run]
    const view = groupLienNextUpByAct(list, { leader: 'Sam' })
    expect(view.map((s) => [s.key, s.countWords])).toEqual([
      ['print', '3 stacks'],
      ['record', '1 stack'],
      ['send', '1 paper'],
      ['answer', '4 papers'],
      ['close', '1 paper'],
      ['follow', '1 paper'],
      ['waiting', '1 paper'],
    ])
    const counted = view.filter((s) => s.key !== 'waiting').reduce((n, s) => n + Number.parseInt(s.countWords, 10), 0)
    expect(counted).toBe(lienNextUpCount(list))
    expect(counted).toBe(11)
    // The papers behind the rows are a second fact, kept true: a GC's run counts its notices, as a fold counts its jobs.
    expect(view.find((s) => s.key === 'print')!.papers).toBe(6)
    expect(view.find((s) => s.key === 'record')!.papers).toBe(6)
  })

  it('by the day a head counts the rows with a press, and the rows that wait stay apart', () => {
    const next = groupLienNextUpByDay([...rows, run]).find((s) => s.key === 'next')!
    expect(next.countWords).toBe(`${next.rows.length} stacks`)
    expect(next.waiting.map((r) => r.key)).toEqual(['notice:j3'])
  })
})

describe('the leader a section names (v2.9130, finding 740)', () => {
  const nameOf = (jobId: string) => ({ j1: 'Sam', j2: 'Sam', j5: 'Sam', jb: 'Bo' })[jobId] ?? ''

  it('is the one the rows to send for approval share, whether or not a paper already waits', () => {
    // Seen as a login that can approve every paper: nothing waits, and the head still names him.
    expect(lienSendLeaderName([row({})], nameOf)).toBe('Sam')
    expect(lienSendLeaderName([row({}), row({ key: 'notice:j5', jobId: 'j5', action: 'draft_late' })], nameOf)).toBe('Sam')
  })

  it('reads only the rows under Send for approval', () => {
    // A row to answer and a row this login cannot move do not vote.
    expect(lienSendLeaderName([row({ key: 'notice:jb', jobId: 'jb', action: 'find_owner' }), row({}), row({ key: 'notice:jb', jobId: 'jb', button: null })], nameOf)).toBe('Sam')
    expect(lienSendLeaderName([row({ action: 'find_owner' })], nameOf)).toBeNull()
  })

  it('is null when the rows go to two leaders or to one with no name, so the head says the leader', () => {
    expect(lienSendLeaderName([row({}), row({ key: 'notice:jb', jobId: 'jb' })], nameOf)).toBeNull()
    expect(lienSendLeaderName([row({ key: 'notice:jx', jobId: 'jx' })], nameOf)).toBeNull()
    expect(groupLienNextUpByAct([row({})], { leader: null })[0]!.label).toBe('Send to the leader for approval')
  })

  it('a folded row votes with each of its jobs', () => {
    const fold = row({ key: 'fold:x', jobId: null, jobs: [{ jobId: 'j1', title: 'a', dueOn: null }, { jobId: 'jb', title: 'b', dueOn: null }] })
    expect(lienSendLeaderName([fold], nameOf)).toBeNull()
  })
})

describe('the same list by the day (punch list #460, step C)', () => {
  it('places a row by its last day', () => {
    const of = (dueOn: string | null, daysLeft: number | null) => lienDaySectionOf({ dueOn, daysLeft }, '2026-12-15')
    expect([of('2026-11-30', 0), of('2026-12-01', 1), of('2026-12-07', 7), of('2026-12-15', 15), of('2027-01-15', 46), of('2026-11-15', -15), of(null, null)]).toEqual(['today', 'week', 'week', 'next', 'later', 'passed', 'none'])
  })

  it('reads today first and the passed and the undated last, with the rows that wait kept apart in their day', () => {
    const view = groupLienNextUpByDay(rows, { amount })
    expect(view.map((s) => [s.key, s.label, s.rows.map((r) => r.key), s.waiting.map((r) => r.key)])).toEqual([
      ['today', 'Today', ['affidavit:j6'], []],
      ['week', 'This week', ['notice:j4'], []],
      ['next', 'By Dec 15', ['notice:j1', 'notice:j2', 'run:gc1', 'run:printed'], ['notice:j3']],
      ['later', 'Later', ['affidavit:j7'], []],
      ['passed', 'The day has passed', ['notice:j5'], []],
      ['none', 'No legal day', ['notice:j9', 'retainage:j8'], []],
    ])
    // A section's money and papers count what waits too: it is the day's whole stake.
    const next = view.find((s) => s.key === 'next')!
    expect([next.papers, next.total, next.firstDay]).toEqual([10, 6000 + 2850 + 4200 + 6120, '2026-12-15'])
  })

  it('has no next day when nothing is due past this week', () => {
    const soon = [row({ dueOn: '2026-12-03', daysLeft: 3 }), row({ key: 'notice:j9', jobId: 'j9', dueOn: null, daysLeft: null })]
    expect(groupLienNextUpByDay(soon).map((s) => s.key)).toEqual(['week', 'none'])
  })
})

describe('one list, two views', () => {
  it('holds every row once in each view, so the counts agree', () => {
    const all = rows.map((r) => r.key).sort()
    expect(lienViewRowKeys(groupLienNextUpByAct(rows))).toEqual(all)
    expect(lienViewRowKeys(groupLienNextUpByDay(rows))).toEqual(all)
    const papers = (view: ReadonlyArray<{ papers: number }>) => view.reduce((n, s) => n + s.papers, 0)
    expect(papers(groupLienNextUpByAct(rows))).toBe(papers(groupLienNextUpByDay(rows)))
    expect(papers(groupLienNextUpByAct(rows))).toBe(16)
  })

  it('the tab’s count is the rows outside Waiting on someone else, by one rule (v2.9114)', () => {
    // An affidavit on public property has no press for anyone: it waits, and the tab leaves it out. So does a row for a viewer with no move on it.
    const more = [...rows, row({ key: 'affidavit:j10', kind: 'affidavit', jobId: 'j10', title: '710 · Hazel Yard', action: 'fix_property', button: null, sub: 'Affidavit · public property, no lien attaches. Ask the attorney about the bond' }), row({ key: 'notice:j11', jobId: 'j11', title: '711 · Maple Row', action: 'send', button: null })]
    const sections = groupLienNextUpByAct(more)
    const movable = sections.filter((s) => s.key !== 'waiting').reduce((n, s) => n + s.rows.length, 0)
    expect(sections.find((s) => s.key === 'waiting')!.rows.map((r) => r.key)).toEqual(['affidavit:j10', 'notice:j11', 'notice:j3'])
    expect(lienNextUpCount(more)).toBe(movable)
    expect(lienNextUpCount(more)).toBe(more.length - 3)
    // The view by the day keeps the same rows apart, so its count agrees too.
    expect(groupLienNextUpByDay(more).reduce((n, s) => n + s.rows.length, 0)).toBe(movable)
    expect(more.filter(lienRowWaits).map((r) => r.key).sort()).toEqual(['affidavit:j10', 'notice:j11', 'notice:j3'])
  })

  it('keeps every section’s words plain', () => {
    for (const s of [...groupLienNextUpByAct(rows, { leader: 'Sam' }), ...groupLienNextUpByDay(rows), ...groupLienNextUpByAct([row({ key: 'n', action: 'approve', button: 'Approve' })])]) {
      expect(plainWordsFailures(s.sub)).toEqual([])
      expect(plainWordsFailures(`${s.label}.`)).toEqual([])
    }
  })

  it('a release owed and a copy to mail stand under Follow up and release, and a lien at the bank waits (v2.9163)', () => {
    const base = { kind: 'release' as const, gcId: null, sub: '', dueOn: null, daysLeft: null, severity: 'quiet' as const, group: 'coming' as const, target: { open: 'payoffs' as const } }
    const rel: LienNextUpRow[] = [
      { ...base, key: 'release:a1', jobId: 'j1', title: '1122', action: 'make_release', button: 'Make the release ›' },
      { ...base, key: 'release-copy:a3', jobId: 'j3', title: '1075', action: 'mail_release_copy', button: 'Mail the copy ›' },
      { ...base, key: 'release-bank:a4', jobId: 'j4', title: '1126', action: 'await_bank', button: null },
    ]
    expect(rel.map((r) => lienActSectionOf(r))).toEqual(['follow', 'follow', 'waiting'])
    const view = groupLienNextUpByAct(rel, {})
    expect(view.map((s) => [s.key, s.label, s.rows.map((r) => r.key)])).toEqual([
      ['follow', 'Follow up and release', ['release-copy:a3', 'release:a1']],
      ['waiting', 'Waiting on someone else', ['release-bank:a4']],
    ])
    // The heads add up to the tab, as every other section's do.
    expect(view.filter((s) => s.key !== 'waiting').reduce((n, s) => n + s.rows.length, 0)).toBe(lienNextUpCount(rel))
    for (const s of view) expect(plainWordsFailures(s.sub)).toEqual([])
  })
})

describe('what a day’s head counts (v2.9337, Date’s rows by the day)', () => {
  const act = row({ key: 'notice:a' })
  const wait = row({ key: 'notice:w', jobId: 'jw', action: 'approve', button: null })
  const head = (list: LienNextUpRow[]) => groupLienNextUpByDay(list).map((s) => lienDayCountWords(s))

  it('says the rows to act on, then how many more wait on someone else', () => {
    expect(head([act])).toEqual(['1 paper'])
    expect(head([act, wait])).toEqual(['1 paper, 1 more waits'])
    expect(head([act, wait, { ...wait, key: 'notice:w2', jobId: 'jw2' }])).toEqual(['1 paper, 2 more wait'])
  })

  it('a day of waiting rows alone says so, and never reads 0 papers', () => {
    expect(head([wait])).toEqual(['1 waiting on someone else'])
  })
})

describe('Start here, above either view (v2.9343, punch list #460, call 2)', () => {
  it('lifts a row this viewer can move whose last day is today or has passed, and no other', () => {
    const of = (over: Partial<LienNextUpRow>) => lienRowStartsHere(row(over))
    expect(of({ dueOn: '2026-11-30', daysLeft: 0 })).toBe(true)
    expect(of({ dueOn: '2026-11-15', daysLeft: -15 })).toBe(true)
    // Tomorrow is not today.
    expect(of({ dueOn: '2026-12-01', daysLeft: 1 })).toBe(false)
    // A row that waits on someone else is not this viewer's to start on, whatever its day.
    expect(of({ dueOn: '2026-11-30', daysLeft: 0, button: null })).toBe(false)
    // No legal day, nothing to run out today.
    expect(of({ dueOn: null, daysLeft: null })).toBe(false)
  })

  it('hands back the band and the rest: every row once, today first, then the latest day that passed', () => {
    const more = [...rows, row({ key: 'notice:j10', jobId: 'j10', title: '710 · Hazel Yard', action: 'draft_late', button: 'Draft it late', dueOn: '2026-11-28', daysLeft: -2 }), row({ key: 'notice:j11', jobId: 'j11', title: '711 · Iris Row', action: 'approve', button: null, dueOn: '2026-11-30', daysLeft: 0 })]
    const { start, rest } = lienStartHere(more, { amount })
    expect(start).toMatchObject({ key: 'start', label: LIEN_START_HERE_WORDS, sub: '1 is due today. 2 are past the last day.', countWords: '3 papers', total: 9870 + 1310, firstDay: '2026-11-15' })
    expect(start!.rows.map((r) => r.key)).toEqual(['affidavit:j6', 'notice:j10', 'notice:j5'])
    expect(start!.waiting).toEqual([])
    // The waiting row due today stays in the list: it is not this viewer's.
    expect(rest.map((r) => r.key)).toContain('notice:j11')
    expect([...start!.rows, ...rest].map((r) => r.key).sort()).toEqual(more.map((r) => r.key).sort())
    expect(rest.some(lienRowStartsHere)).toBe(false)
  })

  it('keeps the counts agreeing in both views: the band and the heads outside waiting add to the tab', () => {
    const { start, rest } = lienStartHere(rows, { amount })
    const tab = lienNextUpCount(rows)
    const byAct = groupLienNextUpByAct(rest, { amount })
    const byDay = groupLienNextUpByDay(rest, { amount })
    expect(start!.rows.length + byAct.filter((s) => s.key !== 'waiting').reduce((n, s) => n + s.rows.length, 0)).toBe(tab)
    expect(start!.rows.length + byDay.reduce((n, s) => n + s.rows.length, 0)).toBe(tab)
    expect(lienViewRowKeys([start!, ...byAct])).toEqual(rows.map((r) => r.key).sort())
    expect(lienViewRowKeys([start!, ...byDay])).toEqual(rows.map((r) => r.key).sort())
    // By the day, a lifted row leaves Today and The day has passed: neither is drawn twice.
    expect(byDay.flatMap((s) => (s.key === 'today' || s.key === 'passed' ? s.rows : []))).toEqual([])
  })

  it('has no band when nothing is lifted, and leaves the list as it came', () => {
    const calm = rows.filter((r) => !lienRowStartsHere(r))
    expect(lienStartHere(calm)).toEqual({ start: null, rest: calm })
    expect(lienStartHere([])).toEqual({ start: null, rest: [] })
  })

  it('says what it holds in plain words, by the count of days alone', () => {
    expect(lienStartHereWords(1, 0)).toBe('Its last day is today.')
    expect(lienStartHereWords(3, 0)).toBe('The last day for each is today.')
    expect(lienStartHereWords(0, 1)).toBe('Its last day has passed.')
    expect(lienStartHereWords(0, 4)).toBe('The last day for each has passed.')
    expect(lienStartHereWords(2, 1)).toBe('2 are due today. 1 is past the last day.')
    expect(lienStartHereWords(1, 2)).toBe('1 is due today. 2 are past the last day.')
    for (const [t, p] of [[1, 0], [3, 0], [0, 1], [0, 4], [2, 1], [1, 2]] as const) expect(plainWordsFailures(lienStartHereWords(t, p))).toEqual([])
    expect(plainWordsFailures(`${LIEN_START_HERE_WORDS}.`)).toEqual([])
  })
})

describe('a job’s open amount is counted once (card #479, the owner’s pick: once a job)', () => {
  // Two filed liens on one job, both owing their copies: the desk folds them into one stack whose jobs name the job twice.
  const stack = row({ key: 'fold:affidavit:filed:record_service', kind: 'affidavit', jobId: null, title: '2 filed liens owe their copies', action: 'record_service', serveStage: 'print', button: 'Print the copies to mail', jobs: [{ jobId: 'j6', title: '706 · Alder Court', dueOn: '2026-12-15' }, { jobId: 'j6', title: '706 · Alder Court', dueOn: '2026-12-20' }] })

  it('a stack of two liens on one job owes the job once, on its row and on the head over it', () => {
    expect(lienRowsOwed([stack], amount)).toBe(9870)
    const [print] = groupLienNextUpByAct([stack], { amount })
    // Two papers still, one debt.
    expect([print!.key, print!.papers, print!.total]).toEqual(['print', 2, 9870])
    expect(lienStartHere([{ ...stack, dueOn: '2026-11-30', daysLeft: 0 }], { amount }).start!.total).toBe(9870)
  })

  it('two rows of one job under one head are one debt, and a job under two heads is whole under each', () => {
    const notice = row({ key: 'notice:j2', jobId: 'j2', action: 'draft' })
    const lien = row({ key: 'affidavit:j2', kind: 'affidavit', jobId: 'j2', action: 'draft' })
    expect(groupLienNextUpByAct([notice, lien], { amount }).map((s) => [s.key, s.rows.length, s.total])).toEqual([['send', 2, 4200]])
    const ask = row({ key: 'affidavit:j2', kind: 'affidavit', jobId: 'j2', action: 'fix_property', button: 'Fix the property' })
    expect(groupLienNextUpByAct([notice, ask], { amount }).map((s) => [s.key, s.total])).toEqual([['send', 4200], ['answer', 4200]])
    // A job in a stack and in a row of its own is still one debt.
    expect(lienRowsOwed([stack, row({ key: 'affidavit:j6', kind: 'affidavit', jobId: 'j6' })], amount)).toBe(9870)
  })

  it('a row with no job adds what the desk gives for it, and nothing owed or no amounts reads as none', () => {
    expect(lienRowsOwed([row({ key: 'run:gc1', jobId: null }), row({})], (r) => (r.jobId ? 2850 : 100))).toBe(2950)
    expect(lienRowsOwed([row({})], () => null)).toBeNull()
    expect(lienRowsOwed([row({})], undefined)).toBeNull()
  })
})
