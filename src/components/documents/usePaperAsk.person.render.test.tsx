// @vitest-environment jsdom
/**
 * A roster person's own paper, sent as a form (punch list #452, the other doors): the send window draws **What they
 * will be asked**, a line the roster fills says so, the title follows the window's box, and what the office typed is
 * written onto the paper's row after the row is made and before the email goes. A tax form opens the window as it was.
 * Every name and number here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ContractSendWindow } from '../contracts/ContractSendWindow'
import { usePaperAsk } from './usePaperAsk'
import { emptyFormSchema, type FormSchema, type FormValues } from '../../lib/forms/formSchema'
import { placeKind } from '../../lib/forms/formKinds'

const io = vi.hoisted(() => ({
  order: [] as string[],
  schema: null as unknown,
  peopleRead: [] as string[],
  seeds: [] as Array<{ docId: string; values: Record<string, string | boolean>; covers: string[] }>,
  /** What the person's own roster row holds, when the read says. Null is a read that does not say. */
  holds: null as null | Record<string, boolean>,
}))
vi.mock('../../lib/documents/paperPartyIo', () => ({ readContactForAddress: async () => null }))
vi.mock('../../lib/contracts/personPaperSendIo', () => ({
  sendPersonPaperForSignature: async () => {
    io.order.push('send')
    return { acceptUrl: 'https://x/contract/accept?t=1', emailed: true, emailNote: null }
  },
  materializeQuickSendRow: async () => {
    io.order.push('row')
    return 'new-row'
  },
  readPortalSlugIfLive: async () => null,
  readKeptSigner: async () => ({ name: '', title: '', email: '' }),
}))
vi.mock('../../lib/forms/formSeedIo', () => ({
  readFormSchema: async () => io.schema,
  readPartyRecordFacts: async () => {
    throw new Error('a person’s paper reads no company')
  },
  readPersonRecordFacts: async (id: string) => {
    io.peopleRead.push(id)
    return { partyName: null, partyAddress: null, partyPhone: '5125550142', partyEmail: 'ray@example.com', ...(io.holds ? { rosterHolds: io.holds } : {}) }
  },
  writeSeedValues: async (docId: string, values: FormValues, covers: string[]) => {
    io.order.push(`fill ${docId}`)
    io.seeds.push({ docId, values, covers })
    return Object.keys(values).length
  },
}))

function subForm(): FormSchema {
  let s = emptyFormSchema([{ width: 612, height: 792 }])
  for (const k of ['signer_name', 'legal_name', 'title', 'address', 'phone', 'signature'] as const) s = placeKind(s, k, 1, 'signer').schema
  return s
}

function taxForm(): FormSchema {
  const s = emptyFormSchema([{ width: 612, height: 792 }])
  return { ...s, boxes: [{ key: 'city', type: 'text', page: 1, rect: { x: 10, y: 10, w: 100, h: 14 }, order: 10, label: 'City' }] }
}

function Window({ onSent = () => {} }: { onSent?: () => void }) {
  const ask = usePaperAsk({ formTemplateId: 'form-1', business: null, party: null, person: { id: 'person-1' } })
  return (
    <ContractSendWindow
      target={{ personName: 'Ray Solis', documentName: 'Sub secrecy form' }}
      docId={null}
      quickSendPlan={{ kind: 'insert', source: { kind: 'book', appliedTemplateDocumentId: 'entry-form', signingBodyHtml: null, signingBodyFormat: 'html', canonicalDocumentUrl: null } }}
      initialEmail="ray@example.com"
      sender={{ name: 'Grace Hale', email: 'grace@example.com' }}
      personId="person-1"
      askSlot={ask.askSlot}
      seedRow={ask.seedRow}
      onClose={() => {}}
      onSent={onSent}
    />
  )
}

function line(key: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-ask-line="${key}"]`)
  if (!el) throw new Error(`no line ${key}`)
  return el
}

describe('a roster person’s paper · what a form will ask', () => {
  beforeEach(() => {
    io.order = []
    io.peopleRead = []
    io.seeds = []
    io.holds = null
    io.schema = subForm()
  })
  afterEach(cleanup)

  it('lists the questions, leaves the roster’s lines to the roster, and follows the title box', async () => {
    renderWithProviders(<Window />)
    const ask = await screen.findByTestId('paper-ask')
    expect(within(ask).getByText('What they will be asked · 6')).toBeTruthy()
    expect(io.peopleRead).toEqual(['person-1'])
    for (const key of ['signer_name', 'phone']) {
      expect(line(key).textContent).toContain('The roster fills it in when they open it.')
      expect(line(key).textContent).not.toContain('Fill it in')
    }
    expect(line('legal_name').textContent).toContain('Nothing on their record. They type it.')
    expect(line('legal_name').textContent).toContain('Fill it in')
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Owner' } })
    expect(line('title').textContent).toContain('Owner')
  })

  it('a roster line says so when the person’s row holds no phone, and the send writes as before (finding 997)', async () => {
    io.holds = { person_name: true, person_phone: false, person_email: true }
    const onSent = vi.fn()
    renderWithProviders(<Window onSent={onSent} />)
    await screen.findByTestId('paper-ask')
    await waitFor(() => expect(line('phone').textContent).toContain('Nothing on the roster. They type it.'))
    expect(line('phone').textContent).not.toContain('Fill it in')
    expect(line('signer_name').textContent).toContain('The roster fills it in when they open it.')
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(io.seeds[0]?.covers).toEqual(['legal_name', 'title', 'address'])
  })

  it('writes what is filled in ahead after the row is made and before the email goes', async () => {
    const onSent = vi.fn()
    renderWithProviders(<Window onSent={onSent} />)
    await screen.findByTestId('paper-ask')
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Owner' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(io.order).toEqual(['row', 'fill new-row', 'send'])
    expect(io.seeds).toEqual([{ docId: 'new-row', values: { title: 'Owner' }, covers: ['legal_name', 'title', 'address'] }])
  })

  it('a form that asks nothing about the signer opens the window as it was', async () => {
    io.schema = taxForm()
    const onSent = vi.fn()
    renderWithProviders(<Window onSent={onSent} />)
    await screen.findByRole('button', { name: 'Send email' })
    await waitFor(() => expect(io.peopleRead).toEqual(['person-1']))
    expect(screen.queryByTestId('paper-ask')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(io.order).toEqual(['row', 'send'])
  })
})
