// @vitest-environment jsdom
/**
 * People → Subs on a phone (punch list #521), at 375 px. The roster is cards and never the desk's table. A card's
 * foot press opens that sub's sheet, which holds what the table held in its other columns: the bench and the way
 * back, the portal, open work orders, the pills, the track record and the documents. Made-up people and jobs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import PeopleSubsTab from './PeopleSubsTab'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { stubPhoneWidth, stubWindowWidth } from '../../test/phoneWidth'
import { PAY_WINDOW_PHONE_CSS } from '../../lib/pay/payWindowPhone'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

const who = vi.hoisted(() => ({ superintendent: false }))
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  const office = useAuthModuleMock()
  const superintendent = useAuthModuleMock({ role: 'superintendent' })
  const signedIn = () => (who.superintendent ? superintendent : office)
  return { ...office, useAuth: () => signedIn().useAuth(), useOptionalAuth: () => signedIn().useOptionalAuth() }
})

const db = vi.hoisted(() => ({ rows: {} as Record<string, unknown[]>, writes: [] as Array<{ table: string; patch: Record<string, unknown> }> }))

vi.mock('../../lib/supabase', () => {
  function makeBuilder(table: string): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'upsert', 'delete', 'eq', 'is', 'in', 'or', 'order', 'range', 'limit', 'maybeSingle']) builder[m] = () => builder
    builder.update = (patch: Record<string, unknown>) => {
      db.writes.push({ table, patch })
      return builder
    }
    builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) => {
      const rows = db.rows[table] ?? []
      return Promise.resolve({ data: rows, error: null, count: rows.length }).then(onFulfilled, onRejected)
    }
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(table), rpc: () => Promise.resolve({ data: null, error: null }) } }
})

/** An active sub with a work order, a credit, a document and the Book's General Conditions unsigned, a benched sub, and a teammate. */
function roster() {
  db.rows = {
    people: [
      { id: 'p-core', name: 'Ridgeline Coring LLC', kind: 'sub', archived_at: null, account_user_id: null, start_date: null, end_date: null, notes: null, created_at: '2026-01-05T15:00:00Z' },
      { id: 'p-quiet', name: 'Harlan Mechanical', kind: 'sub', archived_at: null, account_user_id: null, start_date: null, end_date: '2026-10-01', notes: 'Benched 2026-10-01: slow season', created_at: '2026-01-05T15:00:00Z' },
      { id: 'p-helper', name: 'Dana Whitlock', kind: 'sub', archived_at: null, account_user_id: 'u-helper', start_date: null, end_date: null, notes: null, created_at: '2026-01-05T15:00:00Z' },
    ],
    users: [{ id: 'u-helper', name: 'Dana Whitlock', email: 'dana@example.com', role: 'superintendent' }],
    people_labor_jobs: [{ id: 's1', assigned_to_name: 'Ridgeline Coring LLC', address: '12 Quarry Rd', job_number: '901', labor_rate: 0 }],
    people_labor_job_assignees: [{ labor_job_id: 's1', person_id: 'p-core' }],
    people_labor_job_items: [{ job_id: 's1', fixture: 'Cutting', count: 1, hrs_per_unit: 0, is_fixed: true, direct_labor_amount: 2150 }],
    people_labor_job_payments: [],
    step_commitments: [{ person_id: 'p-core', amount: 900, status: 'offered', step_id: null, labor_job_id: 's1', offer_scope_snapshot: null, accepted_at: null }],
    person_contract_documents: [{ id: 'd1', document_name: 'W-9 2026', doc_type: 'agreement', status: 'signed', expires_at: null, person_id: 'p-core', person_name: null }],
    contract_template_documents: [{ id: 'gc', document_name: 'General Conditions', book_version_date: '2026-03-01' }],
    sub_credit_entries: [{ person_id: 'p-core', amount: 120 }],
  }
  db.writes = []
}

beforeEach(() => {
  roster()
  stubWindowWidth(375)
})

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
  who.superintendent = false
})

const card = (personId: string) => document.querySelector(`[data-sub-card="${personId}"]`) as HTMLElement

