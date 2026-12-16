import { describe, it, expect } from 'vitest'
import {
  threadAuditNotes,
  openQuestionCount,
  questionContextLine,
  computeAuditDraftTotal,
  sortAuditsForTab,
  canWriteBidAudit,
  canWorkRobotAudits,
  ROBOT_AUDIT_ROLES,
  AUDIT_WRITE_ROLES,
  formatAuditRequestedStamp,
  type BidAuditNoteRow,
} from './bidAudits'

const note = (over: Partial<BidAuditNoteRow>): BidAuditNoteRow => ({
  id: 'n0',
  bid_id: 'b1',
  audit_id: 'a1',
  section: 'general',
  kind: 'note',
  body: 'body',
  parent_id: null,
  author_id: null,
  created_at: '2026-08-30T10:00:00Z',
  digested_at: null,
  digest_outcome: null,
  ...over,
})

describe('threadAuditNotes', () => {
  it('pairs questions with answers and notes with receipts, by section', () => {
    const notes = [
      note({ id: 'q1', kind: 'question', body: 'Wet tables owner-furnished?', created_at: '2026-08-30T09:00:00Z' }),
      note({ id: 'q2', kind: 'question', body: 'HR-1 spec?', created_at: '2026-08-30T09:01:00Z' }),
      note({ id: 'ans1', kind: 'answer', parent_id: 'q1', body: 'Yes — plumber connects only.', created_at: '2026-08-30T11:00:00Z' }),
      note({ id: 'n1', section: 'footage', body: 'Waste footage way low.', created_at: '2026-08-30T11:05:00Z' }),
      note({ id: 'r1', kind: 'receipt', parent_id: 'n1', body: 'Learned: developed-length multiplier.', created_at: '2026-08-30T12:00:00Z' }),
      note({ id: 'n2', section: 'pricing', body: 'Per-ft rates too high.', created_at: '2026-08-30T11:06:00Z' }),
    ]
    const t = threadAuditNotes(notes)
    expect(t.questions.map((q) => [q.question.id, q.answer?.id ?? null])).toEqual([
      ['q1', 'ans1'],
      ['q2', null],
    ])
    expect(openQuestionCount(t)).toBe(1)
    const bySection = Object.fromEntries(t.sections.map((s) => [s.section, s.items]))
    expect(bySection.footage?.map((i) => [i.note.id, i.receipt?.id ?? null])).toEqual([['n1', 'r1']])
    expect(bySection.pricing?.map((i) => i.note.id)).toEqual(['n2'])
    // Every section renders (composers need them), even when empty.
    expect(t.sections.map((s) => s.section)).toEqual(['counts', 'footage', 'pricing', 'scope', 'general'])
    expect(bySection.counts).toEqual([])
  })

  it('drops orphaned replies and keeps first reply on duplicates', () => {
    const t = threadAuditNotes([
      note({ id: 'n1', body: 'a note' }),
      note({ id: 'r-orphan', kind: 'receipt', parent_id: 'gone', body: 'orphan' }),
      note({ id: 'r1', kind: 'receipt', parent_id: 'n1', body: 'first', created_at: '2026-08-30T12:00:00Z' }),
      note({ id: 'r2', kind: 'receipt', parent_id: 'n1', body: 'second', created_at: '2026-08-30T13:00:00Z' }),
    ])
    const general = t.sections.find((s) => s.section === 'general')!
    expect(general.items).toHaveLength(1)
    expect(general.items[0]?.receipt?.id).toBe('r1')
  })
})

describe('computeAuditDraftTotal', () => {
  const rows = [
    { id: 'r1', count: 3, bid_version_id: 'v1' },
    { id: 'r2', count: 10, bid_version_id: 'v1' },
    { id: 'r3', count: 5, bid_version_id: 'v2' },
    { id: 'r4', count: 2, bid_version_id: null },
  ]
  const assignments = [
    { count_row_id: 'r1', price_book_entry_id: 'e1', unit_price_override: null },
    { count_row_id: 'r2', price_book_entry_id: 'e2', unit_price_override: 4 },
    { count_row_id: 'r3', price_book_entry_id: 'e1', unit_price_override: null },
    { count_row_id: 'r4', price_book_entry_id: 'e1', unit_price_override: null },
  ]
  const prices = { e1: 100, e2: 7 }

  it('scopes to the selected version and lets overrides win', () => {
    const { total, rowCount } = computeAuditDraftTotal(rows, 'v1', assignments, prices)
    expect(rowCount).toBe(2)
    expect(total).toBe(3 * 100 + 10 * 4)
  })

  it('falls back to version-less rows on an unsplit bid; unassigned rows contribute 0', () => {
    const { total, rowCount } = computeAuditDraftTotal(
      [...rows, { id: 'r5', count: 9, bid_version_id: null }],
      null,
      assignments,
      prices,
    )
    expect(rowCount).toBe(2)
    expect(total).toBe(2 * 100)
  })
})

