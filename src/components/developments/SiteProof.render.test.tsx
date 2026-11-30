// @vitest-environment jsdom
/**
 * **The proof** under Papers for this site (punch list #439, piece 5, parts 5a and 5b): the count, **Make the packet**,
 * the packet as it prints, **Print** and **Download**, with a fake for the site's secrecy, the print window, the signed
 * copies and the kept copy. Every name here is made up.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { PDFDocument } from 'pdf-lib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SiteProof as Proof } from '../../lib/addresses/siteProof'
import type { SiteSecrecyRow } from '../../lib/addresses/siteSecrecy'
import type { SiteSecrecyIo } from '../../lib/addresses/siteSecrecyIo'
import type { ProofCopyFetch } from '../../lib/addresses/siteProofPdf'
import { SiteProof } from './SiteProof'

const SITE = { developmentId: 'dev-1' }
const PROOF: Proof = {
  signed: [
    { id: 'a', company: 'Tallgrass Supply Co.', paper: 'Vendor NDA', signer: 'Lena Park, Branch manager', day: 'Nov 12' },
    { id: 'b', company: 'Placeholder Fence Co.', paper: 'Vendor NDA', signer: 'Sam Placeholder, Owner', day: 'Nov 14' },
  ],
  asked: [{ id: 'w', company: 'Example Pipe & Valve', paper: 'Vendor NDA', signer: 'Lee Example', day: 'Nov 20' }],
}
const ON: SiteSecrecyRow = { id: 'site-1', development_id: 'dev-1', address_key: null, address: null, book_document_id: 'book-sec', paper_name: 'Site secrecy paper', turned_on_at: '2026-11-20T18:00:00Z', turned_off_at: null }

function fakeIo(over: Partial<SiteSecrecyIo> = {}): SiteSecrecyIo {
  return {
    readLive: vi.fn(async () => ON),
    readCounts: vi.fn(async () => ({ jobs: 3, signed: 18 })),
    preview: vi.fn(async () => ({ jobs: 3, people: 21 })),
    readBook: vi.fn(async () => []),
    turnOn: vi.fn(async () => ({ id: 'site-1', jobs: 3 })),
    turnOff: vi.fn(async () => undefined),
    ...over,
  }
}
// jsdom's Blob has no arrayBuffer, which a browser's has: the fake copy carries its own bytes.
const onePage = async (): Promise<Blob> => {
  const doc = await PDFDocument.create()
  doc.addPage([612, 792])
  const bytes = await doc.save()
  return { type: 'application/pdf', arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) } as unknown as Blob
}
type Fakes = {
  fetchCopy?: ProofCopyFetch
  save?: (blob: Blob, fileName: string) => void
  print?: (html: string, filing: Record<string, unknown>) => boolean
  file?: (filing: Record<string, unknown>, body: unknown) => Promise<boolean>
}
// Nothing here opens a print window, saves a file or files a copy unless a test hands its own spy.
const draw = (io: SiteSecrecyIo, proof: Proof = PROOF, { fetchCopy = onePage, save = () => undefined, print = () => true, file = async () => true }: Fakes = {}) =>
  render(<SiteProof proof={proof} clientName="Sample Owner LLC" siteName="Old Quarry Ranch" site={SITE} todayYmd="2026-11-27" io={io} fetchCopy={fetchCopy} save={save} print={print as never} file={file as never} />)

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('SiteProof', () => {
  it('counts the companies and reads nothing of the site’s secrecy until the packet is made', async () => {
    const io = fakeIo()
    draw(io)
    const block = screen.getByTestId('site-proof')
    expect(within(block).getByRole('heading', { name: 'The proof for Sample Owner LLC' })).toBeTruthy()
    expect(screen.getByTestId('site-proof-count').textContent).toBe('2 companies signed. 1 asked, not yet signed.')
    expect(within(block).getAllByRole('button').map((b) => b.textContent)).toEqual(['Make the packet'])
    expect(io.readLive).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Make the packet opens the packet as it prints: the client, the site, who signed, who was asked and our own people as a count', async () => {
    const io = fakeIo()
    draw(io)
    fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
    const packet = await screen.findByRole('dialog', { name: 'The packet, as it prints' })
    const sheet = within(packet).getByTestId('site-proof-sheet')
    expect(within(sheet).getByRole('heading', { name: 'The proof for Sample Owner LLC' })).toBeTruthy()
    expect(within(sheet).getByText('Old Quarry Ranch')).toBeTruthy()
    expect(within(sheet).getAllByTestId('site-proof-row').map((r) => r.textContent)).toEqual([
      'Tallgrass Supply Co.Signed by Lena Park, Branch managerVendor NDASigned Nov 12',
      'Placeholder Fence Co.Signed by Sam Placeholder, OwnerVendor NDASigned Nov 14',
      'Example Pipe & ValveSent to Lee ExampleVendor NDASent Nov 20',
    ])
    expect((await within(sheet).findByTestId('site-proof-own-people')).textContent).toBe('18 of 21 have signed. A job at this site stays shut to a person until they sign. Workers are counted, not named.')
    expect(within(sheet).getByTestId('site-proof-foot').textContent).toBe('As of Nov 27. This is the list. Download adds the signed copies.')
    expect(io.readLive).toHaveBeenCalledWith(SITE)
    // The packet is paper: light, whatever the page's theme.
    expect(packet.parentElement?.getAttribute('data-theme')).toBe('light')
  })

  it('Print prints the packet as a page of its own and files its copy, and Close and Escape close the packet', async () => {
    const print = vi.fn((_html: string, _filing: Record<string, unknown>) => true)
    draw(fakeIo(), PROOF, { print })
    fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
    const packet = await screen.findByRole('dialog', { name: 'The packet, as it prints' })
    await within(packet).findByTestId('site-proof-own-people')
    fireEvent.click(within(packet).getByRole('button', { name: 'Print' }))
    expect(print).toHaveBeenCalledTimes(1)
    const [html, filing] = print.mock.calls[0]!
    expect(html).toContain('<h1>The proof for Sample Owner LLC</h1>')
    expect(html).toContain('<b>Placeholder Fence Co.</b>')
    expect(html).toContain('18 of 21 have signed.')
    expect(filing).toEqual({ kind: 'site_proof_packet', title: 'The proof for Sample Owner LLC, Old Quarry Ranch', recipientName: 'Sample Owner LLC', source: { table: 'developments', id: 'dev-1' } })
    expect((await within(packet).findByTestId('site-proof-print-outcome')).textContent).toBe('Sent to print. A copy is kept under Documents, Sent copies.')
    fireEvent.click(within(packet).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
    await screen.findByRole('dialog', { name: 'The packet, as it prints' })
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('Download names its count, is dead until our own people are read, hands the browser one PDF named for the site and keeps a copy', async () => {
    const saved: Array<{ type: string; size: number; name: string }> = []
    const file = vi.fn(async (_filing: Record<string, unknown>, _body: unknown) => true)
    const asked: string[] = []
    const fetchCopy: ProofCopyFetch = async (id) => {
      asked.push(id)
      return onePage()
    }
    let release: (v: null) => void = () => undefined
    const io = fakeIo({ readLive: vi.fn(() => new Promise<null>((r) => (release = r))) })
    draw(io, PROOF, { fetchCopy, save: (blob, name) => void saved.push({ type: blob.type, size: blob.size > 500 ? 1 : 0, name }), file })
    fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
    const packet = await screen.findByRole('dialog', { name: 'The packet, as it prints' })
    const press = within(packet).getByRole('button', { name: 'Download with 2 signed copies' }) as HTMLButtonElement
    expect(press.disabled).toBe(true)
    release(null)
    await waitFor(() => expect(press.disabled).toBe(false))
    fireEvent.click(press)
    // A download is a send: the file itself is filed, and the line says so once it is kept.
    await waitFor(() => expect(screen.getByTestId('site-proof-download-outcome').textContent).toBe('Downloaded, with 2 signed copies attached. A copy is kept under Documents, Sent copies.'))
    expect(asked).toEqual(['a', 'b'])
    // The pages are the kernel's to count (siteProofPdf.test.ts): here, one PDF with something in it, named for the site.
    await waitFor(() => expect(saved).toEqual([{ type: 'application/pdf', size: 1, name: 'The proof - Old Quarry Ranch.pdf' }]))
    expect(file).toHaveBeenCalledTimes(1)
    const [filing, body] = file.mock.calls[0]!
    expect(filing).toEqual({ kind: 'site_proof_packet', title: 'The proof for Sample Owner LLC, Old Quarry Ranch', recipientName: 'Sample Owner LLC', source: { table: 'developments', id: 'dev-1' }, how: 'download' })
    expect(body).toMatchObject({ fileName: 'The proof - Old Quarry Ranch.pdf', contentType: 'application/pdf' })
  })

  it('a copy that cannot be had is named with its reason, the rest are still downloaded, and a file that was not kept is not said to be', async () => {
    const save = vi.fn()
    const file = vi.fn(async () => false)
    const fetchCopy: ProofCopyFetch = async (id) => {
      if (id === 'b') throw new Error('This paper is a form. Open its PDF from the form’s own press.')
      return onePage()
    }
    draw(fakeIo({ readLive: vi.fn(async () => null) }), PROOF, { fetchCopy, save, file })
    fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Download with 2 signed copies' }))
    const outcome = await screen.findByTestId('site-proof-download-outcome')
    expect(outcome.textContent).toBe('Downloaded, with 1 of 2 signed copies attached. Not attached: Placeholder Fence Co.: This paper is a form. Open its PDF from the form’s own press.')
    expect(outcome.getAttribute('role')).toBe('status')
    expect(save).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(file).toHaveBeenCalledTimes(1))
    expect(outcome.textContent).not.toContain('A copy is kept')
  })

  it('with nobody signed, Download is the list alone and asks for no copy', async () => {
    const fetchCopy = vi.fn<ProofCopyFetch>(onePage)
    const save = vi.fn()
    draw(fakeIo({ readLive: vi.fn(async () => null) }), { signed: [], asked: PROOF.asked }, { fetchCopy, save })
    fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Download the list' }))
    await waitFor(() => expect(screen.getByTestId('site-proof-download-outcome').textContent).toBe('Downloaded the list. A copy is kept under Documents, Sent copies.'))
    expect(fetchCopy).not.toHaveBeenCalled()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('a blocked print window is said, with what to do', async () => {
    draw(fakeIo({ readLive: vi.fn(async () => null) }), PROOF, { print: () => false })
    fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Print' }))
    const said = await screen.findByTestId('site-proof-print-outcome')
    expect(said.textContent).toBe('The print window was blocked. Allow pop-ups for this site, then press Print again.')
    expect(said.getAttribute('role')).toBe('alert')
  })

  it('a site whose secrecy is off, or a database with none yet, says nothing of our own people', async () => {
    for (const live of [null, 'not-there' as const]) {
      const io = fakeIo({ readLive: vi.fn(async () => live) })
      const view = draw(io)
      fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
      await screen.findByRole('dialog', { name: 'The packet, as it prints' })
      await waitFor(() => expect(io.readLive).toHaveBeenCalled())
      expect(screen.queryByTestId('site-proof-own-people')).toBeNull()
      expect(screen.queryByText('Our own people')).toBeNull()
      expect(io.readCounts).not.toHaveBeenCalled()
      view.unmount()
    }
  })

  it('a count that cannot be read is said and never guessed', async () => {
    for (const io of [fakeIo({ preview: vi.fn(async () => Promise.reject(new Error('Only the office turns on secrecy for a site.'))) }), fakeIo({ readLive: vi.fn(async () => Promise.reject(new Error('offline'))) }), fakeIo({ readCounts: vi.fn(async () => ({ jobs: 3, signed: null })) })]) {
      const view = draw(io)
      fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
      expect((await screen.findByTestId('site-proof-own-people')).textContent).toBe('Our own people sign before a job at this site opens to them. Their count could not be read just now.')
      view.unmount()
    }
  })

  it('with nobody signed yet the packet says so and lists who was asked', async () => {
    draw(fakeIo({ readLive: vi.fn(async () => null) }), { signed: [], asked: PROOF.asked })
    expect(screen.getByTestId('site-proof-count').textContent).toBe('0 companies signed. 1 asked, not yet signed.')
    fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
    const packet = await screen.findByRole('dialog', { name: 'The packet, as it prints' })
    expect(within(packet).getByText('No company has signed yet.')).toBeTruthy()
    expect(within(packet).getAllByTestId('site-proof-row')).toHaveLength(1)
  })

  it('a paper whose email did not go is named to the office on the screen, and never on the packet (finding 645)', async () => {
    const print = vi.fn((_html: string, _filing: Record<string, unknown>) => true)
    const leftOut = [{ id: 'f', company: 'Example Pipe & Valve', paper: 'Vendor NDA', signer: 'Lee Example', day: 'Nov 20' }]
    draw(fakeIo({ readLive: vi.fn(async () => null) }), { signed: PROOF.signed, asked: [], leftOut }, { print })
    const said = 'Not in the packet: Example Pipe & Valve, whose email did not go. Nobody was asked. Press Send again on its line in Documents, Signatures, Agreements.'
    expect(screen.getByTestId('site-proof-count').textContent).toBe('2 companies signed.')
    expect(screen.getByTestId('site-proof-left-out').textContent).toBe(said)
    fireEvent.click(screen.getByRole('button', { name: 'Make the packet' }))
    const packet = await screen.findByRole('dialog', { name: 'The packet, as it prints' })
    // Over the sheet, for the office. The sheet is what a client reads, and it says nothing of the paper.
    expect(within(packet).getByTestId('site-proof-window-left-out').textContent).toBe(said)
    const sheet = within(packet).getByTestId('site-proof-sheet')
    expect(sheet.textContent).not.toContain('Example Pipe & Valve')
    expect(sheet.textContent).not.toContain('did not go')
    expect(within(sheet).getAllByTestId('site-proof-row')).toHaveLength(2)
    fireEvent.click(within(packet).getByRole('button', { name: 'Print' }))
    const [html] = print.mock.calls[0]!
    expect(html).not.toContain('Example Pipe')
    expect(html).not.toContain('did not go')
  })

  it('a site whose only paper was left out still draws the block, so the office reads why', () => {
    draw(fakeIo(), { signed: [], asked: [], leftOut: [{ id: 'f', company: 'Example Pipe & Valve', paper: 'Vendor NDA', signer: '', day: 'Nov 20' }] })
    expect(screen.getByTestId('site-proof-count').textContent).toBe('0 companies signed.')
    expect(screen.getByTestId('site-proof-left-out')).toBeTruthy()
  })

  it('no paper left out, no line', () => {
    draw(fakeIo())
    expect(screen.queryByTestId('site-proof-left-out')).toBeNull()
  })

  it('a site nobody was asked for draws no block', () => {
    const { container } = draw(fakeIo(), { signed: [], asked: [] })
    expect(container.querySelector('[data-testid="site-proof"]')).toBeNull()
  })
})
