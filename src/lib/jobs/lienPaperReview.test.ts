import { conflictingRunItems, type RunRecipient } from './lienDeskRun'
import { describe, expect, it } from 'vitest'
import { comparePaper, potentialDays, type PaperFacts } from './lienPaperReview'
import { lienLastWorkDayProblem } from './lienLastWorkDay'
import { conflictingTracking, withTracking } from './lienSendTracking'
import { lienMailProof } from './lienMailProof'
import type { LienAffidavitFields } from '../jobsDocuments/lienAffidavitFieldsType'
import { mailStatusFromProvider } from '../mail/mailPiece'
import { mailStatusFromProvider as serverStatus } from '../../../supabase/functions/_shared/mailSend'

const paper = { workStart: '2026-06-01', workEnd: '2026-06-05', unpaidAmount: '600.00', originalContractorName: 'Example GC' } as LienAffidavitFields
const owner = { recipient: 'owner', method: 'certified_mail', tracking: '9400-1234', sent_on: '2026-07-12', receipt_url: 'https://example.test/a' }
const contractor = { ...owner, recipient: 'original_contractor', tracking: '94 001234' }
const facts: PaperFacts = {
  first: paper.workStart, last: '2026-09-03', hand: paper.workEnd, note: 'June gas line relocation. Check September valve.', sub: true,
  amount: 600, paid: 100, filed: false, token: 'a', review: null, current: false,
  notices: [{ id: 'A', amount: 700, printed: 1500, packet: 'p', months: ['2026-06', '2026-07'], fields: { claimAmount: '1500' }, sends: [owner], url: null, copies: null, pieces: null, conflict: false }],
}
describe('separate work and the mailed record', () => {
  it('keeps the earlier gas line dates visible when a September valve may be separate', () => {
    expect(potentialDays(facts.first, facts.last, 'non_residential', true)).toContain('filing 2026-10-15')
    const result = comparePaper(facts, paper, ['2026-06'], '2026-10-15')
    expect(result.stop).toEqual([])
    expect(result.review.join(' ')).toMatch(/clock.*original contractor/i)
    const flags = result.rows[0]!.flags.join(' ')
    expect(flags).toMatch(/Missing mailed page.*Lower proposed.*combined months/)
    expect(flags).not.toContain('printed amount differs')
  })
  it('never treats a bill or an invalid day as actual work', () => {
    expect(lienLastWorkDayProblem('2026-02-29', '2026-03-01')).toBeTruthy()
    expect(lienLastWorkDayProblem('2024-02-29', '2024-02-29')).toBeNull()
    for (const last of [null, '2026-12-16']) expect(comparePaper({ ...facts, hand: null, last }, paper, [], '2026-12-15').stop.join()).toContain('actual last work')
  })
  it('flags changed evidence and claims while exempting direct jobs from notice comparisons', () => {
    expect(comparePaper({ ...facts, sub: false, notices: [] }, paper, [], '2026-12-15').stop).toEqual([])
    expect(comparePaper({ ...facts, amount: 599.99, filed: true, notices: [] }, paper, [], '2026-12-15').stop).toHaveLength(3)
  })
  it('keeps both historical receipts and makes duplicate tracking incomplete until corrected', () => {
    const sends = [owner, contractor]
    expect(conflictingTracking(sends)).toBe(true)
    expect(conflictingTracking([owner, owner])).toBe(false)
    const addresses = [{ ...owner, destination: 'Box A' }, { ...owner, destination: 'Box B' }]
    expect(conflictingTracking(addresses)).toBe(true)
    const fixed = withTracking(addresses, 'owner', '9400-4567', 1)
    expect(fixed[0]).toEqual(addresses[0])
    expect(conflictingTracking(fixed)).toBe(false)
    expect(lienMailProof({ kind: 'notice_53_056', sends, documentUrl: 'https://example.test/copy' })).toMatchObject({ complete: false })
    const corrected = withTracking(sends, 'original_contractor', '9400 1235')
    expect(conflictingTracking(corrected)).toBe(false)
    expect(corrected[1]?.receipt_url).toBe(contractor.receipt_url)
  })
  it.each([['Delivered, To Original Sender', 'returned'], ['Unclaimed', 'returned'], ['Delivery Attempted', 'notice_left'], ['Delivered, Front Desk', 'delivered']])('reads %s on both sides', (deliveryStatus, expected) => {
    for (const fold of [mailStatusFromProvider, serverStatus]) expect(fold({ sent: true, tracking: '9400', deliveryStatus, deliveredEvent: true })).toBe(expected)
  })
})

it('allows one envelope with two jobs but holds all destinations with a reused number', () => {
  const row = (itemId: string, address: string, tracking: string) => ({
    itemId, recipients: [{ key: 'owner', method: 'certified_mail', name: 'Example owner', address, tracking } as RunRecipient],
  })
  const packet = [row('A', 'PO Box A', '9400 1111'), row('B', 'PO BOX A', '9400-1111')]
  expect(conflictingRunItems(packet).size).toBe(0)
  expect([...conflictingRunItems([...packet, row('C', 'PO Box B', '94001111'), row('D', 'Box C', '94002222')])]).toEqual(['A', 'B', 'C'])
})
