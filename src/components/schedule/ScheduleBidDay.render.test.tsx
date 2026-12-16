// @vitest-environment jsdom
/**
 * The bids of a day on the Schedule (punch list #469, step 6): an office block on a kept day reads *Bids · 2* in
 * the People grid's cell with the office job on hover, a block with no kept day reads as its job, and the window a
 * press opens lists one label a bid with **Open the office job**. Made-up people and bids.
 */
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { DndContext } from '@dnd-kit/core'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))

import { HubPeopleDayCell } from './HubPeopleDayCell'
import { ScheduleBidDayWindow } from './ScheduleBidDayWindow'
import { ScheduleBidDaysContext } from '../../contexts/ScheduleBidDaysContext'
import type { ScheduleBidDayOf } from '../../hooks/useScheduleBidDays'
import type { JobScheduleBlockRow } from '../../lib/jobScheduleBlocks'
import { buildScheduleBidDays, scheduleBlockBidDay } from '../../lib/schedule/scheduleBidDays'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

afterEach(cleanup)

const DAY = '2026-12-01'
const days = buildScheduleBidDays(
  [
    { user_id: 'dana', work_date: DAY, bid_id: 'b-412', bid_number: '412', project_name: 'Ridgeway Clinic', service_type_id: null, source: 'app', changed: true, tab: 'pricing' },
    { user_id: 'dana', work_date: DAY, bid_id: 'b-420', bid_number: '420', project_name: 'Mill Street', service_type_id: null, source: 'person', changed: false, tab: null },
  ],
  (_st, n) => `BP${n ?? ''}`,
)
const bidDayOf: ScheduleBidDayOf = (b) => scheduleBlockBidDay(days, b, 'job-office')

const block = (over: Partial<JobScheduleBlockRow> = {}) =>
  ({ id: 'blk-1', job_id: 'job-office', bid_id: null, assignee_user_id: 'dana', work_date: DAY, time_start: '08:00:00', time_end: '16:00:00', note: null, shared_block_group_id: null, ...over }) as JobScheduleBlockRow

type CellProps = ComponentProps<typeof HubPeopleDayCell>
async function renderCell(cellBlocks: JobScheduleBlockRow[], personUserId: string, onOpenHubJobDetail = vi.fn()) {
  const props: CellProps = {
    personUserId,
    workDate: DAY,
    scheduleTodayYmd: DAY,
    columnFocusDayYmd: '',
    cellBlocks,
    canEdit: false,
    cardPlacementMode: null,
    placementSourceWorkDate: null,
    plusMenuBlockId: null,
    onPlusMenuBlockIdChange: vi.fn(),
    onStartCardPlacement: vi.fn(),
    onCardPlacementCellPick: vi.fn(),
    groupMemberCountByGroupId: new Map(),
    getJobDisplayTitle: (id) => (id === 'job-office' ? 'JP000 · Office' : 'J927 · Birkby AirBnb'),
    getJobAddress: () => '',
    onOpenJob: vi.fn(),
    onOpenHubJobDetail,
    highlightLinkedGroups: false,
    linkedGroupAccentByGroupId: new Map(),
    onOpenLinkedGroup: vi.fn(),
    hubAssignJobPlacement: null,
    onHubAssignJobCellPick: vi.fn(),
    onDeleteBlock: vi.fn(),
    onEmptyCellClick: vi.fn(),
    onAddJobToScheduleForCell: vi.fn(),
    hubMultiCellAddActive: false,
    hubMultiCellAddSelectedKeys: new Set<string>(),
    onHubMultiCellAddToggle: vi.fn(),
    onRequestEditBlockNote: vi.fn(),
    onOpenPersonDay: vi.fn(),
    onRequestUndoNotComingIn: vi.fn(),
    onMarkNotComingInForCell: vi.fn(),
  }
  const view = renderWithProviders(
    <ScheduleBidDaysContext.Provider value={bidDayOf}>
      <DndContext>
        <table><tbody><tr><HubPeopleDayCell {...props} /></tr></tbody></table>
      </DndContext>
    </ScheduleBidDaysContext.Provider>,
  )
  await settle()
  return { cell: view.container.querySelector('td') as HTMLTableCellElement, onOpenHubJobDetail }
}

describe('the People grid’s cell', () => {
  it('an office block on a kept day reads Bids · 2, with the office job on hover, and no label in the cell', async () => {
    const { cell, onOpenHubJobDetail } = await renderCell([block()], 'dana')
    expect(cell.textContent).toContain('Bids · 2')
    expect(cell.textContent).not.toContain('JP000 · Office')
    expect(cell.textContent).not.toContain('Ridgeway Clinic')
    const press = within(cell).getByTitle('JP000 · Office')
    fireEvent.click(press)
    expect(onOpenHubJobDetail).toHaveBeenCalledTimes(1)
  })

  it('a block on another job, and an office block of a person with no kept day, read as their job', async () => {
    const field = await renderCell([block({ job_id: 'job-1' })], 'dana')
    expect(field.cell.textContent).toContain('J927 · Birkby AirBnb')
    cleanup()
    const other = await renderCell([block({ assignee_user_id: 'ben' })], 'ben')
    expect(other.cell.textContent).toContain('JP000 · Office')
    expect(other.cell.textContent).not.toContain('Bids ·')
  })
})

describe('ScheduleBidDayWindow', () => {
  it('lists one label a bid, changed first, with what was done, and opens the office job on its press', () => {
    const onOpenJob = vi.fn()
    const day = bidDayOf({ userId: 'dana', workDate: DAY, jobId: 'job-office' })!
    renderWithProviders(<ScheduleBidDayWindow day={day} who="Dana Whitlock" officeJobTitle="JP000 · Office" onOpenJob={onOpenJob} onClose={vi.fn()} />)
    const d = screen.getByRole('dialog', { name: /Bids · 2 · Dana Whitlock/ })
    expect(within(d).getByText('Dana Whitlock kept these bids at clock out on Tue, Dec 1.')).toBeTruthy()
    expect(within(d).getAllByRole('listitem').map((li) => `${li.getAttribute('data-label-kind')} ${li.textContent}`)).toEqual([
      'changed BP412 Ridgeway Clinic · priced',
      'added BP420 Mill Street · added',
    ])
    expect(d.textContent).not.toMatch(/minute|hour/)
    fireEvent.click(within(d).getByRole('button', { name: 'Open the office job' }))
    expect(onOpenJob).toHaveBeenCalledTimes(1)
  })
})
