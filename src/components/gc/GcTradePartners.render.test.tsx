// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { GcTradePartners, type TradePartnerWrites } from './GcTradePartners'
import { BenchRemoveRefused } from '../../lib/gc/benchRemove'
import { boardStateFromRows } from '../../lib/gc/boardRows'
import { clinicBoardRows } from '../../lib/gc/boardTestRows'
import { installDomShims, renderWithProviders as render } from '../../test/renderSmokeMocks'

installDomShims()

function writes(): TradePartnerWrites {
  return { addCompany: vi.fn(() => Promise.resolve()), vetCompany: vi.fn(() => Promise.resolve()), setCoverage: vi.fn(() => Promise.resolve()), removeCompany: vi.fn(() => Promise.resolve()) }
}

const hillsideForm = { company_id: 'hillside', license: 'TX 4471', insurance: 'Lone Star Mutual, $1M / $2M', years_in_business: 9, reference_list: 'Ana Ruiz 210-555-0120', past_jobs: 'Two clinics in Boerne', sent_on: '2026-10-04' }

describe('GcTradePartners', () => {
  it('v2.8518 · a company whose one ask we took back reads so, never as quoted 0 of 1', () => {
    const base = clinicBoardRows()
    const rows = clinicBoardRows({ invites: base.invites.map((i) => (i.id === 'i2' ? { ...i, status: 'declined', declined_why: 'withdrawn', declined_on: '2026-10-07' } : i)) })
    const { unmount } = render(<GcTradePartners state={boardStateFromRows(rows)} writes={writes()} onOpenProject={() => undefined} />)
    expect(screen.getByText('asked once, and we took it back')).toBeTruthy()
    expect(screen.queryByText('quoted 0 of 1 asks')).toBeNull()
    unmount()
    // As it was, the opened ask counts: they have one ask to answer.
    render(<GcTradePartners state={boardStateFromRows(base)} writes={writes()} onOpenProject={() => undefined} />)
    expect(screen.getByText('quoted 0 of 1 asks')).toBeTruthy()
  })

  it('v2.5556 · Call script at the right of the strip opens the window, and scriptOpenAtStart opens it on mount', () => {
    const { unmount } = render(<GcTradePartners state={boardStateFromRows(clinicBoardRows())} writes={writes()} onOpenProject={() => undefined} />)
    expect(screen.queryByRole('dialog', { name: 'Calling a company new to us' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Call script' }))
    expect(screen.getByRole('dialog', { name: 'Calling a company new to us' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close the call script' }))
    expect(screen.queryByRole('dialog', { name: 'Calling a company new to us' })).toBeNull()
    unmount()
    render(<GcTradePartners state={boardStateFromRows(clinicBoardRows())} writes={writes()} onOpenProject={() => undefined} scriptOpenAtStart />)
    expect(screen.getByRole('dialog', { name: 'Calling a company new to us' })).toBeTruthy()
  })

  it('puts a company new to us at the top with its form, and approves it with no limit or up to an amount', async () => {
    const w = writes()
    const state = boardStateFromRows(clinicBoardRows({ vettingForms: [hillsideForm] }))
    render(<GcTradePartners state={state} writes={w} onOpenProject={() => undefined} />)
    const row = document.querySelector('[data-gc-vet="hillside"]') as HTMLElement
    expect(within(row).getByText('Hillside Excavation')).toBeTruthy()
    expect(within(row).getByText('TX 4471')).toBeTruthy()
    expect(within(row).getByText('Two clinics in Boerne')).toBeTruthy()
    expect(document.querySelector('[data-gc-vet="lonestar"]')).toBeNull()

    fireEvent.click(within(row).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(w.vetCompany).toHaveBeenCalledWith('hillside', 'approved', null, ''))

    const upTo = within(row).getByRole('button', { name: 'Approve up to this' }) as HTMLButtonElement
    expect(upTo.disabled).toBe(true)
    fireEvent.change(within(row).getByLabelText('Approve up to this amount'), { target: { value: '$150,000' } })
    fireEvent.change(within(row).getByLabelText('A note on Hillside Excavation'), { target: { value: 'Ana vouched for them.' } })
    await waitFor(() => expect(upTo.disabled).toBe(false))
    fireEvent.click(upTo)
    await waitFor(() => expect(w.vetCompany).toHaveBeenCalledWith('hillside', 'approved', 150000, 'Ana vouched for them.'))
  })

  it('punch list #499 · a whole application from the site shows with its mark, its three parts and form in', () => {
    const rows = clinicBoardRows({
      vettingForms: [{ ...hillsideForm, insurance: '', years_in_business: null, past_jobs: '' }],
      papers: [{ id: 'coi1', company_id: 'hillside', doc_type: 'coi', status: 'received', sent_at: '2026-10-06T15:00:00Z', signed_at: null, expires_at: '2027-06-30', created_at: '2026-10-06T15:00:00Z' }],
    })
    rows.companies = rows.companies.map((c) => (c.id === 'hillside' ? { ...c, applied_from_site_at: '2026-10-05T16:00:00Z' } : c))
    render(<GcTradePartners state={boardStateFromRows(rows)} writes={writes()} onOpenProject={() => undefined} />)
    const row = document.querySelector('[data-gc-vet="hillside"]') as HTMLElement
    expect(within(row).getByText('applied from the site').getAttribute('title')).toBe('They applied on our site Oct 5. Nobody on our team added them.')
    expect(within(row).getByText('not vetted yet · form in')).toBeTruthy()
    expect(within(row).getByText('Form came in')).toBeTruthy()
    expect(within(row).getByText('Came in Oct 6. Open their window to look at it.')).toBeTruthy()
    expect(within(row).queryByText(/of 3 in/)).toBeNull()
  })

  it('punch list #499 · a form with a part missing counts its parts, and form in waits for all three', () => {
    render(<GcTradePartners state={boardStateFromRows(clinicBoardRows({ vettingForms: [hillsideForm] }))} writes={writes()} onOpenProject={() => undefined} />)
    const row = document.querySelector('[data-gc-vet="hillside"]') as HTMLElement
    expect(within(row).getByText('not vetted yet · 2 of 3 in')).toBeTruthy()
    expect(within(row).getByText('Last part came in')).toBeTruthy()
    expect(within(row).getByText('Not in yet')).toBeTruthy()
    expect(within(row).getByText('Their form is 2 of 3 in. You can still decide if you know enough.')).toBeTruthy()
    // The office added this company, so it carries no mark.
    expect(within(row).queryByText('applied from the site')).toBeNull()
  })

  it('punch list #499 · only a developer reads how many site applicants are not whole yet', () => {
    const state = { ...boardStateFromRows(clinicBoardRows()), applicationsWaiting: 2 }
    const { unmount } = render(<GcTradePartners state={state} writes={writes()} onOpenProject={() => undefined} />)
    expect(document.querySelector('[data-gc-applications-waiting]')).toBeNull()
    unmount()
    const shown = render(<GcTradePartners state={state} writes={writes()} onOpenProject={() => undefined} showWaiting />)
    expect((document.querySelector('[data-gc-applications-waiting]') as HTMLElement).textContent).toMatch(/^For a developer: 2 companies applied on the site and are not whole yet\./)
    shown.unmount()
    // Nothing waits: no line, for a developer too.
    render(<GcTradePartners state={boardStateFromRows(clinicBoardRows())} writes={writes()} onOpenProject={() => undefined} showWaiting />)
    expect(document.querySelector('[data-gc-applications-waiting]')).toBeNull()
  })

  it('says when the form has not come in, declines, and shows the problem in words when it does not save', async () => {
    const w = writes()
    vi.mocked(w.vetCompany).mockRejectedValueOnce(new Error('Only a dev can decide while this is built.'))
    render(<GcTradePartners state={boardStateFromRows(clinicBoardRows())} writes={w} onOpenProject={() => undefined} />)
    const row = document.querySelector('[data-gc-vet="hillside"]') as HTMLElement
    expect(within(row).getByText(/Their form has not come in/)).toBeTruthy()
    fireEvent.click(within(row).getByRole('button', { name: 'Decline' }))
    await within(row).findByText('Only a dev can decide while this is built.')
    expect(w.vetCompany).toHaveBeenCalledWith('hillside', 'declined', null, '')
  })

  it('draws each trade with its companies, and a trade with none still gets a card to add the first', () => {
    render(<GcTradePartners state={boardStateFromRows(clinicBoardRows())} writes={writes()} onOpenProject={() => undefined} trades={['Sitework', 'Concrete', 'Roofing']} />)
    expect(screen.getByRole('navigation', { name: 'Jump to a trade' })).toBeTruthy()
    expect(document.querySelector('[data-gc-partner="lonestar"]')).toBeTruthy()
    expect(document.querySelector('[data-gc-partner="hillside"]')).toBeTruthy()
    const roofing = document.getElementById('gc-bench-roofing')?.parentElement as HTMLElement
    expect(within(roofing).getByText('No company does this trade yet. Press Add a company.')).toBeTruthy()
  })

  it('v2.5807 · a company that came from Prospects reads its origin under the record until its first quote', () => {
    const origins = {
      hillside: { prospectId: 'pr1', who: 'Marisol', when: '2026-10-29T15:05:00Z', calls: 2, answered: 1 },
      lonestar: { prospectId: 'pr2', who: 'Grace', when: '2026-10-20T15:05:00Z', calls: 1, answered: 1 },
    }
    render(<GcTradePartners state={boardStateFromRows(clinicBoardRows())} writes={writes()} onOpenProject={() => undefined} origins={origins} />)
    expect((document.querySelector('[data-gc-origin="hillside"]') as HTMLElement).textContent).toMatch(/^from Prospects · Marisol, \w{3} Oct 29 · answered 1 of 2 calls$/)
    // Lonestar has a quote in, so the bench's own record speaks and the origin line is gone.
    expect(document.querySelector('[data-gc-origin="lonestar"]')).toBeNull()
  })

  it('adds a company to a trade as new to us unless we say we have worked with them, then closes the form', async () => {
    const w = writes()
    render(<GcTradePartners state={boardStateFromRows(clinicBoardRows())} writes={w} onOpenProject={() => undefined} trades={['Roofing']} />)
    const roofing = document.getElementById('gc-bench-roofing')?.parentElement as HTMLElement
    fireEvent.click(within(roofing).getByRole('button', { name: 'Add a company' }))
    const add = within(roofing).getByRole('button', { name: 'Add to Roofing' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    fireEvent.change(within(roofing).getByLabelText('Company name'), { target: { value: ' Cap Rock Roofing test, delete me ' } })
    fireEvent.change(within(roofing).getByLabelText('Who to call'), { target: { value: 'Lee Vance' } })
    fireEvent.change(within(roofing).getByLabelText('Their address'), { target: { value: '200 Main St, Boerne' } })
    fireEvent.change(within(roofing).getByLabelText(/How far they will go/), { target: { value: '40' } })
    fireEvent.click(add)
    await waitFor(() =>
      expect(w.addCompany).toHaveBeenCalledWith({ name: 'Cap Rock Roofing test, delete me', trades: ['Roofing'], contactName: 'Lee Vance', phone: '', email: '', address: '200 Main St, Boerne', maxMiles: 40, known: false }),
    )
    await waitFor(() => expect(within(roofing).queryByLabelText('Company name')).toBeNull())
  })

  it('opens the Ask window from a trade short of quotes, and from the assistants’ ask', () => {
    const onAsk = vi.fn()
    const base = clinicBoardRows()
    const withConcrete = clinicBoardRows({
      companies: [...base.companies, { ...base.companies[0]!, id: 'alamo', name: 'Alamo Concrete', trades: ['Concrete'], address: '9 Main St, Boerne' }],
    })
    render(<GcTradePartners state={boardStateFromRows(withConcrete)} writes={writes()} onOpenProject={() => undefined} onAsk={onAsk} />)
    const card = document.getElementById('gc-bench-concrete')?.parentElement as HTMLElement
    fireEvent.click(within(card).getByRole('button', { name: 'Ask the 1 we have not asked' }))
    expect(onAsk).toHaveBeenCalledWith('p1', 'k2')
  })

  it('changes where a company drives from, and Escape puts it back', async () => {
    const w = writes()
    render(<GcTradePartners state={boardStateFromRows(clinicBoardRows())} writes={w} onOpenProject={() => undefined} />)
    const line = document.querySelector('[data-gc-partner="hillside"]') as HTMLElement
    fireEvent.click(within(line).getByRole('button', { name: 'address not set' }))
    const address = screen.getByLabelText('Their address')
    fireEvent.change(address, { target: { value: '18 Elm St, Boerne' } })
    fireEvent.keyDown(address, { key: 'Escape' })
    expect(screen.queryByLabelText('Their address')).toBeNull()
    expect(w.setCoverage).not.toHaveBeenCalled()

    fireEvent.click(within(line).getByRole('button', { name: 'address not set' }))
    fireEvent.change(screen.getByLabelText('Their address'), { target: { value: '18 Elm St, Boerne' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(w.setCoverage).toHaveBeenCalledWith('hillside', '18 Elm St, Boerne', null))
  })

  // v2.6749 (punch list #153): Remove from the bench… on a company with no history only, behind a confirm whose button names the act.
  function withAlamo() {
    const base = clinicBoardRows()
    return clinicBoardRows({
      companies: [...base.companies, { ...base.companies[0]!, id: 'alamo', name: 'Alamo Concrete', trades: ['Concrete'], address: '9 Main St, Boerne', vetting_status: 'new' }],
    })
  }

  it('v2.6749 · Remove from the bench… shows on a company with no history alone, asks first in its words, and removes on the press', async () => {
    const w = writes()
    render(<GcTradePartners state={boardStateFromRows(withAlamo())} writes={w} onOpenProject={() => undefined} />)
    // Lonestar quoted and Hillside was asked and has a contact logged: neither row offers it.
    expect(document.querySelector('[data-gc-remove="lonestar"]')).toBeNull()
    expect(document.querySelector('[data-gc-remove="hillside"]')).toBeNull()
    const row = document.querySelector('[data-gc-partner="alamo"]') as HTMLElement
    const press = within(row).getByRole('button', { name: 'Remove from the bench…' })
    fireEvent.click(press)
    const ask = await screen.findByRole('alertdialog', { name: 'Remove Alamo Concrete from the bench?' })
    // The confirm says what this screen checked and what it cannot see (finding 338): it no longer promises the row leaves.
    expect(within(ask).getByText('Alamo Concrete has no quote, no ask, no work order and no contact logged. Their row leaves Trade partners unless we emailed them, they sent a file or they have a Messages thread. If one of those holds them, the row stays and says why.')).toBeTruthy()
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(w.removeCompany).not.toHaveBeenCalled()

    fireEvent.click(within(row).getByRole('button', { name: 'Remove from the bench…' }))
    const again = await screen.findByRole('alertdialog', { name: 'Remove Alamo Concrete from the bench?' })
    fireEvent.click(within(again).getByRole('button', { name: 'Remove from the bench' }))
    await waitFor(() => expect(w.removeCompany).toHaveBeenCalledWith('alamo'))
  })

  it('finding 338 · the function’s refusal stays on the row in its own words alone, and takes the press with it', async () => {
    const w = writes()
    vi.mocked(w.removeCompany).mockRejectedValueOnce(new BenchRemoveRefused('Alamo Concrete stays on the bench, since we emailed them.'))
    render(<GcTradePartners state={boardStateFromRows(withAlamo())} writes={w} onOpenProject={() => undefined} />)
    const row = document.querySelector('[data-gc-partner="alamo"]') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Remove from the bench…' }))
    const ask = await screen.findByRole('alertdialog', { name: 'Remove Alamo Concrete from the bench?' })
    fireEvent.click(within(ask).getByRole('button', { name: 'Remove from the bench' }))
    // The reason alone: no *Failed to remove the company from the bench:* in front of a sentence that already says it stays.
    const reason = await within(row).findByRole('alert')
    expect(reason.textContent).toBe('Alamo Concrete stays on the bench, since we emailed them.')
    expect(reason.getAttribute('data-gc-row-problem')).toBe('refused')
    // The same refusal is not offered twice in one sitting.
    expect(within(row).queryByRole('button', { name: 'Remove from the bench…' })).toBeNull()
    expect(document.querySelector('[data-gc-remove="alamo"]')).toBeNull()
    expect(w.removeCompany).toHaveBeenCalledTimes(1)
  })

  it('v2.8899 · with the function’s hold read, the press shows only where the remove would work, and the window promises', async () => {
    const w = writes()
    // The walk’s case: Alamo has nothing on its row, and the function holds it for an email we sent.
    const held = render(<GcTradePartners state={boardStateFromRows(withAlamo())} writes={w} onOpenProject={() => undefined} holds={{ alamo: 'we emailed them', lonestar: 'they were asked to quote', hillside: 'they were asked to quote' }} />)
    expect(document.querySelector('[data-gc-remove="alamo"]')).toBeNull()
    expect(within(document.querySelector('[data-gc-partner="alamo"]') as HTMLElement).queryByRole('button', { name: 'Remove from the bench…' })).toBeNull()
    held.unmount()

    // The function holds nothing on Alamo: the press shows, and the confirm promises with no *unless*.
    render(<GcTradePartners state={boardStateFromRows(withAlamo())} writes={w} onOpenProject={() => undefined} holds={{ alamo: null, lonestar: 'they were asked to quote', hillside: 'they were asked to quote' }} />)
    expect(document.querySelector('[data-gc-remove="lonestar"]')).toBeNull()
    const row = document.querySelector('[data-gc-partner="alamo"]') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Remove from the bench…' }))
    const ask = await screen.findByRole('alertdialog', { name: 'Remove Alamo Concrete from the bench?' })
    expect(within(ask).getByText('Alamo Concrete has no quote, no ask, no work order and no contact logged. Their row leaves Trade partners.')).toBeTruthy()
    fireEvent.click(within(ask).getByRole('button', { name: 'Remove from the bench' }))
    await waitFor(() => expect(w.removeCompany).toHaveBeenCalledWith('alamo'))
  })

  it('v2.8899 · a company the read did not answer for keeps the screen’s own count and the window’s warning', async () => {
    // The read answered, and Alamo was added since: no row for it.
    render(<GcTradePartners state={boardStateFromRows(withAlamo())} writes={writes()} onOpenProject={() => undefined} holds={{ lonestar: 'they were asked to quote' }} />)
    // Hillside has no answer either, and the screen counts its ask: no press.
    expect(document.querySelector('[data-gc-remove="hillside"]')).toBeNull()
    const row = document.querySelector('[data-gc-partner="alamo"]') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Remove from the bench…' }))
    const ask = await screen.findByRole('alertdialog', { name: 'Remove Alamo Concrete from the bench?' })
    expect(within(ask).getByText(/Their row leaves Trade partners unless we emailed them/)).toBeTruthy()
  })

  it('v2.6749 · a sub from Prospects is told its card goes back on the lane, and a failure that is no refusal keeps the press', async () => {
    const w = writes()
    // A Supabase failure thrown bare is a plain object, never an Error: the row must still read its reason.
    vi.mocked(w.removeCompany).mockRejectedValueOnce({ message: 'Alamo Concrete stays on the bench, since they were asked to quote.', code: 'P0001' })
    const origins = { alamo: { prospectId: 'pr9', who: 'Marisol', when: '2026-11-08T15:05:00Z', calls: 1, answered: 1 } }
    render(<GcTradePartners state={boardStateFromRows(withAlamo())} writes={w} onOpenProject={() => undefined} origins={origins} />)
    const row = document.querySelector('[data-gc-partner="alamo"]') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Remove from the bench…' }))
    const ask = await screen.findByRole('alertdialog', { name: 'Remove Alamo Concrete from the bench?' })
    expect(within(ask).getByText(/Their card goes back on Prospects → Subs to call again\.$/)).toBeTruthy()
    fireEvent.click(within(ask).getByRole('button', { name: 'Remove from the bench' }))
    // The caller's sentence leads the server's reason (formatErrorMessage's shape for a coded refusal).
    await within(row).findByText('The remove did not go through: Alamo Concrete stays on the bench, since they were asked to quote.')
    expect(w.removeCompany).toHaveBeenCalledWith('alamo')
    // Only the function's own refusal, passed on by `removeGcBenchCompany` as a `BenchRemoveRefused`, takes the press.
    expect(within(row).getByRole('button', { name: 'Remove from the bench…' })).toBeTruthy()
  })
})
