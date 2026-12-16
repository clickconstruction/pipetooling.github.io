// @vitest-environment jsdom
/**
 * The signing link, shown (punch list #458, step 1): the link as a code to scan and a link to copy, and a line that
 * says Waiting, Opened and Signed by reading the paper's row by itself. Every name here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { SigningLinkRow } from '../../lib/contracts/signingLinkWatch'

const io = vi.hoisted(() => ({
  rows: [] as Array<unknown>,
  reads: [] as string[],
  fail: false,
  /** What the read of the paper's blanks answers, read by read; the last one stays. `'fail'` is a read that failed. */
  holds: [null] as Array<string | null | 'fail'>,
  holdReads: 0,
}))

// The window reads every few seconds; the test reads every few milliseconds, on the same real timer.
vi.mock('../../lib/contracts/signingLinkWatch', async (actual) => ({ ...(await actual<typeof import('../../lib/contracts/signingLinkWatch')>()), SIGNING_LINK_READ_MS: 15 }))
vi.mock('../../lib/contracts/personPaperSendIo', () => ({
  readSigningLinkRow: async (documentId: string) => {
    io.reads.push(documentId)
    if (io.fail) throw new Error('offline')
    // Each read takes the next row; the last one stays.
    return (io.rows.length > 1 ? io.rows.shift() : io.rows[0]) ?? null
  },
  readLinkBlankHold: async () => {
    io.holdReads += 1
    const next = io.holds.length > 1 ? io.holds.shift() : io.holds[0]
    if (next === 'fail') throw new Error('offline')
    return next ?? null
  },
}))

import { SigningLinkWindow } from './SigningLinkWindow'
import { keptSigningLink, keptSigningLinkEntry } from '../../lib/contracts/signingLinkKept'

const row = (over: Partial<SigningLinkRow> = {}): SigningLinkRow => ({ status: 'sent', signer_last_viewed_at: null, signer_consented_at: null, signed_at: null, signer_printed_name: null, ...over })
const URL = 'https://x/contract/accept?t=new'

function open(over: Partial<Parameters<typeof SigningLinkWindow>[0]> = {}) {
  const onClose = vi.fn()
  const onSigned = vi.fn()
  renderWithProviders(<SigningLinkWindow url={URL} documentId="d2" paperName="Site secrecy agreement" withName="Lena Park" before={null} pressLabel="Show the signing link" onClose={onClose} onSigned={onSigned} {...over} />)
  return { onClose, onSigned }
}

const stateOf = () => screen.getByTestId('signing-link-state')

beforeEach(() => {
  window.sessionStorage.clear()
  io.rows = [row()]
  io.reads = []
  io.fail = false
  io.holds = [null]
  io.holdReads = 0
})

