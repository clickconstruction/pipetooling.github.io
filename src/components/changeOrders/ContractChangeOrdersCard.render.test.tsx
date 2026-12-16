// @vitest-environment jsdom
/**
 * Render smokes for a contract's change orders as one card (punch list #491): the sum one fact a line, the rows
 * under what needs you, what waits on the customer and what is done, one next press a row, and the status window
 * a press on the path opens.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { contractChangeOrders, type ContractChangeOrderRow } from '../../lib/changeOrders/contractChangeOrders'
import { ContractChangeOrdersCard } from './ContractChangeOrdersCard'

const NOW = new Date('2026-12-08T18:00:00Z')

function row(over: Partial<ContractChangeOrderRow>): ContractChangeOrderRow {
  return {
    id: 'co',
    estimate_number: 300,
    title: 'Change order',
    status: 'draft',
    total_cents: 0,
    created_at: '2026-11-10T16:00:00Z',
    sent_at: null,
    acceptor_consented_at: null,
    acceptor_printed_name: null,
    customer_email: null,
    job_ledger_id: null,
    change_order_fields: null,
    customer_attachment_url: null,
    ...over,
  }
}

const ROWS = [
  row({ id: 'a', estimate_number: 301, status: 'customer_accepted', total_cents: 624000, created_at: '2026-11-10T16:00:00Z', sent_at: '2026-11-10T17:00:00Z', acceptor_consented_at: '2026-11-12T15:00:00Z', acceptor_printed_name: 'Marla Quist', job_ledger_id: 'job-1', change_order_fields: { description_of_change: 'Add floor drains, mech room' }, customer_attachment_url: 'https://docs.example.com/final' }),
  row({ id: 'b', estimate_number: 309, status: 'declined', total_cents: 930000, created_at: '2026-11-14T16:00:00Z', sent_at: '2026-11-14T18:00:00Z', change_order_fields: { description_of_change: 'Upgrade to tankless heaters' } }),
  row({ id: 'c', estimate_number: 318, status: 'sent', total_cents: 1187500, created_at: '2026-12-01T16:00:00Z', sent_at: '2026-12-01T17:00:00Z', customer_email: 'marla@example.com', created_by_name: 'Theo Marsh', change_order_fields: { description_of_change: 'Reroute 4-inch main at the footing', impact_on_schedule: 'Change in contract time: 5 days added' } }),
  row({ id: 'd', estimate_number: 322, status: 'draft', total_cents: -139000, created_at: '2026-12-06T16:00:00Z', change_order_fields: { description_of_change: 'Delete rooftop hose bibbs' } }),
]

function renderCard(over: { rows?: ContractChangeOrderRow[]; showMoney?: boolean; busyKey?: string | null } = {}) {
  const onPress = vi.fn()
  const onOpen = vi.fn()
  const onCopyDoc = vi.fn()
  const list = contractChangeOrders({ bid: { agreed_value: 184500 }, rows: over.rows ?? ROWS, now: NOW })
  renderWithProviders(
    <ContractChangeOrdersCard title="Change orders on this bid" list={list} showMoney={over.showMoney} busyKey={over.busyKey} onPress={onPress} onOpen={onOpen} onCopyDoc={onCopyDoc} head={<button type="button">+ New change order</button>} />,
  )
  return { onPress, onOpen, onCopyDoc }
}

describe('ContractChangeOrdersCard', () => {
  afterEach(() => {
    cleanup()
  })

  it('draws the sum one fact a line, with what waits on the customer under it', () => {
    renderCard()
    const sum = screen.getByTestId('co-list-sum').textContent ?? ''
    expect(sum).toContain('Contract$184,500.00')
    expect(sum).toContain('Signed change orders (1)+$6,240.00')
    expect(sum).toContain('Now$190,740.00')
    expect(sum).toContain('Waiting on the customer (1)+$11,875.00')
    expect(screen.getByRole('heading', { name: /Change orders on this bid/ }).textContent).toContain('4')
  })

  it('counts in its heading what its bands count, the form kept on this device included', () => {
    const list = contractChangeOrders({ bid: { agreed_value: 184500 }, rows: ROWS.filter((r) => r.status === 'draft').slice(0, 1), device: { description: 'Add a hose bibb at the east wall', netCents: 45000, savedAt: '2026-12-08T17:00:00Z' }, now: NOW })
    renderWithProviders(<ContractChangeOrdersCard title="Change orders on this bid" list={list} onPress={vi.fn()} onOpen={vi.fn()} onCopyDoc={vi.fn()} />)
    // One saved draft and the form on this device: the heading no longer reads 1 beside Needs you · 2.
    expect(list.savedCount).toBe(1)
    expect(screen.getByTestId('co-list').textContent).toContain('Needs you · 2')
    expect(screen.getByTestId('co-list-count').textContent).toBe('2')
    const bands = list.groups.reduce((sum, g) => sum + g.lines.length, 0)
    expect(screen.getByTestId('co-list-count').textContent).toBe(String(bands))
  })

  it('puts what needs you first with its one press, and folds what is done', () => {
    const { onPress, onOpen } = renderCard()
    const text = screen.getByTestId('co-list').textContent ?? ''
    expect(text.indexOf('Needs you · 1')).toBeGreaterThan(-1)
    expect(text.indexOf('Needs you · 1')).toBeLessThan(text.indexOf('Waiting on the customer · 1'))
    expect(text.indexOf('Waiting on the customer · 1')).toBeLessThan(text.indexOf('Done · 2'))
    // Done is folded while a row still needs someone.
    expect(screen.queryByTestId('co-row-a')).toBeNull()

    const draft = within(screen.getByTestId('co-row-d'))
    expect(screen.getByTestId('co-row-d').textContent).toContain('CO 4Delete rooftop hose bibbs')
    expect(screen.getByTestId('co-row-d').textContent).toContain('−$1,390.00')
    fireEvent.click(draft.getByRole('button', { name: 'Finish and send' }))
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(onPress.mock.calls[0]?.[1]).toEqual({ kind: 'finish_and_send', label: 'Finish and send' })

    fireEvent.click(within(screen.getByTestId('co-row-c')).getByRole('button', { name: 'Remind' }))
    expect(onPress.mock.calls[1]?.[1]?.kind).toBe('remind')

    fireEvent.click(draft.getByRole('button', { name: /CO 4/ }))
    expect(onOpen.mock.calls[0]?.[0]?.key).toBe('d')
  })

  it('opens Done on a press, with the final copy as a door and no press on a row that is on the job', () => {
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: /Done · 2/ }))
    const onJob = within(screen.getByTestId('co-row-a'))
    expect(screen.getByTestId('co-row-a').textContent).toContain('On the job')
    expect(onJob.getByRole('link', { name: /Final copy/ }).getAttribute('href')).toBe('https://docs.example.com/final')
    expect(onJob.queryByRole('button', { name: 'Put on job' })).toBeNull()
    expect(within(screen.getByTestId('co-row-b')).getByRole('button', { name: 'Write it again' })).toBeTruthy()
  })

  it('shows Done open when nothing else is on the card', () => {
    renderCard({ rows: [ROWS[0]!] })
    expect(screen.getByTestId('co-row-a')).toBeTruthy()
  })

  it('a press on the path opens the status window, whose current step carries the press', () => {
    const { onPress, onCopyDoc } = renderCard()
    expect(screen.queryByTestId('co-status-window')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Status of change order 3: Sent' }))
    const win = within(screen.getByTestId('co-status-window'))
    const text = screen.getByTestId('co-status-window').textContent ?? ''
    expect(text).toContain('CO 3 · Reroute 4-inch main at the footing')
    expect(text).toContain('+$11,875.00 · +5 days')
    expect(text).toContain('Dec 1 by Theo Marsh · Est. 318')
    expect(text).toContain('Sent · waiting on the customer')
    expect(text).toContain('The customer signs on the link. Then it can go on the job.')
    const steps = screen.getByTestId('co-status-window').querySelectorAll('[data-step]')
    expect([...steps].map((s) => `${s.getAttribute('data-step')}:${s.getAttribute('data-tone')}`)).toEqual(['Written:done', 'Sent:theirs', 'Signed:ahead', 'On the job:ahead', 'Billed:ahead'])

    fireEvent.click(win.getByRole('button', { name: 'Copy & open Google Doc' }))
    expect(onCopyDoc.mock.calls[0]?.[0]?.key).toBe('c')

    fireEvent.click(win.getByRole('button', { name: 'Remind' }))
    expect(onPress.mock.calls[0]?.[1]?.kind).toBe('remind')
    // The press closes the window so its own confirm is not drawn under it.
    expect(screen.queryByTestId('co-status-window')).toBeNull()
  })

  it('the status window of a declined change order stops at Declined, and Escape closes it', () => {
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: /Done · 2/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Status of change order 2: Declined' }))
    const steps = screen.getByTestId('co-status-window').querySelectorAll('[data-step]')
    expect([...steps].map((s) => s.getAttribute('data-step'))).toEqual(['Written', 'Declined'])
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('co-status-window')).toBeNull()
  })

  it('shows the rows with no amounts to a person who does not read the money', () => {
    renderCard({ showMoney: false })
    expect(screen.queryByTestId('co-list-sum')).toBeNull()
    expect(screen.getByTestId('co-list').textContent).not.toContain('$')
    expect(screen.getByTestId('co-row-d').textContent).toContain('Delete rooftop hose bibbs')
  })

  it('a row whose press is running cannot be pressed again', () => {
    const { onPress } = renderCard({ busyKey: 'c' })
    const busy = within(screen.getByTestId('co-row-c')).getByRole('button', { name: 'Working…' })
    expect((busy as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(busy)
    expect(onPress).not.toHaveBeenCalled()
  })

  it('names the job on the press in the status window, where there is room, and keeps the row’s press short', () => {
    const signed = row({ id: 's', estimate_number: 340, status: 'customer_accepted', total_cents: 50000, acceptor_consented_at: '2026-12-03T15:00:00Z' })
    const onPress = vi.fn()
    const list = contractChangeOrders({ bid: { agreed_value: 184500 }, rows: [signed], jobWords: 'JP2231', now: NOW })
    renderWithProviders(<ContractChangeOrdersCard title="Change orders on this bid" list={list} onPress={onPress} onOpen={vi.fn()} />)
    const rowEl = screen.getByTestId('co-row-s')
    expect(within(rowEl).getByRole('button', { name: 'Put on job' })).toBeTruthy()
    expect(rowEl.textContent).toContain('not on JP2231 yet')
    fireEvent.click(within(rowEl).getByRole('button', { name: /Status of change order 1/ }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Put on job JP2231' }))
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(onPress.mock.calls[0]?.[1]).toMatchObject({ kind: 'put_on_job' })
  })

  it('a change order on the job and on no bill needs you, with Bill it (PR 8)', () => {
    const onJob = row({ id: 'j', estimate_number: 341, status: 'customer_accepted', total_cents: 50000, acceptor_consented_at: '2026-12-03T15:00:00Z', job_ledger_id: 'job-1' })
    const onPress = vi.fn()
    const list = contractChangeOrders({ bid: { agreed_value: 184500 }, rows: [onJob], billing: { j: { kind: 'open', lineCount: 2, openLineIds: ['l1', 'l2'] } }, now: NOW })
    renderWithProviders(<ContractChangeOrdersCard title="Change orders on this bid" list={list} onPress={onPress} onOpen={vi.fn()} />)
    const rowEl = screen.getByTestId('co-row-j')
    expect(screen.getByTestId('co-list').textContent).toContain('Needs you')
    expect(rowEl.textContent).toContain('On the job')
    expect(rowEl.textContent).toContain('not billed yet')
    fireEvent.click(within(rowEl).getByRole('button', { name: 'Bill it' }))
    expect(onPress.mock.calls[0]?.[1]).toMatchObject({ kind: 'bill_it' })
    // The status window's last step is the one it stands on, and says what is owed.
    fireEvent.click(within(rowEl).getByRole('button', { name: /Status of change order 1/ }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('Not billed yet · needs you')
    expect(dialog.textContent).toContain('Its 2 lines are on no bill yet.')
    expect(within(dialog).getByRole('button', { name: 'Bill it' })).toBeTruthy()
  })

  it('a billed change order reads Billed on its bill, under Done, with a quiet door to the bill', () => {
    const onJob = row({ id: 'j', estimate_number: 341, status: 'customer_accepted', total_cents: 50000, acceptor_consented_at: '2026-12-03T15:00:00Z', job_ledger_id: 'job-1' })
    const onPress = vi.fn()
    const bills = [{ id: 'b', name: 'bill 2', draft: false, paid: false }]
    const list = contractChangeOrders({ bid: { agreed_value: 184500 }, rows: [onJob], billing: { j: { kind: 'billed', lineCount: 2, bills, paid: false } }, now: NOW })
    renderWithProviders(<ContractChangeOrdersCard title="Change orders on this bid" list={list} onPress={onPress} onOpen={vi.fn()} />)
    const rowEl = screen.getByTestId('co-row-j')
    expect(screen.getByTestId('co-list').textContent).not.toContain('Needs you')
    expect(rowEl.textContent).toContain('Billed')
    expect(rowEl.textContent).toContain('on bill 2')
    fireEvent.click(within(rowEl).getByRole('button', { name: 'Open bill 2' }))
    expect(onPress.mock.calls[0]?.[1]).toMatchObject({ kind: 'open_bill' })
  })
})
