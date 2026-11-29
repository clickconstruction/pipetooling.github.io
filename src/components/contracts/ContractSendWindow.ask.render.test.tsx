// @vitest-environment jsdom
/**
 * Send for signature for a form (punch list #452): the window draws **What they will be asked** from the signer as its
 * boxes stand, a value is changed where it sits, and what is filled in ahead is written onto the paper's row after the
 * row is made and before the email goes. A fill that fails never holds the send.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { ContractSendWindow, type SendWindowSigner } from './ContractSendWindow'
import { PaperAskList } from './PaperAskList'
import { askLines, askValues } from '../../lib/forms/formAsk'
import { emptyFormSchema, type FormSchema, type FormValues } from '../../lib/forms/formSchema'
import { placeKind } from '../../lib/forms/formKinds'

const io = vi.hoisted(() => ({ order: [] as string[], sends: [] as Array<Record<string, unknown>> }))
vi.mock('../../lib/documents/paperPartyIo', () => ({ readContactForAddress: async () => null }))
vi.mock('../../lib/contracts/personPaperSendIo', () => ({
  sendPersonPaperForSignature: async (input: Record<string, unknown>) => {
    io.order.push('send')
    io.sends.push(input)
    return { acceptUrl: 'https://x/contract/accept?t=1', emailed: true, emailNote: null }
  },
  materializeQuickSendRow: async () => 'new-row',
  readPortalSlugIfLive: async () => null,
  readKeptSigner: async () => ({ name: '', title: '', email: '' }),
}))

/** Every name and address here is made up. */
function form(): FormSchema {
  let s = emptyFormSchema([{ width: 612, height: 792 }])
  for (const k of ['legal_name', 'title', 'address', 'email', 'number', 'signature'] as const) s = placeKind(s, k, 1, 'signer').schema
  return s
}

function Window({ seeds, failFill = false, onSent = () => {} }: { seeds: FormValues[]; failFill?: boolean; onSent?: () => void }) {
  const [typed, setTyped] = useState<Record<string, string>>({})
  const facts = (signer: SendWindowSigner) => ({ partyName: 'Harbor Line Supply', signerName: signer.name, signerTitle: signer.title, signerEmail: signer.email, signingFor: 'Harbor Line Supply' })
  return (
    <ContractSendWindow
      target={{ personName: 'Dana Whitlow', documentName: 'Vendor secrecy form' }}
      docId={null}
      initialEmail="dana@harborline.example"
      initialSignerName="Dana Whitlow"
      initialSignerTitle="Branch manager"
      sender={{ name: 'Grace Hale', email: 'grace@example.com' }}
      personId={null}
      party={{ name: 'Harbor Line Supply', unlisted: false, keepWith: null }}
      preparePartyPaper={async () => {
        io.order.push('row')
        return 'row-1'
      }}
      askSlot={(signer) => <PaperAskList lines={askLines(form(), askValues(form(), facts(signer), typed))} onType={(k, v) => setTyped((t) => ({ ...t, [k]: v }))} />}
      seedRow={async (docId, signer) => {
        io.order.push(`fill ${docId}`)
        if (failFill) throw new Error('The row refused it.')
        seeds.push(askValues(form(), facts(signer), typed))
      }}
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

describe('ContractSendWindow · what a form will ask', () => {
  beforeEach(() => {
    io.order = []
    io.sends = []
  })
  afterEach(cleanup)

  it('lists the questions with what is filled in ahead, and follows the signer as the boxes change', async () => {
    renderWithProviders(<Window seeds={[]} />)
    const ask = await screen.findByTestId('paper-ask')
    expect(within(ask).getByText('What they will be asked · 6')).toBeTruthy()
    expect(line('legal_name').textContent).toContain('Harbor Line Supply')
    expect(line('title').textContent).toContain('Branch manager')
    expect(line('address').textContent).toContain('Nothing on their record. They type it.')
    expect(line('number').textContent).toContain('Kept hidden. They type it.')
    expect(line('number').textContent).not.toContain('Fill it in')
    expect(line('signature').textContent).toContain('They type or draw it.')
    expect(within(ask).getByText('Filled in ahead: 3 of 6. They can change each one.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Owner' } })
    expect(line('title').textContent).toContain('Owner')
  })

  it('fills the paper in ahead after its row is made and before the email goes', async () => {
    const seeds: FormValues[] = []
    const onSent = vi.fn()
    renderWithProviders(<Window seeds={seeds} onSent={onSent} />)
    await screen.findByTestId('paper-ask')
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(io.order).toEqual(['row', 'fill row-1', 'send'])
    expect(seeds).toEqual([{ legal_name: 'Harbor Line Supply', title: 'Branch manager', email: 'dana@harborline.example' }])
  })

  it('a fill that fails never holds the send, and the window says nothing was filled in', async () => {
    const onSent = vi.fn()
    renderWithProviders(<Window seeds={[]} failFill onSent={onSent} />)
    await screen.findByTestId('paper-ask')
    fireEvent.click(screen.getByRole('button', { name: 'Send email' }))
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(io.order).toEqual(['row', 'fill row-1', 'send'])
    expect(await screen.findByText(/Nothing was filled in ahead on the paper\. The row refused it\./)).toBeTruthy()
  })
})
