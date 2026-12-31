// @vitest-environment jsdom
/**
 * Render smoke for Materials → Deliveries (punch list #502, PR 2): the mock-up's four sections with their counts, a
 * late load's Call the rep as a phone link with the rep beside it, the words and the door where no rep is on file,
 * Set the day opening the day's field in place and writing, a day changed on a load that has one, the empty list,
 * and a read or a write that fails showing its reason. The sections and the words are `deliveriesByDay.ts`
 * (kernel-tested); this holds the wiring. Every name, number and place is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import type { DeliveryLoad } from '../../lib/materials/deliveriesByDay'
import type { DeliveryArrivalIo } from '../../lib/materials/deliveryArrivalIo'
import type { DeliveryLoadsIo } from '../../lib/materials/deliveryLoadsIo'
import MaterialsDeliveriesTab from './MaterialsDeliveriesTab'

vi.mock('../../hooks/useAuth', async () => {
  const m = await import('../../test/renderSmokeMocks')
  return m.useAuthModuleMock({ role: 'assistant' })
})
vi.mock('../../lib/materials/onSiteStore', () => ({ loadJob: vi.fn() }))
// The arrival sheet's ticket camera is the Ticket press, which has its own tests.
vi.mock('../tickets/TicketPress', () => ({ TicketPress: () => <span data-testid="ticket-press" /> }))
// The mock-up's day: Tue Dec 8 2026.
vi.mock('../../utils/dateUtils', async (orig) => ({ ...(await orig<typeof import('../../utils/dateUtils')>()), todayYmdInAppTz: () => '2026-12-08' }))

const TODAY = '2026-12-08'

function load(over: Partial<DeliveryLoad> & { id: string }): DeliveryLoad {
  return { source: 'wait', title: 'Cast iron, level 2', job: 'Cedar Hollow Lofts', jobId: 'job-cedar', projectId: 'proj-cedar', lineIds: [], from: 'Larkspur Supply', orderedOn: '2026-12-01', expectedOn: TODAY, shippedOn: null, arrival: null, holds: [], rep: null, ...over }
}

/** The mock-up's five loads. */
const LOADS: DeliveryLoad[] = [
  load({ id: 'wait:w-iron', holds: [{ name: 'Rough-in, level 2', start: '2026-12-09' }], rep: { name: 'Dana Whitlow', phone: '(512) 555-0142' } }),
  load({ id: 'order:l-heaters', source: 'order', projectId: null, lineIds: ['l-heaters'], title: 'Water heaters, 6', job: '9001 · Larkspur Lane', arrival: { on: TODAY, at: '2026-12-08T15:15:00Z', answer: 'all', missing: null } }),
  load({ id: 'order:l-copper', source: 'order', projectId: null, lineIds: ['l-copper'], title: 'Copper, 3/4 in.', job: '9002 · Tamarack Court', arrival: { on: TODAY, at: '2026-12-08T17:40:00Z', answer: 'short', missing: '2 boxes' } }),
  load({ id: 'wait:w-roof', title: 'Rooftop units', expectedOn: '2026-12-10', shippedOn: '2026-12-07', holds: [{ name: 'Mechanical · Rooftop units', start: '2026-12-12' }] }),
  load({ id: 'order:l-backflow', source: 'order', projectId: null, lineIds: ['l-backflow', 'l-backflow-2'], title: 'Backflow preventers', job: '', jobId: null, from: '', orderedOn: '2026-12-03', expectedOn: null }),
]

function mount(io: Partial<DeliveryLoadsIo> = {}, arrivalIo?: DeliveryArrivalIo) {
  const whole: DeliveryLoadsIo = { read: vi.fn(async () => LOADS), setDay: vi.fn(async () => {}), ...io }
  renderWithProviders(<MaterialsDeliveriesTab io={whole} arrivalIo={arrivalIo} />)
  return whole
}

const rowOf = (title: string) => screen.getAllByTestId('delivery-row').find((r) => r.textContent?.includes(title)) as HTMLElement

