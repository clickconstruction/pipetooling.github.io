import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import {
  changeLineLabel,
  changeNeedsCall,
  changesCountWords,
  changeThreadItems,
  changeThreadLines,
  changeTitlePlace,
  heldChangeLines,
  onThisJobNowParts,
  onThisJobNowWords,
  projectChangeLines,
  readsEveryChangeReceipt,
  receiptsOfChange,
  toldLine,
  toldLinesByChange,
  toldPersonWords,
  toldWhen,
  toldWhenWords,
  unseenChangeCount,
  unseenChanges,
  withChangeSeen,
  type ToldPerson,
} from './changeReceiptLines'
import type { ChangeReceipt } from './changeReceipts'

// 2:13 PM in Chicago on Wednesday 2026-12-09 (CST, UTC-6).
const TOLD = '2026-12-09T20:13:00Z'
const NOW = '2026-12-09T22:00:00Z'

function receipt(over: Partial<ChangeReceipt> & { id: string; userId: string }): ChangeReceipt {
  return { jobId: 'job-1', changeKind: 'change_order_signed', changeId: 'co-1', title: 'ZZ Test Job · the work changed', body: 'Add a floor drain. Signed by the customer.', toldAt: TOLD, push: 'sent', seenAt: null, ...over }
}

describe('changeLineLabel', () => {
  it('reads what follows the job in the title', () => {
    expect(changeLineLabel({ changeKind: 'change_order_signed', title: 'ZZ Test Job · the work changed' })).toBe('The work changed')
    expect(changeLineLabel({ changeKind: 'rfi_answered', title: 'A · B · your question is answered' })).toBe('Your question is answered')
  })

  it('reads the kind when the title has no such part', () => {
    expect(changeLineLabel({ changeKind: 'day_moved', title: 'A day moved' })).toBe('Your day moved')
    expect(changeLineLabel({ changeKind: 'rfi_answered', title: 'ZZ Test Job · ' })).toBe('A question is answered')
  })
})

describe('toldWhen', () => {
  it('names no day for today, yesterday for the day before and the date past that', () => {
    expect(toldWhen(TOLD, NOW)).toEqual({ day: null, time: '2:13 PM' })
    expect(toldWhen(TOLD, '2026-12-10T15:00:00Z')).toEqual({ day: 'yesterday', time: '2:13 PM' })
    expect(toldWhen(TOLD, '2026-12-16T15:00:00Z')).toEqual({ day: 'Wed, Dec 9', time: '2:13 PM' })
  })

  it('reads the day in the app zone, not in UTC', () => {
    // 11:30 PM Chicago on the 9th is the 10th in UTC.
    expect(toldWhen('2026-12-10T05:30:00Z', '2026-12-10T05:45:00Z')).toEqual({ day: null, time: '11:30 PM' })
  })

  it('says nothing for a time that does not read', () => {
    expect(toldWhen('not a time', NOW)).toBeNull()
    expect(toldWhenWords('not a time', NOW)).toBe('')
  })

  it('writes the words with each value marked', () => {
    expect(plainSentence(toldWhenWords(TOLD, NOW))).toBe('Told today at 2:13 PM')
    expect(toldWhenWords(TOLD, NOW)).toContain('⟪time|2:13 PM⟫')
    expect(plainSentence(toldWhenWords(TOLD, '2026-12-11T15:00:00Z'))).toBe('Told Wed, Dec 9 at 2:13 PM')
  })
})

