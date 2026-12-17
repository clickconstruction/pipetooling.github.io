import { describe, expect, it } from 'vitest'
import {
  aiDue,
  aiFilters,
  aiTabs,
  canUseAiBoard,
  countFilters,
  describeBid,
  inFilter,
  matchesSearch,
  nextStep,
  onAiBoard,
  priority,
  orderRows,
  startingFilter,
} from './aiBoard'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { astraLine, type AstraFleet, type AstraRow } from './astraFleet'
import type { BidFlowFacts } from './bidFlow'
import type { GcPacket } from './gcPackets'
import { robotLine, type RobotLine } from './robotLine'
import { robotRowState, type RobotRowInput } from './robotRowState'

const open = {
  project_name: 'Example building',
  service_type_id: 'plumbing',
  twin_source_bid_id: null,
  adopted_into_bid_id: null,
  outcome: null,
  working_board_archived_at: null,
  bid_date_sent: null,
}
const today = '2026-12-17'
const line = (group: RobotLine['group'], press: RobotLine['press'] = null): RobotLine => ({
  group,
  press,
  tone: 'gray',
  head: 'Head.',
  line: 'Line.',
  bar: null,
})
const nothing: BidFlowFacts = {
  hasRfq: false,
  hasCounts: false,
  hasTakeoffLines: false,
  hasPriceAssignments: false,
  hasRoom: false,
}
const bid = (extra: Partial<BidWithBuilder> = {}) =>
  ({
    ...open,
    id: 'bid',
    bid_due_date: '2026-12-18',
    plans_link: 'https://example.com/plans.pdf',
    reviewed_at: null,
    ...extra,
  }) as BidWithBuilder
/** The line the real robot kernel writes for this bid. */
const robotFor = (b: BidWithBuilder, extra: Partial<RobotRowInput> = {}) =>
  robotLine({
    state: robotRowState({
      bid: b,
      serviceTypeName: 'Plumbing',
      twinBidNumber: null,
      run: null,
      openQuestions: 0,
      presence: null,
      ...extra,
    }),
    row: null,
    progress: null,
    beside: false,
    sent: !!b.bid_date_sent,
    fmtTime: (iso) => iso,
  })
const row = (
  b: BidWithBuilder,
  o: {
    facts?: BidFlowFacts
    questions?: number
    line?: RobotLine | null
    packets?: GcPacket[]
  } = {},
) =>
  describeBid(
    b,
    o.facts ?? nothing,
    false,
    o.questions ?? 0,
    o.line ?? null,
    today,
    o.packets,
  )
const packet = (
  name: string,
  sentOn: string | null,
  extra: Partial<GcPacket> = {},
): GcPacket => ({
  key: name,
  gcId: name,
  name,
  versions: [],
  sentOn,
  sentValue: null,
  outcome: null,
  ...extra,
})