afterEach(() => cleanup())

describe('MaterialsDeliveriesTab', () => {
  it('shows the order under the correct load and refreshes inventory without another arrival after retry', async () => {
    const item = { ...LOADS[1]!, orderInfo: { label: 'Linked order · East wing · Supplier ref 88', conflict: false } }
    const read = vi.fn().mockResolvedValueOnce([{ ...item, inventoryNote: 'Inventory update pending for this receipt.' }, LOADS[0]])
      .mockResolvedValue([{ ...item, inventoryNote: 'This receipt posted the whole order to Unsorted.' }, LOADS[0]])
    const arrivalIo: DeliveryArrivalIo = {
      loads: vi.fn(), arrive: vi.fn(), setTicket: vi.fn(), land: vi.fn(async () => ({ landed: 1, order: 'East wing', why: null })),
      pending: vi.fn(async () => [{ id: 'r', order: 'East wing', jobId: 'job-cedar', jobName: 'Cedar', on: TODAY, at: TODAY + 'T15:15:00Z' }]),
    }
    mount({ read }, arrivalIo)
    await screen.findByText(/Inventory update pending for this receipt/)
    expect(rowOf('Water heaters').textContent).toContain('Linked order · East wing · Supplier ref 88')
    expect(rowOf('Cast iron').textContent).not.toContain('Supplier ref')
    fireEvent.click(screen.getByRole('button', { name: 'Retry inventory' }))
    await screen.findByText('This receipt posted the whole order to Unsorted.')
    expect(arrivalIo.arrive).not.toHaveBeenCalled()
    expect(arrivalIo.land).toHaveBeenCalledTimes(1)
  })

  it('reopens a saved receipt across days without posting on read or recording another arrival', async () => {
    const land = vi.fn(async () => ({ landed: 0, order: null, why: 'changed' as const }))
    const pending = vi.fn(async () => [{ id: 'past-1', order: 'PO-18', jobId: 'job-cedar', jobName: 'Cedar', on: '2026-12-02', at: '2026-12-02T12:00:00Z' }])
    const arrivalIo: DeliveryArrivalIo = { loads: vi.fn(), arrive: vi.fn(), setTicket: vi.fn(), pending, land }
    mount({ read: vi.fn(async () => []) }, arrivalIo)
    await screen.findByText(/Cedar · PO-18/)
    cleanup()
    mount({ read: vi.fn(async () => []) }, arrivalIo)
    const retry = await screen.findByRole('button', { name: 'Retry inventory' })
    expect(land).not.toHaveBeenCalled()
    fireEvent.click(retry)
    await screen.findByText(/The order changed/)
    expect(land.mock.calls).toEqual([['past-1']])
    expect(arrivalIo.arrive).not.toHaveBeenCalled()
    expect(arrivalIo.setTicket).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Retry inventory' })).toBeNull()
  })

  it('draws the sections in order, each with its count, and each load under its day', async () => {
    const io = mount()
    await screen.findByRole('heading', { name: /Needs a call/ })
    expect(io.read).toHaveBeenCalledWith(TODAY)
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Needs a call1', 'Today, Tue Dec 82', 'Thu Dec 101', 'No day yet1'])
    expect(screen.getAllByTestId('delivery-row').map((r) => [r.getAttribute('data-standing'), within(r).getByTestId('delivery-title').textContent])).toEqual([
      ['call', 'Cast iron, level 2'],
      ['in', 'Water heaters, 6'],
      ['in', 'Copper, 3/4 in.'],
      ['coming', 'Rooftop units'],
      ['noDay', 'Backflow preventers'],
    ])
  })

  it('says where each load stands, with the job and what waits on it under the name', async () => {
    mount()
    await screen.findByRole('heading', { name: /Needs a call/ })
    const late = rowOf('Cast iron, level 2')
    expect(within(late).getByTestId('delivery-status').textContent).toBe('due today, not in')
    expect(late.textContent).toContain('Cedar Hollow Lofts · Rough-in, level 2 starts tomorrow and cannot without it')
    // The job, the work and the hour are values the app works out: drawn apart from the words, in bold.
    expect([...late.querySelectorAll('[data-value="worked-out"]')].map((v) => v.textContent)).toEqual(['Cedar Hollow Lofts', 'Rough-in, level 2'])
    expect(within(rowOf('Water heaters, 6')).getByTestId('delivery-status').textContent).toBe('In 9:15 am · all of it')
    expect(within(rowOf('Copper, 3/4 in.')).getByTestId('delivery-status').textContent).toBe('In 11:40 am · short 2 boxes')
    expect(within(rowOf('Rooftop units')).getByTestId('delivery-status').textContent).toBe('Shipped')
    expect(rowOf('Rooftop units').textContent).toContain('needed Dec 12')
    expect(rowOf('Backflow preventers').textContent).toContain('Purchase order sent Dec 3')
  })

  it('Call the rep is a phone link with the rep beside it, on the late load alone', async () => {
    mount()
    await screen.findByRole('heading', { name: /Needs a call/ })
    const call = screen.getByRole('link', { name: 'Call the rep' })
    expect(call.getAttribute('href')).toBe('tel:+15125550142')
    expect(rowOf('Cast iron, level 2').textContent).toContain('Dana Whitlow at Larkspur Supply')
    expect(screen.getAllByRole('link', { name: 'Call the rep' })).toHaveLength(1)
  })

  it('a late load with no rep on file says so, with the door to Supply houses', async () => {
    mount({ read: vi.fn(async () => [load({ id: 'wait:w-iron', expectedOn: '2026-12-04' })]) })
    const none = await screen.findByTestId('delivery-no-rep')
    expect(none.textContent).toContain('No rep is on file for Larkspur Supply.')
    expect(within(none).getByRole('link', { name: 'Open Supply houses' }).getAttribute('href')).toBe('/materials?tab=supply-houses')
    expect(screen.queryByRole('link', { name: 'Call the rep' })).toBeNull()
  })

  it('Set the day opens the day\'s field in place, writes the day, and reads the list again', async () => {
    const io = mount()
    await screen.findByRole('heading', { name: /No day yet/ })
    await settle()
    const row = rowOf('Backflow preventers')
    fireEvent.click(within(row).getByRole('button', { name: /^Set the day, the day Backflow preventers is due/ }))
    const field = within(row).getByLabelText('the day Backflow preventers is due')
    expect(field.getAttribute('type')).toBe('date')
    expect(within(row).getByRole('button', { name: 'Cancel' })).toBeTruthy()
    fireEvent.change(field, { target: { value: '2026-12-11' } })
    fireEvent.click(within(row).getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(io.setDay).toHaveBeenCalledWith(LOADS[4], '2026-12-11'))
    await waitFor(() => expect(io.read).toHaveBeenCalledTimes(2))
  })

  it('the day of a load that has one is changed where it sits, and a load that is in has none to change', async () => {
    const io = mount()
    await screen.findByRole('heading', { name: /Needs a call/ })
    await settle()
    expect(within(rowOf('Water heaters, 6')).queryByRole('button')).toBeNull()
    const row = rowOf('Rooftop units')
    fireEvent.click(within(row).getByRole('button', { name: 'Thu Dec 10, the day Rooftop units is due, press to change' }))
    fireEvent.change(within(row).getByLabelText('the day Rooftop units is due'), { target: { value: '2026-12-14' } })
    fireEvent.click(within(row).getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(io.setDay).toHaveBeenCalledWith(LOADS[3], '2026-12-14'))
  })

  it('a day that cannot be kept shows its reason under the field, and nothing is read again', async () => {
    const io = mount({ setDay: vi.fn(async () => { throw new Error('That delivery is not on its schedule any more.') }) })
    await screen.findByRole('heading', { name: /No day yet/ })
    await settle()
    const row = rowOf('Backflow preventers')
    fireEvent.click(within(row).getByRole('button', { name: /^Set the day/ }))
    fireEvent.change(within(row).getByLabelText('the day Backflow preventers is due'), { target: { value: '2026-12-11' } })
    fireEvent.click(within(row).getByRole('button', { name: 'Keep' }))
    expect((await within(row).findByRole('alert')).textContent).toBe('That delivery is not on its schedule any more.')
    expect(io.read).toHaveBeenCalledTimes(1)
  })

  it('a load a person called short keeps its place, in amber, and says who said what is missing (PR 3b)', async () => {
    const short = load({ id: 'order:l-pex', source: 'order', projectId: null, lineIds: ['l-pex'], title: 'PEX, 1 in.', job: '9003 · Juniper Row', short: { on: TODAY, at: '2026-12-08T17:40:00Z', answer: 'short', missing: '2 coils', by: 'Ana Reyes' } })
    mount({ read: vi.fn(async () => [short]) })
    await screen.findByRole('heading', { name: /Today/ })
    const row = rowOf('PEX, 1 in.')
    expect(row.getAttribute('data-standing')).toBe('due')
    expect(within(row).getByTestId('delivery-status').textContent).toBe('due today · came short 11:40 am')
    expect(row.textContent).toContain('9003 · Juniper Row · Ana Reyes said what is missing: 2 coils')
    expect((within(row).getByTestId('delivery-status') as HTMLElement).style.background).toBe('var(--bg-amber-100)')
  })

  it('It’s here is on every load that is not in and has a day and a job, and a kept press reads the list again (PR 3b)', async () => {
    const arrivalIo: DeliveryArrivalIo = { loads: vi.fn(async () => []), arrive: vi.fn(async () => 'arr-1'), setTicket: vi.fn(async () => {}), land: vi.fn(async () => null) }
    const io = mount({}, arrivalIo)
    await screen.findByRole('heading', { name: /Needs a call/ })
    expect(screen.getAllByTestId('delivery-row').map((r) => [within(r).getByTestId('delivery-title').textContent, within(r).queryByTestId('delivery-its-here') !== null])).toEqual([
      ['Cast iron, level 2', true],
      ['Water heaters, 6', false],
      ['Copper, 3/4 in.', false],
      ['Rooftop units', true],
      ['Backflow preventers', false],
    ])
    fireEvent.click(within(rowOf('Cast iron, level 2')).getByRole('button', { name: 'It’s here: Cast iron, level 2' }))
    const sheet = await screen.findByTestId('delivery-arrival-sheet')
    expect(within(sheet).getAllByTestId('arrival-load-title').map((t) => t.textContent)).toEqual(['Cast iron, level 2'])
    fireEvent.click(within(sheet).getByRole('button', { name: 'All of it is here' }))
    await within(sheet).findByTestId('arrival-kept')
    expect(arrivalIo.arrive).toHaveBeenCalledWith(expect.objectContaining({ p_job_id: 'job-cedar', p_source: 'wait', p_wait_id: 'w-iron', p_answer: 'all' }))
    await waitFor(() => expect(io.read).toHaveBeenCalledTimes(2))
    fireEvent.click(within(sheet).getByTestId('arrival-done'))
    await waitFor(() => expect(screen.queryByTestId('delivery-arrival-sheet')).toBeNull())
  })

  it('with no load on its way, says nothing is waiting on a delivery', async () => {
    mount({ read: vi.fn(async () => []) })
    await waitFor(() => expect(document.querySelector('[data-empty-state]')?.textContent).toContain('Nothing waiting on a delivery.'))
    expect(screen.queryByTestId('delivery-row')).toBeNull()
  })

  it('a read that fails shows its reason', async () => {
    mount({ read: vi.fn(async () => { throw new Error('permission denied for table gc_schedule_waits') }) })
    await waitFor(() => expect(screen.getByTestId('materials-deliveries-tab').textContent).toMatch(/Could not read the deliveries|permission denied/))
    expect(screen.queryByText('Reading the deliveries…')).toBeNull()
    expect(screen.queryByTestId('delivery-row')).toBeNull()
  })
})