describe('sortAuditsForTab', () => {
  it('pending oldest-first, then done, then digested newest-first', () => {
    const audits = [
      { id: 'dg-new', status: 'digested' as const, requested_at: '2026-08-29' },
      { id: 'p-new', status: 'pending' as const, requested_at: '2026-08-28' },
      { id: 'dn', status: 'done' as const, requested_at: '2026-08-20' },
      { id: 'p-old', status: 'pending' as const, requested_at: '2026-08-21' },
      { id: 'dg-old', status: 'digested' as const, requested_at: '2026-08-22' },
    ]
    expect(sortAuditsForTab(audits).map((a) => a.id)).toEqual(['p-old', 'p-new', 'dn', 'dg-new', 'dg-old'])
  })
})

describe('ROBOT_AUDIT_ROLES (v2.2920 — one audience for card, door and verdict)', () => {
  it('is exactly the bid_audits write policy set from 20260830230000_bid_audits.sql', () => {
    // "Bid pricing users can write bid_audits" FOR ALL: dev, master_technician, assistant, controller, estimator.
    // The SELECT policy adds primary + superintendent — readers, never the audience.
    expect([...ROBOT_AUDIT_ROLES]).toEqual(['dev', 'master_technician', 'assistant', 'controller', 'estimator'])
    expect(AUDIT_WRITE_ROLES).toBe(ROBOT_AUDIT_ROLES)
  })

  it('canWorkRobotAudits gates the Needs-You card and the Bids 🤖 door on that list alone', () => {
    for (const role of ROBOT_AUDIT_ROLES) expect(canWorkRobotAudits(role)).toBe(true)
    for (const role of ['primary', 'superintendent', 'subcontractor', 'helpers', null, undefined, '']) {
      expect(canWorkRobotAudits(role)).toBe(false)
    }
  })
})

describe('canWriteBidAudit', () => {
  it('matches the write-RLS role list', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller', 'estimator']) {
      expect(canWriteBidAudit(role)).toBe(true)
    }
    for (const role of ['primary', 'superintendent', 'subcontractor', 'helpers', null, undefined, '']) {
      expect(canWriteBidAudit(role)).toBe(false)
    }
  })

  it('twin accounts are view-only regardless of role', () => {
    expect(canWriteBidAudit('estimator', true)).toBe(false)
    expect(canWriteBidAudit('dev', true)).toBe(false)
  })
})

describe('formatAuditRequestedStamp', () => {
  const at = new Date('2026-08-30T14:14:00').getTime()
  const iso = new Date(at).toISOString()
  it('rolls minutes → hours → days', () => {
    expect(formatAuditRequestedStamp(iso, at + 12 * 60_000)).toMatch(/· 12m ago$/)
    expect(formatAuditRequestedStamp(iso, at + 19 * 3_600_000)).toMatch(/· 19h ago$/)
    expect(formatAuditRequestedStamp(iso, at + 72 * 3_600_000)).toMatch(/· 3d ago$/)
  })
  it('carries date and time of day', () => {
    const s = formatAuditRequestedStamp(iso, at + 3_600_000)
    expect(s).toMatch(/^requested Aug 30, /)
    expect(s).toMatch(/\d{1,2}:\d{2}/)
  })
  it('falls back to the date slice on a bad timestamp', () => {
    expect(formatAuditRequestedStamp('nonsense-date')).toBe('requested nonsense-d')
  })
})

// v2.2535: question ordering + the anchored-context line.
describe('question section ordering (v2.2535)', () => {
  it('orders questions by section, created_at within a section', () => {
    const t = threadAuditNotes([
      note({ id: 'qg', kind: 'question', section: 'general', created_at: '2026-08-30T09:00:00Z' }),
      note({ id: 'qp', kind: 'question', section: 'pricing', created_at: '2026-08-30T09:01:00Z' }),
      note({ id: 'qc2', kind: 'question', section: 'counts', created_at: '2026-08-30T09:03:00Z' }),
      note({ id: 'qc1', kind: 'question', section: 'counts', created_at: '2026-08-30T09:02:00Z' }),
    ])
    expect(t.questions.map((q) => q.question.id)).toEqual(['qc1', 'qc2', 'qp', 'qg'])
  })
})

describe('questionContextLine', () => {
  it('joins sheet and context', () => {
    expect(questionContextLine({ sheet_ref: 'P2.1', context: '$18k of med-gas rides on this' })).toBe(
      'On P2.1 — $18k of med-gas rides on this',
    )
  })

  it('renders each alone', () => {
    expect(questionContextLine({ sheet_ref: 'P2.1', context: null })).toBe('On P2.1')
    expect(questionContextLine({ sheet_ref: null, context: 'seen near the kennel wall' })).toBe('seen near the kennel wall')
  })

  it('null for unanchored questions — including pre-migration rows with the fields absent', () => {
    expect(questionContextLine({ sheet_ref: null, context: null })).toBe(null)
    expect(questionContextLine({} as { sheet_ref?: string | null; context?: string | null })).toBe(null)
    expect(questionContextLine({ sheet_ref: '  ', context: '' })).toBe(null)
  })
})

