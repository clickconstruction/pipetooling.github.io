// @vitest-environment jsdom
/**
 * Render smoke for the arrival sheet (punch list #502, PR 3b): each load with who brings it and when it was due, All
 * of it is here sending the press with the place and turning the card into what was kept, Some is missing asking for
 * the words first, a load already called short saying so, a refusal shown in the database's words with the presses
 * still there, a place that never comes not stopping the press, and the ticket put with the delivery. The words and
 * the press's arguments are `deliveryArrival.ts` (kernel-tested); this holds the wiring. Every name is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { TicketSaveOutcome } from '../../hooks/useTicketCapture'
import type { ArriveArgs, JobLoad } from '../../lib/materials/deliveryArrival'
import type { DeliveryArrivalIo } from '../../lib/materials/deliveryArrivalIo'
import type { MyFix, MyFixFailure } from '../../lib/materials/myLocation'
import DeliveryArrivalSheet from './DeliveryArrivalSheet'

// The Ticket press is its own screen with its own tests. Here it is a press that says a ticket was saved.
const ticket = vi.hoisted(() => ({ outcome: { kind: 'sent', ticketId: 't-1' } as { kind: 'sent' | 'kept'; ticketId: string } }))
vi.mock('../tickets/TicketPress', () => ({
  TicketPress: ({ onTicket, jobId }: { onTicket?: (o: TicketSaveOutcome) => void; jobId?: string | null }) => (
    <button type="button" data-testid="ticket-press" data-job={jobId ?? ''} onClick={() => onTicket?.(ticket.outcome)}>
      Ticket · take its photo
    </button>
  ),
}))

const TODAY = '2026-12-08'
const NOON = Date.parse('2026-12-08T15:15:00Z')

const IRON: JobLoad = { key: 'wait:w-iron', source: 'wait', waitId: 'w-iron', lineIds: [], title: 'Cast iron, level 2', from: 'Larkspur Supply', expectedOn: TODAY, short: null }
const COPPER: JobLoad = { key: 'order:l-1,l-2', source: 'order', waitId: null, lineIds: ['l-1', 'l-2'], title: 'Copper, 3/4 in. and 1 more', from: '', expectedOn: '2026-12-04', short: { missing: '2 boxes', at: '2026-12-07T17:40:00Z', by: 'Ana Reyes' } }

type Ask = (onOk: (p: MyFix) => void, onFail: (why: MyFixFailure) => void) => void
const HERE: Ask = (onOk) => onOk({ lat: 30.2, lng: -97.7, accuracyM: 9 })
const NO_PLACE: Ask = (_ok, onFail) => onFail('refused')
const NEVER: Ask = () => undefined

function mount(over: { loads?: JobLoad[]; io?: Partial<DeliveryArrivalIo>; askFix?: Ask; userId?: string | null; tellOffice?: (arrivalId: string) => Promise<{ told: number; pushed: number; held: number; already: boolean } | null> } = {}) {
  const io: DeliveryArrivalIo = { loads: vi.fn(async () => []), arrive: vi.fn(async () => 'arr-1'), setTicket: vi.fn(async () => {}), land: vi.fn(async () => null), ...over.io }
  const onChanged = vi.fn()
  const onClose = vi.fn()
  const onLanded = vi.fn()
  const tellOffice = over.tellOffice ?? vi.fn(async () => null)
  renderWithProviders(
    <DeliveryArrivalSheet jobId="job-cedar" loads={over.loads ?? [IRON, COPPER]} userId={over.userId === undefined ? 'u-ana' : over.userId} byName="Ana Reyes" io={io} today={TODAY} now={() => NOON} askFix={over.askFix ?? HERE} fixWaitMs={5} onChanged={onChanged} onLanded={onLanded} tellOffice={tellOffice} onClose={onClose} />,
  )
  return { io, onChanged, onClose, onLanded, tellOffice }
}

const cardOf = (title: string) => screen.getAllByTestId('arrival-load').find((c) => c.textContent?.includes(title)) as HTMLElement

afterEach(() => {
  cleanup()
  ticket.outcome = { kind: 'sent', ticketId: 't-1' }
})

describe('DeliveryArrivalSheet', () => {
  it('names each load, who brings it and when it was due, and says what a short one was missing', () => {
    mount()
    expect(screen.getByRole('dialog', { name: 'Arriving today' })).toBeTruthy()
    expect(screen.getAllByTestId('arrival-load-title').map((t) => t.textContent)).toEqual(['Cast iron, level 2', 'Copper, 3/4 in. and 1 more'])
    expect(cardOf('Cast iron').textContent).toContain('from Larkspur Supply · due today')
    expect(cardOf('Copper').textContent).toContain('was due Dec 4')
    expect(within(cardOf('Copper')).getByTestId('arrival-load-short').textContent).toBe('It came short Dec 7. Ana Reyes said what is missing: 2 boxes.')
    expect(within(cardOf('Cast iron')).queryByTestId('arrival-load-short')).toBeNull()
    expect(screen.getByText('The press keeps the time and where you stand.')).toBeTruthy()
  })

  it('All of it is here sends the press with the place, says what was kept and offers the ticket', async () => {
    const { io, onChanged } = mount()
    fireEvent.click(within(cardOf('Cast iron')).getByRole('button', { name: 'All of it is here' }))
    await waitFor(() => expect(within(cardOf('Cast iron')).getByTestId('arrival-kept').textContent).toBe('In 9:15 am · all of it'))
    expect(io.arrive).toHaveBeenCalledWith<[ArriveArgs]>({ p_job_id: 'job-cedar', p_source: 'wait', p_wait_id: 'w-iron', p_line_ids: [], p_answer: 'all', p_missing: null, p_lat: 30.2, p_lng: -97.7, p_accuracy_m: 9 })
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(cardOf('Cast iron').textContent).toContain('It is marked in. Any work it held is free to start.')
    expect(within(cardOf('Cast iron')).queryByRole('button', { name: 'All of it is here' })).toBeNull()
    expect(within(cardOf('Cast iron')).getByTestId('ticket-press').getAttribute('data-job')).toBe('job-cedar')
    // The other load is still asked about.
    expect(within(cardOf('Copper')).getByRole('button', { name: 'All of it is here' })).toBeTruthy()
  })

  it('Some is missing asks for the words, and Keep sends them', async () => {
    const { io } = mount()
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'Some is missing' }))
    expect(io.arrive).not.toHaveBeenCalled()
    fireEvent.change(within(cardOf('Copper')).getByLabelText(/What is missing/), { target: { value: ' 1 box of elbows ' } })
    fireEvent.click(within(cardOf('Copper')).getByTestId('arrival-keep-short'))
    await waitFor(() => expect(within(cardOf('Copper')).getByTestId('arrival-kept').textContent).toBe('Kept 9:15 am · short 1 box of elbows'))
    expect(io.arrive).toHaveBeenCalledWith(expect.objectContaining({ p_source: 'order', p_wait_id: null, p_line_ids: ['l-1', 'l-2'], p_answer: 'short', p_missing: '1 box of elbows' }))
    expect(cardOf('Copper').textContent).toContain('The load stays on the list until all of it is here.')
  })

  it('Cancel puts the two answers back, and Keep with nothing typed says some is missing', async () => {
    const { io } = mount({ loads: [IRON] })
    fireEvent.click(screen.getByRole('button', { name: 'Some is missing' }))
    fireEvent.click(screen.getByTestId('arrival-cancel-short'))
    expect(screen.getByRole('button', { name: 'All of it is here' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Some is missing' }))
    fireEvent.click(screen.getByTestId('arrival-keep-short'))
    await waitFor(() => expect(screen.getByTestId('arrival-kept').textContent).toBe('Kept 9:15 am · some is missing'))
    expect(io.arrive).toHaveBeenCalledWith(expect.objectContaining({ p_answer: 'short', p_missing: null }))
  })

  it('a refusal is shown in its own words, and the presses stay', async () => {
    const { onChanged } = mount({ loads: [IRON], io: { arrive: vi.fn(async () => { throw new Error('A training account cannot say a delivery is here.') }) } })
    fireEvent.click(screen.getByRole('button', { name: 'All of it is here' }))
    expect((await screen.findByTestId('arrival-error')).textContent).toBe('A training account cannot say a delivery is here.')
    expect(screen.getByRole('button', { name: 'All of it is here' })).toBeTruthy()
    expect(screen.queryByTestId('arrival-kept')).toBeNull()
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('a phone that gives no place, or none in time, never stops the press', async () => {
    const refused = mount({ loads: [IRON], askFix: NO_PLACE })
    fireEvent.click(screen.getByRole('button', { name: 'All of it is here' }))
    await screen.findByTestId('arrival-kept')
    expect(refused.io.arrive).toHaveBeenCalledWith(expect.objectContaining({ p_lat: null, p_lng: null, p_accuracy_m: null }))
    cleanup()
    const slow = mount({ loads: [IRON], askFix: NEVER })
    fireEvent.click(screen.getByRole('button', { name: 'All of it is here' }))
    await screen.findByTestId('arrival-kept')
    expect(slow.io.arrive).toHaveBeenCalledWith(expect.objectContaining({ p_lat: null, p_lng: null }))
  })

  it('a ticket that was sent is put with the delivery', async () => {
    const { io } = mount({ loads: [IRON] })
    fireEvent.click(screen.getByRole('button', { name: 'All of it is here' }))
    fireEvent.click(await screen.findByTestId('ticket-press'))
    expect((await screen.findByTestId('arrival-ticket-tied')).textContent).toBe('The ticket’s photo is with this delivery.')
    expect(io.setTicket).toHaveBeenCalledWith('arr-1', 't-1')
    expect(screen.queryByTestId('ticket-press')).toBeNull()
  })

  it('a ticket kept on the phone says so, and one the database will not take says why', async () => {
    ticket.outcome = { kind: 'kept', ticketId: 't-2' }
    const kept = mount({ loads: [IRON] })
    fireEvent.click(screen.getByRole('button', { name: 'All of it is here' }))
    fireEvent.click(await screen.findByTestId('ticket-press'))
    expect((await screen.findByTestId('arrival-ticket-on-phone')).textContent).toContain('kept on the phone')
    expect(kept.io.setTicket).not.toHaveBeenCalled()
    cleanup()
    ticket.outcome = { kind: 'sent', ticketId: 't-3' }
    mount({ loads: [IRON], io: { setTicket: vi.fn(async () => { throw new Error('That ticket is not one you took. Take its photo again.') }) } })
    fireEvent.click(screen.getByRole('button', { name: 'All of it is here' }))
    fireEvent.click(await screen.findByTestId('ticket-press'))
    expect((await screen.findByRole('alert')).textContent).toBe('The ticket is on the job, and could not be put with this delivery. That ticket is not one you took. Take its photo again.')
    // The camera is still offered.
    expect(screen.getByTestId('ticket-press')).toBeTruthy()
  })

  it('an order with all of it here is landed in Unsorted, and the sheet says what landed', async () => {
    const { io, onLanded } = mount({ io: { land: vi.fn(async () => ({ landed: 2, order: 'PO-118', why: null })) } })
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'All of it is here' }))
    await waitFor(() => expect(within(cardOf('Copper')).getByTestId('arrival-landed').textContent).toBe('2 lines from order PO-118 landed in Unsorted. Put the parts away from there.'))
    expect(io.land).toHaveBeenCalledWith('arr-1')
    expect(onLanded).toHaveBeenCalledWith('job-cedar')
  })

  it('a wait, and a load that came short, are not landed', async () => {
    const { io } = mount()
    fireEvent.click(within(cardOf('Cast iron')).getByRole('button', { name: 'All of it is here' }))
    await within(cardOf('Cast iron')).findByTestId('arrival-kept')
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'Some is missing' }))
    fireEvent.click(within(cardOf('Copper')).getByTestId('arrival-keep-short'))
    await within(cardOf('Copper')).findByTestId('arrival-kept')
    expect(io.land).not.toHaveBeenCalled()
  })

  it('an order the office lands from the bill says nothing new, and reads no ledger again', async () => {
    const { io, onLanded } = mount({ io: { land: vi.fn(async () => ({ landed: 0, order: null, why: 'no_number' as const })) } })
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'All of it is here' }))
    await waitFor(() => expect(io.land).toHaveBeenCalledTimes(1))
    await within(cardOf('Copper')).findByTestId('arrival-kept')
    expect(within(cardOf('Copper')).queryByTestId('arrival-landed')).toBeNull()
    expect(within(cardOf('Copper')).queryByTestId('arrival-land-error')).toBeNull()
    expect(onLanded).not.toHaveBeenCalled()
  })

  it('a landing that fails says why, and the arrival stays kept', async () => {
    mount({ io: { land: vi.fn(async () => { throw new Error('The person who took the delivery in lands it.') }) } })
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'All of it is here' }))
    await waitFor(() => expect(within(cardOf('Copper')).getByTestId('arrival-land-error').textContent).toBe('Arrival saved. We could not confirm the inventory update. The person who took the delivery in lands it.'))
    expect(within(cardOf('Copper')).getByTestId('arrival-kept')).toBeTruthy()
  })

  it('checks an ambiguous reply and never reoffers a committed posting', async () => {
    const receipt = vi.fn().mockResolvedValueOnce({ landed: 2, order: 'PO-12', why: null })
    const { io, onLanded } = mount({ io: { land: vi.fn().mockRejectedValue(new Error('Lost reply')), receipt } })
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'All of it is here' }))
    await screen.findByText(/2 lines from order PO-12/)
    expect(receipt).toHaveBeenCalledWith('arr-1')
    expect(io.land).toHaveBeenCalledTimes(1)
    expect(onLanded).toHaveBeenCalledWith('job-cedar')
    expect(screen.queryByRole('button', { name: 'Retry inventory' })).toBeNull()
  })

  it('stops a stale tab from retrying a request already closed by the office', async () => {
    const receipt = vi.fn().mockResolvedValue({ landed: 0, order: null, why: 'unconfirmed' })
    const { io, onLanded } = mount({ io: { receipt } })
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'All of it is here' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No open inventory update')
    expect(receipt).toHaveBeenCalledWith('arr-1')
    expect(io.land).toHaveBeenCalledTimes(1)
    expect(onLanded).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Retry inventory' })).toBeNull()
  })

  it('checks again before a manual retry, including when the previous confirmation was offline', async () => {
    const receipt = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ landed: 2, order: 'PO-18', why: null })
    const { io, onLanded } = mount({ io: { land: vi.fn().mockRejectedValue(new Error('Lost reply')), receipt } })
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'All of it is here' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Retry inventory' }))
    await screen.findByText(/2 lines from order PO-18/)
    expect(receipt.mock.calls).toEqual([['arr-1'], ['arr-1']])
    expect(io.land).toHaveBeenCalledTimes(1)
    expect(onLanded).toHaveBeenCalledTimes(1)
  })

  it('explains a refusal without offering a retry that cannot work', async () => {
    const receipt = vi.fn()
    mount({ io: { land: vi.fn().mockRejectedValue(Object.assign(new Error('This delivery belongs to another person.'), { code: '42501' })), receipt } })
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'All of it is here' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Only the person who took this delivery')
    expect(receipt).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Retry inventory' })).toBeNull()
  })

  it('recovers a lost posting reply with the same id and keeps the ticket and arrival', async () => {
    let finish!: (result: { landed: number; order: string; why: null }) => void
    const held = new Promise<{ landed: number; order: string; why: null }>((done) => { finish = done })
    const land = vi.fn().mockRejectedValueOnce(new Error('Connection lost')).mockReturnValueOnce(held)
    const { io, onLanded, onChanged, tellOffice } = mount({ io: { land } })
    const load = within(cardOf('Copper'))
    fireEvent.click(load.getByRole('button', { name: 'All of it is here' }))
    const retry = await load.findByRole('button', { name: 'Retry inventory' })
    expect(load.getByRole('alert').textContent).toContain('Connection lost')
    fireEvent.click(load.getByTestId('ticket-press'))
    await load.findByTestId('arrival-ticket-tied')
    fireEvent.click(retry)
    fireEvent.click(retry)
    expect(load.queryByRole('button', { name: 'Retry inventory' })).toBeNull()
    expect(load.getByText('Updating inventory…')).toBeTruthy()
    finish({ landed: 2, order: 'PO-118', why: null })
    await load.findByTestId('arrival-landed')
    expect(land.mock.calls).toEqual([['arr-1'], ['arr-1']])
    expect(onLanded).toHaveBeenCalledWith('job-cedar')
    expect(io.arrive).toHaveBeenCalledTimes(1)
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(io.setTicket).toHaveBeenCalledTimes(1)
    expect(tellOffice).not.toHaveBeenCalled()
    expect(load.getByTestId('arrival-ticket-tied')).toBeTruthy()
  })

  it('keeps the retry on a missing reply and a blocked box, then stops on an earlier posting', async () => {
    const land = vi.fn().mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ landed: 0, order: 'PO-118', why: 'no_place' })
      .mockResolvedValueOnce({ landed: 0, order: 'PO-118', why: 'already' })
    const { onLanded } = mount({ io: { land } })
    const load = within(cardOf('Copper'))
    fireEvent.click(load.getByRole('button', { name: 'All of it is here' }))
    fireEvent.click(await load.findByRole('button', { name: 'Retry inventory' }))
    await load.findByText(/free the box name Unsorted/)
    fireEvent.click(load.getByRole('button', { name: 'Retry inventory' }))
    expect((await load.findByTestId('arrival-landed')).textContent).toContain('earlier load')
    expect(onLanded).toHaveBeenCalledTimes(1)
    expect(load.queryByRole('button', { name: 'Retry inventory' })).toBeNull()
  })

  it('a short load tells the office and says how many, and a load that is all in tells nobody', async () => {
    const { tellOffice } = mount({ tellOffice: vi.fn(async () => ({ told: 2, pushed: 1, held: 1, already: false })) })
    fireEvent.click(within(cardOf('Cast iron')).getByRole('button', { name: 'All of it is here' }))
    await within(cardOf('Cast iron')).findByTestId('arrival-kept')
    expect(tellOffice).not.toHaveBeenCalled()
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'Some is missing' }))
    fireEvent.click(within(cardOf('Copper')).getByTestId('arrival-keep-short'))
    await waitFor(() => expect(within(cardOf('Copper')).getByTestId('arrival-told-office').textContent).toBe('Told 2 people in the office.'))
    expect(tellOffice).toHaveBeenCalledWith('arr-1')
  })

  it('a tell that does not come back says nothing, and the short load stays kept', async () => {
    mount()
    fireEvent.click(within(cardOf('Copper')).getByRole('button', { name: 'Some is missing' }))
    fireEvent.click(within(cardOf('Copper')).getByTestId('arrival-keep-short'))
    await within(cardOf('Copper')).findByTestId('arrival-kept')
    expect(within(cardOf('Copper')).queryByTestId('arrival-told-office')).toBeNull()
  })

  it('with nobody signed in it offers no ticket, and with no load it says so', async () => {
    mount({ loads: [IRON], userId: null })
    fireEvent.click(screen.getByRole('button', { name: 'All of it is here' }))
    await screen.findByTestId('arrival-kept')
    expect(screen.queryByTestId('ticket-press')).toBeNull()
    cleanup()
    const { onClose } = mount({ loads: [] })
    expect(screen.getByTestId('delivery-arrival-sheet').textContent).toContain('Nothing waiting on a delivery')
    fireEvent.click(screen.getByTestId('arrival-done'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
