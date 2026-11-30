// @vitest-environment jsdom
/**
 * **Send to the client…** in the proof packet's window (punch list #439, the owner's pick of 2026-11-30): a person on
 * file at the client is picked, the confirm is read, and only then is the packet made and handed to the send. Fakes
 * stand in for the reads, the signed copies and the send: no email is sent. Every name and address here is made up.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PDFDocument } from 'pdf-lib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SiteProof as Proof } from '../../lib/addresses/siteProof'
import type { SiteSecrecyIo } from '../../lib/addresses/siteSecrecyIo'
import { SiteProof } from './SiteProof'
import type { SiteProofSendIo } from './SiteProofSend'

// The Retry panel reads who is signed in. An assistant stands in.
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: 'assistant', user: { id: 'u1' } })
  return { useAuth: auth, useOptionalAuth: auth }
})

const SITE = { developmentId: 'dev-1' }
const PROOF: Proof = {
  signed: [
    { id: 'a', company: 'Tallgrass Supply Co.', paper: 'Vendor NDA', signer: 'Lena Park, Branch manager', day: 'Nov 12' },
    { id: 'b', company: 'Placeholder Fence Co.', paper: 'Vendor NDA', signer: 'Sam Placeholder, Owner', day: 'Nov 14' },
  ],
  asked: [],
}
const io: SiteSecrecyIo = {
  readLive: vi.fn(async () => null),
  readCounts: vi.fn(async () => ({ jobs: 0, signed: 0 })),
  preview: vi.fn(async () => ({ jobs: 0, people: 0 })),
  readBook: vi.fn(async () => []),
  turnOn: vi.fn(async () => ({ id: 'site-1', jobs: 0 })),
  turnOff: vi.fn(async () => undefined),
}
// jsdom's Blob has no arrayBuffer, which a browser's has: the fake copy carries its own bytes.
const onePage = async (): Promise<Blob> => {
  const doc = await PDFDocument.create()
  doc.addPage([612, 792])
  const bytes = await doc.save()
  return { type: 'application/pdf', arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) } as unknown as Blob
}
const PEOPLE = [
  { id: 'cp2', name: 'Wren Castillo', email: 'wren@sampleowner.example' },
  { id: 'cp1', name: 'Dana Ruiz', email: 'dana@sampleowner.example' },
  { id: 'cp3', name: 'Avery Tall', email: null },
]

type Over = { people?: typeof PEOPLE | Error; send?: SiteProofSendIo['send']; client?: { customerId: string | null } | null; fetchCopy?: () => Promise<Blob> }
function draw({ people = PEOPLE, send, client = { customerId: 'c1' }, fetchCopy = onePage }: Over = {}) {
  const calls = { read: [] as string[], copies: 0, sent: [] as Array<Parameters<SiteProofSendIo['send']>[0]> }
  const sendIo: SiteProofSendIo = {
    readPeople: async (customerId) => {
      calls.read.push(customerId)
      if (people instanceof Error) throw people
      return people
    },
    send:
      send ??
      (async (input) => {
        calls.sent.push(input)
        return { to: 'dana@sampleowner.example', toName: 'Dana Ruiz' }
      }),
  }
  render(
    <SiteProof
      proof={PROOF}
      clientName="Sample Owner LLC"
      siteName="Old Quarry Ranch"
      site={SITE}
      todayYmd="2026-11-27"
      io={io}
      fetchCopy={async () => {
        calls.copies += 1
        return fetchCopy()
      }}
      save={() => undefined}
      print={(() => true) as never}
      file={(async () => true) as never}
      client={client}
      sendIo={sendIo}
    />,
  )
  return calls
}
const openPacket = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
  await waitFor(() => expect((screen.getByRole('button', { name: 'Send to the client…' }) as HTMLButtonElement).disabled).toBe(false))
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Send to the client…', () => {
  it('is not drawn where the host does not say who the packet can go to', async () => {
    draw({ client: null })
    fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
    await screen.findByRole('button', { name: /^Download with 2 signed copies/ })
    expect(screen.queryByRole('button', { name: 'Send to the client…' })).toBeNull()
  })

  it('lists the people on file who have an email, by name, and says how many have none', async () => {
    const calls = draw()
    await openPacket()
    expect(calls.read).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Send to the client…' }))
    await waitFor(() => expect(screen.getAllByTestId('site-proof-send-person')).toHaveLength(2))
    expect(calls.read).toEqual(['c1'])
    expect(screen.getAllByTestId('site-proof-send-person').map((b) => b.textContent)).toEqual(['Dana Ruizdana@sampleowner.example', 'Wren Castillowren@sampleowner.example'])
    expect(screen.getByText('1 more has no email on file.')).toBeTruthy()
    // Nothing is made and nothing is sent by looking.
    expect(calls.copies).toBe(0)
    expect(calls.sent).toEqual([])
  })

  it('a pick is read back in a confirm before anything goes, and the press names the act and the person', async () => {
    const calls = draw()
    await openPacket()
    fireEvent.click(screen.getByRole('button', { name: 'Send to the client…' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Dana Ruiz/ }))
    expect(screen.getAllByTestId('site-proof-send-confirm').map((p) => p.textContent)).toEqual([
      'Dana Ruiz gets the packet for Old Quarry Ranch at dana@sampleowner.example.',
      'It goes as one PDF: the list and 2 signed copies.',
      'A copy is kept under Documents, Sent copies. An email that went cannot be taken back.',
    ])
    expect(calls.copies).toBe(0)
    expect(calls.sent).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Send to Dana Ruiz' }))
    await waitFor(() => expect(calls.sent).toHaveLength(1))
    expect(calls.copies).toBe(2)
    expect(calls.sent[0]).toMatchObject({ contactId: 'cp1', developmentId: 'dev-1', siteName: 'Old Quarry Ranch', title: 'The proof for Sample Owner LLC, Old Quarry Ranch', fileName: 'The proof - Old Quarry Ranch.pdf', signedCopies: 2 })
    expect((await screen.findByTestId('site-proof-send-outcome')).textContent).toBe('Sent to Dana Ruiz, with 2 signed copies. A copy is kept under Documents, Sent copies.')
    // One send: the press is gone once it went.
    expect(screen.queryByRole('button', { name: 'Send to Dana Ruiz' })).toBeNull()
  })

  it('Pick someone else and Cancel send nothing', async () => {
    const calls = draw()
    await openPacket()
    fireEvent.click(screen.getByRole('button', { name: 'Send to the client…' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Dana Ruiz/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pick someone else' }))
    expect(screen.getAllByTestId('site-proof-send-person')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: /^Wren Castillo/ }))
    expect(screen.getByRole('button', { name: 'Send to Wren Castillo' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByTestId('site-proof-send')).toBeNull()
    expect(calls.sent).toEqual([])
    expect(calls.copies).toBe(0)
  })

  it('a send that is refused says why and leaves the confirm up to press again', async () => {
    let tries = 0
    draw({
      send: async () => {
        tries += 1
        if (tries === 1) throw new Error('The email did not go: the mail service refused the address.')
        return { to: 'dana@sampleowner.example', toName: 'Dana Ruiz' }
      },
    })
    await openPacket()
    fireEvent.click(screen.getByRole('button', { name: 'Send to the client…' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Dana Ruiz/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Send to Dana Ruiz' }))
    expect((await screen.findByTestId('site-proof-send-why')).textContent).toBe('The email did not go: the mail service refused the address.')
    fireEvent.click(screen.getByRole('button', { name: 'Send to Dana Ruiz' }))
    expect((await screen.findByTestId('site-proof-send-outcome')).textContent).toContain('Sent to Dana Ruiz')
    expect(tries).toBe(2)
  })

  it('a copy that cannot be had is named after the send, and the rest still went', async () => {
    let n = 0
    const calls = draw({
      fetchCopy: async () => {
        n += 1
        if (n === 2) throw new Error('This paper has no words of its own to print.')
        return onePage()
      },
    })
    await openPacket()
    fireEvent.click(screen.getByRole('button', { name: 'Send to the client…' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Dana Ruiz/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Send to Dana Ruiz' }))
    expect((await screen.findByTestId('site-proof-send-outcome')).textContent).toBe(
      'Sent to Dana Ruiz, with 1 of 2 signed copies. A copy is kept under Documents, Sent copies. Not attached: Placeholder Fence Co.: This paper has no words of its own to print.',
    )
    expect(calls.sent[0]!.signedCopies).toBe(1)
  })

  it('with nobody to write to it says where a person is added, and offers no send', async () => {
    draw({ people: [{ id: 'cp3', name: 'Avery Tall', email: null }] })
    await openPacket()
    fireEvent.click(screen.getByRole('button', { name: 'Send to the client…' }))
    expect((await screen.findByTestId('site-proof-send-nobody')).textContent).toBe('Nobody on file at Sample Owner LLC has an email. Add one on the customer’s page, then come back.')
    expect(screen.queryAllByTestId('site-proof-send-person')).toEqual([])
  })

  it('a site with no client on file says so, and reads nobody', async () => {
    const calls = draw({ client: { customerId: null } })
    await openPacket()
    fireEvent.click(screen.getByRole('button', { name: 'Send to the client…' }))
    expect(screen.getByText('This site has no client on file, so there is nobody to send to. Download the packet and send it yourself.')).toBeTruthy()
    expect(calls.read).toEqual([])
  })

  it('a read that fails offers Retry and reads again', async () => {
    const calls = draw({ people: new Error('TypeError: Failed to fetch') })
    await openPacket()
    fireEvent.click(screen.getByRole('button', { name: 'Send to the client…' }))
    const retry = await screen.findByRole('button', { name: 'Retry' })
    expect(calls.read).toEqual(['c1'])
    fireEvent.click(retry)
    await waitFor(() => expect(calls.read).toEqual(['c1', 'c1']))
  })
})
