// @vitest-environment jsdom
/**
 * Documents, a site's link opened by a login without the Agreements tab (punch list #439, the owner's pick 4): one
 * page of words in place of the tabs, the same for every id, and the database is not asked. A login with the tab is
 * handed the tab as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'

const auth = vi.hoisted(() => ({ role: 'helpers' as string, loading: false }))
vi.mock('../lib/supabase', async () => ({ supabase: (await import('../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../hooks/useAuth', () => {
  const use = () => ({ role: auth.role, loading: auth.loading, readOnly: false, user: { id: 'u1' } })
  return { useAuth: use, useOptionalAuth: use }
})
// The tab has its own tests. Here it is a stand-in that says it was drawn.
vi.mock('../components/documents/DocumentsAgreementsTab', () => ({ DocumentsAgreementsTab: () => <div data-testid="agreements-tab" /> }))
vi.mock('../components/documents/DocumentsPhotosTab', () => ({ DocumentsPhotosTab: () => <div data-testid="photos-tab" /> }))

import { renderWithProviders, settle } from '../test/renderSmokeMocks'
import { SITE_LINK_WORDS } from '../lib/documents/siteLink'
import Documents from './Documents'

beforeEach(() => {
  auth.role = 'helpers'
  auth.loading = false
})
afterEach(() => cleanup())

describe('Documents · a site’s link and a login without the Agreements tab', () => {
  it('reads the refusal in place of the tabs, the same words for a real id and for a made-up one', async () => {
    const texts: string[] = []
    for (const id of ['k7q2m9x4t3hd', 'not-an-id']) {
      renderWithProviders(<Documents />, { route: `/documents?tab=agreements&site=${id}` })
      await settle()
      const refusal = screen.getByTestId('site-link-not-yours')
      texts.push(refusal.textContent ?? '')
      expect(screen.getByRole('link', { name: 'Go to my day' }).getAttribute('href')).toBe('/dashboard')
      expect(screen.queryByRole('tablist')).toBeNull()
      expect(screen.queryByTestId('agreements-tab')).toBeNull()
      cleanup()
    }
    expect(texts[0]).toBe(texts[1])
    expect(texts[0]).toContain(SITE_LINK_WORDS.notYours.title)
    expect(texts[0]).toContain(SITE_LINK_WORDS.notYours.body)
  })

  it('an Agreements address with no id is shown the page as before, with no refusal', async () => {
    renderWithProviders(<Documents />, { route: '/documents?tab=agreements' })
    await settle()
    expect(screen.queryByTestId('site-link-not-yours')).toBeNull()
  })

  it('a login with the tab is handed the tab, which asks the database itself', async () => {
    auth.role = 'estimator'
    renderWithProviders(<Documents />, { route: '/documents?tab=agreements&site=k7q2m9x4t3hd' })
    await settle()
    expect(screen.queryByTestId('site-link-not-yours')).toBeNull()
    expect(screen.getByTestId('agreements-tab')).toBeTruthy()
  })

  it('says nothing while the login is still being read', async () => {
    auth.loading = true
    renderWithProviders(<Documents />, { route: '/documents?tab=agreements&site=k7q2m9x4t3hd' })
    await settle()
    expect(screen.queryByTestId('site-link-not-yours')).toBeNull()
  })
})