// v2.2796: unpriced audits + the shadow-seal pairing.
import { isUnpricedAudit, pairTwinReferences, countWorkablePendingAudits, PENDING_PRICED_SELECT, pendingPricedChunks, unpricedPendingBidIds } from './bidAudits'

describe('isUnpricedAudit', () => {
  it('true only when the draft loaded with zero active rows', () => {
    expect(isUnpricedAudit({ rowCount: 0 })).toBe(true)
    expect(isUnpricedAudit({ rowCount: 47 })).toBe(false)
    expect(isUnpricedAudit(undefined)).toBe(false)
    expect(isUnpricedAudit(null)).toBe(false)
  })

  it('a bid whose counts never reached PipeTooling totals to zero rows', () => {
    // b422 on 2026-09-04: estimate in the lock note, nothing pasted.
    expect(isUnpricedAudit(computeAuditDraftTotal([], null, [], {}))).toBe(true)
  })
})

describe('pairTwinReferences', () => {
  it('uses the stamped pairing and falls back to the shadow run (by bid number)', () => {
    const map = pairTwinReferences(
      [
        { id: 'id-420', bid_number: '420', twin_source_bid_id: 'id-391' },
        { id: 'id-418', bid_number: '418', twin_source_bid_id: null },
        { id: 'id-411', bid_number: '411', twin_source_bid_id: null },
        { id: 'id-419', bid_number: '419', twin_source_bid_id: null },
      ],
      [
        { shadow_bid_number: '418', reference_bid_number: '397', reference_sent_at: null },
        { shadow_bid_number: '420', reference_bid_number: '391', reference_sent_at: '2026-09-01T15:00:00Z' },
        { shadow_bid_number: '419', reference_bid_number: null },
      ],
    )
    expect(map.get('id-420')).toEqual({ refId: 'id-391', refNumber: '391', refSentAt: '2026-09-01T15:00:00Z' })
    expect(map.get('id-418')).toEqual({ refId: null, refNumber: '397', refSentAt: null })
    expect(map.has('id-411')).toBe(false)
    expect(map.has('id-419')).toBe(false)
  })
})

describe('countWorkablePendingAudits', () => {
  it('excludes sealed and unpriced pending audits, ignores non-pending', () => {
    const audits = [
      { status: 'pending' as const, bid_id: 'ready' },
      { status: 'pending' as const, bid_id: 'sealed' },
      { status: 'pending' as const, bid_id: 'unpriced' },
      { status: 'done' as const, bid_id: 'ready' },
      { status: 'digested' as const, bid_id: 'ready' },
    ]
    expect(countWorkablePendingAudits(audits, new Set(['sealed']), new Set(['unpriced']))).toBe(1)
    expect(countWorkablePendingAudits(audits, new Set(), new Set())).toBe(3)
  })
})

// v2.9274: one read says which pending bids are priced, where a count for each bid did.
describe('unpricedPendingBidIds', () => {
  it('calls a bid unpriced when it came back with no count row, or did not come back', () => {
    const rows = [
      { id: 'priced', bids_count_rows: [{ id: 'r1' }] },
      { id: 'empty', bids_count_rows: [] },
      { id: 'null', bids_count_rows: null },
    ]
    expect([...unpricedPendingBidIds(['priced', 'empty', 'null', 'hidden'], rows)].sort()).toEqual(['empty', 'hidden', 'null'])
  })

  it('feeds the pending count as the old counts did', () => {
    const audits = [
      { status: 'pending' as const, bid_id: 'priced' },
      { status: 'pending' as const, bid_id: 'empty' },
      { status: 'done' as const, bid_id: 'priced' },
    ]
    const unpriced = unpricedPendingBidIds(['priced', 'empty'], [{ id: 'priced', bids_count_rows: [{ id: 'r1' }] }, { id: 'empty', bids_count_rows: [] }])
    expect(countWorkablePendingAudits(audits, new Set(), unpriced)).toBe(1)
  })

  it('names the relationship, since bids reaches its count rows two ways', () => {
    expect(PENDING_PRICED_SELECT).toBe('id, bids_count_rows!bids_count_rows_bid_id_fkey(id)')
  })

  it('cuts the pending bids into reads of at most a hundred', () => {
    const ids = Array.from({ length: 205 }, (_, i) => `b${i}`)
    expect(pendingPricedChunks(ids).map((c) => c.length)).toEqual([100, 100, 5])
    expect(pendingPricedChunks([])).toEqual([])
  })
})
