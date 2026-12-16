// @vitest-environment jsdom
/**
 * Render-smoke tests for the customer portal statement page (portal train
 * PR 1) — fetch mocked; asserts the statement anatomy: letterhead, ledger
 * rows, pay link vs check chip, double-rule total, error state.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import CustomerPortal from './CustomerPortal'
import { sampleCustomerPortalResponse } from '../../supabase/functions/_shared/customerSampleFixtures'
import { loadAhead } from '../test/loadAhead'

// A host here draws this part lazily: it is read before the tests start, so no wait is on its first read.
loadAhead(() => import('../components/documentBuilder/DocumentBuilderFlow'))

const payload = {
  company: { name: 'Click Plumbing and Electrical', cityLine: 'San Antonio, Texas', licenseLine: '', phone: '', email: '' },
  customerName: 'Michael Hadwin',
  audience: 'customer',
  bills: [
    { jobLabel: 'Water heater replacement · Job 612', jobNumber: '612', jobName: 'Water heater replacement', serviceTag: 'plum', jobAddress: '9771 Sutter Ridge Dr, San Antonio, TX 78258', amount: 1450, billedOn: '2026-08-04', payUrl: 'https://invoice.stripe.com/x', checkRef: '612' },
    { jobLabel: 'Service call · Job 655', jobNumber: '655', jobName: 'Service call', jobAddress: null, amount: 250, billedOn: '2026-08-18', payUrl: null, checkRef: '655' },
  ],
  totalDue: 1700,
  requestableJobs: [],
}

function mountAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <CustomerPortal />
    </MemoryRouter>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('CustomerPortal render smoke', () => {
  it('renders the statement: letterhead, ledger rows, pay link, check chip, total', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    expect(screen.getByText('Account statement')).toBeTruthy()
    const visit = screen.getByRole('link', { name: 'Request a visit' })
    expect(visit.getAttribute('href')).toBe('#visit-request')
    expect(visit.hasAttribute('data-screen-only')).toBe(true)
    expect(visit.style.minHeight).toBe('44px')
    expect(visit.querySelector('br')).toBeTruthy()
    expect(visit.querySelector('[aria-hidden="true"]')?.textContent).toBe('↓')
    expect(document.getElementById('visit-request')?.textContent).toContain('Send request')
    // Share this bill (v2.3375): nothing shared → no card, no "billed to someone else" strip.
    expect(document.querySelector('[data-portal-shared-bills]')).toBeNull()
    expect(screen.queryByText(/billed to someone else/i)).toBeNull()
    // Trade-first job line (v2.2041): TRADE tag + number + street; city on the quiet line.
    expect(screen.getByText('PLUM')).toBeTruthy()
    expect(screen.getByText('612')).toBeTruthy()
    expect(screen.getByText('9771 Sutter Ridge Dr')).toBeTruthy()
    expect(screen.getByText('San Antonio, TX 78258')).toBeTruthy()
    // No-address bill falls back to its bare name; no trade tag renders for it.
    expect(screen.getByText('Service call')).toBeTruthy()
    // getAllByText: the ledger header carries a hidden pay-button twin for column sizing.
    const pay = screen.getAllByText('PAY ONLINE').find((el) => el.tagName === 'A') as HTMLAnchorElement
    expect(pay.href).toBe('https://invoice.stripe.com/x')
    expect(screen.getByText('check · ref 655')).toBeTruthy()
    expect(screen.getByText('Total due')).toBeTruthy()
    expect(screen.getAllByText('$1,700.00').length).toBeGreaterThanOrEqual(2)
  })

  it('groups a job’s bills under one band with payments and the boxed recap (v2.2318)', async () => {
    const grouped = {
      ...payload,
      bills: [
        { jobLabel: 'Water heater replacement · Job 612', jobNumber: '612', jobName: 'Water heater replacement', serviceTag: 'plum', jobAddress: '9771 Sutter Ridge Dr, San Antonio, TX 78258', amount: 1450, billedOn: '2026-08-04', payUrl: 'https://invoice.stripe.com/x', checkRef: '612', totalPaid: 550, payments: [{ date: '2026-07-20', method: 'other', amount: 550 }] },
        { jobLabel: 'Water heater replacement · Job 612', jobNumber: '612', jobName: 'Water heater replacement', serviceTag: 'plum', jobAddress: '9771 Sutter Ridge Dr, San Antonio, TX 78258', amount: 300, billedOn: '2026-07-01', payUrl: null, checkRef: '612', totalPaid: 200, payments: [{ date: '2026-06-15', method: 'check · 1042', amount: 200 }] },
      ],
      totalDue: 1750,
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(grouped), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    // One band for the job, not one line per bill.
    expect(screen.getAllByText('612')).toHaveLength(1)
    expect(screen.getByText('9771 Sutter Ridge Dr')).toBeTruthy()
    // Bill row shows what was originally billed when money has landed.
    expect(screen.getByText('$2,000.00')).toBeTruthy()
    // The recap box is the payment ledger (v2.2320): each payment by date, no
    // aggregate Paid-to-date line. Generic "other" rows are date-only
    // (v2.2322); a real method keeps its suffix.
    expect(screen.getByText('Billed to date')).toBeTruthy()
    expect(screen.getByText('$2,500.00')).toBeTruthy()
    expect(screen.getByText(/Paid Jul 20, 2026/)).toBeTruthy()
    expect(screen.queryByText(/· Payment/)).toBeNull()
    expect(screen.getByText(/· check · 1042/)).toBeTruthy()
    expect(screen.queryByText(/other/)).toBeNull()
    expect(screen.queryByText('Paid to date')).toBeNull()
    expect(screen.getByText('Balance on this job')).toBeTruthy()
    // Balance figure appears in the recap and again as the grand total.
    expect(screen.getAllByText('$1,750.00').length).toBeGreaterThanOrEqual(2)
  })

  it('multi-bill unpaid job gets a recap without a zero Paid to date row', async () => {
    const grouped = {
      ...payload,
      bills: [
        { jobLabel: 'Repipe · Job 898', jobNumber: '898', jobName: 'Repipe', serviceTag: 'plum', jobAddress: '9 Elm St, Austin, TX 78701', amount: 1200, billedOn: '2026-07-31', payUrl: null, checkRef: '898' },
        { jobLabel: 'Repipe · Job 898', jobNumber: '898', jobName: 'Repipe', serviceTag: 'plum', jobAddress: '9 Elm St, Austin, TX 78701', amount: 3600, billedOn: '2026-07-06', payUrl: null, checkRef: '898' },
      ],
      totalDue: 4800,
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(grouped), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Balance on this job')).toBeTruthy())
    expect(screen.getByText('Billed to date')).toBeTruthy()
    expect(screen.queryByText('Paid to date')).toBeNull()
  })

  it('single unpaid bill renders no recap box', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    expect(screen.queryByText('Balance on this job')).toBeNull()
    expect(screen.queryByText(/^Paid /)).toBeNull()
  })

  it('aggregate-only paid total falls back to one Paid to date line', async () => {
    const grouped = {
      ...payload,
      bills: [
        { jobLabel: 'Remodel · Job 512', jobNumber: '512', jobName: 'Remodel', serviceTag: 'plum', jobAddress: '2 Oak Ave, Austin, TX 78701', amount: 400, billedOn: '2026-08-01', payUrl: null, checkRef: '512', totalPaid: 150, payments: [] },
      ],
      totalDue: 400,
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(grouped), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Balance on this job')).toBeTruthy())
    expect(screen.getByText('Paid to date')).toBeTruthy()
  })

  it('Print all (v2.2331): button + per-job print headings + closing page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    expect(screen.getByLabelText('Print the statement, one job per page')).toBeTruthy()
    // Two jobs → two self-identifying print page headers + the closing page.
    expect(screen.getByText(/Job 1 of 2/)).toBeTruthy()
    expect(screen.getByText(/Job 2 of 2/)).toBeTruthy()
    expect(screen.getByText(/· Closing/)).toBeTruthy()
    expect(screen.getByText(/2 jobs — each on its own page/)).toBeTruthy()
    // PAY ONLINE never prints.
    const pay = screen.getAllByText('PAY ONLINE').find((el) => el.tagName === 'A')
    expect(pay?.getAttribute('data-screen-only')).not.toBeNull()
  })

  it('phone layout (J21-F2): ledger has no inline min-width; bills are stacked-card hooks; print still collapses the grid', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    // jsdom has no layout, so this asserts the markup branch the CSS keys on.
    // The old `style={{ minWidth: 560 }}` was what pushed every amount and PAY
    // ONLINE off a 375px screen; the stylesheet owns the width now.
    const ledger = document.querySelector('[data-portal-ledger]') as HTMLElement
    expect(ledger).toBeTruthy()
    expect(ledger.style.minWidth).toBe('')
    const scroll = ledger.closest('[data-portal-ledger-scroll]') as HTMLElement
    expect(scroll).toBeTruthy()
    // The sideways-scroll region is stylesheet-owned too, so the phone query
    // can switch it off (an inline overflow would outrank the rule).
    expect(scroll.style.overflowX).toBe('')
    // Every bill row is a restackable card; the pay link and check chip carry
    // the hooks the phone query targets; the header row is hideable.
    const rows = document.querySelectorAll('[data-portal-bill]')
    expect(rows).toHaveLength(2)
    rows.forEach((row) => expect(row.getAttribute('style') ?? '').not.toMatch(/grid-template-columns/))
    expect(document.querySelectorAll('[data-portal-bill] [data-bill-amount]')).toHaveLength(2)
    expect(document.querySelector('a[data-bill-pay]')?.textContent).toBe('PAY ONLINE')
    expect(document.querySelector('[data-bill-check]')?.textContent).toBe('check · ref 655')
    expect(document.querySelector('[data-portal-ledger-head]')).toBeTruthy()
    expect(rows[rows.length - 1]?.hasAttribute('data-last')).toBe(true)
    // The stylesheet carries the phone restack (screen-only, so paper never
    // matches it) and still exempts the grid width in print.
    const css = Array.from(document.querySelectorAll('style')).map((el) => el.textContent ?? '').join('\n')
    expect(css).toMatch(/\[data-portal-ledger-scroll\]\{overflow-x:auto\}/)
    expect(css).toMatch(/\[data-portal-ledger\]\{min-width:560px\}/)
    expect(css).toMatch(/@media screen and \(max-width:559px\)/)
    expect(css).toMatch(/\[data-portal-ledger-scroll\]\{overflow-x:visible\}/)
    expect(css).toMatch(/\[data-portal-bill\][^}]*grid-template-columns:1fr/)
    expect(css).toMatch(/\[data-bill-pay\]\{display:block/)
    expect(css).toMatch(/@media print \{[\s\S]*\[data-portal-ledger\]\{min-width:0 !important\}/)
  })

  it('all-paid state', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ...payload, bills: [], totalDue: 0 }), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText(/all paid up/)).toBeTruthy())
  })

  it('a customer whose open bills an in kind arrangement pays: not money owed, the bills in their own card, no pay press (v2.8314)', async () => {
    const scheduled = [{ invoiceId: 'i2', jobLabel: 'Shop restroom · Job 1104', jobNumber: '1104', jobName: 'Shop restroom', serviceTag: 'plum', jobAddress: '40 Mill Rd, Kyle, TX 78640', amount: 700, billedAmount: 900, totalPaid: 200, billedOn: '2026-05-01' }]
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ...payload, bills: [], totalDue: 0, scheduledBills: scheduled }), { status: 200 })))
    const { container } = mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Your open bills are scheduled in kind.')).toBeTruthy())
    expect(screen.getByText('They are not money owed, and they are listed below.')).toBeTruthy()
    expect(screen.queryByText(/all paid up/)).toBeNull()
    const card = container.querySelector('[data-portal-scheduled-bills]')!
    expect(card.textContent).toContain('Scheduled in kind')
    expect(card.textContent).toContain('$700.00')
    expect(card.querySelectorAll('button, a')).toHaveLength(0)
    expect(container.querySelector('[data-bill-pay]')).toBeNull()
  })

  it('an owner whose builder owes on the property: no "all paid up", the recorded notice in its own card (v2.3825)', async () => {
    const notice = { key: 'f1', address: '3507 Lister Hl, San Antonio, TX', jobNumbers: ['273'], gcName: 'RLC- Dunmere Mallin', claimantName: 'Click Plumbing and Electrical', contactPerson: 'Malachi Whites, Master Plumber', claim: 17585, months: ['2026-04', '2026-08'], mailedOn: '2026-09-25' }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ...payload, company: { ...payload.company, phone: '(512) 360-0599' }, bills: [], totalDue: 0, propertyNotices: [notice] }), { status: 200 })))
    const { container } = mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText(/Nothing is billed to you directly/)).toBeTruthy())
    expect(screen.queryByText(/all paid up/)).toBeNull()
    const card = container.querySelector('[data-portal-property-notice]')!
    expect(card.textContent).toContain('Notice on your property · mailed')
    expect(card.textContent).toContain('RLC- Dunmere Mallin has not paid us $17,585.00 for work in April and August 2026')
    expect(card.textContent).toContain('You did not hire us, and this is not a lawsuit.')
    expect(card.textContent).toContain('We cannot take a joint check.')
    expect(card.querySelector('[data-portal-property-notice-call]')?.getAttribute('href')).toBe('tel:5123600599')
  })

  it('GC mode (O7c, shape B since Messages 8b-i): the owner sample opens its GC job on Home, with the change order to sign and the work to accept on Papers', async () => {
    const owner = sampleCustomerPortalResponse(payload.company, 'owner', '2026-10-09', 'https://app.example')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(owner), { status: 200 })))
    mountAt('/portal?t=sample-owner')
    await waitFor(() => expect(screen.getByText('Sample Owner LLC')).toBeTruthy())
    const gc = screen.getByTestId('portal-gc-jobs')
    expect(gc.textContent).toContain('Sample Retail Shell')
    // Our contract waits on them, so it is their move on Home.
    expect(screen.getByTestId('portal-gc-move').textContent).toContain('Sign the contract')
    fireEvent.click(screen.getByTestId('portal-gc-tab-papers'))
    expect(gc.textContent).toContain('Change order 2')
    expect(gc.textContent).toContain('Add a coffee bar cabinet, per the customer')
    expect(screen.getByRole('button', { name: 'Accept the work' })).toBeTruthy()
    // Its only Pipeline job is its GC billing job, so Click Construction heads the page (v2.5229).
    expect(screen.getByTestId('portal-tagline').textContent).toBe('Construction')
  })

  it('the GC sample (#103 PR 2): the bills, the shared card, the waivers and Your payments come from the builders and render', async () => {
    const gc = sampleCustomerPortalResponse(payload.company, 'gc', '2026-10-09', 'https://app.example')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(gc), { status: 200 })))
    mountAt('/portal?t=sample-gc')
    await waitFor(() => expect(screen.getByText('Sample Contracting')).toBeTruthy())
    const text = document.body.textContent ?? ''
    expect(text).toContain('Cedar Bend Apartments')
    expect(text).toContain('Hunter Road Studios')
    expect(text).toContain('Your customers’ open bills')
    expect(text).toContain('Cedar Bend Owner LLC')
    expect(text).toContain('Your payments')
    expect(text).toContain('Bill 2 of 3')
    // A GC we work for reads the plumbing company (v2.5229).
    expect(screen.getByTestId('portal-tagline').textContent).toBe('Plumbing, Electrical, and HVAC')
  })

  it('the GC sample carries the Sub NDA builder the office would send, made up on the page, and no other sample does (punch list #416)', async () => {
    const calls: string[] = []
    const answer = (state: 'gc' | 'owner') => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string, init?: { method?: string }) => {
          calls.push(`${init?.method ?? 'GET'} ${String(url)}`)
          return new Response(JSON.stringify(sampleCustomerPortalResponse(payload.company, state, '2026-10-09', 'https://app.example')), { status: 200 })
        }),
      )
    }
    answer('gc')
    const gc = mountAt('/portal?t=sample-gc')
    await waitFor(() => expect(screen.getByText('Secrecy on your jobs')).toBeTruthy())
    expect(screen.getByText('New')).toBeTruthy()
    // The press opens the flow right there, and a sample tells the office nothing: the page is read once and that is all.
    fireEvent.click(screen.getByRole('button', { name: 'Open the Sub NDA builder' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close the builder' })).toBeTruthy())
    expect(calls).toHaveLength(1)
    expect(calls[0]).toContain('/functions/v1/customer-portal?token=sample-gc')
    gc.unmount()

    answer('owner')
    mountAt('/portal?t=sample-owner')
    await waitFor(() => expect(screen.getByText('Sample Owner LLC')).toBeTruthy())
    expect(screen.queryByText('Secrecy on your jobs')).toBeNull()
  })

  it('a portal function from before v2.5229 sends no tagline: the page draws the plumbing company’s line', async () => {
    const { tagline: _drop, ...company } = { tagline: '', ...payload.company }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ...payload, company }), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByTestId('portal-tagline').textContent).toBe('Plumbing, Electrical, and HVAC'))
  })

  it('revoked-link error body is shown to the customer: the function’s own sentence, with no Try again (v2.5965)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'This link is no longer active. Please contact our office for a new one.' }), { status: 404 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('This link is no longer active. Please contact our office for a new one.')).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('a 404 in any other words reads the gone link’s own words, never the server’s (v2.5965)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('This link is no longer active')).toBeTruthy())
    expect(screen.getByText('Please call the office for a new one.')).toBeTruthy()
    expect(screen.queryByText('Not found')).toBeNull()
  })

  it('a lost signal reads No connection with Try again, and Try again opens the statement (v2.5965)', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementation(async () => new Response(JSON.stringify(payload), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('No connection')).toBeTruthy())
    expect(screen.getByText('Check your signal and try again.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
  })

  it('a lost signal on a slug link stays on the statement page: only a gone link falls through to the other portals (v2.5965)', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Load failed'))
    vi.stubGlobal('fetch', fetchMock)
    render(
      <MemoryRouter initialEntries={['/p/hadwin']}>
        <Routes>
          <Route path="/p/:slug" element={<CustomerPortal />} />
          <Route path="/s/:slug" element={<div>sub portal</div>} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByText('No connection')).toBeTruthy())
    expect(screen.queryByText('sub portal')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('request forms render and a visit submission posts + confirms', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL, _init?: RequestInit) => {
      if (String(url).includes('submit-portal-request')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      }
      return new Response(JSON.stringify({ ...payload, requestableJobs: [{ id: 'j1', label: 'Service call · Job 655' }] }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Request a visit')).toBeTruthy())
    expect(screen.getByText('Ask us to bid your work')).toBeTruthy()
    const { fireEvent } = await import('@testing-library/react')
    fireEvent.change(screen.getByLabelText(/What's going on/), { target: { value: 'Water heater is leaking again' } })
    // Customer Waiting (v2.3249): a number is required — no number on file here, so the field shows;
    // a too-short number (passes `required`, fails the seven-digit check) is refused with a reason.
    fireEvent.change(screen.getAllByLabelText(/call you at/)[0]!, { target: { value: '12' } })
    fireEvent.click(screen.getByText('Send request'))
    await waitFor(() => expect(screen.getByText(/give us a number we can call you back at/)).toBeTruthy())
    fireEvent.change(screen.getAllByLabelText(/call you at/)[0]!, { target: { value: '512-555-0142' } })
    fireEvent.click(screen.getByText('Send request'))
    await waitFor(() => expect(screen.getByText(/Got it, Michael — thank you/)).toBeTruthy())
    expect(screen.getByText(/dispatch desk right now/)).toBeTruthy()
    const submitCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('submit-portal-request'))!
    const sent = JSON.parse((submitCall[1] as RequestInit).body as string)
    expect(sent.kind).toBe('visit')
    expect(sent.description).toBe('Water heater is leaking again')
    expect(sent.phone).toBe('512-555-0142')
    expect(sent.website).toBe('')
  })

  it('a refused request asks them to call, with Call the office, never the server’s words; a lost signal offers Try again, which sends again (v2.5965)', async () => {
    let answer: 'refused' | 'offline' | 'ok' = 'refused'
    const fetchMock = vi.fn(async (url: RequestInfo | URL, _init?: RequestInit) => {
      if (String(url).includes('submit-portal-request')) {
        if (answer === 'offline') throw new TypeError('Failed to fetch')
        if (answer === 'refused') return new Response(JSON.stringify({ error: 'Bad request' }), { status: 400 })
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      }
      return new Response(JSON.stringify({ ...payload, company: { ...payload.company, phone: '(512) 360-0599' }, customerPhone: '6175550194' }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Request a visit')).toBeTruthy())
    fireEvent.change(screen.getByLabelText(/What's going on/), { target: { value: 'Water heater is leaking again' } })
    fireEvent.click(screen.getByText('Send request'))
    await waitFor(() => expect(screen.getByText("We couldn't record that. Please call the office.")).toBeTruthy())
    expect(screen.queryByText('Bad request')).toBeNull()
    expect(screen.getByRole('link', { name: 'Call the office' }).getAttribute('href')).toBe('tel:+15123600599')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    answer = 'offline'
    fireEvent.click(screen.getByText('Send request'))
    await waitFor(() => expect(screen.getByText('No connection. Nothing was sent. Check your signal and try again.')).toBeTruthy())
    answer = 'ok'
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByText(/Got it, Michael — thank you/)).toBeTruthy())
  })

  it('a plans link that the office would refuse is caught here, with the words to fix it (v2.5965)', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).includes('submit-portal-request')) return new Response(JSON.stringify({ ok: true }), { status: 200 })
      return new Response(JSON.stringify({ ...payload, customerPhone: '6175550194' }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Ask us to bid your work')).toBeTruthy())
    fireEvent.change(screen.getByLabelText(/Describe the project/), { target: { value: 'A second bath upstairs' } })
    fireEvent.change(screen.getByPlaceholderText('https://…'), { target: { value: 'dropbox.com/plans' } })
    fireEvent.click(screen.getByText('Request a bid'))
    await waitFor(() => expect(screen.getByText('The plans link must start with https://')).toBeTruthy())
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('submit-portal-request'))).toBe(false)
  })

  it('a number on file is stated, not asked for (v2.3249): "We\'ll call you at (617) 555-0194", use a different number reveals the field, the prefilled number is what gets sent', async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL, _init?: RequestInit) => {
      if (String(url).includes('submit-portal-request')) return new Response(JSON.stringify({ ok: true }), { status: 200 })
      return new Response(JSON.stringify({ ...payload, customerPhone: '6175550194' }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Request a visit')).toBeTruthy())
    expect(screen.getAllByText('(617) 555-0194').length).toBeGreaterThan(0)
    const { fireEvent } = await import('@testing-library/react')
    fireEvent.click(screen.getAllByRole('button', { name: 'use a different number' })[0]!)
    expect(screen.getAllByRole('button', { name: 'Use (617) 555-0194 instead' }).length).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Use (617) 555-0194 instead' }))
    fireEvent.change(screen.getByLabelText(/What's going on/), { target: { value: 'Slow drain in the hall bath' } })
    fireEvent.click(screen.getByText('Send request'))
    await waitFor(() => expect(screen.getByText(/Got it, Michael — thank you/)).toBeTruthy())
    const submitCall = fetchMock.mock.calls.find((c) => String(c[0]).includes('submit-portal-request'))!
    expect(JSON.parse((submitCall[1] as RequestInit).body as string).phone).toBe('6175550194')
  })

  it('receipt landing (?paid=1, v2.2878): the fetch says return=stripe and a bill that vanished since the last look shows the Payment received banner', async () => {
    // What the statement showed before the customer paid on Stripe: two bills, $1,700.
    window.localStorage.setItem(
      'pt-portal-snapshot:abcdef1234567890abcdef',
      JSON.stringify({ bills: [{ key: 'pay:https://invoice.stripe.com/x', amount: 1450 }, { key: 'job:Service call · Job 655|2026-08-18', amount: 250 }], totalDue: 1700 }),
    )
    const fetchMock = vi.fn(async (_url: RequestInfo | URL) => new Response(JSON.stringify({ ...payload, bills: [payload.bills[1]], totalDue: 250 }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    mountAt('/portal?t=abcdef1234567890abcdef&paid=1')
    await waitFor(() => expect(screen.getByText('Payment received')).toBeTruthy())
    expect(String(fetchMock.mock.calls[0]![0])).toContain('return=stripe')
    expect(document.querySelector('[data-portal-paid-banner]')?.getAttribute('data-screen-only')).not.toBeNull()
    // The banner is evidence-based: the new statement replaces the stored snapshot.
    expect(JSON.parse(window.localStorage.getItem('pt-portal-snapshot:abcdef1234567890abcdef')!).totalDue).toBe(250)
    window.localStorage.clear()
  })

  it('first look (no earlier snapshot) never claims a payment, even on a ?paid=1 landing', async () => {
    window.localStorage.clear()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef&paid=1')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    expect(screen.queryByText('Payment received')).toBeNull()
    window.localStorage.clear()
  })

  it('coming back after PAY ONLINE refetches (return=refresh); an idle tab switch does not', async () => {
    window.localStorage.clear()
    const fetchMock = vi.fn(async (_url: RequestInfo | URL) => new Response(JSON.stringify(payload), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    // Idle return: nothing was paid from here.
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    // Tap PAY ONLINE (jsdom must not try to navigate), then come back later.
    document.addEventListener('click', (e) => e.preventDefault(), { once: true, capture: true })
    const pay = document.querySelector('a[data-bill-pay]') as HTMLAnchorElement
    pay.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    const now = Date.now()
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(now + 60_000)
    document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(String(fetchMock.mock.calls[1]![0])).toContain('return=refresh')
    // focus fires with visibilitychange — the min-gap rule collapses the pair to one load.
    window.dispatchEvent(new Event('focus'))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    nowSpy.mockRestore()
    window.localStorage.clear()
  })

  it('missing token never fetches', () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    mountAt('/portal')
    expect(screen.getByText(/missing its key/)).toBeTruthy()
    expect(f).not.toHaveBeenCalled()
  })
})

describe('test reports card (v2.3304, fold v2.3312)', () => {
  it('shows five sent reports, then all seven after Show all; the inline line lands on its job', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const report = (i: number, jobNumber: string) => ({ id: `r${i}`, jobId: `j${i}`, jobNumber, jobLabel: `Job ${jobNumber}`, jobAddress: `${100 + i} Test St, Kyle, TX`, reportLabel: 'Sewer Pre-Test Hydrostatic', title: 'Sewer Pre-Test Hydrostatic Test Report', result: 'pass', testDateYmd: '2026-09-10', certifierName: 'Malachi Whites', certifierLicense: '#RMP41130', sentAt: '2026-09-11T00:00:00Z' })
    const withReports = { ...payload, testReports: [report(1, '612'), ...[2, 3, 4, 5, 6, 7].map((i) => report(i, `9${i}`))] }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(withReports), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    // One inline line (job 612 matches by number) + five card rows.
    expect(screen.getAllByText('View report').length).toBe(6)
    // One spelling on the inline line and the card (the text shares its element with the report label).
    expect(screen.getAllByText(/certified by Malachi Whites \(#RMP41130\)/).length).toBe(6)
    expect(screen.queryByText(/RMP #41130/)).toBeNull()
    fireEvent.click(screen.getByText('Show all 7 reports'))
    expect(screen.getAllByText('View report').length).toBe(8)
    expect(screen.getByText('Show fewer')).toBeTruthy()
  })

  it('the GC’s shared card (v2.3375): the owner’s name, where, billed date and age, received so far, open amount — no Pay button', async () => {
    const gcView = {
      ...payload,
      customerName: 'Dead Level Foundation',
      audience: 'all',
      bills: [],
      totalDue: 0,
      sharedBills: [
        { jobId: 'j1017', jobLabel: 'Sewer line repair · Job 1017', jobNumber: '1017', jobName: 'Sewer line repair', serviceTag: 'plum', jobAddress: '4410 Cedar Hollow, Kyle, TX 78640', amount: 4420, billedAmount: 6420, totalPaid: 2000, billedOn: '2026-08-03', billedTo: 'Maria Delgado', viewerRole: 'gc' },
        { jobId: 'j1031', jobLabel: 'Slab leak reroute · Job 1031', jobNumber: '1031', jobName: 'Slab leak reroute', serviceTag: 'plum', jobAddress: '118 Mesquite Bend, Buda, TX', amount: 3150, billedAmount: 3150, totalPaid: 0, billedOn: '2026-08-22', billedTo: 'Trent & Ashley Okafor', viewerRole: 'gc' },
      ],
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(gcView), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Dead Level Foundation')).toBeTruthy())
    expect(screen.getByText('You’re all paid up.')).toBeTruthy()
    const card = document.querySelector('[data-portal-shared-bills][data-role="gc"]') as HTMLElement
    expect(card).toBeTruthy()
    expect(screen.getByText('Your customers’ open bills')).toBeTruthy()
    expect(screen.getByText('Maria Delgado')).toBeTruthy()
    expect(screen.getByText('Trent & Ashley Okafor')).toBeTruthy()
    expect(screen.getByText('$4,420.00')).toBeTruthy()
    expect(screen.getByText('of $6,420.00')).toBeTruthy()
    expect(screen.getByText(/\$2,000\.00 received/)).toBeTruthy()
    // The two owners' open bills total on the card's foot line; the summary counts owners.
    expect(screen.getAllByText('$7,570.00').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/2 owners/)).toBeTruthy()
    expect(card.querySelectorAll('a').length).toBe(0)
    // Ask the office (v2.3378): one door per shared bill on the GC's card, closed until opened.
    expect(screen.getAllByTestId('portal-share-ask-open')).toHaveLength(2)
    fireEvent.click(screen.getAllByTestId('portal-share-ask-open')[0]!)
    expect(screen.getByText('Bill this to us instead')).toBeTruthy()
    expect(screen.getByText('Remind the owner for us')).toBeTruthy()
    // No owner-wording card renders for a GC-only payload.
    expect(document.querySelector('[data-portal-shared-bills][data-role="customer"]')).toBeNull()
  })

  it('the owner’s shared card (v2.3375): the builder’s bill, shown for the record', async () => {
    const ownerView = {
      ...payload,
      sharedBills: [{ jobLabel: 'Pretest · Job 1042', jobNumber: '1042', jobName: 'Pretest', jobAddress: null, amount: 250, billedAmount: 250, totalPaid: 0, billedOn: '2026-07-28', billedTo: 'Dead Level Foundation', viewerRole: 'customer' }],
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(ownerView), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    expect(screen.getByText('On your job, billed to your builder')).toBeTruthy()
    expect(screen.getByText('Dead Level Foundation')).toBeTruthy()
    expect(screen.getByText('Shown for your records · not yours to pay')).toBeTruthy()
    expect(screen.queryByTestId('portal-share-ask-open')).toBeNull()
    // The balance is the owner's own bills only.
    expect(screen.getAllByText('$1,700.00').length).toBeGreaterThanOrEqual(2)
  })
})

describe('agreements with a second signer (v2.4596)', () => {
  it('a signed one names both; a part-signed one says who it waits on instead of "Waiting for your signature"', async () => {
    const withAgreements = {
      ...payload,
      agreements: [
        { jobLabel: 'Repipe · Job 1053', jobAddress: null, status: 'signed', templateName: null, amountCents: null, signedAt: '2026-09-29T19:05:00Z', signerName: 'Sam Owner and Alex Owner', sentAt: null, signUrl: null },
        { jobLabel: 'Water heater · Job 1054', jobAddress: null, status: 'sent', templateName: null, amountCents: null, signedAt: null, signerName: 'Sam Owner', signingProgress: 'Sam Owner signed · waiting on Alex Owner', sentAt: null, signUrl: 'https://clicktooling.com/contract/sign?t=x' },
        { jobLabel: 'Service call · Job 1055', jobAddress: null, status: 'sent', templateName: null, amountCents: null, signedAt: null, signerName: null, sentAt: null, signUrl: 'https://clicktooling.com/contract/sign?t=y' },
      ],
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(withAgreements), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(document.querySelector('[data-portal-agreements]')).toBeTruthy())
    const text = (document.querySelector('[data-portal-agreements]') as HTMLElement).textContent ?? ''
    expect(text).toContain('✍ Signed by Sam Owner and Alex Owner · ')
    expect(text).toContain('Sam Owner signed · waiting on Alex Owner')
    expect(text.match(/Waiting for your signature/g)).toHaveLength(1)
  })
})

describe('lien waivers (v2.4304): a note on the bill, a group in Your papers', () => {
  const signedHalf = (formType: string, ymd: string, pdfUrl: string | null, state = 'signed') => ({ state, ymd, pdfUrl, releaseId: 'r', formType, signerName: 'Malachi Whites' })
  const none = { state: 'none', ymd: null, pdfUrl: null, releaseId: null, formType: null, signerName: null }

  it('the payer’s signed waiver is a note on its bill and a row in Your papers; a still-signing one shows nowhere', async () => {
    const withWaivers = {
      ...payload,
      bills: [{ ...payload.bills[0], invoiceId: 'inv-612' }, { ...payload.bills[1], invoiceId: 'inv-655' }],
      agreements: [{ jobLabel: 'Water heater replacement · Job 612', jobAddress: '9771 Sutter Ridge Dr', status: 'signed', templateName: 'Residential service agreement', amountCents: 145000, signedAt: '2026-08-01T00:00:00Z', signerName: 'Michael Hadwin', sentAt: null, signUrl: null }],
      waivers: [
        { audience: 'payer', jobId: 'j612', jobLabel: 'Water heater replacement · Job 612', jobAddress: '9771 Sutter Ridge Dr, San Antonio, TX 78258', invoiceId: 'inv-612', billLabel: 'Bill', amount: 1450, billedYmd: '2026-08-04', paid: false, final: true, conditional: signedHalf('conditional_final', '2026-08-05', 'https://files.test/c.pdf'), unconditional: none },
        // A function from before v2.4304 may still send a "signing" half: it never shows.
        { audience: 'payer', jobId: 'j655', jobLabel: 'Service call · Job 655', jobAddress: null, invoiceId: 'inv-655', billLabel: 'Bill', amount: 250, billedYmd: '2026-08-18', paid: false, final: true, conditional: { ...none, state: 'signing' }, unconditional: none },
      ],
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(withWaivers), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    const notes = document.querySelectorAll('[data-bill-waiver]')
    expect(notes).toHaveLength(1)
    expect(notes[0]!.textContent).toBe('⤓ Lien waiver · conditional final, signed Aug 5')
    expect((notes[0]!.querySelector('a') as HTMLAnchorElement).href).toBe('https://files.test/c.pdf')
    const papers = document.querySelector('[data-portal-papers]') as HTMLElement
    expect(papers.textContent).toContain('Your papers')
    expect(papers.querySelector('[data-portal-agreements]')).toBeTruthy()
    const group = papers.querySelector('[data-portal-waivers][data-audience="payer"]') as HTMLElement
    expect(group.textContent).toContain('Lien waivers')
    expect(group.querySelectorAll('[data-portal-waiver]')).toHaveLength(1)
    expect(group.textContent).toContain('Conditional final · $1,450.00 · signed by Malachi Whites')
    expect(group.textContent).toContain('SIGNED')
    expect(screen.getByText('View waiver').getAttribute('href')).toBe('https://files.test/c.pdf')
    expect(papers.querySelector('[data-audience="owner"]')).toBeNull()
  })

  it('the owner sees the waiver on a shared bill and a Lien waivers on your property group, paid bills included', async () => {
    const ownerView = {
      ...payload,
      bills: [],
      totalDue: 0,
      sharedBills: [{ invoiceId: 'inv-b2', jobLabel: 'Cedar Bend · Job 1002', jobNumber: '1002', jobName: 'Cedar Bend', jobAddress: '4455 Hadley Rd, San Marcos, TX 78666', amount: 18200, billedAmount: 18200, totalPaid: 0, billedOn: '2026-09-28', billedTo: 'Sample Contracting', viewerRole: 'customer' }],
      waivers: [
        { audience: 'owner', jobId: 'j1002', jobLabel: 'Cedar Bend · Job 1002', jobAddress: '4455 Hadley Rd, San Marcos, TX 78666', invoiceId: 'inv-b2', billLabel: 'Bill 2 of 3', amount: 18200, billedYmd: '2026-09-28', paid: false, final: false, conditional: signedHalf('conditional_progress', '2026-09-29', null), unconditional: none },
        { audience: 'owner', jobId: 'j1002', jobLabel: 'Cedar Bend · Job 1002', jobAddress: '4455 Hadley Rd, San Marcos, TX 78666', invoiceId: 'inv-b1', billLabel: 'Bill 1 of 3', amount: 14050, billedYmd: '2026-09-01', paid: true, final: false, conditional: none, unconditional: signedHalf('unconditional_progress', '2026-09-18', null, 'sent') },
      ],
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(ownerView), { status: 200 })))
    mountAt('/portal?t=abcdef1234567890abcdef')
    await waitFor(() => expect(screen.getByText('Michael Hadwin')).toBeTruthy())
    const shared = document.querySelector('[data-portal-shared-bills][data-role="customer"]') as HTMLElement
    expect(shared.querySelector('[data-bill-waiver]')!.textContent).toBe('⤓ Lien waiver · conditional, signed Sep 29')
    const group = document.querySelector('[data-portal-waivers][data-audience="owner"]') as HTMLElement
    expect(group.textContent).toContain('Lien waivers on your property')
    expect(group.querySelectorAll('[data-portal-waiver]')).toHaveLength(2)
    expect(group.textContent).toContain('PAID IN FULL')
  })
})