describe('People → Subs on a phone: the cards', () => {
  it('draws cards and no table, with no way to the desk table, under the phone rule', async () => {
    renderWithProviders(<PeopleSubsTab />)
    expect(await screen.findByTestId('subs-phone-cards')).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
    expect(screen.queryByText(/Show the full table/)).toBeNull()
    // The pay windows' phone rule is drawn for the tab, and the cards, the chips and the view switch take it.
    expect([...document.querySelectorAll('style')].some((el) => el.textContent === PAY_WINDOW_PHONE_CSS)).toBe(true)
    expect(screen.getByTestId('subs-phone-cards').hasAttribute('data-pay-window')).toBe(true)
    expect(screen.getByRole('group', { name: 'Show subs' }).hasAttribute('data-pay-window')).toBe(true)
    expect(screen.getByRole('group', { name: 'Subs view' }).hasAttribute('data-pay-window')).toBe(true)
  })

  it('a card carries the credit note, the General Conditions pill and the teammate chip a desk row carries', async () => {
    renderWithProviders(<PeopleSubsTab />)
    await screen.findByTestId('subs-phone-cards')
    await waitFor(() => expect(screen.getByTestId('subs-owed-press-p-core').textContent).toContain('$2,150.00'))
    expect(screen.getByTestId('subs-credit-p-core').textContent).toBe('credit $120.00')
    expect(card('p-core').querySelector('[data-gen-cond]')?.textContent).toBe('Gen. Cond. unsigned')
    expect(within(card('p-helper')).getByTestId('subs-teammate-chip-p-helper').textContent).toBe('Teammate')
    expect(card('p-core').querySelector('[data-testid^="subs-teammate-chip"]')).toBeNull()
  })

  it('the foot press says what its sheet holds, with the two counts', async () => {
    renderWithProviders(<PeopleSubsTab />)
    await screen.findByTestId('subs-phone-cards')
    expect(screen.getByTestId('subs-more-press-p-core').textContent).toBe('Bench · Portal · 1 document · 1 work order›')
    // A benched sub is listed under All, behind the bench's own line, and their press opens on the way back.
    fireEvent.click(screen.getByRole('button', { name: /^All · 3/ }))
    expect(screen.getByTestId('subs-phone-bench-head').textContent).toBe('On the bench · 1')
    expect(screen.getByTestId('subs-more-press-p-quiet').textContent).toBe('Reactivate · Portal · 0 documents · 0 work orders›')
  })

  it('names no portal to a viewer who manages none', async () => {
    who.superintendent = true
    renderWithProviders(<PeopleSubsTab />)
    await screen.findByTestId('subs-phone-cards')
    expect(screen.getByTestId('subs-more-press-p-core').textContent).toBe('Bench · 1 document · 1 work order›')
    fireEvent.click(screen.getByTestId('subs-more-press-p-core'))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).queryByRole('button', { name: /sub portal/ })).toBeNull()
    expect(sheet.querySelector('[data-sub-sheet-part="portal"] h3')?.textContent).toBe('Login')
  })

  it('says how to bench when nobody is on the bench', async () => {
    db.rows.people = (db.rows.people as Array<{ id: string }>).filter((p) => p.id !== 'p-quiet')
    renderWithProviders(<PeopleSubsTab />)
    await screen.findByTestId('subs-phone-cards')
    fireEvent.click(screen.getByRole('button', { name: /^On the bench · 0/ }))
    expect(screen.getByText("Nobody is on the bench. Bench… in a sub's card sets them aside without archiving them.")).toBeTruthy()
  })
})

