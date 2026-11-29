// @vitest-environment jsdom
/**
 * The door to **Ask every outside company on this site** (punch list #439), where the page holds one job and not the
 * site: a lone job's Documents tab. The site's jobs and bids are read when the window opens, never before, and a read
 * that fails is the window's own failure with its Retry. Every company here is made up. Nothing is sent.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', async () => ({ supabase: (await import('../../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../../hooks/useAuth', async () => (await import('../../test/renderSmokeMocks')).useAuthModuleMock({ role: 'controller' }))
vi.mock('../../hooks/useAddressLookAlikes', () => ({ readAnswers: async () => [] }))

import type { PaperSite } from '../../lib/addresses/paperSite'
import type { SiteAskIo } from '../../lib/addresses/siteAskIo'
import { SITE_WHY, type SiteCompanySeen } from '../../lib/addresses/siteCompanies'
import type { SiteReach } from '../../lib/addresses/siteCompaniesIo'
import type { AgreementsSendBook } from '../../lib/documents/agreementsSendIo'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { SiteAskPress } from './SiteAskPress'

const QUARRY = '118 Old Quarry Trl, Sampleton, TX'
const SITE: PaperSite = { kind: 'address', key: '118 old quarry trail sampleton tx', address: QUARRY }
const REACH: SiteReach = { jobs: [{ id: 'job-1', number: '1340', gcCustomerId: null }, { id: 'job-2', number: '1352', gcCustomerId: null }], bidIds: ['bid-1'] }
const PAPER = 'Vendor secrecy agreement (sample)'
const seen: SiteCompanySeen[] = [{ kind: 'supply_house', id: 'sh-1', name: 'Hill Country Supply (sample)', why: SITE_WHY.jobAccount, signer: { name: 'Pat Rivera', email: 'pat@example.com' } }]
const book = { book: [{ id: 'b-1', document_name: PAPER, book_body_html: '<p>Placeholder words.</p>', book_body_format: 'html', audience: 'staff', tags: ['secrecy'] }], personDocuments: [], rosterNames: [], roster: [] } as unknown as AgreementsSendBook

function fakeIo(): SiteAskIo {
  return { readBook: vi.fn(async () => book), readCompanies: vi.fn(async () => seen), paperNamesOf: vi.fn(async () => []), ask: vi.fn(async () => undefined) }
}

afterEach(() => cleanup())

describe('The door to Ask every outside company on this site, with the site’s jobs read at the press', () => {
  it('reads nothing until the press, then the site’s jobs and bids, and asks the companies on them', async () => {
    const io = fakeIo()
    const readReach = vi.fn(async () => REACH)
    renderWithProviders(<SiteAskPress role="controller" site={SITE} readReach={readReach} io={io} boxed={false} testId="job-site-ask" />)
    expect(screen.getByTestId('job-site-ask')).toBeTruthy()
    expect(readReach).not.toHaveBeenCalled()
    expect(io.readCompanies).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ask every outside company on this site…' }))
    expect(await screen.findByRole('checkbox', { name: 'Hill Country Supply (sample)' })).toBeTruthy()
    expect(readReach).toHaveBeenCalledTimes(1)
    expect(io.readCompanies).toHaveBeenCalledWith(REACH)
    // The window says the site by its address.
    expect(screen.getByText(QUARRY)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ask 1 company to sign' })).toBeTruthy()
    expect(io.ask).not.toHaveBeenCalled()
  })

  it('a refused read of the site’s jobs is said in the window with its reason, and no company is read', async () => {
    const io = fakeIo()
    const readReach = vi.fn<() => Promise<SiteReach>>().mockRejectedValue(new Error('permission denied for table bids'))
    renderWithProviders(<SiteAskPress role="controller" site={SITE} readReach={readReach} io={io} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ask every outside company on this site…' }))
    expect(await screen.findByText(/permission denied for table bids/)).toBeTruthy()
    expect(io.readCompanies).not.toHaveBeenCalled()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('a lost signal on that read offers Retry, and Retry reads the site’s jobs again', async () => {
    const io = fakeIo()
    const readReach = vi.fn<() => Promise<SiteReach>>().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(REACH)
    renderWithProviders(<SiteAskPress role="controller" site={SITE} readReach={readReach} io={io} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ask every outside company on this site…' }))
    fireEvent.click(await screen.findByRole('button', { name: /Retry/ }))
    expect(await screen.findByRole('checkbox', { name: 'Hill Country Supply (sample)' })).toBeTruthy()
    expect(readReach).toHaveBeenCalledTimes(2)
    expect(io.readCompanies).toHaveBeenCalledWith(REACH)
  })

  it('tells the page when its window opens and closes, and that it may have asked', async () => {
    const onOpenChange = vi.fn()
    const onAsked = vi.fn()
    renderWithProviders(<SiteAskPress role="controller" site={SITE} readReach={async () => REACH} io={fakeIo()} onOpenChange={onOpenChange} onAsked={onAsked} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ask every outside company on this site…' }))
    await screen.findByRole('checkbox', { name: 'Hill Country Supply (sample)' })
    expect(onOpenChange.mock.calls).toEqual([[true]])
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByTestId('site-ask-window')).toBeNull())
    expect(onOpenChange.mock.calls).toEqual([[true], [false]])
    expect(onAsked).toHaveBeenCalledTimes(1)
  })

  it('a page that already holds the site’s jobs hands them in, as a development’s page does', async () => {
    const io = fakeIo()
    renderWithProviders(<SiteAskPress role="controller" site={{ kind: 'development', developmentId: 'dev-1', name: 'Larkspur Row' }} reach={REACH} io={io} />)
    expect(screen.getByTestId('site-ask-press')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ask every outside company on this site…' }))
    await screen.findByRole('checkbox', { name: 'Hill Country Supply (sample)' })
    expect(io.readCompanies).toHaveBeenCalledWith(REACH)
  })

  it('is not drawn for an estimator, who reads a site’s papers and sends none', () => {
    renderWithProviders(<SiteAskPress role="estimator" site={SITE} readReach={async () => REACH} io={fakeIo()} />)
    expect(screen.queryByRole('button', { name: 'Ask every outside company on this site…' })).toBeNull()
  })
})
