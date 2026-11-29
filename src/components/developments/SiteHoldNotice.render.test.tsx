// @vitest-environment jsdom
/**
 * The hold's first cut (punch list #439), over a fake: above a send to a supply house, the notice says when the site
 * is secret and a house has not signed, and offers **Send the NDA…**. It never blocks, and it draws nothing when the
 * site is not secret, when every house signed, or when its read fails. Every company here is made up.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const opened = vi.hoisted(() => ({ only: [] as Array<{ id: string; name: string; why: string; signer: unknown }>, site: null as unknown }))
vi.mock('../../lib/supabase', async () => ({ supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub() }))
// The window is its own file's. Here it says what it was handed.
vi.mock('./SiteAskWindow', () => ({
  SiteAskWindow: (p: { site: unknown; only?: Array<{ id: string; name: string; why: string; signer: unknown }>; onClose: () => void }) => {
    opened.only = p.only ?? []
    opened.site = p.site
    return (
      <div data-testid="ask-window">
        <button type="button" onClick={p.onClose}>
          fake close
        </button>
      </div>
    )
  },
}))

import type { SiteHoldAsk, SiteHoldIo, SiteHoldRead } from '../../lib/addresses/siteHoldIo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { SiteHoldNotice } from './SiteHoldNotice'

const house = (id: string, name: string, email: string | null = `${id}@example.com`) => ({ id, name, signer: email ? { name: 'Pat Rivera', email } : null })
const ASK: SiteHoldAsk = { kind: 'bid', bidId: 'bid-1', houses: [house('sh-1', 'Hill Country Supply (sample)'), house('sh-2', 'Lone Star Pipe (sample)')] }
const read = (over: Partial<SiteHoldRead> = {}): SiteHoldRead => ({ secret: true, site: { address: '412 Larkspur Row', developmentId: 'dev-1' }, siteName: 'Larkspur Row', total: 2, unsigned: [house('sh-2', 'Lone Star Pipe (sample)')], ...over })
const fake = (r: SiteHoldRead | Error): SiteHoldIo => ({ read: vi.fn(async () => (r instanceof Error ? Promise.reject(r) : r)) })

afterEach(() => cleanup())

describe('the notice above a send to a supply house', () => {
  it('on a secret site, names who has not signed, says the send still goes, and offers the office Send the NDA', async () => {
    renderWithProviders(<SiteHoldNotice ask={ASK} role="controller" io={fake(read())} />)
    const notice = await screen.findByTestId('site-hold-notice')
    expect(notice.textContent).toContain('This site is secret.')
    expect(notice.textContent).toContain('1 of 2 has not signed this site’s secrecy agreement. It is Lone Star Pipe (sample).')
    expect(notice.textContent).toContain('The send still goes if you press it.')
    fireEvent.click(screen.getByRole('button', { name: 'Send the NDA…' }))
    expect(await screen.findByTestId('ask-window')).toBeTruthy()
    // The window is handed the houses that have not signed, for this site, and why each is here.
    expect(opened.only.map((c) => [c.id, c.why])).toEqual([['sh-2', 'asked to price a bid here']])
    expect(opened.site).toEqual({ kind: 'development', developmentId: 'dev-1', name: 'Larkspur Row' })
  })

  it('reads again once the window closes, so a house just asked no longer stands as it did', async () => {
    const io = fake(read())
    renderWithProviders(<SiteHoldNotice ask={ASK} role="controller" io={io} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Send the NDA…' }))
    fireEvent.click(await screen.findByRole('button', { name: 'fake close' }))
    await waitFor(() => expect(io.read).toHaveBeenCalledTimes(2))
  })

  it('an estimator, who sends a price request and no paper, is told to ask the office', async () => {
    renderWithProviders(<SiteHoldNotice ask={ASK} role="estimator" io={fake(read())} />)
    const notice = await screen.findByTestId('site-hold-notice')
    expect(notice.textContent).toContain('Ask the office to send it.')
    expect(screen.queryByRole('button', { name: 'Send the NDA…' })).toBeNull()
  })

  it('a job account email on a site that is an address alone names the address as the site', async () => {
    const ask: SiteHoldAsk = { kind: 'job', site: { address: '412 Larkspur Row', developmentId: null }, contactIds: ['k1'] }
    renderWithProviders(<SiteHoldNotice ask={ask} role="assistant" io={fake(read({ site: { address: '412 Larkspur Row', developmentId: null }, siteName: null, total: 1 }))} />)
    expect((await screen.findByTestId('site-hold-notice')).textContent).toContain('Lone Star Pipe (sample) has not signed this site’s secrecy agreement.')
    fireEvent.click(screen.getByRole('button', { name: 'Send the NDA…' }))
    await screen.findByTestId('ask-window')
    expect(opened.site).toEqual({ kind: 'address', key: '412 larkspur row', address: '412 Larkspur Row' })
    expect(opened.only[0]!.why).toBe('has a job account here')
  })

  it('draws nothing when the site is not secret, when every house signed, or when the read fails', async () => {
    for (const io of [fake(read({ secret: false, unsigned: [] })), fake(read({ unsigned: [] })), fake(new Error('permission denied'))]) {
      renderWithProviders(<SiteHoldNotice ask={ASK} role="controller" io={io} />)
      await waitFor(() => expect(io.read).toHaveBeenCalled())
      await Promise.resolve()
      expect(screen.queryByTestId('site-hold-notice')).toBeNull()
      cleanup()
    }
  })
})