describe('the reader’s own lines', () => {
  const receipts = [
    receipt({ id: 'r1', userId: 'ann' }),
    receipt({ id: 'r2', userId: 'ann', changeId: 'co-2', toldAt: '2026-12-09T21:00:00Z', body: '' }),
    receipt({ id: 'r3', userId: 'ann', changeId: 'co-3', seenAt: '2026-12-09T21:30:00Z', toldAt: '2026-12-08T15:00:00Z' }),
    receipt({ id: 'r4', userId: 'ann', jobId: 'job-2', changeId: 'co-4' }),
    receipt({ id: 'r5', userId: 'bo' }),
  ]

  it('holds a person’s own unseen changes on the job, the newest first', () => {
    expect(unseenChanges(receipts, 'ann', 'job-1').map((r) => r.id)).toEqual(['r2', 'r1'])
    expect(unseenChanges(receipts, 'ann').map((r) => r.id)).toEqual(['r2', 'r1', 'r4'])
    expect(unseenChanges(receipts, null, 'job-1')).toEqual([])
  })

  it('draws each held change with its label, its words and when it was told', () => {
    const lines = heldChangeLines(receipts, 'ann', 'job-1', NOW)
    expect(lines.map((l) => [l.id, l.label, l.words, plainSentence(l.told)])).toEqual([
      ['r2', 'The work changed', 'ZZ Test Job · the work changed', 'Told today at 3:00 PM'],
      ['r1', 'The work changed', 'Add a floor drain. Signed by the customer.', 'Told today at 2:13 PM'],
    ])
  })

  it('keeps a seen change in the thread', () => {
    expect(changeThreadLines(receipts, 'ann', 'job-1').map((l) => [l.id, l.seen])).toEqual([['r2', false], ['r1', false], ['r3', true]])
    expect(changeThreadLines(receipts, 'cy', 'job-1')).toEqual([])
  })
})

describe('the Job Mode card’s line', () => {
  it('counts changes in words', () => {
    expect([0, 1, 2, -1, Number.NaN].map(changesCountWords)).toEqual([null, '1 change', '2 changes', null, null])
  })

  it('joins the parts that say something, and draws no line for none', () => {
    expect(onThisJobNowWords([changesCountWords(2)])).toBe('On this job now · 2 changes')
    expect(onThisJobNowWords([null, '2 changes', ' ', '1 delivery'])).toBe('On this job now · 2 changes · 1 delivery')
    expect(onThisJobNowParts([null, undefined, ''])).toBeNull()
    expect(onThisJobNowWords([changesCountWords(0)])).toBeNull()
  })
})

