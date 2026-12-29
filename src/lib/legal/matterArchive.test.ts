import { describe, expect, it } from 'vitest'
import { canOfferPreservation, archiveGroups, archiveSelections, archiveQuery, initialFilters, messageParts, sourceKeys, type ArchiveItem } from './matterArchive'
import { communicationsHref, legalDeskFromSearch, legalDeskHref } from './legalDeskRoute'

const row: ArchiveItem = {
  id: 'one',
  job_id: 'job',
  source: 'local',
  source_id: 's',
  channel: 'email',
  direction: 'inbound',
  subject: 'Test',
  sender: 'A',
  recipients: ['B'],
  thread_id: 't',
  sent_at: '2026-05-02T02:00:00Z',
  fidelity: 'reconstructed',
  files: [{ part_id: 'p', name: 'bill', mime_type: 'text/plain' }],
}
describe('restricted communications', () => {
  it('routes scoped jobs independently from the payer and drops public document ids', () => {
    expect(communicationsHref({ job: 'a+b' })).toBe('/legal-desk?tab=communications&job=a%2Bb')
    expect(legalDeskHref({ account: 'a', tab: 'communications', doc: 'public' })).toBe('/legal-desk?account=a&tab=communications')
    expect(legalDeskFromSearch(new URLSearchParams('tab=communications&doc=public')).tab).toBe('communications')
  })
  it('keeps date boundaries in company time and false filters intact', () => {
    expect(
      archiveQuery(
        { ...initialFilters('all', 'j'), q: ' OCR ', from: '2026-03-08', to: '2026-03-08', has_attachment: 'yes', in_evidence: 'no' },
        25,
      ),
    ).toEqual({
      view: 'all',
      job_id: 'j',
      q: 'OCR',
      from: '2026-03-08T06:00:00.000Z',
      to: '2026-03-09T04:59:59.999Z',
      has_attachment: true,
      in_evidence: false,
      limit: 25,
      offset: 25,
    })
  })
  it('retains distinct copies, jobs and versions with the same provider thread', () => {
    const rows = [row, { ...row, id: 'two', job_id: 'sibling' }, { ...row, id: 'three', source: 'messages' }, { ...row, id: 'four' }]
    expect(archiveGroups(rows, true).map((group) => group.length)).toEqual([2, 1, 1])
    expect(archiveGroups(rows, false)).toEqual([rows])
    expect(messageParts('Reply\n-----Original Message-----\nPast')).toEqual(['Reply\n', '-----Original Message-----\nPast'])
  })
  it('selects the exact part without copying message content and normalizes only mailbox keys', () => {
    const draft = { title: 'Bill', explanation: 'Cost', dated_on: '2026-05-01', event_id: 'event', part_id: 'p' }
    expect(archiveSelections([row], draft)).toEqual([{ id: 'one', ...draft }])
    expect(() => archiveSelections([row, row], draft)).toThrow()
    expect(sourceKeys('gmail:TEST@EXAMPLE.TEST,quo:Case\nlocal\nlocal')).toEqual(['gmail:test@example.test', 'quo:Case', 'local'])
  })
})

describe('eligible private archive navigation', () => {
  const account = { id: 'm', payer_key: 'c:payer', closed_at: null, stage: 'review' }
  it.each(['review', 'in_house', 'referred', 'demand', 'suit', 'judgment', 'post_judgment', 'payment_plan', 'settled', 'dismissed', 'uncollectible', 'pulled'])('keeps an open %s account eligible', stage => {
    expect(canOfferPreservation({ ...account, stage })).toBe(true)
    expect(canOfferPreservation({ ...account, stage, closed_at: '2026-12-20' })).toBe(false)
  })
  it('excludes non-account and unknown cases', () => {
    for (const change of [{ stage: 'written_down' }, { stage: 'unknown' }, { kind: 'person' }, { payer_key: 'p:someone' }])
      expect(canOfferPreservation({ ...account, ...change })).toBe(false)
  })
})
