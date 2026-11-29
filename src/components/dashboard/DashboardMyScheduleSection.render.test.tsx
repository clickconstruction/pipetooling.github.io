// @vitest-environment jsdom
/**
 * Render-smoke tests for the My Schedule pictures-link control.
 *
 * The regression these pin: `list_assigned_jobs_for_dashboard` filters to
 * `status IN ('waiting','working')` and the ready-to-bill RPC to
 * `ready_to_bill`, but schedule blocks carry no status filter — so a scheduled
 * job that is billed or paid is in NEITHER assigned list. The row used to read
 * the pictures link straight off that lookup, so those jobs rendered the red
 * "no photos — ask Dispatch" button even when the job had a link. Tapping it
 * filed a duplicate `link_job_pictures` dispatch request that could never
 * auto-close (auto-close needs a blank→set transition on the job form).
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
// The % done layer (v2.1567): the section's hook feeds whatever the kernel
// returns straight into the cards, so tests steer this mutable result.
let pctTodayResult: Map<string, { pct: number; delta: number | null }> = new Map()
vi.mock('../../lib/jobPctDayDelta', async () => {
  const actual = await vi.importActual<typeof import('../../lib/jobPctDayDelta')>('../../lib/jobPctDayDelta')
  return { ...actual, computeJobPctToday: () => pctTodayResult }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
// The jobs shut to this person until they sign. A case fills it; the rest run with none.
const lockedJobs = vi.hoisted(() => new Set<string>())
vi.mock('../../hooks/useJobsClosedToMe', async (original) => ({
  ...(await original<typeof import('../../hooks/useJobsClosedToMe')>()),
  useJobsLockedInLists: () => lockedJobs,
}))

import { DashboardMyScheduleSection } from './DashboardMyScheduleSection'
import type { DashboardMyScheduleSectionProps } from './DashboardMyScheduleSection'
import type { JobScheduleBlockRow } from '../../lib/jobScheduleBlocks'
import type { SubScheduleJobMeta } from '../../lib/dashboardSubSchedule'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

const TODAY = '2026-08-06'
const JOB_ID = 'job-office'
const PICTURES_URL = 'https://drive.google.com/drive/folders/1IBsb1Ep0UR4OKFePV0fT_Zj04Y8GmAWj'

function block(over: Partial<JobScheduleBlockRow> = {}): JobScheduleBlockRow {
  return {
    assignee_user_id: 'user-1',
    bid_id: null,
    created_at: '2026-08-06T12:00:00Z',
    created_by: null,
    field_moved_at: null,
    field_moved_from: null,
    id: 'blk-1',
    job_id: JOB_ID,
    note: null,
    shared_block_group_id: null,
    time_end: '17:00',
    time_start: '08:00',
    updated_at: '2026-08-06T12:00:00Z',
    work_date: TODAY,
    ...over,
  }
}

function meta(over: Partial<SubScheduleJobMeta> = {}): SubScheduleJobMeta {
  return {
    job_pictures_link: PICTURES_URL,
    hcp_number: '000',
    click_number: null,
    job_address: '62552 FM 20 Kingsbury TX',
    ...over,
  }
}

function renderSection(over: Partial<DashboardMyScheduleSectionProps> = {}) {
  const props: DashboardMyScheduleSectionProps = {
    role: 'assistant',
    firstAssistantDispatchPhone: null,
    subScheduleLoading: false,
    subScheduleDayPartition: {
      todayYmd: TODAY,
      tomorrowYmd: '2026-08-07',
      todayBlocks: [block()],
      tomorrowBlocks: [],
    },
    subScheduleLabels: new Map([[JOB_ID, '000 · Office']]),
    subSchedulePhones: new Map(),
    subScheduleJobMeta: new Map([[JOB_ID, meta()]]),
    leaveReportReminderForJobRow: () => false,
    // The job is billed/paid: absent from both assigned lists, exactly as the
    // dashboard RPCs return it.
    assignedJobs: [],
    assignedReadyToBillJobs: [],
    detailModalAssignedJobsRows: [],
    submitLinkJobPicturesDispatchRequest: vi.fn(async () => {}),
    setLeaveReportJob: vi.fn(),
    ...over,
  }
  return renderWithProviders(<DashboardMyScheduleSection {...props} />)
}

describe('DashboardMyScheduleSection pictures link', () => {
  it('renders the open-photos link for a scheduled job that is in neither assigned list', async () => {
    renderSection()
    await settle()
    expect(screen.getByLabelText('Open customer pictures')).toBeTruthy()
    expect(screen.queryByLabelText(/No customer photos link/i)).toBeNull()
  })

  it('still shows the ask-Dispatch button when the job genuinely has no link', async () => {
    renderSection({
      subScheduleJobMeta: new Map([[JOB_ID, meta({ job_pictures_link: null })]]),
    })
    await settle()
    expect(screen.getByLabelText(/No customer photos link/i)).toBeTruthy()
    expect(screen.queryByLabelText('Open customer pictures')).toBeNull()
  })

  it('treats a whitespace-only link as missing', async () => {
    renderSection({
      subScheduleJobMeta: new Map([[JOB_ID, meta({ job_pictures_link: '   ' })]]),
    })
    await settle()
    expect(screen.getByLabelText(/No customer photos link/i)).toBeTruthy()
  })

  it('falls back to ask-Dispatch when the meta map has not loaded yet', async () => {
    renderSection({ subScheduleJobMeta: new Map() })
    await settle()
    expect(screen.getByLabelText(/No customer photos link/i)).toBeTruthy()
  })

  it('prefers the assigned-list row when the job IS in an assigned list', async () => {
    renderSection({
      assignedJobs: [
        {
          id: JOB_ID,
          job_pictures_link: 'https://drive.google.com/drive/folders/from-assigned',
        } as unknown as DashboardMyScheduleSectionProps['assignedJobs'][number],
      ],
      subScheduleJobMeta: new Map([[JOB_ID, meta({ job_pictures_link: null })]]),
    })
    await settle()
    expect(screen.getByLabelText('Open customer pictures')).toBeTruthy()
  })

  it('moved-today card: exactly ONE % display — the bar legend (v2.2073)', async () => {
    pctTodayResult = new Map([[JOB_ID, { pct: 62, delta: 13 }]])
    renderSection()
    // v2.2073 killed the duplicate right-column % stack: the movement reads once.
    expect(await screen.findAllByText('▲ 13 today')).toHaveLength(1)
    expect(screen.getByText(/62%/)).toBeTruthy()
    pctTodayResult = new Map()
  })

  it('unmoved card: bar still renders, with "no change today" (v2.2073)', async () => {
    pctTodayResult = new Map([[JOB_ID, { pct: 75, delta: 0 }]])
    renderSection()
    expect(await screen.findByText('no change today')).toBeTruthy()
    expect(screen.queryByText(/▲|▼/)).toBeNull()
    expect(screen.getByText(/75%/)).toBeTruthy()
    pctTodayResult = new Map()
  })

  it('delta-hidden card (RLS hides notes): pct legend renders alone (v2.2073)', async () => {
    pctTodayResult = new Map([[JOB_ID, { pct: 62, delta: null }]])
    renderSection({ role: 'helpers' })
    expect(await screen.findByText(/62%/)).toBeTruthy()
    expect(screen.queryByText(/today/)).toBeNull()
    // The action row pairs Leave Report with Update % done on today cards.
    expect(screen.getByText('Leave Report')).toBeTruthy()
    expect(screen.getByText('Update % done')).toBeTruthy()
    pctTodayResult = new Map()
  })

  it('report-due card: amber Report due button + reason line, no footer banner (v2.1549)', async () => {
    renderSection({
      role: 'helpers',
      leaveReportReminderForJobRow: () => true,
      assignedJobs: [
        { id: JOB_ID, my_last_report_at: null } as unknown as DashboardMyScheduleSectionProps['assignedJobs'][number],
      ],
    })
    await settle()
    expect(screen.queryByText(/You haven't filed a report yet/)).toBeNull()
    const btn = screen.getByTitle('Scheduled work ended — leave a job report.') as HTMLButtonElement
    expect(btn.textContent).toMatch(/Report\s*due/)
  })
})

describe('DashboardMyScheduleSection field % done button (v2.1806)', () => {
  it('renders Update % done on today cards for subcontractor-like roles', async () => {
    renderSection({ role: 'helpers' })
    await settle()
    expect(screen.getByText('Update % done')).toBeTruthy()
  })

  it('hides the button for office roles (they have the Stages editor)', async () => {
    renderSection({ role: 'assistant' })
    await settle()
    expect(screen.queryByText('Update % done')).toBeNull()
  })

  it('hides the button on tomorrow cards', async () => {
    renderSection({
      role: 'subcontractor',
      subScheduleDayPartition: {
        todayYmd: TODAY,
        tomorrowYmd: '2026-08-07',
        todayBlocks: [],
        tomorrowBlocks: [block({ work_date: '2026-08-07' })],
      },
    })
    await settle()
    expect(screen.queryByText('Update % done')).toBeNull()
  })

  it('hides the button on bid-anchored blocks (no job to update)', async () => {
    renderSection({
      role: 'subcontractor',
      subScheduleDayPartition: {
        todayYmd: TODAY,
        tomorrowYmd: '2026-08-07',
        todayBlocks: [block({ job_id: null, bid_id: 'bid-1' })],
        tomorrowBlocks: [],
      },
      subScheduleLabels: new Map([['bid:bid-1', 'B412 · Oakmont Clubhouse']]),
    })
    await settle()
    expect(screen.queryByText('Update % done')).toBeNull()
  })

  it('opens the stepper modal on click', async () => {
    renderSection({ role: 'subcontractor' })
    const { fireEvent } = await import('@testing-library/react')
    fireEvent.click(screen.getByText('Update % done'))
    expect(screen.getByRole('dialog', { name: /Update % done for/ })).toBeTruthy()
    expect(screen.getByText('How done is this job?')).toBeTruthy()
  })
})

describe('DashboardMyScheduleSection Write up a change (v2.4047)', () => {
  it("a block's paper-and-pencil square opens the wizard on that job", async () => {
    const onWriteUpChange = vi.fn()
    renderSection({ role: 'master_technician', onWriteUpChange })
    await settle()
    const { fireEvent } = await import('@testing-library/react')
    fireEvent.click(screen.getByLabelText('Make change order'))
    expect(onWriteUpChange).toHaveBeenCalledWith(JOB_ID)
  })

  it('the link under the days opens the wizard with no job', async () => {
    const onWriteUpChange = vi.fn()
    renderSection({ role: 'master_technician', onWriteUpChange })
    await settle()
    const { fireEvent } = await import('@testing-library/react')
    fireEvent.click(screen.getByText('Make change order on another job, or new work'))
    expect(onWriteUpChange).toHaveBeenCalledWith(null)
  })

  it('neither door renders without the opener (the person has not switched it on)', async () => {
    renderSection({ role: 'master_technician' })
    await settle()
    expect(screen.queryByLabelText('Make change order')).toBeNull()
    expect(screen.queryByText('Make change order on another job, or new work')).toBeNull()
  })

  it('a bid-anchored block gets the foot link but no square (no job to open on)', async () => {
    renderSection({
      role: 'master_technician',
      onWriteUpChange: vi.fn(),
      subScheduleDayPartition: {
        todayYmd: TODAY,
        tomorrowYmd: '2026-08-07',
        todayBlocks: [block({ job_id: null, bid_id: 'bid-1' })],
        tomorrowBlocks: [],
      },
      subScheduleLabels: new Map([['bid:bid-1', 'b100 · Site visit']]),
    })
    await settle()
    expect(screen.queryByLabelText('Make change order')).toBeNull()
    expect(screen.getByText('Make change order on another job, or new work')).toBeTruthy()
  })
})

describe('DashboardMyScheduleSection empty day (punch list #184, sweep C)', () => {
  it('a day with no block names + Add job, and the press opens the add-a-job window', async () => {
    renderSection()
    await settle()
    const empty = document.querySelector('[data-empty-state]') as HTMLElement
    expect(empty.textContent).toBe('Nothing scheduled tomorrow. + Add job puts a job on your day.')
    expect(Array.from(empty.children).map((u) => u.textContent)).toEqual(['Nothing scheduled tomorrow.', '+ Add job puts a job on your day.'])
    fireEvent.click(within(empty).getByRole('button', { name: '+ Add job' }))
    expect(await screen.findByRole('dialog', { name: 'Add a job to my schedule' })).toBeTruthy()
  })
})

describe('DashboardMyScheduleSection, a block’s dispatch note (finding 28)', () => {
  const withNote = { subScheduleDayPartition: { todayYmd: TODAY, tomorrowYmd: '2026-08-07', todayBlocks: [block({ note: 'Gate code is on the made-up clipboard.' })], tomorrowBlocks: [] } }

  it('is drawn on a job the person can open', async () => {
    lockedJobs.clear()
    renderSection(withNote)
    await settle()
    expect(screen.getByText('Gate code is on the made-up clipboard.')).toBeTruthy()
  })

  it('is not drawn on a job shut to the person until they sign', async () => {
    lockedJobs.add(JOB_ID)
    try {
      renderSection(withNote)
      await settle()
      expect(screen.queryByText('Gate code is on the made-up clipboard.')).toBeNull()
    } finally {
      lockedJobs.clear()
    }
  })
})
