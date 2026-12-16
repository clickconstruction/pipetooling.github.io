import { describe, expect, it } from 'vitest'
import { CHANGE_RECEIPT_COLUMNS, changeReceiptFromRow, changeReceiptRows, changeReceiptsFromRows, projectChangeReceiptRows, receiptPushFor, type ChangeSendOutcome } from './changeReceipts'

const NOBODY: ChangeSendOutcome = { sent: [], held: [], noDevice: [], papersOwed: [] }
const CHANGE = { kind: 'change_order_signed', changeId: 'co-1' } as const

describe('receiptPushFor', () => {
  it('says what became of each person', () => {
    const outcome: ChangeSendOutcome = { sent: ['ann'], held: ['bo'], noDevice: ['cy'], papersOwed: ['di'] }
    expect(['ann', 'bo', 'cy', 'di'].map((id) => receiptPushFor(id, outcome))).toEqual(['sent', 'held', 'no_device', 'papers_owed'])
  })

  it('reads a person on no list as having no device that took it', () => {
    expect(receiptPushFor('eve', NOBODY)).toBe('no_device')
  })

  it('puts a paper owed first, since that person was never sent to', () => {
    expect(receiptPushFor('di', { sent: ['di'], held: [], noDevice: [], papersOwed: ['di'] })).toBe('papers_owed')
  })
})

describe('changeReceiptRows', () => {
  it('keeps one row a person, with the words of their own push', () => {
    const rows = changeReceiptRows(
      'job-1',
      CHANGE,
      [
        { userIds: ['ann', 'bo'], title: 'ZZ Test Job · the work changed', body: 'Add a floor drain. Signed by the customer.' },
        { userIds: ['cy'], title: 'ZZ Test Job · the work changed', body: 'Add a floor drain. Signed by the customer. You are on this job Friday.' },
      ],
      { sent: ['ann'], held: ['bo'], noDevice: [], papersOwed: ['cy'] },
    )
    expect(rows).toEqual([
      { job_id: 'job-1', change_kind: 'change_order_signed', change_id: 'co-1', user_id: 'ann', title: 'ZZ Test Job · the work changed', body: 'Add a floor drain. Signed by the customer.', push: 'sent' },
      { job_id: 'job-1', change_kind: 'change_order_signed', change_id: 'co-1', user_id: 'bo', title: 'ZZ Test Job · the work changed', body: 'Add a floor drain. Signed by the customer.', push: 'held' },
      { job_id: 'job-1', change_kind: 'change_order_signed', change_id: 'co-1', user_id: 'cy', title: 'ZZ Test Job · the work changed', body: 'Add a floor drain. Signed by the customer. You are on this job Friday.', push: 'papers_owed' },
    ])
  })

  it('keeps the first push of a person named twice', () => {
    const rows = changeReceiptRows('job-1', CHANGE, [{ userIds: ['ann'], title: 'One', body: 'a' }, { userIds: ['ann', ''], title: 'Two', body: 'b' }], { ...NOBODY, sent: ['ann'] })
    expect(rows.map((r) => [r.user_id, r.title])).toEqual([['ann', 'One']])
  })

  it('keeps nothing for a push with no title, a change with no id or a job with no id', () => {
    const push = [{ userIds: ['ann'], title: 'One', body: '' }]
    expect(changeReceiptRows('job-1', CHANGE, [{ userIds: ['ann'], title: '  ', body: 'a' }], NOBODY)).toEqual([])
    expect(changeReceiptRows('job-1', { kind: 'day_moved', changeId: ' ' }, push, NOBODY)).toEqual([])
    expect(changeReceiptRows('', CHANGE, push, NOBODY)).toEqual([])
  })
})

describe('changeReceiptFromRow', () => {
  const row = { id: 'r1', job_id: 'job-1', change_kind: 'rfi_answered', change_id: 'rfi-9', user_id: 'ann', title: 'ZZ Test Job · a question is answered', body: 'RFI-009: Use the east chase.', told_at: '2026-12-09T20:13:00Z', push: 'held', seen_at: null }

  it('reads a row', () => {
    expect(changeReceiptFromRow(row)).toEqual({ id: 'r1', jobId: 'job-1', changeKind: 'rfi_answered', changeId: 'rfi-9', userId: 'ann', title: 'ZZ Test Job · a question is answered', body: 'RFI-009: Use the east chase.', toldAt: '2026-12-09T20:13:00Z', push: 'held', seenAt: null })
    expect(changeReceiptFromRow({ ...row, seen_at: '2026-12-09T21:00:00Z' })?.seenAt).toBe('2026-12-09T21:00:00Z')
  })

  it('leaves out a row with a part missing or a word it does not know', () => {
    expect(changeReceiptFromRow(null)).toBeNull()
    expect(changeReceiptFromRow([row])).toBeNull()
    expect(changeReceiptFromRow({ ...row, title: '' })).toBeNull()
    expect(changeReceiptFromRow({ ...row, change_kind: 'something_else' })).toBeNull()
    expect(changeReceiptFromRow({ ...row, push: 'lost' })).toBeNull()
    expect(changeReceiptsFromRows([row, { ...row, id: '' }, undefined]).map((r) => r.id)).toEqual(['r1'])
    expect(changeReceiptsFromRows(null)).toEqual([])
  })

  it('selects every column it reads', () => {
    for (const column of Object.keys(row)) expect(CHANGE_RECEIPT_COLUMNS.split(', ')).toContain(column)
  })
})

describe('a GC project’s own people', () => {
  const PUSH = [{ userIds: ['sam', 'rio', 'sam'], title: 'Birch Row Annex · the work changed', body: 'Add a roof drain.' }]

  it('keeps a row for each person that names the project and no job', () => {
    expect(projectChangeReceiptRows(' proj-3 ', CHANGE, PUSH, { ...NOBODY, sent: ['sam'] })).toEqual([
      { job_id: null, project_id: 'proj-3', change_kind: 'change_order_signed', change_id: 'co-1', user_id: 'sam', title: 'Birch Row Annex · the work changed', body: 'Add a roof drain.', push: 'sent' },
      { job_id: null, project_id: 'proj-3', change_kind: 'change_order_signed', change_id: 'co-1', user_id: 'rio', title: 'Birch Row Annex · the work changed', body: 'Add a roof drain.', push: 'no_device' },
    ])
    expect(projectChangeReceiptRows('', CHANGE, PUSH, NOBODY)).toEqual([])
    expect(projectChangeReceiptRows('proj-3', { kind: 'change_order_signed', changeId: ' ' }, PUSH, NOBODY)).toEqual([])
  })

  it('leaves the project out of a job’s row, as the sender always wrote it', () => {
    expect(Object.keys(changeReceiptRows('job-1', CHANGE, PUSH, NOBODY)[0] ?? {})).not.toContain('project_id')
  })

  it('reads a row with no job as the project’s, and leaves out a row read without its job', () => {
    const row = { id: 'r1', job_id: null, change_kind: 'rfi_answered', change_id: 'rfi-1', user_id: 'sam', title: 'Birch Row Annex · a question is answered', body: 'RFI-007: Yes.', told_at: '2026-12-10T15:00:00Z', push: 'sent', seen_at: null }
    expect(changeReceiptFromRow(row)).toMatchObject({ id: 'r1', jobId: null, changeKind: 'rfi_answered', userId: 'sam', seenAt: null })
    const { job_id: _job, ...unread } = row
    expect(changeReceiptFromRow(unread)).toBeNull()
    expect(changeReceiptFromRow({ ...row, job_id: '  ' })).toBeNull()
  })
})
