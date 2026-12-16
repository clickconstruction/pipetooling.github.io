// @vitest-environment jsdom
/**
 * The Materials desk before its read is back (finding 971). While the read ran, and under the read's own failure,
 * the desk said *0 jobs with containers*, *No job has a container yet* and *Every live job has a Drive folder*,
 * each untrue of a company with boxes. Until the read has come back once the loading line or the failure stands
 * alone. Every name is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'

const READ = { loaded: true, loading: false, error: null as string | null, raw: null as unknown }
const desk = vi.hoisted(() => ({ state: { loaded: true, loading: false, error: null as string | null, raw: null as unknown }, ids: [] as string[] }))

vi.mock('../../lib/materials/onSiteStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/materials/onSiteStore')>()),
  jobIdsWithData: () => desk.ids,
  listContainers: (jobId: string) => [{ id: `${jobId}-b`, jobId, label: 'R12', kind: 'cage', where: '', locationId: null, lat: null, lng: null, retiredAt: null, createdAt: '2026-11-01T00:00:00Z' }],
  listMovements: () => [],
  listPlaces: () => [],
  listPhotos: () => [],
  serverSummary: () => null,
  jobLedgerCapped: () => false,
  loadJob: () => Promise.resolve(),
  loadBookPrices: async () => {},
  jobLoadState: () => ({ loaded: true, loading: false, error: null, raw: null }),
}))
vi.mock('../../hooks/useOnSiteStore', () => ({
  useOnSiteDesk: () => ({ ...desk.state, retry: () => {} }),
  useOnSiteJob: () => ({ loaded: true, loading: false, error: null, raw: null, retry: () => {} }),
  useOnSiteStoreVersion: () => 0,
}))
vi.mock('../../hooks/useOnSiteSites', () => ({ useOnSiteSites: () => ({ siteOfJob: new Map(), siteNames: new Map(), loaded: true, failed: null, retry: () => {} }) }))
vi.mock('../../hooks/useSiteBoxNames', () => ({ useSiteBoxNames: () => ({ rows: [], siteId: null, loaded: true }) }))
vi.mock('../../hooks/usePartTies', () => ({ usePartTies: () => ({ ties: [], available: false, failed: null, retry: () => {}, answer: async () => {}, undo: async () => {} }) }))
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'assistant', user: { id: 'u1', email: 'office@example.com' }, profileName: 'Sam' })
})

import JobsMaterialsTab from './JobsMaterialsTab'

const JOBS = [{ id: 'ja', hcp_number: '', click_number: '9001', job_name: 'ZZ Test phase 2', job_address: null, google_drive_link: 'https://drive.google.com/drive/folders/made-up' }]
const open = (over: { phone?: boolean; jobs?: typeof JOBS; driveBackfill?: boolean } = {}) =>
  renderWithProviders(<JobsMaterialsTab jobs={over.jobs ?? JOBS} byUserId="u1" byName="Sam" onOpenJobDetail={() => {}} driveBackfill={over.driveBackfill ?? false} role="assistant" phone={over.phone ?? false} />, { route: '/materials?tab=on-site' })
const words = () => document.body.textContent ?? ''

afterEach(() => {
  cleanup()
  desk.state = { ...READ }
  desk.ids = []
})

describe('the Materials desk before its read is back (finding 971)', () => {
  for (const phone of [false, true]) {
    const where = phone ? 'on a phone' : 'at a desk'

    it(`draws the loading line alone while the read runs (${where})`, () => {
      desk.state = { loaded: false, loading: true, error: null, raw: null }
      open({ phone })
      expect(words()).toContain('Loading…')
      expect(words()).not.toContain('No job has a container yet.')
      expect(words()).not.toContain('0 jobs with containers')
    })

    it(`draws the failure and no empty words after the read failed (${where})`, () => {
      desk.state = { loaded: false, loading: false, error: 'The materials desk did not load.', raw: { message: 'TypeError: Failed to fetch' } }
      open({ phone })
      expect(words()).toContain('No connection')
      expect(words()).not.toContain('No job has a container yet.')
      expect(words()).not.toContain('0 jobs with containers')
    })

    it(`says no job has a container once the read came back with none (${where})`, () => {
      open({ phone })
      expect(words()).toContain('No job has a container yet.')
    })
  }

  it('says its count once read, and says rows already in hand as they are while a read runs', () => {
    open()
    expect(words()).toContain('0 jobs with containers')
    cleanup()
    desk.ids = ['ja']
    desk.state = { loaded: false, loading: true, error: null, raw: null }
    open()
    expect(words()).toContain('1 job with containers')
  })

  it('keeps the empty words to the screen’s width inside the wide table', () => {
    open()
    const box = document.querySelector('[data-testid="materials-desk-empty"]') as HTMLElement
    expect(box.style.position).toBe('sticky')
    expect(box.style.left).toBe('0px')
  })

  it('draws no Drive folders card while no job is in hand, and draws it once there is one', () => {
    open({ jobs: [], driveBackfill: true })
    expect(words()).not.toContain('Every live job has a Drive folder.')
    expect(words()).not.toContain('Drive folders')
    cleanup()
    open({ driveBackfill: true })
    expect(words()).toContain('Drive folders')
  })
})
