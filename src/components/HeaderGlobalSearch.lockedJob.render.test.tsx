// @vitest-environment jsdom
/**
 * A job a helper must sign for first, found by search (punch list #439, finding 9). The search answers such a job by
 * its number alone, so the read-only card drew a number, *No address on this job — call the office.* and *use the
 * Clock In button*, and offered no way to sign. Its pick now opens the signing card. A job that is open keeps the
 * read-only card. Made-up names.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

const auth = vi.hoisted(() => ({ overrides: {} as Record<string, unknown> }))
const locked = vi.hoisted(() => ({ ids: new Set<string>(), asked: [] as Array<boolean | undefined> }))
type Answer = { data: unknown; error: unknown }
const reads = vi.hoisted(() => ({ answers: {} as Record<string, Answer[]> }))

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  const base = makeSupabaseStub()
  const answer = (name: string) => {
    const list = reads.answers[name]
    const p = Promise.resolve({ ...(list?.[0] ?? { data: [], error: null }), count: 0 })
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'ilike', 'order', 'limit', 'eq', 'in']) builder[m] = () => builder
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => p.then(f, r)
    builder.catch = (r?: (e: unknown) => unknown) => p.catch(r)
    builder.finally = (f?: () => void) => p.finally(f)
    return builder
  }
  return { supabase: { ...base, rpc: (name: string) => answer(name), from: (table: string) => (table === 'customers' ? answer('customers') : base.from()) } }
})
vi.mock('../hooks/useAuth', async () => {
  const { makeUseAuthValue } = await import('../test/renderSmokeMocks')
  return {
    useAuth: () => makeUseAuthValue(auth.overrides),
    useOptionalAuth: () => makeUseAuthValue(auth.overrides),
    AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  }
})
vi.mock('../lib/helpGuideRegistry', () => ({ HELP_GUIDES: [] }))
vi.mock('virtual:punch-list', () => ({ default: { validated: { date: '2026-10-26', version: 'v2.5900' }, openItems: 0, items: [] } }))
vi.mock('../hooks/useJobsClosedToMe', () => ({
  useJobsClosedToMe: (enabled?: boolean) => {
    locked.asked.push(enabled)
    return { ready: true, closed: locked.ids }
  },
  rereadJobsClosedToMe: async () => ({ ready: true, closed: locked.ids }),
}))
vi.mock('./jobs/JobPapersGateModal', () => ({
  JobPapersGateModal: ({ jobId, onClose }: { jobId: string; onClose: () => void }) => (
    <div role="dialog" aria-label="Papers to sign" data-job={jobId}>
      <button type="button" onClick={onClose}>
        Close the card
      </button>
    </div>
  ),
}))

import { HeaderGlobalSearchNavLayer, HeaderGlobalSearchOpenButton, HeaderGlobalSearchProvider } from './HeaderGlobalSearch'
import { renderWithProviders, settle, SMOKE_AUTH_USER_ID } from '../test/renderSmokeMocks'

/** As the search answers them: an open job whole, and a locked job by its number alone. */
const OPEN_JOB = { id: 'job-open', hcp_number: '2390', click_number: null, job_name: 'Sample rough-in', job_address: '12 Sample Street' }
const LOCKED_JOB = { id: 'job-locked', hcp_number: '2391', click_number: null, job_name: null, job_address: null }

function Box() {
  return (
    <HeaderGlobalSearchProvider enabled fieldLookup authUserId={SMOKE_AUTH_USER_ID} navOverlayBackground="var(--chrome-bg)" isMobile={false}>
      <div style={{ position: 'relative' }}>
        <HeaderGlobalSearchOpenButton placement="toolbar" isMobile={false} />
        <HeaderGlobalSearchNavLayer />
      </div>
    </HeaderGlobalSearchProvider>
  )
}

async function find(words: string) {
  fireEvent.click(screen.getByRole('button', { name: /find a job/i }))
  await settle()
  fireEvent.change(screen.getByRole('combobox', { name: 'Search query' }), { target: { value: words } })
  await settle()
  return screen.findByRole('listbox', { name: 'Search results' })
}

beforeEach(() => {
  auth.overrides = { role: 'helpers', estimatorProspectsAccess: false, teamProspectsAccess: false }
  locked.ids = new Set(['job-locked'])
  locked.asked = []
  reads.answers = { search_jobs_ledger: [{ data: [OPEN_JOB, LOCKED_JOB], error: null }] }
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('a helper finds a job by search', () => {
  it('a job that waits on a paper opens the signing card, and never the card that says it has no address', async () => {
    renderWithProviders(<Box />)
    const list = await find('239')
    await waitFor(() => expect(list.textContent).toContain('2391'))
    const row = Array.from(list.querySelectorAll('[role="option"]')).find((o) => o.textContent?.includes('2391')) as HTMLElement
    fireEvent.click(row.querySelector("button") ?? row)
    const card = await screen.findByRole('dialog', { name: 'Papers to sign' })
    expect(card.getAttribute('data-job')).toBe('job-locked')
    expect(screen.queryByText(/No address on this job/)).toBeNull()
    expect(screen.queryByText(/use the Clock In button/)).toBeNull()
    // A field login's box follows the lock.
    expect(locked.asked).toContain(true)
    fireEvent.click(screen.getByRole('button', { name: 'Close the card' }))
    expect(screen.queryByRole('dialog', { name: 'Papers to sign' })).toBeNull()
  })

  it('an office role with the field box is never sent to the card by the lock: the job window prompts for them', async () => {
    auth.overrides = { role: 'assistant', estimatorProspectsAccess: false, teamProspectsAccess: false }
    renderWithProviders(<Box />)
    const list = await find('239')
    await waitFor(() => expect(list.textContent).toContain('2391'))
    const row = Array.from(list.querySelectorAll('[role="option"]')).find((o) => o.textContent?.includes('2391')) as HTMLElement
    fireEvent.click(row.querySelector("button") ?? row)
    await settle()
    expect(screen.queryByRole('dialog', { name: 'Papers to sign' })).toBeNull()
  })

  it('an open job keeps the read-only card', async () => {
    renderWithProviders(<Box />)
    const list = await find('239')
    await waitFor(() => expect(list.textContent).toContain('2390'))
    const row = Array.from(list.querySelectorAll('[role="option"]')).find((o) => o.textContent?.includes('2390')) as HTMLElement
    fireEvent.click(row.querySelector("button") ?? row)
    expect(await screen.findByRole('dialog', { name: /2390/ })).toBeTruthy()
    expect(screen.getByText('12 Sample Street')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Papers to sign' })).toBeNull()
  })
})
