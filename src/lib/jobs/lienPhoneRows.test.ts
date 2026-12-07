import { describe, expect, it } from 'vitest'
import { lienPhoneActGroups, lienPhoneAmounts, lienPhoneDayGroups, lienPhoneFirstDayWords, lienPhoneStartGroup, lienPhoneStepWords, lienPhoneTone } from './lienPhoneRows'
import { groupLienNextUpByAct, groupLienNextUpByDay, lienStartHere } from './lienNextUpViews'
import type { LienNextUpRow } from './lienNextUp'

const row = (key: string, over: Partial<LienNextUpRow> = {}): LienNextUpRow => ({
  key, kind: 'affidavit', jobId: key, gcId: null, title: key, sub: '', dueOn: '2026-11-16', daysLeft: 3, severity: 'red', group: 'now', action: 'file_affidavit', button: 'File the affidavit',
  target: { open: 'affidavits', jobId: key }, ...over,
})
const amounts = (m: Record<string, number>) => (r: LienNextUpRow) => (r.jobId && m[r.jobId] != null ? m[r.jobId]! : null)

describe('lienPhoneActGroups (punch list #460, step E): a phone’s list by what you do', () => {
  const rows = [
    row('a', { dueOn: '2026-11-16', daysLeft: 3 }),
    row('b', { dueOn: '2026-11-13', daysLeft: 0, action: 'record_service', serveStage: 'print', button: 'Print the copies to mail' }),
    row('c', { kind: 'notice', dueOn: '2026-12-15', daysLeft: 32, action: 'draft', button: 'Open the notice' }),
    row('d', { kind: 'notice', dueOn: '2026-11-10', daysLeft: -3, action: 'note_missed', button: 'Note it' }),
    row('e', { kind: 'notice', dueOn: null, daysLeft: null, action: 'courtesy', button: 'Send the courtesy notice' }),
    row('f', { kind: 'notice', action: 'approve', button: null }),
    row('g', { kind: 'notice', action: 'approve', button: 'Approve' }),
  ]
  const groups = lienPhoneActGroups(groupLienNextUpByAct(rows, { leader: 'Sam' }), amounts({ a: 100, b: 200, c: 300, d: 400, f: 600 }))

  it('one group a section, in the order a person works a stack, each with its name, its one line and its rows', () => {
    expect(groups.map((x) => [x.key, x.act, x.label, x.rows.map((r) => r.key)])).toEqual([
      ['act:yours', 'yours', 'Approve and sign', ['g']],
      ['act:print', 'print', 'Print and mail', ['b', 'a']],
      ['act:send', 'send', 'Send to Sam for approval', ['c']],
      ['act:close', 'close', 'Close out what passed', ['d']],
      ['act:follow', 'follow', 'Follow up and release', ['e']],
      ['act:waiting', 'waiting', 'Waiting on someone else', ['f']],
    ])
    expect(groups.every((x) => Boolean(x.sub))).toBe(true)
    // Every row is in one group, once.
    expect(groups.flatMap((x) => x.rows.map((r) => r.key)).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
  })

  it('a head stands for the desk’s own group, so the leader’s rows, the reminders and the waiting rows keep their colour and the reminder’s press', () => {
    expect(groups.map((x) => x.group)).toEqual(['mine', 'now', 'now', 'now', 'reminders', 'waiting'])
  })

  it('a head says its soonest day as a first day, the money its jobs hold, and takes the soonest row’s tone', () => {
    expect(groups.map((x) => [x.act, x.firstDay, x.amount, x.tone])).toEqual([
      ['yours', 'first day Mon Nov 16', null, 'red'],
      ['print', 'first day today', 300, 'red'],
      ['send', 'first day Tue Dec 15', 300, 'quiet'],
      ['close', 'first day was Tue Nov 10', 400, 'red'],
      ['follow', null, null, 'quiet'],
      ['waiting', 'first day Mon Nov 16', 600, 'red'],
    ])
    expect(lienPhoneFirstDayWords(null, [])).toBeNull()
    expect(lienPhoneFirstDayWords('2026-11-16', [])).toBe('first day Mon Nov 16')
  })

  it('a job with two papers under one head is counted once in the head’s money', () => {
    const send = { kind: 'notice', action: 'draft', button: 'Open the notice' } as const
    const two = [row('n1', { ...send, jobId: 'j' }), row('n2', { ...send, jobId: 'j' }), row('n3', send)]
    expect(lienPhoneActGroups(groupLienNextUpByAct(two), amounts({ j: 3000, n3: 1000 })).map((x) => [x.act, x.amount])).toEqual([['send', 4000]])
  })
})

describe('lienPhoneStartGroup (v2.9343, punch list #460, call 2): Start here on a phone', () => {
  const rows = [
    row('a', { dueOn: '2026-11-16', daysLeft: 3 }),
    row('b', { dueOn: '2026-11-13', daysLeft: 0, action: 'record_service', serveStage: 'print', button: 'Print the copies to mail' }),
    row('d', { kind: 'notice', dueOn: '2026-11-10', daysLeft: -3, action: 'draft_late', button: 'Draft it late' }),
    row('f', { kind: 'notice', dueOn: '2026-11-13', daysLeft: 0, action: 'approve', button: null }),
  ]
  const { start, rest } = lienStartHere(rows)

  it('is the band as a phone’s first group: red, its one line, its rows with today’s first, and what their jobs hold', () => {
    const group = lienPhoneStartGroup(start!, amounts({ a: 100, b: 200, d: 400, f: 600 }))
    expect(group).toMatchObject({ key: 'start', act: 'start', group: 'now', label: 'Start here', tone: 'red', amount: 600, sub: '1 is due today. 1 is past the last day.', firstDay: 'first day was Tue Nov 10' })
    expect(group.rows.map((r) => r.key)).toEqual(['b', 'd'])
  })

  it('and the sections under it hold every other row, none twice', () => {
    const under = lienPhoneActGroups(groupLienNextUpByAct(rest, { leader: 'Sam' }), () => null)
    expect(under.flatMap((x) => x.rows.map((r) => r.key)).sort()).toEqual(['a', 'f'])
  })
})

describe('lienPhoneTone', () => {
  it('is red inside three days or late, amber inside a week', () => {
    expect([-2, 0, 3, 4, 7, 8, null].map(lienPhoneTone)).toEqual(['red', 'red', 'red', 'amber', 'amber', 'quiet', 'quiet'])
  })
})

describe('lienPhoneAmounts', () => {
  const amountFor = lienPhoneAmounts({
    notices: [{ jobId: 'j1', openBalance: 1000 }, { jobId: 'j2', openBalance: 0 }],
    affidavits: [{ jobId: 'j1', openBalance: 1200 }, { jobId: 'j3', openBalance: 700 }],
    retainage: [{ jobId: 'j4', openBalance: 300 }],
  })

  it('a row reads its own kind of entry first', () => {
    expect(amountFor({ kind: 'notice', jobId: 'j1' })).toBe(1000)
    expect(amountFor({ kind: 'affidavit', jobId: 'j1' })).toBe(1200)
    expect(amountFor({ kind: 'retainage', jobId: 'j4' })).toBe(300)
  })

  it('and falls back to another list that knows the job', () => {
    expect(amountFor({ kind: 'notice', jobId: 'j3' })).toBe(700)
  })

  it('a run row, an unknown job and a job with nothing open have no amount', () => {
    expect(amountFor({ kind: 'notice', jobId: null })).toBeNull()
    expect(amountFor({ kind: 'notice', jobId: 'nope' })).toBeNull()
    expect(amountFor({ kind: 'notice', jobId: 'j2' })).toBeNull()
  })
})

describe('lienPhoneStepWords', () => {
  it('names the step the row stands on and whose it is', () => {
    expect(lienPhoneStepWords({ ladder: 'affidavit', step: 4 }, 'affidavit', false)).toBe('File · you')
    expect(lienPhoneStepWords({ ladder: 'notice', step: 3 }, 'notice', false)).toBe('Approve · leader')
    expect(lienPhoneStepWords({ ladder: 'notice', step: 3 }, 'notice', true)).toBe('Approve · you')
    expect(lienPhoneStepWords({ ladder: 'notice', step: 1 }, 'notice', true)).toBe('Owner · office')
  })
  it('is empty for a row on no step', () => {
    expect(lienPhoneStepWords(null, 'notice', false)).toBe('')
  })
})

describe('lienPhoneDayGroups (v2.9337, punch list #460): a phone’s list by the day, as Date shows it', () => {
  const today = row('a1', { dueOn: '2026-11-13', daysLeft: 0 })
  const next = row('a2', { dueOn: '2026-12-15', daysLeft: 32 })
  const nextWaits = row('a3', { dueOn: '2026-12-15', daysLeft: 32, button: null })
  const later = row('a4', { dueOn: '2027-01-15', daysLeft: 63 })
  const none = row('a5', { dueOn: null, daysLeft: null })
  const groups = lienPhoneDayGroups(groupLienNextUpByDay([none, later, nextWaits, next, today]), amounts({ a1: 100, a2: 200, a3: 300, a4: 400 }))

  it('one group a day, in the day’s order, each named for its day', () => {
    expect(groups.map((g) => [g.key, g.day, g.label])).toEqual([
      ['date:today', 'today', 'Today'],
      ['date:next', 'next', 'By Dec 15'],
      ['date:later', 'later', 'Later'],
      ['date:none', 'none', 'No legal day'],
    ])
    expect(groups.every((g) => g.act === undefined && g.sub)).toBe(true)
  })

  it('a day holds its rows to act on, then the ones that wait, and the money of both', () => {
    const by = groups.find((g) => g.day === 'next')!
    expect(by.rows.map((r) => r.key)).toEqual(['a2', 'a3'])
    expect(by.amount).toBe(500)
  })

  it('Today and By a day do not say their day twice, and Later says its first day', () => {
    expect(groups.find((g) => g.day === 'today')!.firstDay).toBeNull()
    expect(groups.find((g) => g.day === 'next')!.firstDay).toBeNull()
    expect(groups.find((g) => g.day === 'later')!.firstDay).toBe(lienPhoneFirstDayWords('2027-01-15', [later]))
    expect(groups.find((g) => g.day === 'none')!.firstDay).toBeNull()
  })
})
