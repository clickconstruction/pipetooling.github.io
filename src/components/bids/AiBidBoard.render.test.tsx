// @vitest-environment jsdom
/**
 * AI mode's next step (punch list #517, PR 1): the button says one thing and a press opens that thing.
 * Which step a bid gets is `lib/bids/aiBoard`, pinned by its own test. This pins the doors, and what the board
 * says of a read that failed (PR 2), whose words are `lib/bids/aiBoardReads`. The filters, the search and what a row
 * shows (PR 5) are pinned here too; their rules are `lib/bids/aiBoard`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { BidFlowFacts } from '../../lib/bids/bidFlow'
import type { GcPacket } from '../../lib/bids/gcPackets'
import type { RobotLine } from '../../lib/bids/robotLine'
import type { RobotRowInput } from '../../lib/bids/robotRowState'
import type { AiReads, ReadState } from '../../lib/bids/aiBoardReads'

const facts: BidFlowFacts = { hasRfq: false, hasCounts: false, hasTakeoffLines: false, hasPriceAssignments: false, hasRoom: false }
const flow = vi.hoisted(() => ({ read: 'read' as unknown, generations: [] as number[] }))
vi.mock('../../hooks/useBidFlowFacts', () => ({
  useBidFlowFacts: (ids: string[], generation: number) => {
    flow.generations.push(generation)
    return { factsByBid: flow.read === 'read' ? Object.fromEntries(ids.map((id) => [id, facts])) : {}, loading: false, read: flow.read }
  },
}))
const auth = vi.hoisted(() => () => ({ user: { id: 'me' }, role: 'estimator' }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: auth, useOptionalAuth: auth }))
vi.mock('../../lib/navClickTelemetry', () => ({ recordNavClick: vi.fn() }))
const land = vi.hoisted(() => vi.fn())
vi.mock('../../lib/bids/bidFlowLanding', () => ({ landOnBidFlowTarget: land }))

import { useState, type ComponentProps } from 'react'
import { stubWindowWidth } from '../../test/phoneWidth'
import type { AiFilter } from '../../lib/bids/aiBoard'
import { emptyAiListPlace } from '../../lib/bids/aiModePlace'
import { isBodyScrollLockHeld } from '../../lib/bodyScrollLock'
import { AiBidBoard } from './AiBidBoard'

/** The page keeps the list's place, so the tests keep it the same way. */
type KeptProps = Omit<ComponentProps<typeof AiBidBoard>, 'place' | 'setPlace' | 'start' | 'isMine' | 'details' | 'showDetails'> & { start?: AiFilter; isMine?: (b: BidWithBuilder) => boolean }
function Kept({ start = 'all', isMine = () => false, ...props }: KeptProps) {
  const [place, setPlace] = useState(() => emptyAiListPlace('trade'))
  const [details, showDetails] = useState<string | null>(null)
  return <AiBidBoard {...props} start={start} isMine={isMine} place={place} setPlace={setPlace} details={details} showDetails={showDetails} />
}

const bid = (id: string, extra: Partial<BidWithBuilder> = {}) =>
  ({
    id, project_name: id, service_type_id: 'trade', outcome: null, bid_date_sent: null, bid_due_date: null,
    plans_link: 'set', estimator: null, customers: null, bids_gc_builders: null, ...extra,
  }) as BidWithBuilder
const line = (extra: Partial<RobotLine>): RobotLine => ({ group: 'none', tone: 'gray', head: 'Head.', line: 'Line.', press: null, bar: null, ...extra })
const packet = (name: string, sentOn: string | null): GcPacket => ({ key: name, gcId: name, name, versions: [], sentOn, sentValue: null, outcome: null })