describe('toldLine', () => {
  const people = new Map<string, ToldPerson>([
    ['ann', { name: 'Ann Test', phone: '555-0101' }],
    ['bo', { name: 'Bo Test', phone: null }],
    ['cy', { name: 'Cy Test', phone: '555-0103' }],
    ['di', { name: 'Di Test', phone: '555-0104' }],
  ])

  it('draws nothing with no receipt', () => {
    expect(toldLine([], people, NOW)).toBeNull()
  })

  it('says who was told and who has seen it, and names each one who has not', () => {
    const line = toldLine(
      [
        receipt({ id: 'r1', userId: 'ann', seenAt: '2026-12-09T20:20:00Z' }),
        receipt({ id: 'r2', userId: 'cy', push: 'held', toldAt: '2026-12-09T20:13:05Z' }),
        receipt({ id: 'r3', userId: 'bo', push: 'no_device' }),
        receipt({ id: 'r4', userId: 'di', push: 'papers_owed' }),
        receipt({ id: 'r5', userId: 'eve' }),
      ],
      people,
      NOW,
    )
    expect(plainSentence(line?.words ?? '')).toBe('Told 4 on this job at 2:13 PM. 1 has seen it.')
    expect(line?.words).toContain('⟪count|4⟫')
    expect([line?.told, line?.seen]).toEqual([4, 1])
    expect(line?.notSeen).toEqual([
      { userId: 'bo', name: 'Bo Test', phone: null, why: 'no phone took the push', call: null },
      { userId: 'cy', name: 'Cy Test', phone: '555-0103', why: 'held for their hours', call: 'Call Cy' },
      { userId: 'eve', name: 'Someone', phone: null, why: '', call: null },
    ])
    expect(line?.papersOwed).toEqual([{ userId: 'di', name: 'Di Test', phone: '555-0104', why: 'owes the job a paper', call: 'Call Di' }])
  })

  it('says it plainly when everyone has seen it, when nobody has and when one was told', () => {
    const seen = '2026-12-09T20:20:00Z'
    expect(plainSentence(toldLine([receipt({ id: 'r1', userId: 'ann', seenAt: seen }), receipt({ id: 'r2', userId: 'cy', seenAt: seen })], people, NOW)?.words ?? '')).toBe('Told 2 on this job at 2:13 PM. All 2 have seen it.')
    expect(plainSentence(toldLine([receipt({ id: 'r1', userId: 'ann' }), receipt({ id: 'r2', userId: 'cy' })], people, NOW)?.words ?? '')).toBe('Told 2 on this job at 2:13 PM. Nobody has seen it yet.')
    expect(plainSentence(toldLine([receipt({ id: 'r1', userId: 'ann', seenAt: seen })], people, NOW)?.words ?? '')).toBe('Told 1 on this job at 2:13 PM. 1 has seen it.')
    expect(plainSentence(toldLine([receipt({ id: 'r1', userId: 'ann' }), receipt({ id: 'r2', userId: 'cy' })], people, '2026-12-10T15:00:00Z')?.words ?? '')).toBe('Told 2 on this job yesterday at 2:13 PM. Nobody has seen it yet.')
  })

  it('says nobody was told when everyone owes the job a paper', () => {
    const line = toldLine([receipt({ id: 'r1', userId: 'di', push: 'papers_owed' })], people, NOW)
    expect(line?.words).toBe('Nobody on this job was told yet.')
    expect(line?.papersOwed.map((p) => p.name)).toEqual(['Di Test'])
  })

  it('is read by the office and the estimators, who are handed every receipt', () => {
    expect(['dev', 'master_technician', 'assistant', 'controller', 'estimator'].map(readsEveryChangeReceipt)).toEqual([true, true, true, true, true])
    expect(['helpers', 'subcontractor', 'primary', 'superintendent', null, undefined].map(readsEveryChangeReceipt)).toEqual([false, false, false, false, false, false])
  })

  it('says of each name why they may not have seen it', () => {
    expect(toldPersonWords({ why: '' })).toBe('has not seen it')
    expect(toldPersonWords({ why: 'held for their hours' })).toBe('has not seen it, held for their hours')
    expect(toldPersonWords({ why: 'no phone took the push' })).toBe('has not seen it, no phone took the push')
    expect(toldPersonWords({ why: 'owes the job a paper' })).toBe('not told, owes the job a paper')
  })

  it('draws a line for each change of one kind, by its id', () => {
    const all = [
      receipt({ id: 'r1', userId: 'ann', seenAt: '2026-12-09T20:20:00Z' }),
      receipt({ id: 'r2', userId: 'cy' }),
      receipt({ id: 'r3', userId: 'ann', changeId: 'co-2' }),
      receipt({ id: 'r4', userId: 'ann', changeKind: 'rfi_answered', changeId: 'rfi-1' }),
    ]
    const lines = toldLinesByChange(all, 'change_order_signed', people, NOW)
    expect([...lines.keys()].sort()).toEqual(['co-1', 'co-2'])
    expect([lines.get('co-1')?.told, lines.get('co-1')?.seen]).toEqual([2, 1])
    expect(lines.get('co-1')?.notSeen.map((p) => p.call)).toEqual(['Call Cy'])
    expect(toldLinesByChange(all, 'day_moved', people, NOW).size).toBe(0)
    // A change someone has not seen still needs a call. One everyone has seen does not, and no line does not.
    expect(changeNeedsCall(lines.get('co-1'))).toBe(true)
    expect(changeNeedsCall(toldLine([receipt({ id: 'r9', userId: 'ann', seenAt: '2026-12-09T20:20:00Z' })], people, NOW))).toBe(false)
    expect(changeNeedsCall(null)).toBe(false)
  })

  it('picks the receipts of one change out of many', () => {
    const all = [receipt({ id: 'r1', userId: 'ann' }), receipt({ id: 'r2', userId: 'ann', changeId: 'co-2' }), receipt({ id: 'r3', userId: 'ann', changeKind: 'rfi_answered' })]
    expect(receiptsOfChange(all, 'change_order_signed', 'co-1').map((r) => r.id)).toEqual(['r1'])
  })
})

