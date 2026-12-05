import { describe, expect, it } from 'vitest'
import { lienPhoneActGroups, lienPhoneAmounts, lienPhoneDayGroups, lienPhoneFirstDayWords, lienPhoneGroups, lienPhoneLeftWords, lienPhoneStartGroup, lienPhoneStepWords, lienPhoneTone } from './lienPhoneRows'
import { groupLienNextUpByAct, groupLienNextUpByDay, lienStartHere } from './lienNextUpViews'
import type { LienNextUpGroup, LienNextUpRow } from './lienNextUp'

const row = (key: string, over: Partial<LienNextUpRow> = {}): LienNextUpRow => ({
  key, kind: 'affidavit', jobId: key, gcId: null, title: key, sub: '', dueOn: '2026-11-16', daysLeft: 3, severity: 'red', group: 'now', action: 'file_affidavit', button: 'File the affidavit',
  target: { open: 'affidavits', jobId: key }, ...over,
})
const g = (group: LienNextUpGroup, label: string, rows: LienNextUpRow[]) => ({ group, label, rows })
const amounts = (m: Record<string, number>) => (r: LienNextUpRow) => (r.jobId && m[r.jobId] != null ? m[r.jobId]! : null)

describe('lienPhoneGroups', () => {
  it('the rows at risk and the rows on track are one run of days, at risk first inside a day; the approvals the office waits on follow, then the days coming up (v2.7371)', () => {
    const out = lienPhoneGroups(
      [
        g('risk', 'Will not make tomorrow as they stand', [row('r1', { group: 'now' }), row('r0', { group: 'now', dueOn: '2026-11-10', daysLeft: -3 })]),
        g('waiting', 'Waiting on Sam', [row('w', { group: 'waiting' })]),
        g('now', 'On track', [row('a'), row('b')]),
        g('coming', 'Coming up', [row('c', { dueOn: '2026-12-15', daysLeft: 32, group: 'coming' })]),
      ],
      () => null,
    )
    expect(out.map((x) => x.key)).toEqual(['day:2026-11-10', 'day:2026-11-16', 'waiting', 'day:2026-12-15'])
    expect(out[1]!.rows.map((r) => r.key)).toEqual(['r1', 'a', 'b'])
    expect(out[2]!.label).toBe('Waiting on Sam')
  })

  it('pools Needs you now and Coming up and splits them by the day, soonest first, with the money each day holds', () => {
    const out = lienPhoneGroups(
      [
        g('now', 'Needs you now', [row('a'), row('b'), row('late', { dueOn: '2026-11-10', daysLeft: -3 })]),
        g('coming', 'Coming up', [row('c', { dueOn: '2026-12-15', daysLeft: 32, group: 'coming' })]),
      ],
      amounts({ a: 8400, b: 6125, late: 500, c: 1000 }),
    )
    expect(out.map((x) => x.key)).toEqual(['day:2026-11-10', 'day:2026-11-16', 'day:2026-12-15'])
    expect(out.map((x) => x.label)).toEqual(['Was due Tue Nov 10', 'Due Mon Nov 16', 'Due Tue Dec 15'])
    expect(out.map((x) => x.left)).toEqual(['3 days late', '3 days', '32 days'])
    expect(out.map((x) => x.tone)).toEqual(['red', 'red', 'quiet'])
    expect(out.map((x) => x.amount)).toEqual([500, 14525, 1000])
    expect(out[1]!.rows.map((r) => r.key)).toEqual(['a', 'b'])
    expect(out.every((x) => x.group === 'day')).toBe(true)
  })

  it('the groups that say whose move it is keep their place and their words', () => {
    const out = lienPhoneGroups(
      [
        g('sign', 'Only you can sign', [row('s', { group: 'sign' })]),
        g('mine', 'Only you can approve', [row('m', { group: 'mine' })]),
        g('now', 'Needs you now', [row('a')]),
        g('reminders', 'Reminders', [row('r', { group: 'reminders', dueOn: null, daysLeft: null })]),
        g('coming', 'Coming up', [row('c', { dueOn: '2026-11-20', daysLeft: 7, group: 'coming' })]),
        g('waiting', 'Waiting on Sam', [row('w', { group: 'waiting' })]),
      ],
      () => null,
    )
    // The days that need a person now stand where Needs you now stood; the days coming up stand where Coming up did (v2.7371).
    expect(out.map((x) => x.key)).toEqual(['sign', 'mine', 'day:2026-11-16', 'reminders', 'day:2026-11-20', 'waiting'])
    expect(out.map((x) => x.label)).toEqual(['Only you can sign', 'Only you can approve', 'Due Mon Nov 16', 'Reminders', 'Due Fri Nov 20', 'Waiting on Sam'])
    expect(out.find((x) => x.key === 'waiting')!.left).toBeNull()
    expect(out.find((x) => x.key === 'day:2026-11-20')!.tone).toBe('amber')
  })

  it('a row with no day of its own comes last among the days, under its own head', () => {
    const out = lienPhoneGroups([g('now', 'Needs you now', [row('none', { dueOn: null, daysLeft: null }), row('a')])], () => null)
    expect(out.map((x) => x.key)).toEqual(['day:2026-11-16', 'day:none'])
    expect(out[1]).toMatchObject({ label: 'No day set', left: null, tone: 'quiet' })
  })

  it('the rows with no day are one group, the list’s last, whichever pool they came from', () => {
    const out = lienPhoneGroups(
      [
        g('now', 'Needs you now', [row('n1', { dueOn: null, daysLeft: null }), row('a')]),
        g('waiting', 'Waiting on Sam', [row('w', { group: 'waiting' })]),
        g('coming', 'Coming up', [row('c', { dueOn: '2026-12-15', daysLeft: 32, group: 'coming' }), row('n2', { dueOn: null, daysLeft: null, group: 'coming' })]),
      ],
      amounts({ n1: 100, n2: 250 }),
    )
    // Before, *No day set* stood twice, after each pool's days, under one key.
    expect(out.map((x) => x.key)).toEqual(['day:2026-11-16', 'waiting', 'day:2026-12-15', 'day:none'])
    expect(out[3]).toMatchObject({ label: 'No day set', left: null, tone: 'quiet', amount: 350 })
    expect(out[3]!.rows.map((r) => r.key)).toEqual(['n1', 'n2'])
    expect(new Set(out.map((x) => x.key)).size).toBe(out.length)
  })

  it('a job with two papers on one day is counted once in the day’s money', () => {
    const out = lienPhoneGroups([g('now', 'Needs you now', [row('n1', { jobId: 'j', kind: 'notice' }), row('a1', { jobId: 'j' }), row('b')])], amounts({ j: 3000, b: 1000 }))
    expect(out[0]!.amount).toBe(4000)
  })

  it('no known amount is no amount, not zero', () => {
    expect(lienPhoneGroups([g('now', 'Needs you now', [row('a')])], () => null)[0]!.amount).toBeNull()
  })

  it('nothing in, nothing out', () => {
    expect(lienPhoneGroups([], () => null)).toEqual([])
  })
})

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
    expect(groups.map((x) => [x.act, x.firstDay, x.amount, x.tone, x.left])).toEqual([
      ['yours', 'first day Mon Nov 16', null, 'red', null],
      ['print', 'first day today', 300, 'red', null],
      ['send', 'first day Tue Dec 15', 300, 'quiet', null],
      ['close', 'first day was Tue Nov 10', 400, 'red', null],
      ['follow', null, null, 'quiet', null],
      ['waiting', 'first day Mon Nov 16', 600, 'red', null],
    ])
    expect(lienPhoneFirstDayWords(null, [])).toBeNull()
    expect(lienPhoneFirstDayWords('2026-11-16', [])).toBe('first day Mon Nov 16')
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
    expect(group).toMatchObject({ key: 'start', act: 'start', group: 'now', label: 'Start here', tone: 'red', left: null, amount: 600, sub: '1 is due today. 1 is past the last day.', firstDay: 'first day was Tue Nov 10' })
    expect(group.rows.map((r) => r.key)).toEqual(['b', 'd'])
  })

  it('and the sections under it hold every other row, none twice', () => {
    const under = lienPhoneActGroups(groupLienNextUpByAct(rest, { leader: 'Sam' }), () => null)
    expect(under.flatMap((x) => x.rows.map((r) => r.key)).sort()).toEqual(['a', 'f'])
  })
})

describe('lienPhoneLeftWords and lienPhoneTone', () => {
  it('says the days as a person would', () => {
    expect([3, 1, 0, -1, -4].map(lienPhoneLeftWords)).toEqual(['3 days', '1 day', 'today', '1 day late', '4 days late'])
  })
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
