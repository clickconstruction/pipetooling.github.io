// @vitest-environment jsdom
/**
 * Render smoke for the bid form's footer (v2.3130): New Bid keeps a dedicated "Save bid for later"
 * button; the Edit tab autosaves — no Save button, a status line, "Open Counts", and the
 * close-guard strip with its three ways out.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { BidEditForm, BidEditFormSetters, BidEditFormValues } from '../../lib/bids/useBidEditForm'

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: 'dev', user: { id: 'u1' }, profileName: 'Dev' }) }))
vi.mock('../../contexts/JobFormModalContext', () => ({ useJobFormModal: () => null }))
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  const stub = makeSupabaseStub() as unknown as Record<string, unknown> & { from: (table: string) => Record<string, unknown> }
  const stubFrom = stub.from.bind(stub)
  return {
    supabase: {
      ...stub,
      from: (table: string) => {
        const b = stubFrom(table)
        if (table !== 'jobs_ledger') return b
        // The terms bar's given-up read (v2.5015): 881's open $3,000, only when it asks for the GC's bills.
        let asksForGc = false
        const or = b.or as (...a: unknown[]) => unknown
        b.or = (expr: string) => {
          asksForGc = expr.includes('and(gc_customer_id.eq.gc-rlc,bill_to_party.eq.gc)')
          or(expr)
          return b
        }
        b.then = (ok?: (v: unknown) => unknown, bad?: (e: unknown) => unknown) =>
          Promise.resolve({ data: asksForGc ? [{ revenue: 3000, payments_made: 0 }] : [], error: null }).then(ok, bad)
        return b
      },
    },
  }
})

import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { DATE_BOX_FIT_CLASS } from '../../lib/dateBoxFit'
import { todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import { BidFormModal, type BidFormAutosaveProps, type BidFormModalProps } from './BidFormModal'

const values: BidEditFormValues = {
  driveLink: '',
  plansLink: '',
  countToolingPlansLink: '',
  bidSubmissionLink: '',
  itbLinks: [],
  projectName: 'Kingsbury Clinic',
  projectId: '',
  developmentId: '',
  bidNumber: '403',
  address: '',
  gcContactName: '',
  gcContactPhone: '',
  gcContactEmail: '',
  projectContactExpanded: true,
  estimatorId: '',
  accountManagerId: '',
  formServiceTypeId: 'st-1',
  bidDueDate: '',
  bidDueTime: '',
  estimatedJobStartDate: '',
  designDrawingPlanDate: '',
  schedule: { start: '', end: '', noEnd: false },
  submittedTo: '',
  outcome: '',
  lossReason: '',
  lossCategory: null,
  bidValue: '',
  agreedValue: '',
  acceptedAlternateTags: [],
  declinedAlternateTags: [],
  profit: '',
  distanceFromOffice: '',
  robotOptOut: false,
  robotWay: 'blind',
  lastContact: '',
  notes: '',
  gcCustomerId: '',
  gcCustomerSearch: '',
}

const setterNames: Array<keyof BidEditFormSetters> = [
  'setDriveLink', 'setPlansLink', 'setCountToolingPlansLink', 'setBidSubmissionLink', 'setItbLinks', 'setProjectName', 'setProjectId',
  'setBidNumber', 'setAddress', 'setGcContactName', 'setGcContactPhone', 'setGcContactEmail', 'setProjectContactExpanded', 'setEstimatorId',
  'setAccountManagerId', 'setFormServiceTypeId', 'setBidDueDate', 'setBidDueTime', 'setEstimatedJobStartDate', 'setDesignDrawingPlanDate',
  'setSubmittedTo', 'setOutcome', 'setLossReason', 'setLossCategory', 'setBidValue', 'setAgreedValue', 'setProfit', 'setDistanceFromOffice',
  'setLastContact', 'setNotes', 'setGcCustomerId', 'setGcCustomerSearch',
]

function makeForm(): BidEditForm {
  const setters = Object.fromEntries(setterNames.map((n) => [n, vi.fn()])) as unknown as BidEditFormSetters
  return { values, setters, reset: vi.fn(), loadFromBid: vi.fn(), initialValues: values, markSaved: vi.fn(), missingFields: [], canSubmit: true }
}

const savedBid = {
  id: 'bid-1',
  project_name: 'Kingsbury Clinic',
  bid_number: '403',
  customer_id: null,
  gc_builder_id: null,
  bid_date_sent: null,
  outcome: null,
  service_type_id: 'st-1',
  working_board_archived_at: null,
  customers: null,
  bids_gc_builders: null,
} as unknown as BidWithBuilder

function makeAutosave(overrides: Partial<BidFormAutosaveProps> = {}): BidFormAutosaveProps {
  return {
    status: 'saved',
    dirty: false,
    retry: vi.fn(),
    closeFlushState: 'idle',
    retryClose: vi.fn(),
    keepEditing: vi.fn(),
    closeWithoutSaving: vi.fn(),
    ...overrides,
  }
}

function baseProps(overrides: Partial<BidFormModalProps> = {}): BidFormModalProps {
  return {
    open: true,
    editingBid: null,
    closeBidForm: vi.fn(),
    saveBid: vi.fn((e) => e.preventDefault()),
    form: makeForm(),
    projects: [],
    estimatorUsers: [],
    myRole: 'dev',
    visibleServiceTypes: [{ id: 'st-1', name: 'Plumbing', color: null }],
    bidDateSent: '',
    handleBidDateSentInputChange: vi.fn(),
    handleBidDateSentBlur: vi.fn(),
    onGcRollupDateChanged: vi.fn(),
    pendingAttestationForDate: null,
    pendingBidDateSentAttestation: null,
    gcCustomerDropdownOpen: false,
    setGcCustomerDropdownOpen: vi.fn(),
    customers: [],
    loadCustomers: vi.fn(),
    getCustomerDisplay: (c) => c.name,
    getGcBuilderPhone: () => '',
    getGcBuilderEmail: () => '',
    saveBidAndOpenCounts: vi.fn(),
    savingBid: false,
    setDeleteBidModalOpen: vi.fn(),
    setDeleteConfirmProjectName: vi.fn(),
    setError: vi.fn(),
    ...overrides,
  }
}

describe('BidFormModal · the choice of three (punch list #468, step 2)', () => {
  function formWith(over: Partial<typeof values>) {
    const form = makeForm()
    const setRobotOptOut = vi.fn()
    const setRobotWay = vi.fn()
    return { form: { ...form, values: { ...values, ...over }, setters: { ...form.setters, setRobotOptOut, setRobotWay } }, setRobotOptOut, setRobotWay }
  }

  it('where Beside me is not offered the tick stays and the form reads as it did', async () => {
    renderWithProviders(<BidFormModal {...baseProps()} />)
    await settle()
    expect(screen.queryByTestId('robot-way-choice')).toBeNull()
    expect(screen.getByLabelText('Don’t let robots shadow this bid')).toBeTruthy()
  })

  it('a new bid it is offered on starts Beside me, and a press writes the way and the opt-out', async () => {
    const { form, setRobotOptOut, setRobotWay } = formWith({ robotWay: '' })
    renderWithProviders(<BidFormModal {...baseProps({ form, besideOffered: true })} />)
    await settle()
    const choice = screen.getByTestId('robot-way-choice')
    const presses = [...choice.querySelectorAll('button')]
    expect(presses.map((b) => b.getAttribute('data-way'))).toEqual(['beside', 'blind', 'left'])
    expect(presses.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false'])
    expect(screen.getByTestId('robot-way-means').textContent).toContain('Only independent estimates count toward the blind score.')
    expect(screen.queryByLabelText('Don’t let robots shadow this bid')).toBeNull()
    fireEvent.click(presses[1]!)
    expect(setRobotOptOut).toHaveBeenLastCalledWith(false)
    expect(setRobotWay).toHaveBeenLastCalledWith('blind')
    fireEvent.click(presses[2]!)
    expect(setRobotOptOut).toHaveBeenLastCalledWith(true)
    expect(setRobotWay).toHaveBeenCalledTimes(1)
  })

  it('a bid left to her shows that press chosen and keeps Beside me one press away', async () => {
    const { form } = formWith({ robotWay: 'beside', robotOptOut: true })
    renderWithProviders(<BidFormModal {...baseProps({ form, besideOffered: true, editingBid: savedBid, autosave: makeAutosave() })} />)
    await settle()
    const presses = [...screen.getByTestId('robot-way-choice').querySelectorAll('button')]
    expect(presses.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true'])
    expect(screen.getByTestId('robot-readiness-line').textContent).toContain('Choose “Show me Astra’s suggestions” or “Compare after I bid” to put it back.')
  })
})

describe('BidFormModal footer (v2.3130)', () => {
  it('New Bid keeps a dedicated Save bid for later button and Start counting fixtures', async () => {
    const props = baseProps()
    renderWithProviders(<BidFormModal {...props} />)
    await settle()
    expect(screen.getByRole('button', { name: 'Save bid for later' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Start counting fixtures' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Save bid for later' }))
    expect(props.saveBid).toHaveBeenCalledTimes(1)
  })

  it('Edit tab: no Save button, a status line, Open Counts, and Enter submits nothing', async () => {
    const props = baseProps({ editingBid: savedBid, embedded: true, autosave: makeAutosave() })
    const { container } = renderWithProviders(<BidFormModal {...props} />)
    await settle()
    expect(screen.queryByRole('button', { name: 'Save bid for later' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Open Counts' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Saved')
    const form = container.querySelector('form')
    expect(form).toBeTruthy()
    fireEvent.submit(form!)
    expect(props.saveBid).not.toHaveBeenCalled()
    // v2.3175 — a saved bid renders the Price requests table under Plans (empty here: the stub returns no rows).
    expect(await screen.findByText('Price requests')).toBeTruthy()
    expect(await screen.findByText('No price requests on this bid yet.')).toBeTruthy()
  })

  it('a failed autosave says so and offers Retry', async () => {
    const autosave = makeAutosave({ status: 'error', dirty: true })
    renderWithProviders(<BidFormModal {...baseProps({ editingBid: savedBid, embedded: true, autosave })} />)
    await settle()
    expect(screen.getByRole('status').textContent).toContain('Couldn’t save your latest change')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(autosave.retry).toHaveBeenCalledTimes(1)
  })

  it('a failed close-flush keeps the window open with Retry / Keep editing / Close without saving', async () => {
    const autosave = makeAutosave({ closeFlushState: 'error' })
    renderWithProviders(<BidFormModal {...baseProps({ editingBid: savedBid, embedded: true, autosave })} />)
    await settle()
    const strip = screen.getByRole('alert')
    expect(strip.textContent).toContain('the window stays open')
    fireEvent.click(screen.getByRole('button', { name: 'Close without saving' }))
    expect(autosave.closeWithoutSaving).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(autosave.keepEditing).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(autosave.retryClose).toHaveBeenCalledTimes(1)
  })
})

describe('BidFormModal date boxes on a phone (finding 498)', () => {
  // On a phone at 375 points Bid Due Date, Bid Date Sent and the Schedule's End ran past the right edge of the screen:
  // Safari on an iPhone sizes its own date control by its content whatever `box-sizing` the page set, so a box of
  // `width: 100%` stood wider than its column by its padding and border. jsdom lays nothing out, so this holds the
  // facts that keep a box in its column. The simulator's measure proves the fit.
  it('every date and time box is held to its column, and the phone’s one column cannot grow with a box', async () => {
    const props = baseProps({ editingBid: savedBid, embedded: true, autosave: makeAutosave() })
    const { container } = renderWithProviders(<BidFormModal {...props} />)
    await settle()
    // The window's own boxes. The schedule's two are `BidScheduleFields`', which already held theirs and were not seen wide.
    const boxes = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="date"], input[type="datetime-local"], input[type="time"]')).filter(
      (box) => !box.closest('[data-testid="bid-form-schedule"]'),
    )
    const due = container.querySelector<HTMLInputElement>('#bid-form-bid-due-date')!
    const sent = screen.getByText('Bid Date Sent').parentElement!.querySelector<HTMLInputElement>('input[type="date"]')!
    expect(boxes).toContain(due)
    expect(boxes).toContain(sent)
    expect(boxes.length).toBeGreaterThanOrEqual(2)
    for (const box of boxes) {
      expect(parseFloat(box.style.minWidth), box.id || box.type).toBe(0)
      expect(box.style.maxWidth, box.id || box.type).toBe('100%')
    }
    // Every date and time box of the window, the schedule's two included, has Safari's control taken off by the class.
    const every = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="date"], input[type="datetime-local"], input[type="time"]'))
    expect(every.filter((box) => box.closest('[data-testid="bid-form-schedule"]')).length).toBe(2)
    for (const box of every) expect(box.classList.contains(DATE_BOX_FIT_CLASS), box.id || box.type).toBe(true)
    const rules = Array.from(container.querySelectorAll('style')).map((el) => el.textContent ?? '').join('\n')
    expect(rules).toContain('.bid-form-grid-3 { grid-template-columns: minmax(0, 1fr) !important; }')
    expect(rules).toContain('.bid-form-grid-2 { grid-template-columns: minmax(0, 1fr) !important; }')
    // A bare 1fr is as wide as its widest box at the least: the rule that let a box push the column out.
    expect(rules).not.toMatch(/grid-template-columns: 1fr !important/)
  })
})

describe('BidFormModal · Bid Date Sent is tied to its label (finding 623)', () => {
  it('the box is named by its label, as Bid Due Date is', async () => {
    renderWithProviders(<BidFormModal {...baseProps({ editingBid: savedBid, embedded: true, autosave: makeAutosave() })} />)
    await settle()
    const sent = screen.getByLabelText('Bid Date Sent') as HTMLInputElement
    expect(sent.type).toBe('date')
    expect((screen.getByLabelText('When is the bid due?') as HTMLInputElement).type).toBe('date')
  })
})

describe('BidFormModal · the line under Bid Date Sent (finding 559)', () => {
  it('a sent day still to come is not read as sent, and today reads as today', async () => {
    const today = todayYmdInAppTz()
    const view = renderWithProviders(<BidFormModal {...baseProps({ editingBid: savedBid, embedded: true, autosave: makeAutosave(), bidDateSent: ymdAddDays(today, 2) })} />)
    await settle()
    expect(screen.getByTestId('bid-form-sent-line').textContent).toBe('This day is still to come. It is 2 days ahead.')
    view.unmount()
    renderWithProviders(<BidFormModal {...baseProps({ editingBid: savedBid, embedded: true, autosave: makeAutosave(), bidDateSent: today })} />)
    await settle()
    expect(screen.getByTestId('bid-form-sent-line').textContent).toBe('Sent today.')
  })
})

describe('BidFormModal footer — Archive from board (v2.4266)', () => {
  it('an archivable bid gets the live button, and a press asks the parent to confirm', async () => {
    const onRequestArchiveFromUnsentWorking = vi.fn()
    renderWithProviders(
      <BidFormModal
        {...baseProps({ editingBid: savedBid, embedded: true, autosave: makeAutosave(), onRequestArchiveFromUnsentWorking })}
      />,
    )
    await settle()
    const btn = screen.getByRole('button', { name: 'Archive from board' })
    expect(btn.getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(btn)
    expect(onRequestArchiveFromUnsentWorking).toHaveBeenCalledTimes(1)
  })

  it('a blocked bid keeps the button, greyed, with the reason as its title — and a press still asks the parent (which says why)', async () => {
    const onRequestArchiveFromUnsentWorking = vi.fn()
    const reason = 'Archive is for bids that have not been sent. This one was sent Sep 12, 2026. To archive it, clear its Bid Date Sent first. If the bid is dead, set Win / Loss to Lost instead.'
    renderWithProviders(
      <BidFormModal
        {...baseProps({
          editingBid: savedBid,
          embedded: true,
          autosave: makeAutosave(),
          onRequestArchiveFromUnsentWorking,
          archiveFromBoardBlockedReason: reason,
        })}
      />,
    )
    await settle()
    const btn = screen.getByRole('button', { name: 'Archive from board' })
    expect(btn.getAttribute('aria-disabled')).toBe('true')
    expect(btn.getAttribute('title')).toBe(reason)
    expect(btn.hasAttribute('disabled')).toBe(false)
    fireEvent.click(btn)
    expect(onRequestArchiveFromUnsentWorking).toHaveBeenCalledTimes(1)
  })

  it('an archived bid reads Put back on board and a press calls the un-archive', async () => {
    const onRequestArchiveFromUnsentWorking = vi.fn()
    const onRequestUnarchiveFromBoard = vi.fn()
    renderWithProviders(
      <BidFormModal
        {...baseProps({
          editingBid: { ...savedBid, working_board_archived_at: '2026-09-20T10:00:00Z' },
          embedded: true,
          autosave: makeAutosave(),
          onRequestArchiveFromUnsentWorking,
          onRequestUnarchiveFromBoard,
          archivedFromBoard: true,
        })}
      />,
    )
    await settle()
    expect(screen.queryByRole('button', { name: 'Archive from board' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Put back on board' }))
    expect(onRequestUnarchiveFromBoard).toHaveBeenCalledTimes(1)
    expect(onRequestArchiveFromUnsentWorking).not.toHaveBeenCalled()
  })
})

describe('New Bid · the terms bar reads the GC the job billed (the owner’s call of 2026-10-09)', () => {
  it('881’s shape: picking RLC- Dunmere Mallin shows the Deposit required? nudge for the bill it owed', async () => {
    const form = makeForm()
    const props = baseProps({
      form: { ...form, values: { ...values, gcCustomerId: 'gc-rlc' } },
      customers: [{ id: 'gc-rlc', name: 'RLC- Dunmere Mallin' } as unknown as BidFormModalProps['customers'][number]],
    })
    renderWithProviders(<BidFormModal {...props} />)
    await settle()
    expect(await screen.findByText('The office gave up on 1 bill from this customer ($3,000) — set Deposit required?')).toBeTruthy()
  })
})
