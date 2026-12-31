import { describe, expect, it } from 'vitest'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { deriveBidFlow } from './bidFlow'
import type { GcPacket } from './gcPackets'
import { canUseConsolidatedBoard, plumbingFloorPage, readTrial, teamTask, type Trial } from './teamBoard'

const today = '2026-12-14'
const draft = { bid_due_date: today, bid_date_sent: null, drive_link: 'drive', estimator_id: 'a' } as BidWithBuilder
const sent = { ...draft, bid_date_sent: '2026-12-01', last_contact: '2026-12-03T15:00:00Z' }
const facts = { hasRfq: false, hasCounts: false, hasRoom: false, hasTakeoffLines: false, hasPriceAssignments: false }
const trial: Trial = { stage: 'unsent', wait: { on: 'Eli', until: '2026-12-18' } }
const packet = (name: string, sentOn: string | null, sharedLetter = false): GcPacket => ({
  name,
  sentOn,
  sharedLetter,
  versions: [],
  key: name,
  gcId: name,
  outcome: null,
  sentValue: null,
})

describe('Consolidated Bid Board', () => {
  it('keeps Consolidated within supported board roles', () => {
    for (const role of ['dev', 'estimator', 'controller', 'assistant', 'master_technician'])
      expect(canUseConsolidatedBoard(role)).toBe(true)
    for (const role of [null, 'superintendent', 'primary', 'helper', 'subcontractor'])
      expect(canUseConsolidatedBoard(role)).toBe(false)
  })
  it('suggests evaluation only after facts arrive and before estimating starts', () => {
    const check = (flow: ReturnType<typeof deriveBidFlow>) => teamTask(draft, 'unsent', flow, [], trial, today)
    expect(check(deriveBidFlow(draft)).decide).toBe(false)
    expect(check(deriveBidFlow(draft, facts)).action).toBe('Go/no-go')
    expect(check(deriveBidFlow(draft, { ...facts, hasCounts: true })).decide).toBe(false)
  })
  it('keeps a deadline visible through a wait, Go advances and Pass is reversible', () => {
    const flow = deriveBidFlow(draft, facts)
    expect(teamTask(draft, 'unsent', flow, [], { ...trial, decision: 'go' }, today)).toMatchObject({
      group: 'today',
      action: 'Send RFQ',
      wait: trial.wait,
    })
    expect(teamTask(draft, 'unsent', flow, [], { ...trial, decision: 'pass' }, today)).toMatchObject({
      active: false,
      group: 'pass',
    })
    expect(teamTask({ ...draft, bid_due_date: null }, 'unsent', flow, [], trial, '2026-12-18').group).toBe('check')
  })
  it('keeps calls and job handoffs out of the active list, even with a check-back', () => {
    for (const stage of ['pending', 'won', 'startedOrComplete', 'lost'] as const) {
      const b = { ...sent, next_followup_on: today, outcome: stage === 'pending' ? null : 'won' }
      const flow = deriveBidFlow(b, { ...facts, jobAccounts: { jobId: null, missingHouses: [] } })
      const task = teamTask(b, stage, flow, [], { stage, wait: { on: 'GC', until: today } }, today)
      expect(task).toMatchObject({ active: false, group: stage, wait: undefined })
    }
  })
  it('does not recommend sending a filed, unpriced draft', () => {
    const b = { ...draft, bid_submission_link: 'file' }
    const flow = deriveBidFlow(b, facts)
    expect(flow.next?.key).toBe('sent')
    expect(teamTask(b, 'unsent', flow, [], trial, today).action).toBe('Check price')
  })
  it('keeps a real unsent letter on the deadline, excluding shared and closed packets', () => {
    const task = (p: GcPacket) =>
      teamTask(sent, 'pending', deriveBidFlow(sent, facts), [packet('First', today), p], trial, today)
    expect(task(packet('Second', null))).toMatchObject({
      active: true,
      group: 'today',
      action: 'Submit letter',
      sent: 1,
      total: 2,
    })
    expect(task(packet('Second', null, true)).active).toBe(false)
    expect(task({ ...packet('Second', null), outcome: 'lost' }).partial).toBe(false)
  })
  it('ignores malformed and stale storage', () => {
    expect(readTrial('not json', 'pending')).toEqual({ stage: 'pending' })
    expect(readTrial(JSON.stringify(trial), 'pending')).toEqual({ stage: 'pending' })
    expect(readTrial(JSON.stringify(trial), 'unsent').wait).toEqual(trial.wait)
  })
  it('prefers ground level plumbing sheets over architectural plans, site work and schedules', () => {
    const page = (n: number, title: string, sheet_no = 'P-10' + n) => ({ page: n, title, sheet_no })
    const other = [page(1, 'First floor plan', 'A101'), page(2, 'Site Plan'), page(3, 'Plumbing schedules')]
    expect(plumbingFloorPage(other)).toBeUndefined()
    expect(plumbingFloorPage([...other, page(4, 'Second floor plan'), page(5, 'First floor plumbing')])).toBe(5)
  })
})