describe('SigningLinkWindow', () => {
  it('shows the paper, who it is with, the code, the link and how long it works', async () => {
    open()
    const win = screen.getByRole('dialog', { name: 'Signing link' })
    expect(win.textContent).toContain('Site secrecy agreement')
    expect(win.textContent).toContain('with Lena Park')
    expect(win.textContent).toContain('A new link was made. The link made before has stopped working.')
    expect(screen.getByRole('img', { name: 'Signing code for Site secrecy agreement' })).toBeTruthy()
    expect(win.textContent).toContain('Lena Park points a phone camera at the code.')
    expect((screen.getByLabelText('The signing link') as HTMLInputElement).value).toBe(URL)
    expect(win.textContent).toMatch(/The link works until [A-Z][a-z]{2} \d{1,2}\. Close this window and the code is gone\. Press Show the signing link for a new one\./)
    await waitFor(() => expect(io.reads.length).toBeGreaterThan(0))
    expect(io.reads[0]).toBe('d2')
  })

  it('a paper made a moment ago says so, and names no earlier link', () => {
    open({ first: true })
    const win = screen.getByRole('dialog', { name: 'Signing link' })
    expect(win.textContent).toContain('The paper is made. Nothing was emailed.')
    expect(win.textContent).not.toContain('The link made before has stopped working.')
  })

  it('a link the tab kept, shown again, says nothing was made, and its foot names the press that shows it again (finding 691)', () => {
    open({ again: true, againLabel: 'Show the code again' })
    const win = screen.getByRole('dialog', { name: 'Signing link' })
    expect(screen.getByTestId('signing-link-made').textContent).toBe('This is the link you made before. No new link was made.')
    expect(win.textContent).toMatch(/The link works until [A-Z][a-z]{2} \d{1,2}\. Close this window and press Show the code again on the paper’s line in Agreements to see it again\. Show the signing link makes a new link and ends this one\./)
  })

  it('keeps the link for the tab while the paper is out, and drops it once the paper is signed (finding 691)', async () => {
    io.rows = [row(), row({ status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z', signed_at: '2026-11-30', signer_printed_name: 'Lena Park' })]
    open()
    await waitFor(() => expect(keptSigningLink('d2')).toBe(URL))
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('signed'))
    await waitFor(() => expect(keptSigningLink('d2')).toBeNull())
  })

  it('keeps the opened stamp from before the link beside it (finding 709)', async () => {
    open({ before: '2026-11-30T19:00:00Z' })
    await waitFor(() => expect(keptSigningLinkEntry('d2')?.before).toBe('2026-11-30T19:00:00Z'))
  })

  it('learns that stamp from its first read when it was handed none', async () => {
    io.rows = [row({ signer_last_viewed_at: '2026-11-30T18:00:00Z' })]
    open({ before: undefined })
    await waitFor(() => expect(keptSigningLinkEntry('d2')?.before).toBe('2026-11-30T18:00:00Z'))
    expect(stateOf().getAttribute('data-state')).toBe('waiting')
  })

  it('a link shown again reads Opened from its first draw when the paper was opened on it (finding 709)', () => {
    // The paper had never been opened when the link was made, and has been since: no read is waited for.
    io.rows = [row({ signer_last_viewed_at: '2026-11-30T20:15:00Z' })]
    open({ again: true, againLabel: 'Show the code again', before: null, firstRow: row({ signer_last_viewed_at: '2026-11-30T20:15:00Z' }) })
    expect(stateOf().getAttribute('data-state')).toBe('opened')
    expect(stateOf().textContent).toContain('Lena Park opened the paper. It is not signed yet.')
  })

  it('a link shown again still reads Waiting when nobody has opened it since it was made', () => {
    open({ again: true, againLabel: 'Show the code again', before: '2026-11-30T19:00:00Z', firstRow: row({ signer_last_viewed_at: '2026-11-30T19:00:00Z' }) })
    expect(stateOf().getAttribute('data-state')).toBe('waiting')
  })

  it('draws no code, no link and no Copy once the paper is signed, or is no longer out (finding 697)', async () => {
    io.rows = [row({ status: 'signed', signer_consented_at: '2026-11-30T20:16:00Z', signed_at: '2026-11-30', signer_printed_name: 'Lena Park' })]
    open()
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('signed'))
    expect(screen.queryByRole('img', { name: /Signing code for/ })).toBeNull()
    expect(screen.queryByLabelText('The signing link')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Copy the link' })).toBeNull()
    expect(screen.queryByTestId('signing-link-foot')).toBeNull()
    expect(screen.queryByTestId('signing-link-made')).toBeNull()
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })

  it('says Waiting, then Opened, then Signed by, with no press, and tells the list once', async () => {
    io.rows = [
      row(),
      row({ signer_last_viewed_at: '2026-11-30T20:14:00Z' }),
      row({ status: 'signed', signer_last_viewed_at: '2026-11-30T20:14:00Z', signer_consented_at: '2026-11-30T20:16:00Z', signed_at: '2026-11-30', signer_printed_name: 'Lena Park' }),
    ]
    const { onSigned } = open()
    expect(stateOf().textContent).toContain('Waiting')
    expect(stateOf().textContent).toContain('Nobody has opened it yet.')
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('signed'))
    expect(stateOf().textContent).toContain('Signed by Lena Park')
    expect(stateOf().textContent).toContain('Signed Nov 30 at 2:16 PM.')
    // The window tells the list from an effect, a beat after the state shows: wait for it (a queue build once read it early).
    await waitFor(() => expect(onSigned).toHaveBeenCalledTimes(1))
    // A signed paper is read no more, and the list is told once.
    const reads = io.reads.length
    await new Promise((r) => setTimeout(r, 60))
    expect(io.reads.length).toBe(reads)
    expect(onSigned).toHaveBeenCalledTimes(1)
  })

  it('an opened stamp the row already had does not read as opened', async () => {
    io.rows = [row({ signer_last_viewed_at: '2026-11-20T15:00:00Z' })]
    open({ before: '2026-11-20T15:00:00Z' })
    await waitFor(() => expect(io.reads.length).toBeGreaterThan(1))
    expect(stateOf().getAttribute('data-state')).toBe('waiting')
  })

  it('with no stamp handed in, the first read stands in for it', async () => {
    io.rows = [row({ signer_last_viewed_at: '2026-11-20T15:00:00Z' }), row({ signer_last_viewed_at: '2026-11-30T20:14:00Z' })]
    open({ before: undefined })
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('opened'))
    expect(stateOf().textContent).toContain('Opened 2:14 PM')
    expect(stateOf().textContent).toContain('Lena Park opened the paper. It is not signed yet.')
  })

  it('a paper taken back says its link does not work', async () => {
    io.rows = [null]
    open()
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('gone'))
    expect(stateOf().textContent).toContain('This paper was taken back or replaced. Its link does not work.')
  })

  it('a read that fails says the line is not reading, and that the code still works', async () => {
    io.fail = true
    open()
    expect(await screen.findByText('This line is not reading right now. The code still works.')).toBeTruthy()
    expect(stateOf().getAttribute('data-state')).toBe('waiting')
  })

  it('Copy the link copies the link and says so; a closed clipboard says to copy by hand', async () => {
    const copied: string[] = []
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void copied.push(t) } })
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Copy the link' }))
    expect((await screen.findByTestId('signing-link-note')).textContent).toBe('Link copied.')
    expect(copied).toEqual([URL])
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => Promise.reject(new Error('closed')) } })
    fireEvent.click(screen.getByRole('button', { name: 'Copy the link' }))
    await waitFor(() => expect(screen.getByTestId('signing-link-note').textContent).toBe('The app could not reach the clipboard. Select the link and copy it.'))
  })

  it('Close, the × and Escape close it; a press outside does not', () => {
    const { onClose } = open()
    fireEvent.click(screen.getByRole('dialog', { name: 'Signing link' }).parentElement as HTMLElement)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close the signing link' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(3)
  })
})