describe('AI Bid Board', () => {
  it('requires both Counts and Pricing access', () => {
    for (const role of [
      'dev',
      'master_technician',
      'estimator',
      'assistant',
      'controller',
    ])
      expect(canUseAiBoard(role)).toBe(true)
    for (const role of [
      null,
      undefined,
      'primary',
      'superintendent',
      'subcontractor',
      'unknown',
    ])
      expect(canUseAiBoard(role)).toBe(false)
    expect(new Set(aiTabs).size).toBe(10)
  })
  it('keeps open people bids for the current trade only', () => {
    expect(onAiBoard(open, 'plumbing')).toBe(true)
    expect(onAiBoard(open, 'electrical')).toBe(false)
    for (const extra of [
      { twin_source_bid_id: 't' },
      { adopted_into_bid_id: 'b' },
      { working_board_archived_at: '2026-01-02' },
      { bid_date_sent: '2026-03-20' },
      { outcome: 'won' },
      { outcome: 'lost' },
      { outcome: 'started_or_complete' },
      { project_name: 'ZZ Test Example' },
    ]) {
      expect(onAiBoard({ ...open, ...extra }, 'plumbing')).toBe(false)
    }
  })
  it('puts questions and pending reviews ahead of date groups', () => {
    const day = '2026-12-17'
    expect(priority(null, day, 1)).toBe(0)
    expect(priority(day, day, 0, line('waits'))).toBe(0)
    expect(
      [day, '2026-12-18', '2026-12-11', null].map((d) => priority(d, day, 0)),
    ).toEqual([1, 2, 3, 4])
    const rows = [
      { group: 3, sortKey: '2026-11', name: 'a' },
      { group: 3, sortKey: '2026-12', name: 'b' },
      { group: 0, sortKey: '2027-01', name: 'c' },
    ]
    expect(rows.sort(orderRows).map((r) => r.name)).toEqual(['c', 'b', 'a'])
  })
  it('shows only recorded facts, leaving unavailable information unknown', () => {
    const b = {
      ...open,
      bid_number: 'B77',
      bid_value: 1500,
      reviewed_at: null,
    } as BidWithBuilder
    const row = describeBid(b, undefined, false, 0, null, '2026-12-17')
    expect(row.number).toBe('b77')
    expect(row.signals.pricing).toBe(true)
    expect(row.signals.counts).toBeUndefined()
    expect(row.signals['cover-letter']).toBeUndefined()
    expect(row.flow.loading).toBe(true)
  })

  describe('Needs your attention', () => {
    it('holds a bid the robot cannot start, whatever its date', () => {
      const b = bid({ plans_link: null })
      expect(robotFor(b)?.press?.key).toBe('needs')
      for (const bid_due_date of [null, today, '2026-12-18', '2026-11-02'])
        expect(row({ ...b, bid_due_date }, { line: robotFor(b) }).group).toBe(0)
    })
    it('leaves out a bid in line and a trade no robot bids', () => {
      const b = bid()
      expect(robotFor(b)?.group).toBe('none')
      expect(row(b, { line: robotFor(b) }).group).toBe(2)
      const other = robotFor(b, { serviceTypeName: 'Electrical' })
      expect(other?.group).toBe('none')
      expect(row(b, { line: other }).group).toBe(2)
    })
    it('leaves out a sealed price unless a question is open', () => {
      const b = bid()
      const sealed = robotFor(b, {
        run: {
          status: 'locked',
          created_at: '',
          locked_at: null,
          scored_at: null,
          delta_pct: null,
          shadow_bid_number: null,
          requested_by_name: null,
          teacher_name: null,
        },
      })
      expect(sealed?.group).toBe('blind')
      expect(row(b, { line: sealed }).group).toBe(2)
      expect(row(b, { line: sealed, questions: 1 }).group).toBe(0)
    })
  })

  describe('the next step', () => {
    it('asks the open question first', () => {
      const b = bid({ plans_link: null })
      expect(row(b, { questions: 1, line: robotFor(b) }).next).toEqual({
        label: 'Answer 1 question',
        door: { kind: 'robot-needs' },
        why: 'The robot asked 1 question',
      })
      expect(row(b, { questions: 2 }).next.label).toBe('Answer 2 questions')
    })
    it('then names what stops the robot', () => {
      const none = bid({ plans_link: null, bid_due_date: null })
      expect(row(none, { line: robotFor(none) }).next).toEqual({
        label: 'Add plans',
        door: { kind: 'edit', focus: 'plansLink' },
        why: 'No plans linked, so the robot cannot start',
      })
      const tooling = bid({ plans_link: null, count_tooling_link: 'set' })
      expect(row(tooling, { line: robotFor(tooling) }).next.why).toBe(
        'Job Plans is empty, so the robot cannot start',
      )
      const shut = bid({
        plans_robot_readable: false,
        plans_robot_probe_note: '403',
      })
      expect(row(shut, { line: robotFor(shut) }).next).toEqual({
        label: 'Fix access',
        door: { kind: 'robot-needs' },
        why: 'Plans aren’t shared with the robots, so the robot cannot start',
      })
    })
    it('then says what Astra waits for in its own words, an answer unlike a draft', () => {
      const fleet = {
        checker: 'enabled',
        checkedAt: null,
        asOf: '2026-12-17T15:00:00Z',
        busy: false,
        queued: 0,
        blocked: 0,
        review: 0,
        recovery: 0,
        rows: [],
      } as AstraFleet
      const ask = (extra: Partial<AstraRow>) =>
        row(bid(), {
          line: astraLine(fleet, {
            id: 'bid',
            mine: true,
            state: 'review',
            step: null,
            updated: null,
            position: null,
            queuedAt: null,
            answered: false,
            ...extra,
          }),
        })
      expect(ask({ state: 'waiting' }).next).toEqual({
        label: 'Answer Astra',
        door: { kind: 'robot-status' },
        why: 'Astra has a question for you',
      })
      expect(ask({}).next.label).toBe('Check the count')
      expect(ask({ priced: true }).next.label).toBe('Check the bid')
      expect(ask({ hidden: true }).next.label).toBe('Open Astra')
      const labels = (
        ['waiting', 'review', 'stale', 'held', 'reassigned'] as const
      ).map((state) => ask({ state }))
      expect(labels.every((r) => r.group === 0 && !!r.next.why)).toBe(true)
      expect(new Set(labels.map((r) => r.next.label)).size).toBe(5)
      // Someone else's draft is theirs to check. The bid's own step shows.
      const theirs = ask({ mine: false })
      expect(theirs.group).toBe(2)
      expect(theirs.next.label).toBe('Send RFQ')
    })
    it('opens Counts for fixtures that wait on a check', () => {
      const waits = line('waits', { key: 'check', label: 'Check them' })
      expect(row(bid(), { line: waits }).next).toMatchObject({
        label: 'Check the fixtures',
        door: { kind: 'tab', tab: 'counts' },
        why: 'Line.',
      })
    })
    it('asks for plans before an RFQ when a Drive folder is all there is', () => {
      const b = bid({ plans_link: null, drive_link: 'folder' })
      expect(row(b).flow.next?.key).toBe('rfq')
      expect(row(b).next).toMatchObject({
        label: 'Add plans',
        door: { kind: 'edit', focus: 'plansLink' },
      })
      // Counted from a paper set: the work is past its plans.
      expect(
        row(b, { facts: { ...nothing, hasCounts: true } }).next.label,
      ).toBe('Open Takeoffs')
    })
    it('names the step of the bid, not its date, and opens that tab', () => {
      for (const bid_due_date of [null, '2026-11-02', '2026-12-18'])
        expect(
          row(bid({ bid_due_date }), { facts: { ...nothing, hasRfq: true } })
            .next,
        ).toMatchObject({ label: 'Link CountTooling' })
      const counted = row(
        bid({ count_tooling_link: 'set', bid_due_date: null }),
      )
      expect(counted.next).toEqual({
        label: 'Open Counts',
        door: {
          kind: 'tab',
          tab: 'counts',
          target: counted.flow.next?.target,
        },
        why: null,
      })
    })
    it('asks for the price before the review, the letter or the send', () => {
      const b = bid({ bid_submission_link: 'file' })
      expect(row(b).flow.next?.key).toBe('sent')
      expect(row(b).next).toMatchObject({
        label: 'Check price',
        door: { kind: 'tab', tab: 'pricing' },
      })
      expect(row({ ...b, bid_value: 1500 }).next.label).toBe('Send bid')
    })
    it('confirms a missing or past deadline only when nothing else is left', () => {
      const b = bid({ bid_due_date: null })
      const flow = { ...row(b).flow, next: null }
      const left = (bid_due_date: string | null) =>
        nextStep({
          bid: { ...b, bid_due_date },
          flow,
          hasPlans: true,
          questions: 0,
          line: null,
          today,
        })
      expect(left(null)).toMatchObject({
        label: 'Confirm deadline',
        door: { kind: 'edit', focus: 'dueDate' },
      })
      expect(left('2026-11-02').label).toBe('Confirm deadline')
      expect(left('2026-12-18').door).toEqual({ kind: 'details' })
    })
    it('opens the details while the progress is still being read', () => {
      expect(
        describeBid(bid(), undefined, false, 0, null, today).next,
      ).toEqual({
        label: 'Check progress',
        door: { kind: 'details' },
        why: null,
      })
    })
    it('says why when the steps could not be read', () => {
      expect(
        describeBid(bid(), undefined, false, 0, null, today, undefined, true).next,
      ).toEqual({
        label: 'Check progress',
        door: { kind: 'details' },
        why: 'Its steps could not be read',
      })
    })
  })

  describe('a bid sent to one GC and owed to another', () => {
    const sent = bid({ bid_date_sent: '2026-12-10' })
    const owed = [packet('First', '2026-12-10'), packet('Second', null)]
    it('stays until its last letter is out, as in Human', () => {
      expect(onAiBoard(sent, 'plumbing', owed)).toBe(true)
      // The archive takes only an unsent bid off the board.
      expect(
        onAiBoard({ ...sent, working_board_archived_at: 'x' }, 'plumbing', owed),
      ).toBe(true)
      expect(onAiBoard(sent, 'electrical', owed)).toBe(false)
      expect(onAiBoard({ ...sent, outcome: 'lost' }, 'plumbing', owed)).toBe(
        false,
      )
      for (const second of [
        packet('Second', '2026-12-11'),
        packet('Second', null, { sharedLetter: true }),
        packet('Second', null, { outcome: 'lost' }),
      ])
        expect(onAiBoard(sent, 'plumbing', [owed[0]!, second])).toBe(false)
    })
    it('says which letter is owed, and a robot that cannot start no longer matters', () => {
      const b = { ...sent, plans_link: null }
      const r = row(b, { line: robotFor(b), packets: owed })
      expect(r.next).toMatchObject({
        label: 'Submit letter',
        door: { kind: 'tab', tab: 'cover-letter' },
        why: 'Sent to 1 of 2 GCs',
      })
      expect(r.group).toBe(2)
      expect(r.line).toBeNull()
    })
  })

  describe('when it is due', () => {
    const due = (bid_due_date: string | null, bid_due_time: string | null = null) =>
      aiDue({ bid_due_date, bid_due_time }, today)
    it('says how late a bid is', () => {
      expect(due('2026-11-02', '14:00')).toEqual({
        tone: 'late',
        words: '45 days past due',
        day: 'Mon, Nov 2',
      })
      expect(due('2026-12-16').words).toBe('1 day past due')
      expect(due('2025-12-17')).toMatchObject({
        words: '365 days past due',
        day: 'Dec 17, 2025',
      })
    })
    it('names today and tomorrow, with the hour', () => {
      expect(due('2026-12-17', '09:30:00')).toEqual({
        tone: 'soon',
        words: 'Due today, 9:30 AM',
        day: 'Thu, Dec 17',
      })
      expect(due('2026-12-18')).toMatchObject({ tone: 'soon', words: 'Due tomorrow' })
      expect(due('2026-12-18', '14:00').words).toBe('Due tomorrow, 2:00 PM')
    })
    it('counts the days to a later date and keeps the day itself', () => {
      expect(due('2026-12-23', '14:00')).toEqual({
        tone: 'later',
        words: 'Due in 6 days',
        day: 'Wed, Dec 23, 2:00 PM',
      })
      expect(due('2027-01-01').day).toBe('Jan 1, 2027')
    })
    it('says a missing date', () => {
      for (const none of [null, '', 'soon'])
        expect(due(none)).toEqual({ tone: 'none', words: 'No due date', day: null })
    })
  })

  describe('what the list shows of a bid', () => {
    const b = bid({
      bid_number: '204',
      project_name: 'Harbor View Offices',
      address: '1200 Example St., Sampletown, TX 78000',
      bid_value: 48200,
      bids_gc_builders: { name: 'Ridgeway Builders' } as BidWithBuilder['bids_gc_builders'],
      estimator: { id: 'c', name: 'Chris', email: '' },
    })
    it('has the GC, the amount and the address', () => {
      expect(row(b)).toMatchObject({
        builder: 'Ridgeway Builders',
        amount: 48200,
        address: '1200 Example St., Sampletown, TX',
      })
      expect(row({ ...b, bid_value: 0 }).amount).toBeNull()
      expect(row({ ...b, bid_value: null, address: null })).toMatchObject({
        amount: null,
        address: '',
      })
    })
    it('finds a bid by its address, its GC, its number and its estimator', () => {
      for (const found of [
        '1200 example',
        '1200 Example St Sampletown',
        'Example St., Sampletown',
        '78000',
        'ridgeway',
        'b204',
        '#204',
        'harbor chris',
        '',
        '   ',
      ])
        expect(matchesSearch(row(b), found), found).toBe(true)
      for (const missed of ['1300 example', 'harbor pat', 'null'])
        expect(matchesSearch(row(b), missed), missed).toBe(false)
      expect(matchesSearch(row({ ...b, address: null }), 'null')).toBe(false)
    })
  })

  describe('the filters', () => {
    const noPlans = bid({ id: 'stopped', plans_link: null })
    const rows = [
      row(noPlans, { line: robotFor(noPlans) }),
      row(bid({ id: 'asked', bid_due_date: '2026-11-02' }), { questions: 2 }),
      row(bid({ id: 'working' }), { line: line('working') }),
      row(bid({ id: 'late', bid_due_date: '2026-12-16' }), { line: line('blind') }),
      row(bid({ id: 'later', bid_due_date: null })),
    ]
    const mine = (b: BidWithBuilder) => b.id === 'late' || b.id === 'later'
    const ids = (filter: (typeof aiFilters)[number]) =>
      rows.filter((r) => inFilter(r, filter, mine)).map((r) => r.bid.id)
    it('each keeps its own bids', () => {
      expect(ids('all')).toHaveLength(5)
      expect(ids('needs')).toEqual(['stopped', 'asked'])
      expect(ids('working')).toEqual(['working'])
      // A late bid that also needs someone is late all the same.
      expect(ids('late')).toEqual(['asked', 'late'])
      expect(ids('mine')).toEqual(['late', 'later'])
    })
    it('Needs you holds exactly the first group: the robot cannot start, or a question. Never a sealed price', () => {
      for (const r of rows)
        expect(inFilter(r, 'needs', mine)).toBe(r.group === 0)
    })
    it('counts what each would show', () => {
      const counts = countFilters(rows, mine)
      expect(counts).toEqual({ all: 5, needs: 2, working: 1, late: 2, mine: 2 })
      for (const f of aiFilters) expect(counts[f]).toBe(ids(f).length)
      expect(countFilters([], mine).all).toBe(0)
    })
    it('starts an estimator on their own bids and everyone else on all of them', () => {
      expect(startingFilter('estimator')).toBe('mine')
      for (const role of ['dev', 'master_technician', 'assistant', 'controller', null])
        expect(startingFilter(role)).toBe('all')
    })
  })
})
