// @vitest-environment jsdom
/**
 * The estimate door (v2.5698, punch list #139 PR 7) through the slots: our estimate email whose words repeat the
 * subject draws the door as its body; one with its own words draws it under the line; their email and a text draw
 * none; a press closes the thread and lands on the estimate's page.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Contact } from '../../lib/contacts/kernel'
import { sha256Hex } from '../../lib/estimates/acceptLinkTie'
import { loadTextDoors } from '../../lib/messages/estimateDoorIo'
import type { ThreadMessage } from '../../lib/messages/thread'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { useEstimateDoorThreadSlots } from './useEstimateDoorThreadSlots'

afterEach(cleanup)

const SUBJECT = 'Estimate #166 — Estimate for Evan Jarrow — $6,250 · Click Plumbing and Electrical'
const CONTACT = { id: 'c-evan' } as Contact
const message = (set: Partial<ThreadMessage> = {}): ThreadMessage =>
  ({ id: 'm1', contactId: 'c-evan', jobId: null, channel: 'email', direction: 'out', at: '2026-10-20T18:33:00Z', who: 'Taunya', subject: SUBJECT, body: SUBJECT, ...set }) as ThreadMessage

function Harness({ m }: { m: ThreadMessage }) {
  const slots = useEstimateDoorThreadSlots()
  return (
    <div>
      <div data-testid="body">{slots.lineBody?.(m, CONTACT) ?? 'words'}</div>
      <div data-testid="under">{slots.underLine?.(m, CONTACT) ?? null}</div>
    </div>
  )
}

const mount = (m: ThreadMessage) =>
  renderWithProviders(
    <>
      <Harness m={m} />
      <Routes>
        <Route path="/estimates/:n" element={<div data-testid="estimate-page">the estimate page</div>} />
        <Route path="*" element={null} />
      </Routes>
    </>,
  )

describe('useEstimateDoorThreadSlots', { timeout: 15_000 }, () => {
  it('draws the door in place of words that only repeat the subject, and a press lands on the estimate', async () => {
    mount(message())
    const body = screen.getByTestId('body')
    expect(body.textContent).toBe('📄 Open estimate #166')
    expect(screen.getByTestId('under').textContent).toBe('')
    fireEvent.click(screen.getByTestId('estimate-door'))
    expect(await screen.findByTestId('estimate-page')).toBeTruthy()
  })
  it('draws it under the line when the email has words of its own', () => {
    mount(message({ body: 'Evan, here it is.\nEstimate #166 …' }))
    expect(screen.getByTestId('body').textContent).toBe('words')
    expect(screen.getByTestId('under').textContent).toBe('📄 Open estimate #166')
  })
  it('draws none on their email, nor on a text whose link names no estimate', () => {
    mount(message({ direction: 'in' }))
    expect(screen.queryByTestId('estimate-door')).toBeNull()
    cleanup()
    mount(message({ channel: 'text', subject: null, body: 'Evan, your estimate: https://clicktooling.com/estimate/accept?t=abc' }))
    expect(screen.queryByTestId('estimate-door')).toBeNull()
  })
  it('a text that carried the link draws the door under it, its estimate named by the open thread’s read (v2.5706)', async () => {
    const io = vi.fn(async (contactId: string) => new Map(contactId === 'c-evan' ? [['m1', { kind: 'estimate' as const, number: 166, duplicate: false }]] : []))
    function TextHarness() {
      const slots = useEstimateDoorThreadSlots(io)
      const m = message({ channel: 'text', subject: null, body: 'Evan, your estimate: https://clicktooling.com/estimate/accept?t=abc' })
      return <div data-testid="under">{slots.underLine?.(m, CONTACT) ?? null}</div>
    }
    render(
      <MemoryRouter initialEntries={['/messages?thread=c-evan']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <TextHarness />
        <Routes>
          <Route path="/estimates/:n" element={<div data-testid="estimate-page">the estimate page</div>} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
    )
    expect((await screen.findByTestId('estimate-door')).textContent).toBe('📄 Open estimate #166')
    expect(io).toHaveBeenCalledWith('c-evan')
    fireEvent.click(screen.getByTestId('estimate-door'))
    expect(await screen.findByTestId('estimate-page')).toBeTruthy()
  })
  it('a text on the short link draws the door through the real read, and one whose link ran out draws none (v2.9733, #512)', async () => {
    const hash = (await sha256Hex('fj4nt3ud5n')) as string
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    // The reads the door makes, answered by table: the thread's texts, no emailed-link estimate, one share link.
    const clientFor = (expiresAt: string) => ({
      from(table: string) {
        const rows: Record<string, unknown[]> = {
          messages: [{ id: 'm1', body: 'Open it to approve the option you want: https://my.clickplumbing.com/e/fj4nt3ud5n' }],
          estimates: [],
          estimate_share_links: [{ token_hash: hash, expires_at: expiresAt, estimates: { estimate_number: 212, doc_kind: 'estimate' } }],
        }
        const chain: Record<string, unknown> = {}
        for (const m of ['select', 'eq', 'or', 'in', 'order', 'limit']) chain[m] = () => chain
        chain.then = (ok: (r: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve({ data: rows[table] ?? [], error: null }).then(ok, no)
        return chain
      },
    })
    const now = Date.parse('2026-12-13T18:00:00Z')
    const mountShort = (expiresAt: string) => {
      const read = vi.fn((contactId: string) => loadTextDoors(contactId, clientFor(expiresAt), now))
      function ShortHarness() {
        const slots = useEstimateDoorThreadSlots(read)
        const m = message({ channel: 'text', subject: null, body: 'Open it to approve the option you want: https://my.clickplumbing.com/e/fj4nt3ud5n' })
        return <div data-testid="under">{slots.underLine?.(m, CONTACT) ?? null}</div>
      }
      render(
        <MemoryRouter initialEntries={['/messages?thread=c-evan']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ShortHarness />
          <Routes>
            <Route path="/estimates/:n" element={<div data-testid="estimate-page">the estimate page</div>} />
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>,
      )
      return read
    }
    const live = mountShort('2026-12-20T06:00:00Z')
    expect((await screen.findByTestId('estimate-door')).textContent).toBe('📄 Open estimate #212')
    fireEvent.click(screen.getByTestId('estimate-door'))
    expect((await screen.findByTestId('estimate-page')).textContent).toBe('the estimate page')
    expect(live).toHaveBeenCalledWith('c-evan')
    cleanup()
    const ranOut = mountShort('2026-12-13T17:00:00Z')
    await waitFor(() => expect(ranOut.mock.results[0]?.type).toBe('return'))
    await ranOut.mock.results[0]!.value
    await act(async () => {})
    expect(screen.queryByTestId('estimate-door')).toBeNull()
  })
})