/** Finding 707: a paper whose blank has no value cannot be signed, and the window says so where it said Waiting or Opened. */
describe('SigningLinkWindow, a paper that is not ready to sign', () => {
  const WHY = 'The code name has no value. Set Code name under Secrecy on this site.'

  it('says nobody can sign it yet, with the blank and where it is set, and still shows the code', async () => {
    io.holds = [WHY]
    open()
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('notReady'))
    expect(stateOf().textContent).toContain('Not ready to sign')
    expect(stateOf().textContent).toContain(`Nobody can sign it yet. ${WHY}`)
    // The link works once the value is set, so the code stays.
    expect(screen.getByRole('img', { name: 'Signing code for Site secrecy agreement' })).toBeTruthy()
  })

  it('says who opened the link and cannot sign, never Opened and not signed yet', async () => {
    io.holds = [WHY]
    io.rows = [row({ signer_last_viewed_at: '2026-11-30T20:14:00Z' })]
    open()
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('notReady'))
    expect(stateOf().textContent).toContain(`Lena Park opened the link and cannot sign yet. ${WHY}`)
    expect(stateOf().textContent).not.toContain('It is not signed yet.')
  })

  it('clears by itself once the value is set, and then reads the blanks no more until the paper is opened again', async () => {
    io.holds = [WHY, WHY, null]
    open()
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('notReady'))
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('waiting'))
    const reads = io.holdReads
    expect(reads).toBe(3)
    await waitFor(() => expect(io.reads.length).toBeGreaterThan(reads + 3))
    expect(io.holdReads).toBe(reads)
  })

  it('reads the blanks again when the paper is opened', async () => {
    io.holds = [null, WHY]
    io.rows = [row(), row(), row({ signer_last_viewed_at: '2026-11-30T20:14:00Z' })]
    open()
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('notReady'))
    expect(stateOf().textContent).toContain('Lena Park opened the link and cannot sign yet.')
  })

  it('a paper with every value, or no blank, reads Waiting and Opened as before, on one read of its blanks', async () => {
    open()
    await waitFor(() => expect(io.reads.length).toBeGreaterThan(3))
    expect(stateOf().getAttribute('data-state')).toBe('waiting')
    expect(io.holdReads).toBe(1)
  })

  it('never says not ready on a read that failed', async () => {
    io.holds = ['fail']
    open()
    await waitFor(() => expect(io.holdReads).toBeGreaterThan(1))
    expect(stateOf().getAttribute('data-state')).toBe('waiting')
    expect(stateOf().textContent).not.toContain('This line is not reading right now')
  })

  it('says Signed over it once the paper is signed', async () => {
    io.holds = [WHY]
    io.rows = [row(), row({ status: 'signed', signer_printed_name: 'Lena Park', signer_consented_at: '2026-11-30T20:20:00Z', signed_at: '2026-11-30' })]
    open()
    await waitFor(() => expect(stateOf().getAttribute('data-state')).toBe('signed'))
  })
})