describe('a change as a line of the job’s thread', () => {
  it('is an event of the thread at the time the person was told, with what happened and their own words', () => {
    const lines = changeThreadLines([receipt({ id: 'r1', userId: 'ann' }), receipt({ id: 'r2', userId: 'bo' })], 'ann', 'job-1')
    expect(changeThreadItems(lines)).toEqual([
      { kind: 'event', event: { dedupeKey: 'ev:job-change:r1', type: 'job_change', occurredAt: TOLD, actorName: null, summary: 'The work changed. Add a floor drain. Signed by the customer.', financial: false } },
    ])
  })

  it('says what happened once when the push had no words of its own', () => {
    const lines = changeThreadLines([receipt({ id: 'r1', userId: 'ann', title: 'The work changed', body: '' })], 'ann', 'job-1')
    expect(changeThreadItems(lines)[0]?.event.summary).toBe('The work changed')
  })
})

describe('I saw it, on the screen', () => {
  it('stamps the one receipt and leaves a seen one with its own time', () => {
    const all = [receipt({ id: 'r1', userId: 'ann' }), receipt({ id: 'r2', userId: 'ann', seenAt: '2026-12-09T20:30:00Z' })]
    const after = withChangeSeen(withChangeSeen(all, 'r1', NOW), 'r2', NOW)
    expect(after.map((r) => r.seenAt)).toEqual([NOW, '2026-12-09T20:30:00Z'])
    expect(heldChangeLines(after, 'ann', 'job-1', NOW)).toEqual([])
  })

  it('counts a person’s unseen changes on one job, and none with no job', () => {
    const all = [receipt({ id: 'r1', userId: 'ann' }), receipt({ id: 'r2', userId: 'ann', changeId: 'co-2' }), receipt({ id: 'r3', userId: 'ann', jobId: 'job-2' }), receipt({ id: 'r4', userId: 'ann', changeId: 'co-3', seenAt: NOW }), receipt({ id: 'r5', userId: 'bo' })]
    expect(unseenChangeCount(all, 'ann', 'job-1')).toBe(2)
    expect(unseenChangeCount(all, 'ann', 'job-2')).toBe(1)
    expect(unseenChangeCount(all, 'ann', null)).toBe(0)
    expect(unseenChangeCount(all, null, 'job-1')).toBe(0)
  })
})

describe('the Dashboard’s lines for a GC project’s own people', () => {
  const onProject = receipt({ id: 'p1', userId: 'sam', jobId: null, changeKind: 'change_order_signed', title: 'Birch Row Annex · the work changed', body: 'Add a roof drain. Accepted by the office.' })
  const answered = receipt({ id: 'p2', userId: 'sam', jobId: null, changeKind: 'rfi_answered', title: 'Birch Row Annex · your question is answered', body: '', toldAt: '2026-12-09T21:00:00Z' })
  const onJob = receipt({ id: 'j1', userId: 'sam' })
  const seen = receipt({ id: 'p3', userId: 'sam', jobId: null, seenAt: NOW })
  const another = receipt({ id: 'p4', userId: 'rio', jobId: null })

  it('reads the project out of a title', () => {
    expect(changeTitlePlace('Birch Row Annex · the work changed')).toBe('Birch Row Annex')
    expect(changeTitlePlace('A · B · your day moved')).toBe('A · B')
    expect(changeTitlePlace('The work changed')).toBe('')
  })

  it('holds the reader’s unseen changes on a project, the newest first, and opens the words with the project', () => {
    const lines = projectChangeLines([onProject, answered, onJob, seen, another], 'sam', NOW)
    expect(lines.map((l) => [l.id, l.label, l.words])).toEqual([
      ['p2', 'Your question is answered', 'Birch Row Annex · your question is answered'],
      ['p1', 'The work changed', 'Birch Row Annex: Add a roof drain. Accepted by the office.'],
    ])
    expect(plainSentence(lines[1]?.told ?? '')).toBe('Told today at 2:13 PM')
  })

  it('holds nothing for a change on a job, a seen one, or nobody', () => {
    expect(projectChangeLines([onJob, seen], 'sam', NOW)).toEqual([])
    expect(projectChangeLines([onProject], null, NOW)).toEqual([])
    // The job's own screens count a job's receipts alone.
    expect(unseenChangeCount([onProject, onJob], 'sam', onJob.jobId)).toBe(1)
    expect(heldChangeLines([onProject, onJob], 'sam', onJob.jobId ?? '', NOW).map((l) => l.id)).toEqual(['j1'])
  })
})
