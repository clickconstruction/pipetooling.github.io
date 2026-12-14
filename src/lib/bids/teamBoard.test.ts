import { describe, expect, it } from 'vitest'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { deriveBidFlow } from './bidFlow'
import type { GcPacket } from './gcPackets'
import { canTryTeamBoard, plumbingFloorPage, readTrial, teamTask, type Trial } from './teamBoard'

const today = '2026-12-14'
const now = today + 'T15:00:00Z'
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

describe('Team board spike', () => {
  it('keeps the trial within supported board roles', () => {
    for (const role of ['dev', 'estimator', 'controller', 'assistant', 'master_technician'])
      expect(canTryTeamBoard(role)).toBe(true)
    for (const role of [null, 'superintendent', 'primary', 'helper', 'subcontractor'])
      expect(canTryTeamBoard(role)).toBe(false)
  })
  it('suggests evaluation only after facts arrive and before estimating starts', () => {
    const check = (flow: ReturnType<typeof deriveBidFlow>) => teamTask(draft, 'unsent', flow, [], trial, today, now)
    expect(check(deriveBidFlow(draft)).decide).toBe(false)
    expect(check(deriveBidFlow(draft, facts)).action).toBe('Go/no-go')
    expect(check(deriveBidFlow(draft, { ...facts, hasCounts: true })).decide).toBe(false)
  })
  it('keeps a deadline visible through a wait, Go advances and Pass is reversible', () => {
    const flow = deriveBidFlow(draft, facts)
    expect(teamTask(draft, 'unsent', flow, [], { ...trial, decision: 'go' }, today, now)).toMatchObject({
      group: 'today',
      action: 'Send RFQ',
      wait: trial.wait,
    })
    expect(teamTask(draft, 'unsent', flow, [], { ...trial, decision: 'pass' }, today, now)).toMatchObject({
      active: false,
      group: 'pass',
    })
    expect(teamTask({ ...draft, bid_due_date: null }, 'unsent', flow, [], trial, '2026-12-18', now).group).toBe('check')
  })
  it('drops stale personal state on send and respects builder and bid dates', () => {
    const task = (b: BidWithBuilder) =>
      teamTask(b, 'pending', deriveBidFlow(b, facts), [], { ...trial, decision: 'pass' }, today, now, '2026-12-21')
    expect(task(sent)).toMatchObject({ wait: undefined, group: 'later', active: false })
    expect(task({ ...sent, next_followup_on: today })).toMatchObject({ group: 'calls', active: true })
  })
  it('keeps a real unsent letter on the deadline, excluding shared and closed packets', () => {
    const task = (p: GcPacket) =>
      teamTask(sent, 'pending', deriveBidFlow(sent, facts), [packet('First', today), p], trial, today, now)
    expect(task(packet('Second', null))).toMatchObject({ group: 'today', action: 'Submit letter', sent: 1, total: 2 })
    expect(task(packet('Second', null, true)).partial).toBe(false)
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
