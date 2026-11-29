// @vitest-environment jsdom
/**
 * Render-smoke tests for JobsSubLaborFormModal (extracted from Jobs.tsx in
 * v2.823). Exercises every imperative-handle entry point and the v2.823
 * `open()` quirk (bare open must NOT reset form state; `openNew()` must).
 */
import { act, createRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import JobsSubLaborFormModal, {
  type JobsSubLaborFormModalHandle,
  type JobsSubLaborFormModalProps,
} from './JobsSubLaborFormModal'
import { makeJob, makeLaborJob, renderWithProviders } from '../../test/renderSmokeMocks'
import { DISPATCH_MODE_FOOTER_Z_INDEX } from '../dispatchMode/DispatchModeFooter'
import type { LaborJob } from '../../types/laborJob'
import type { Person, UserRow } from '../../lib/jobs/jobsPageRows'

const users: UserRow[] = [
  { id: 'u-1', name: 'Tech One', email: 'tech1@example.com', role: 'master_technician', notes: null },
]

const people: Person[] = [
  {
    id: 'p-1',
    master_user_id: 'u-1',
    kind: 'sub',
    name: 'Sub Sam',
    email: null,
    phone: null,
    notes: null,
  },
  // v2.3618: on the bench since June — not offered for a new sheet
  {
    id: 'p-2',
    master_user_id: 'u-1',
    kind: 'sub',
    name: 'Sub Benched',
    email: null,
    phone: null,
    notes: '[bench 2026-06-01] Moved to Houston',
    end_date: '2026-06-01',
  },
  // v2.8467: the roster row is live and its linked account is archived — not offered for a new sheet
  {
    id: 'p-3',
    master_user_id: 'u-1',
    kind: 'sub',
    name: 'Sub Left',
    email: null,
    phone: null,
    notes: null,
    account_user_id: 'u-gone',
    account_archived: true,
  },
]

// One stable jobs array: the modal stores the picked job's id, and a fresh
// makeJob() per render would mint a new id each time (fixture ids increment).
const harnessJobs = [makeJob({ hcp_number: 'HCP-12' })]

type HarnessProps = {
  handleRef: React.RefObject<JobsSubLaborFormModalHandle>
  overrides?: Partial<JobsSubLaborFormModalProps>
}

/** Owns the parent-side `editingLaborJob` state the modal drives via its setter prop. */
function Harness({ handleRef, overrides }: HarnessProps) {
  const [editingLaborJob, setEditingLaborJob] = useState<LaborJob | null>(null)
  const [error, setError] = useState<string | null>(null)
  return (
    <JobsSubLaborFormModal
      ref={handleRef}
      editingLaborJob={editingLaborJob}
      setEditingLaborJob={setEditingLaborJob}
      jobs={harnessJobs}
      users={users}
      people={people}
      loadRoster={vi.fn(async () => {})}
      loadLaborJobs={vi.fn(async () => {})}
      deleteLaborJob={vi.fn(async () => true)}
      laborJobDeletingId={null}
      setLaborJobs={vi.fn()}
      error={error}
      setError={setError}
      defaultLaborRateValue=""
      setActiveTab={vi.fn()}
      onOpenMakePayment={vi.fn()}
      onOpenBackcharge={vi.fn()}
      onOpenEditPayment={vi.fn()}
      onClearEditPayment={vi.fn()}
      authUserId="smoke-auth-user-1"
      printJobSubSheet={vi.fn()}
      {...overrides}
    />
  )
}

function mountHarness(overrides?: Partial<JobsSubLaborFormModalProps>) {
  const handleRef = createRef<JobsSubLaborFormModalHandle>()
  const view = renderWithProviders(<Harness handleRef={handleRef} overrides={overrides} />)
  return { handleRef, view }
}

// Both modes use the job picker (v2.1616 new, v2.2142 edit) whose field carries
// the job's address as a read-only subline (v2.1621). Edit keeps a typed Address
// box only while no job is linked.
const editAddressInput = () => screen.getByPlaceholderText('Job address') as HTMLInputElement
const jobPickerTrigger = () => screen.getByText('Search job # / name / address / customer')

describe('JobsSubLaborFormModal render smoke', () => {
  it('renders nothing while closed', () => {
    mountHarness()
    expect(screen.queryByText('New Sub Labor')).toBeNull()
    expect(screen.queryByText('Edit Sub Labor')).toBeNull()
  })

  it('the form stands above the phone dock, so Save is never under it (v2.4073)', async () => {
    const { handleRef } = mountHarness()
    await act(async () => handleRef.current!.openNew())
    const overlay = screen.getByText('New Sub Labor').closest('[role="dialog"]')!.parentElement!
    expect(overlay.style.position).toBe('fixed')
    expect(Number(overlay.style.zIndex)).toBeGreaterThan(DISPATCH_MODE_FOOTER_Z_INDEX)
  })

  it('a sub on the bench is left out of the crew lists (v2.3618)', async () => {
    const { handleRef } = mountHarness()
    await act(async () => handleRef.current!.openNew())
    expect(screen.getByText('Sub Sam')).toBeTruthy()
    expect(screen.queryByText('Sub Benched')).toBeNull()
  })

  it('a sub whose account is archived is left out of the crew lists, with their roster row still live (v2.8467)', async () => {
    const { handleRef } = mountHarness()
    await act(async () => handleRef.current!.openNew())
    expect(screen.getByText('Sub Sam')).toBeTruthy()
    expect(screen.queryByText('Sub Left')).toBeNull()
  })

  it('a search of the people with no match quotes it, and Clear the search brings them back (#184)', async () => {
    const { handleRef } = mountHarness()
    // Edit shows every step at once; a new sheet reaches the people on step 2.
    await act(async () => handleRef.current!.openEdit(makeLaborJob({ job_number: 'HCP-12' })))
    fireEvent.change(screen.getByLabelText('Search for a person'), { target: { value: 'zz' } })
    const press = screen.getByRole('button', { name: 'Clear the search' })
    expect((press.closest('[data-empty-state]') as HTMLElement).textContent).toBe('No people match ‘zz’. Clear the search')
    fireEvent.click(press)
    expect((screen.getByLabelText('Search for a person') as HTMLInputElement).value).toBe('')
    expect(screen.getAllByLabelText('Sub Sam').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Clear the search' })).toBeNull()
  })

  it('openNew shows an empty New Sub Labor form with the job picker (v2.1616)', async () => {
    const { handleRef } = mountHarness()
    await act(async () => handleRef.current!.openNew())
    expect(screen.getByText('New Sub Labor')).toBeTruthy()
    // The hand-typed Job # and Address inputs are edit-mode-only now; new mode
    // leads with the picker and shows the job's address inside its field.
    expect(screen.queryByPlaceholderText('Optional')).toBeNull()
    expect(screen.queryByPlaceholderText('Job address')).toBeNull()
    expect(jobPickerTrigger()).toBeTruthy()
  })

  it('opening the form requests the lazy paid jobs scope so the picker can offer paid-in-full jobs', async () => {
    const ensurePaidJobsLoaded = vi.fn()
    const { handleRef } = mountHarness({ ensurePaidJobsLoaded })
    expect(ensurePaidJobsLoaded).not.toHaveBeenCalled()
    await act(async () => handleRef.current!.openNew())
    expect(ensurePaidJobsLoaded).toHaveBeenCalled()
  })

  it('openEdit also requests the paid jobs scope (paid-job sheets must resolve their pick)', async () => {
    const ensurePaidJobsLoaded = vi.fn()
    const { handleRef } = mountHarness({ ensurePaidJobsLoaded })
    await act(async () => handleRef.current!.openEdit(makeLaborJob({ job_number: 'HCP-12' })))
    expect(ensurePaidJobsLoaded).toHaveBeenCalled()
  })

  it('openEdit populates the form from the labor job', async () => {
    const { handleRef } = mountHarness()
    const laborJob = makeLaborJob({
      assigned_to_name: 'Sub Sam',
      address: '500 Oak Ln, Austin, TX',
      job_number: 'HCP-77',
      distance_miles: 12,
    })
    await act(async () => handleRef.current!.openEdit(laborJob))
    expect(screen.getByText('Edit Sub Labor')).toBeTruthy()
    // v2.2142: no free-text Job # box; a typed number with no matching job reads as unlinked
    expect(screen.queryByPlaceholderText('Optional')).toBeNull()
    expect(screen.getByText('#HCP-77')).toBeTruthy()
    expect(screen.getByText('No job with this number')).toBeTruthy()
    expect(editAddressInput().value).toBe('500 Oak Ln, Austin, TX')
    // Distance field removed entirely in v2.1631 (legacy miles zeroed in prod).
    expect(screen.queryByDisplayValue('12')).toBeNull()
    // The one itemized fixture row from the labor job
    expect(screen.getByDisplayValue('Toilet')).toBeTruthy()
    // Assigned contractor chip is pressed (chips since v2.1617; selected row + group = 2)
    const samChips = screen.getAllByRole('button', { name: 'Sub Sam', pressed: true })
    expect(samChips.length).toBeGreaterThanOrEqual(1)
  })

  it('openEdit links a sheet whose number matches a job: picker shows the job, Address box goes away (v2.2142)', async () => {
    const { handleRef } = mountHarness()
    const laborJob = makeLaborJob({ assigned_to_name: 'Sub Sam', address: '500 Oak Ln, Austin, TX', job_number: 'HCP-12' })
    await act(async () => handleRef.current!.openEdit(laborJob))
    expect(screen.queryByText('No job with this number')).toBeNull()
    expect(screen.queryByPlaceholderText('Job address')).toBeNull()
    expect(screen.getByText('change')).toBeTruthy()
    // the sheet's own address rides under the Job field until a different job is picked
    expect(screen.getByText('500 Oak Ln, Austin, TX')).toBeTruthy()
    expect(screen.getByText('Delete')).toBeTruthy()
  })

  it('openNewWithJobNumber resolves a known number to a picked job (v2.1616)', async () => {
    const { handleRef } = mountHarness()
    await act(async () => handleRef.current!.openNewWithJobNumber('HCP-12'))
    expect(screen.getByText('New Sub Labor')).toBeTruthy()
    // Picker field shows the resolved job identity with its address subline (v2.1621).
    expect(screen.getByText(/JHCP-12 · /)).toBeTruthy()
    expect(screen.getByText('123 Main St, Austin, TX 78701')).toBeTruthy()
  })

  it('openNewWithJobNumber with an unknown number leaves the picker unset', async () => {
    const { handleRef } = mountHarness()
    await act(async () => handleRef.current!.openNewWithJobNumber('HCP-9'))
    expect(screen.getByText('New Sub Labor')).toBeTruthy()
    expect(jobPickerTrigger()).toBeTruthy()
    expect(screen.queryByText('123 Main St, Austin, TX 78701')).toBeNull()
  })

  it('the people step is one pick: ticking a second name takes the place of the first', async () => {
    const { handleRef } = mountHarness()
    await act(async () => handleRef.current!.openEdit(makeLaborJob({ assigned_to_name: 'Sub Sam', job_number: 'HCP-12' })))
    expect(screen.getAllByRole('button', { name: 'Sub Sam', pressed: true }).length).toBeGreaterThanOrEqual(1)
    // The search reaches every group, so the teammate's chip is on screen whichever group is folded.
    fireEvent.change(screen.getByLabelText('Search for a person'), { target: { value: 'Tech' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Tech One', pressed: false })[0]!)
    expect(screen.getAllByRole('button', { name: 'Tech One', pressed: true }).length).toBeGreaterThanOrEqual(1)
    fireEvent.change(screen.getByLabelText('Search for a person'), { target: { value: '' } })
    expect(screen.queryAllByRole('button', { name: 'Sub Sam', pressed: true })).toHaveLength(0)
  })

  it('openWithBillingPrefill seeds HCP and address, and offers the roster-known team without ticking anyone', async () => {
    const { handleRef } = mountHarness()
    await act(async () =>
      handleRef.current!.openWithBillingPrefill({
        jobNumber: 'HCP-12',
        address: '9 Prefill Rd, Austin, TX',
        teamMemberNames: ['Sub Sam', 'Ghost Not On Roster'],
      }),
    )
    expect(screen.getByText('New Sub Labor')).toBeTruthy()
    // The seed number resolves to the real job — its authoritative address wins (v2.1616).
    expect(screen.getByText(/JHCP-12 · /)).toBeTruthy()
    expect(screen.getByText('123 Main St, Austin, TX 78701')).toBeTruthy()
    // Walk the wizard to the people step. It is one pick, called Paid to (Taunya, 2026-11-15: "Only one name").
    fireEvent.click(screen.getByRole('button', { name: 'Next · Paid to' }))
    // The job's team is offered, and nobody is ticked: a ticked team is how teammates landed on subs' sheets.
    expect(screen.queryAllByRole('button', { name: 'Sub Sam', pressed: true })).toHaveLength(0)
    const offer = screen.getByTestId('sheet-job-team-offer')
    expect(offer.textContent).toContain("On this job's team. Tick the one person this sheet pays.")
    expect(screen.queryByText('Ghost Not On Roster')).toBeNull()
    // Taking the offer ticks that one person and the offer goes quiet.
    fireEvent.click(screen.getByRole('button', { name: 'Put Sub Sam on this sheet' }))
    expect(screen.getAllByRole('button', { name: 'Sub Sam', pressed: true }).length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByTestId('sheet-job-team-offer')).toBeNull()
  })

  it('a payment row is two lines so it fits the 400px form: date · type · amount, then the memo beside its actions', async () => {
    const onOpenMovePayment = vi.fn()
    const { handleRef } = mountHarness({ onOpenMovePayment, onOpenRemovePayment: vi.fn() })
    const laborJob = makeLaborJob({
      job_number: 'HCP-12',
      payments: [{ id: 'pay-1', amount: 250, memo: 'check 1041', payment_date: '2026-09-19', created_at: '2026-09-20T01:50:00Z' }],
    })
    await act(async () => handleRef.current!.openEdit(laborJob))
    const row = screen.getByTestId('sub-payment-row')
    expect(within(row).getAllByRole('cell')).toHaveLength(3)
    const secondLine = row.nextElementSibling as HTMLElement
    expect(within(secondLine).getByText('check 1041')).toBeTruthy()
    fireEvent.click(within(secondLine).getByRole('button', { name: 'Move…' }))
    expect(onOpenMovePayment).toHaveBeenCalledWith(expect.objectContaining({ id: 'pay-1', amount: 250 }))
  })

  it('a backcharge stays on its sheet: Move… on it says why and opens nothing, while a payment still moves (the owner’s call of 2026-10-09)', async () => {
    const onOpenMovePayment = vi.fn()
    const { handleRef } = mountHarness({ onOpenMovePayment, onOpenRemovePayment: vi.fn() })
    const laborJob = makeLaborJob({
      job_number: 'HCP-12',
      payments: [
        { id: 'pay-1', amount: 250, memo: 'check 1041', payment_date: '2026-09-19', created_at: '2026-09-20T01:50:00Z' },
        { id: 'bc-1', amount: -75, memo: 'cracked tub', payment_date: '2026-09-21', created_at: '2026-09-21T15:00:00Z' },
      ],
    })
    await act(async () => handleRef.current!.openEdit(laborJob))
    const [paymentRow, backchargeRow] = screen.getAllByTestId('sub-payment-row')
    const backchargeLine = backchargeRow!.nextElementSibling as HTMLElement
    expect(within(backchargeLine).queryByRole('status')).toBeNull()
    fireEvent.click(within(backchargeLine).getByRole('button', { name: 'Move…' }))
    expect(onOpenMovePayment).not.toHaveBeenCalled()
    expect(within(backchargeLine).getByRole('status').textContent).toBe('A backcharge stays on the sheet it was raised on.')

    const paymentLine = paymentRow!.nextElementSibling as HTMLElement
    fireEvent.click(within(paymentLine).getByRole('button', { name: 'Move…' }))
    expect(onOpenMovePayment).toHaveBeenCalledWith(expect.objectContaining({ id: 'pay-1', amount: 250 }))
    expect(within(paymentLine).queryByRole('status')).toBeNull()
  })

  it('edit mode: picking a job persists immediately with a confirming toast (closing without Save keeps it)', async () => {
    const { handleRef } = mountHarness()
    const laborJob = makeLaborJob({ assigned_to_name: 'Sub Sam', address: '230 Tarrow Road', job_number: '944' })
    await act(async () => handleRef.current!.openEdit(laborJob))
    // Unmatched number: the Job field reads as unlinked — clicking it opens the picker.
    fireEvent.click(screen.getByText('No job with this number'))
    await act(async () => {
      fireEvent.click(screen.getByText(/JHCP-12 · /))
    })
    // The instant-save toast only fires after the people_labor_jobs update succeeds.
    expect(await screen.findByText(/Sheet moved to JHCP-12 .* saved/)).toBeTruthy()
  })

  it('bare open() preserves prior form state; openNew() resets it (v2.823 quirk)', async () => {
    const { handleRef } = mountHarness()
    await act(async () => handleRef.current!.openNewWithJobNumber('HCP-12'))
    expect(screen.getByText(/JHCP-12 · /)).toBeTruthy()
    // Bare open (the `?newJob=` deep-link path) must NOT reset what's in the form
    await act(async () => handleRef.current!.open())
    expect(screen.getByText(/JHCP-12 · /)).toBeTruthy()
    expect(screen.getByText('123 Main St, Austin, TX 78701')).toBeTruthy()
    // openNew() is the resetting entry point
    await act(async () => handleRef.current!.openNew())
    expect(screen.queryByText(/JHCP-12 · /)).toBeNull()
    expect(jobPickerTrigger()).toBeTruthy()
  })

  // v2.3494: the new-sheet Date of Labor box hides its input at opacity 0 so the
  // short MM/DD/YY form can show (v2.1628), which also hid the calendar
  // indicator — it read as a printed value. These pin the affordance back on.
  describe('Date of Labor affordance (v2.3494)', () => {
    it('the new-sheet box carries the calendar mark, hidden from assistive tech, and the input keeps its label', async () => {
      const { handleRef } = mountHarness()
      await act(async () => handleRef.current!.openNew())

      const input = screen.getByLabelText('Date of Labor')
      expect(input.getAttribute('type')).toBe('date')

      // The styled box is what draws the hover/focus states in index.css.
      const box = input.closest('.subLaborDateBox')
      expect(box).toBeTruthy()

      // The mark is decoration: the input beside it already carries the name, so
      // announcing the icon too would read the field twice.
      const icon = box!.querySelector('svg.subLaborDateBoxIcon')
      expect(icon).toBeTruthy()
      expect(icon!.getAttribute('aria-hidden')).toBe('true')
    })

    it('still shows the short MM/DD/YY form the office reads (v2.1628 stays intact)', async () => {
      const { handleRef } = mountHarness()
      await act(async () => handleRef.current!.openNew())

      const input = screen.getByLabelText('Date of Labor') as HTMLInputElement
      const box = input.closest('.subLaborDateBox')!
      const [y, m, d] = input.value.split('-')
      expect(box.textContent).toContain(`${m}/${d}/${y!.slice(2)}`)
    })

    it('a typed date reaches the input (the picker is still the one control)', async () => {
      const { handleRef } = mountHarness()
      await act(async () => handleRef.current!.openNew())

      const input = screen.getByLabelText('Date of Labor') as HTMLInputElement
      await act(async () => {
        fireEvent.change(input, { target: { value: '2026-09-11' } })
      })
      expect(input.value).toBe('2026-09-11')
      expect(input.closest('.subLaborDateBox')!.textContent).toContain('09/11/26')
    })

    it('the edit form is deliberately untouched — it renders a plain native date input', async () => {
      const { handleRef } = mountHarness()
      await act(async () => handleRef.current!.openEdit(makeLaborJob({ job_number: 'HCP-12' })))
      // Edit mode already shows the browser's own calendar indicator, so it never
      // had the problem the new-sheet box had. Keep the scope honest.
      expect(document.querySelector('.subLaborDateBox')).toBeNull()
    })
  })
})