describe('People → Subs on a phone: a sub’s sheet', () => {
  async function openSheet(personId: string) {
    renderWithProviders(<PeopleSubsTab />)
    await screen.findByTestId('subs-phone-cards')
    if (personId === 'p-quiet') fireEvent.click(screen.getByRole('button', { name: /^All · 3/ }))
    fireEvent.click(screen.getByTestId(`subs-more-press-${personId}`))
    const sheet = await screen.findByRole('dialog')
    await settle()
    return sheet
  }

  it('is a sheet from the bottom that holds the status, the portal, work orders, the pills, the track record and the documents', async () => {
    const sheet = await openSheet('p-core')
    expect(sheet.closest('[data-phone-sheet]')?.getAttribute('data-phone-sheet')).toBe('sheet')
    expect(sheet.getAttribute('data-sub-roster-sheet')).toBe('p-core')
    expect([...sheet.querySelectorAll('[data-sub-sheet-part]')].map((el) => el.getAttribute('data-sub-sheet-part'))).toEqual(['status', 'portal', 'work-orders', 'compliance', 'track-record', 'documents'])
    // The parts with presses and typed boxes take the phone rule.
    expect(sheet.querySelector('[data-sub-sheet-part="status"]')?.hasAttribute('data-pay-window')).toBe(true)
    expect(sheet.querySelector('[data-sub-sheet-part="documents"]')?.hasAttribute('data-pay-window')).toBe(true)
    expect(sheet.querySelector('[data-sub-sheet-part="work-orders"]')?.textContent).toBe('Open work orders901 · 12 Quarry Rd · sheet (offered)$900.00')
    expect(sheet.querySelector('[data-sub-sheet-part="compliance"]')?.textContent).toContain('Gen. Cond. unsigned')
    expect(sheet.querySelector('[data-sub-sheet-part="track-record"]')?.textContent).toBe('Track record1 sheet · 0 settled')
    expect(sheet.querySelector('[data-sub-sheet-part="portal"]')?.textContent).toContain('roster only — no login')
  })

  it('offers the portal as a named press a fingertip tall', async () => {
    const sheet = await openSheet('p-core')
    const portal = within(sheet).getByRole('button', { name: "Manage Ridgeline Coring LLC's sub portal" })
    expect(portal.textContent).toBe('Manage their portal')
    expect(parseFloat(portal.style.minHeight)).toBe(PHONE_PRESS_MIN_HEIGHT)
  })

  it('benches an active sub from the sheet: Bench… opens the form, and Put on the bench saves the day and the reason', async () => {
    const sheet = await openSheet('p-core')
    expect(within(sheet).getByText('Active')).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Bench…' }))
    const form = within(sheet).getByRole('form', { name: 'Put Ridgeline Coring LLC on the bench' })
    fireEvent.change(within(form).getByLabelText('Why'), { target: { value: 'slow season' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Put on the bench' }))
    await settle()
    const write = db.writes.find((w) => w.table === 'people')
    expect(write?.patch.end_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(String(write?.patch.notes)).toContain('slow season')
    // The form closes and the sheet stays on the same sub.
    expect(within(sheet).queryByRole('form')).toBeNull()
  })

  it('Cancel closes the bench form and writes nothing', async () => {
    const sheet = await openSheet('p-core')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Bench…' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }))
    expect(within(sheet).queryByRole('form')).toBeNull()
    expect(within(sheet).getByRole('button', { name: 'Bench…' })).toBeTruthy()
    expect(db.writes).toEqual([])
  })

  it('brings a benched sub back: the sheet says since when and why, and Reactivate clears the bench', async () => {
    const sheet = await openSheet('p-quiet')
    expect(within(sheet).getByText('Bench since 2026-10-01')).toBeTruthy()
    expect(within(sheet).queryByRole('button', { name: 'Bench…' })).toBeNull()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Reactivate' }))
    await settle()
    const write = db.writes.find((w) => w.table === 'people')
    expect(write?.patch.end_date).toBeNull()
    expect(write?.patch.start_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('files, retypes and dates a document from the sheet', async () => {
    const sheet = await openSheet('p-core')
    const docs = sheet.querySelector('[data-sub-sheet-part="documents"]') as HTMLElement
    expect(within(docs).getByText('Documents — Ridgeline Coring LLC')).toBeTruthy()
    // Retype: a row named like a W-9 and still typed as the Agreement offers the one-press fix.
    fireEvent.click(within(docs).getByRole('button', { name: 'Looks like a W-9 — set type' }))
    await settle()
    expect(db.writes).toContainEqual({ table: 'person_contract_documents', patch: { doc_type: 'w9' } })
    // Expiry: the row's own date box.
    expect(within(docs).getByLabelText('W-9 2026 expires')).toBeTruthy()
    // File: the shared form opens inside the sheet.
    fireEvent.click(within(docs).getByRole('button', { name: '+ File a document' }))
    expect(within(docs).getByLabelText('File a document for Ridgeline Coring LLC')).toBeTruthy()
  })

  it('closes on ×, back to the cards', async () => {
    const sheet = await openSheet('p-core')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByTestId('subs-phone-cards')).toBeTruthy()
  })
})

describe('People → Subs at a desk', () => {
  it('keeps its table, draws no phone rule and opens no sheet', async () => {
    stubPhoneWidth(false)
    renderWithProviders(<PeopleSubsTab />)
    expect((await screen.findByText('Ridgeline Coring LLC')).closest('table')).toBeTruthy()
    expect(screen.queryByTestId('subs-phone-cards')).toBeNull()
    expect([...document.querySelectorAll('style')].some((el) => el.textContent === PAY_WINDOW_PHONE_CSS)).toBe(false)
    expect(document.querySelector('[data-testid^="subs-more-press"]')).toBeNull()
    // The desk's own pills come from the same component the cards draw.
    expect(document.querySelector('[data-gen-cond]')?.textContent).toBe('Gen. Cond. unsigned')
  })
})