type PageReads = Omit<AiReads, 'progress'>
const allRead: PageReads = { questions: 'read', work: 'read', astra: 'read' }
function board(b: BidWithBuilder, o: { line?: RobotLine; questions?: number; packets?: GcPacket[]; reads?: Partial<PageReads> } = {}) {
  const doors = { open: vi.fn(), edit: vi.fn(), needs: vi.fn(), status: vi.fn(), refresh: vi.fn(), readAgain: vi.fn() }
  const draw = (reads: Partial<PageReads> = {}) => (
    <Kept
      bids={[b]} trade="trade" sets={new Map()} packets={o.packets ? { [b.id]: o.packets } : {}} openBidId={null} landOn={null} landing={0}
      open={doors.open} edit={doors.edit} refresh={doors.refresh}
      reads={{ ...allRead, ...reads }} readAgain={doors.readAgain}
      robot={{
        twinBidBySourceId: new Map(),
        inputFor: () => ({ bid: b, serviceTypeName: 'Plumbing', twinBidNumber: null, run: null, presence: null, openQuestions: o.questions ?? 0 }) as RobotRowInput,
        lineFor: () => o.line ?? null,
        onOpenStatus: doors.status, onOpenNeeds: doors.needs, onOpenTwinBid: vi.fn(),
      }}
    />
  )
  const { rerender } = render(draw(o.reads))
  return { ...doors, reread: (reads: Partial<PageReads>) => rerender(draw(reads)) }
}
const lost = (): ReadState => ({ kind: 'network', message: 'offline' })
const refused = (what: string): ReadState => ({ kind: 'server', message: `You don't have access to this ${what}.` })
/** The words of one filter's button, its count among them when the board knows it. */
const chip = (name: string) => within(screen.getByRole('group', { name: 'Filter bids' })).getByRole('button', { name: new RegExp(`^${name}`) })
const next = (label: string, name: string) => screen.getByRole('button', { name: `${label} for ${name}` })

beforeEach(() => stubWindowWidth(1280))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  land.mockClear()
  flow.read = 'read'
  flow.generations = []
})

describe('AI mode · the next step opens the thing it names', () => {
  it('Add plans opens the edit window on the plans field', () => {
    const b = bid('Harbor View', { plans_link: null })
    const doors = board(b, { line: line({ press: { key: 'needs', label: 'See what it needs' } }) })
    expect(screen.getByText('Needs your attention · 1')).toBeTruthy()
    expect(screen.getAllByText('No plans linked, so the robot cannot start').length).toBe(2)
    fireEvent.click(next('Add plans', 'Harbor View'))
    expect(doors.edit).toHaveBeenCalledWith(b, { focus: 'plansLink' })
    expect(doors.open).not.toHaveBeenCalled()
  })

  it('an open question opens the questions, from the list and from the details', () => {
    const b = bid('Copper Kettle')
    const doors = board(b, { questions: 2 })
    fireEvent.click(next('Answer 2 questions', 'Copper Kettle'))
    fireEvent.click(within(screen.getByRole('complementary')).getByRole('button', { name: 'Answer 2 questions' }))
    expect(doors.needs.mock.calls).toEqual([[b], [b]])
  })

  it('what Astra waits for opens its own sheet', () => {
    const b = bid('Maple Street')
    const doors = board(b, { line: line({ group: 'waits', asks: { label: 'Check the count', why: 'It is ready' } }) })
    fireEvent.click(next('Check the count', 'Maple Street'))
    expect(doors.status).toHaveBeenCalledWith(b)
  })

  it('a step with a tab opens that tab and lands on its field', () => {
    const b = bid('Elm Park', { count_tooling_link: 'set' })
    const doors = board(b)
    expect(screen.getByText('No due date · 1')).toBeTruthy()
    fireEvent.click(next('Open Counts', 'Elm Park'))
    expect(doors.open).toHaveBeenCalledWith(b, 'counts')
    expect(land).toHaveBeenCalledWith(['counts-import-text', 'counts-import-tooling'])
  })

  it('a letter still owed keeps a sent bid here and opens the Cover Letter', () => {
    const b = bid('Pine Hall', { bid_date_sent: '2026-12-01' })
    const doors = board(b, { packets: [packet('First', '2026-12-01'), packet('Second', null)] })
    expect(screen.getByText('1 open bid')).toBeTruthy()
    fireEvent.click(next('Submit letter', 'Pine Hall'))
    expect(doors.open).toHaveBeenCalledWith(b, 'cover-letter')
  })
})

describe('AI mode · a read that failed', () => {
  const stopped = { line: line({ press: { key: 'needs', label: 'See what it needs' } }) }

  it('prints the count when every read behind it answered', () => {
    board(bid('Harbor View'), stopped)
    expect(chip('Needs you').textContent).toBe('Needs you 1')
    expect(screen.queryByTestId('ai-board-failed-reads')).toBeNull()
  })

  it('names the questions it could not read, offers Retry and prints no count of who needs you', () => {
    const doors = board(bid('Harbor View'), { ...stopped, reads: { questions: lost() } })
    const box = within(screen.getByTestId('ai-board-failed-reads'))
    expect(box.getByText('The robot’s questions could not be read.')).toBeTruthy()
    expect(box.getByText(/Some bids that need you may be missing here\./)).toBeTruthy()
    expect(box.getByText(/The connection was lost\./)).toBeTruthy()
    expect(chip('Needs you').textContent?.trim()).toBe('Needs you')
    expect(screen.getByRole('heading', { name: 'Needs your attention' })).toBeTruthy()
    fireEvent.click(box.getByRole('button', { name: 'Retry' }))
    expect(doors.readAgain.mock.calls).toEqual([['questions']])
    expect(box.getByText('Trying again…')).toBeTruthy()
    expect(box.queryByRole('button', { name: 'Retry' })).toBeNull()
    // The same read fails once more, so the press comes back.
    doors.reread({ questions: lost() })
    expect(box.getByRole('button', { name: 'Retry' })).toBeTruthy()
    doors.reread({})
    expect(screen.queryByTestId('ai-board-failed-reads')).toBeNull()
    expect(chip('Needs you').textContent).toBe('Needs you 1')
  })

  it('a refusal shows its reason and no Retry', () => {
    board(bid('Harbor View'), { reads: { astra: refused('astra workload') } })
    const box = within(screen.getByTestId('ai-board-failed-reads'))
    expect(box.getByText('Astra’s work could not be read.')).toBeTruthy()
    expect(box.getByText("You don't have access to this astra workload.")).toBeTruthy()
    expect(box.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it('steps it could not read say why on the row, keep the count and read again on Retry', () => {
    flow.read = lost()
    const doors = board(bid('Harbor View', { bid_due_date: '2999-01-01' }))
    expect(screen.getByText('The steps on file could not be read.')).toBeTruthy()
    expect(next('Check progress', 'Harbor View')).toBeTruthy()
    expect(screen.getAllByText('Its steps could not be read').length).toBe(2)
    expect(chip('Needs you').textContent).toBe('Needs you 0')
    const last = () => flow.generations[flow.generations.length - 1]!
    const before = last()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(last()).toBe(before + 1)
    expect(doors.readAgain).not.toHaveBeenCalled()
  })

  it('says it is still checking before the first answer, never 0', () => {
    board(bid('Harbor View'), { reads: { questions: 'reading' } })
    expect(screen.getByText(/Checking what needs you…/)).toBeTruthy()
    expect(chip('Needs you').textContent?.trim()).toBe('Needs you')
  })
})

describe('AI mode · keeping your place', () => {
  const props = (open: string | null, landOn: string | null = null, landing = 0) => (
    <Kept
      bids={[bid('Elm Park'), bid('Harbor View'), bid('Maple Street')]} trade="trade" sets={new Map()} packets={{}}
      openBidId={open} landOn={landOn} landing={landing} open={vi.fn()} edit={vi.fn()} refresh={vi.fn()} reads={allRead} readAgain={vi.fn()}
      robot={{
        twinBidBySourceId: new Map(), lineFor: () => null, onOpenStatus: vi.fn(), onOpenNeeds: vi.fn(), onOpenTwinBid: vi.fn(),
        inputFor: (b) => ({ bid: b, serviceTypeName: 'Plumbing', twinBidNumber: null, run: null, presence: null, openQuestions: 0 }) as RobotRowInput,
      }}
    />
  )
  const region = () => screen.getByLabelText('AI bid board')
  const picked = () => region().querySelector('.aiJob[data-selected="true"]')?.id

  it('stays drawn under an open bid, so the page keeps its length, and gives the focus back to the press', () => {
    const { rerender } = render(props(null))
    const press = region().querySelector<HTMLElement>('[id="ai-board-row-Maple Street"] [data-bid-action="AiBoard/counts"]')!
    fireEvent.click(press)
    rerender(props('Maple Street'))
    expect(region().hidden).toBe(false)
    expect(region().style.visibility).toBe('hidden')
    rerender(props(null))
    expect(region().style.visibility).toBe('')
    expect(document.activeElement).toBe(press)
  })

  it('focuses the bid’s row when no press on the board opened it, as after a reload', () => {
    const { rerender } = render(props('Harbor View'))
    rerender(props(null))
    expect(document.activeElement).toBe(document.getElementById('ai-board-row-Harbor View')!.querySelector('button'))
    expect(picked()).toBe('ai-board-row-Harbor View')
  })

  it('a link picks its bid, and clears a search that hides it', () => {
    const { rerender } = render(props(null))
    const box = screen.getByRole('searchbox') as HTMLInputElement
    fireEvent.change(box, { target: { value: 'elm' } })
    expect(screen.queryByText('Maple Street')).toBeNull()
    rerender(props(null, 'Maple Street', 1))
    expect(picked()).toBe('ai-board-row-Maple Street')
    expect(box.value).toBe('')
    // The ring fades and the reader picks another: the link does not pull them back.
    fireEvent.click(document.getElementById('ai-board-row-Elm Park')!.querySelector('button')!)
    rerender(props(null, null, 1))
    expect(picked()).toBe('ai-board-row-Elm Park')
  })
})

describe('AI mode · a bid’s details on a phone', () => {
  const opened = vi.fn()
  const page = (open: string | null = null) => (
    <Kept
      bids={[bid('Elm Park'), bid('Harbor View'), bid('Maple Street')]} trade="trade" sets={new Map()} packets={{}}
      openBidId={open} landOn={null} landing={0} open={opened} edit={vi.fn()} refresh={vi.fn()} reads={allRead} readAgain={vi.fn()}
      robot={{
        twinBidBySourceId: new Map(), lineFor: () => null, onOpenStatus: vi.fn(), onOpenNeeds: vi.fn(), onOpenTwinBid: vi.fn(),
        inputFor: (b) => ({ bid: b, serviceTypeName: 'Plumbing', twinBidNumber: null, run: null, presence: null, openQuestions: 0 }) as RobotRowInput,
      }}
    />
  )
  const row = (name: string) => document.getElementById(`ai-board-row-${name}`)!
  const nameOf = (name: string) => row(name).querySelector<HTMLButtonElement>('.aiName')!
  const sheet = () => screen.queryByRole('dialog')
  const marked = () => [...document.querySelectorAll('.aiJob[data-selected="true"]')].map((e) => e.id)
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    stubWindowWidth(375)
  })

  it('shows the list alone, with no bid marked, until a press on one', () => {
    render(page())
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(sheet()).toBeNull()
    expect(marked()).toEqual([])
    fireEvent.click(nameOf('Maple Street'))
    expect(sheet()!.getAttribute('aria-label')).toBe('Details · Maple Street')
    expect(document.activeElement).toBe(within(sheet()!).getByRole('button', { name: 'Close' }))
    expect(isBodyScrollLockHeld()).toBe(true)
  })

  it.each([
    ['Close', () => fireEvent.click(within(sheet()!).getByRole('button', { name: 'Close' }))],
    ['Escape', () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' })],
    ['a press beside it', () => fireEvent.click(sheet()!.parentElement!)],
  ])('%s closes it, and the focus goes back to the row', (_way, leave) => {
    render(page())
    fireEvent.click(nameOf('Maple Street'))
    leave()
    expect(sheet()).toBeNull()
    expect(document.activeElement).toBe(nameOf('Maple Street'))
    expect(marked()).toEqual(['ai-board-row-Maple Street'])
    expect(isBodyScrollLockHeld()).toBe(false)
  })

  it('a press inside it does not close it', () => {
    render(page())
    fireEvent.click(nameOf('Maple Street'))
    fireEvent.click(within(sheet()!).getByRole('heading', { name: 'Maple Street' }))
    expect(sheet()).toBeTruthy()
  })

  it('Next bid moves it along, and closing goes back to the bid it showed last', () => {
    render(page())
    fireEvent.click(nameOf('Elm Park'))
    fireEvent.click(within(sheet()!).getByRole('button', { name: /^Next bid/ }))
    expect(sheet()!.getAttribute('aria-label')).toBe('Details · Harbor View')
    fireEvent.click(within(sheet()!).getByRole('button', { name: 'Close' }))
    expect(document.activeElement).toBe(nameOf('Harbor View'))
  })

  it('stays under a bid opened from it, leaves that bid the keys, and takes the focus back', () => {
    const { rerender } = render(page())
    fireEvent.click(nameOf('Maple Street'))
    const press = within(sheet()!).getByRole('button', { name: /^Open Counts for Maple Street/ })
    fireEvent.click(press)
    expect(opened).toHaveBeenCalledWith(expect.objectContaining({ id: 'Maple Street' }), 'counts')
    rerender(page('Maple Street'))
    const shade = document.querySelector<HTMLElement>('.aiShade')!
    expect(shade.style.visibility).toBe('hidden')
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(document.querySelector('.aiShade')).toBe(shade)
    rerender(page())
    expect(shade.style.visibility).toBe('')
    expect(document.activeElement).toBe(press)
    fireEvent.keyDown(press, { key: 'Escape' })
    expect(sheet()).toBeNull()
    expect(document.activeElement).toBe(nameOf('Maple Street'))
  })

  it('opens no sheet at a desk, where the details stand beside the list', () => {
    stubWindowWidth(1280)
    render(page())
    fireEvent.click(nameOf('Maple Street'))
    expect(sheet()).toBeNull()
    expect(within(screen.getByRole('complementary')).getByRole('heading', { name: 'Maple Street' })).toBeTruthy()
  })
})

describe('AI mode · the list and its filters', () => {
  const opened = vi.fn()
  const list = [
    bid('Harbor View', {
      bid_number: '101', bid_due_date: '2000-01-01', bid_value: 48200.5, address: '1200 Example St., Sampletown, TX 78000',
      bids_gc_builders: { name: 'Ridgeway Builders' } as BidWithBuilder['bids_gc_builders'],
    }),
    bid('Copper Kettle', { plans_link: null }),
    bid('Elm Park', { estimator: { id: 'sam', name: 'Sam', email: '' } }),
  ]
  const lines: Record<string, RobotLine> = {
    'Copper Kettle': line({ press: { key: 'needs', label: 'See what it needs' } }),
    'Elm Park': line({ group: 'working' }),
  }
  const draw = (o: Partial<KeptProps> = {}) =>
    render(
      <Kept
        bids={list} trade="trade" sets={new Map()} packets={{}} openBidId={null} landOn={null} landing={0}
        open={opened} edit={vi.fn()} refresh={vi.fn()} reads={allRead} readAgain={vi.fn()} isMine={(b) => b.id === 'Elm Park'}
        robot={{
          twinBidBySourceId: new Map(), lineFor: (b) => lines[b.id] ?? null, onOpenStatus: vi.fn(), onOpenNeeds: vi.fn(), onOpenTwinBid: vi.fn(),
          inputFor: (b) => ({ bid: b, serviceTypeName: 'Plumbing', twinBidNumber: null, run: null, presence: null, openQuestions: 0 }) as RobotRowInput,
        }}
        {...o}
      />,
    )
  const names = () => [...document.querySelectorAll('.aiJob .aiName > b')].map((e) => e.textContent)
  const rowOf = (name: string) => within(document.getElementById(`ai-board-row-${name}`)!)

  it('says what the mode is for, and each filter has its count', () => {
    draw()
    expect(screen.getByText(/Open bids, with what needs you first\./)).toBeTruthy()
    const all = within(screen.getByRole('group', { name: 'Filter bids' })).getAllByRole('button')
    expect(all.map((b) => b.textContent)).toEqual(['All 3', 'Needs you 1', 'Robot working 1', 'Past due 1', 'My bids 1'])
    expect(all.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false', 'false'])
    expect(screen.getByText('3 open bids')).toBeTruthy()
  })

  it.each([
    ['Needs you', 'Copper Kettle'],
    ['Robot working', 'Elm Park'],
    ['Past due', 'Harbor View'],
    ['My bids', 'Elm Park'],
  ])('%s keeps its own bids, and the count at the top follows', (name, kept) => {
    draw()
    fireEvent.click(chip(name))
    expect(names()).toEqual([kept])
    expect(chip(name).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('1 of 3 open bids')).toBeTruthy()
    fireEvent.click(chip('All'))
    expect(names()).toHaveLength(3)
  })

  it('a count is what a press would show: the search and the estimator narrow it first', () => {
    draw()
    fireEvent.change(screen.getByLabelText('Estimator'), { target: { value: 'Sam' } })
    expect(chip('All').textContent).toBe('All 1')
    expect(chip('Past due').textContent).toBe('Past due 0')
    expect(chip('My bids').textContent).toBe('My bids 1')
  })

  it('finds a bid by its address', () => {
    draw()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '1200 example st sampletown' } })
    expect(names()).toEqual(['Harbor View'])
  })

  it('a row has the GC, the address, how late it is and its amount with small cents', () => {
    draw()
    const row = rowOf('Harbor View')
    expect(row.getByText('b101 · Ridgeway Builders · Unassigned')).toBeTruthy()
    expect(row.getByText('1200 Example St., Sampletown, TX')).toBeTruthy()
    expect(row.getByText(/^[\d,]+ days past due$/).getAttribute('data-tone')).toBe('late')
    expect(row.getByText('Jan 1, 2000')).toBeTruthy()
    expect(row.getByText('.50').hasAttribute('data-cents')).toBe(true)
    expect(rowOf('Elm Park').getByText('No amount yet')).toBeTruthy()
    expect(rowOf('Elm Park').getByText('No due date')).toBeTruthy()
  })

  it('every step on a row shows its name', () => {
    draw()
    const steps = [...document.getElementById('ai-board-row-Elm Park')!.querySelectorAll('.aiStage span')]
    expect(steps.map((s) => s.textContent)).toEqual(['Search drawings', 'Counts', 'Takeoffs', 'Labor', 'Pricing', 'Cover Letter'])
    expect(steps.some((s) => (s as HTMLElement).hidden)).toBe(false)
  })

  it('an empty filter says so in its own words, and one press shows every bid', () => {
    draw({ bids: [list[2]!] })
    fireEvent.click(chip('Needs you'))
    expect(screen.getByText('Nothing waiting on you.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show all bids' }))
    expect(names()).toEqual(['Elm Park'])
  })

  it('never says nothing waits on you when that could not be read', () => {
    draw({ bids: [list[2]!], reads: { ...allRead, questions: lost() } })
    fireEvent.click(chip('Needs you'))
    expect(screen.queryByText('Nothing waiting on you.')).toBeNull()
    expect(screen.getByText('No matching bids.')).toBeTruthy()
    expect(chip('Robot working').textContent).toBe('Robot working 1')
  })

  it('starts on the filter the page names, until a person presses another', () => {
    const { unmount } = draw({ start: 'mine' })
    expect(names()).toEqual(['Elm Park'])
    fireEvent.click(chip('All'))
    expect(names()).toHaveLength(3)
    unmount()
  })

  it('a search that finds only other people’s bids says so, and one press shows them with the words kept', () => {
    draw({ start: 'mine' })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'harbor' } })
    expect(screen.getByText('None of these bids are yours.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show all matching bids' }))
    expect(names()).toEqual(['Harbor View'])
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('harbor')
  })

  it('a link straight into a bid the starting filter hides leaves its row to come back to', () => {
    draw({ start: 'mine', openBidId: 'Harbor View' })
    expect(document.getElementById('ai-board-row-Harbor View')).toBeTruthy()
    cleanup()
    draw({ start: 'mine', openBidId: 'Elm Park' })
    expect(names()).toEqual(['Elm Park'])
  })

  it('a link to a bid clears a filter that hides it', () => {
    draw({ start: 'mine', landOn: 'Harbor View', landing: 1 })
    expect(chip('All').getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector('.aiJob[data-selected="true"]')?.id).toBe('ai-board-row-Harbor View')
  })
})
