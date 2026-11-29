// @vitest-environment jsdom
/**
 * The New task window and the read of the people (finding 479). On a phone the window opened with no people at all,
 * four opens of four: no face for the giver, a list that read *No matches* and a grey Send. The read ignored its
 * error, had no retry and no rejection handler, and wrote an empty list over the one it had. So a read that failed
 * looked exactly like a company with nobody in it, and the window said nothing.
 *
 * Before the mend the cases below failed: a failed read drew *No matches* and no reason, a rejected one was never
 * caught, and a second open whose read failed took the faces away.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { OFFLINE_READ_MESSAGE } from '../lib/offlineRecoveryState'
import { NEW_TASK_PEOPLE_READING } from '../lib/tasks/newTaskWindow'

vi.mock('../hooks/useIsMobile', () => ({ useIsMobile: () => true }))
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../lib/tasks/taskPlaceIo', () => ({ loadRecentTaskPlaces: () => Promise.resolve([]), loadTaskPlace: () => Promise.resolve(null) }))
// One try, no waits: the retry's own backoff is `errorHandling.test.ts`'s to hold.
vi.mock('../utils/errorHandling', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/errorHandling')>()
  return { ...actual, withSupabaseRetry: ((op: never, name: string) => actual.withSupabaseRetry(op, name, { maxRetries: 0, logRetries: false })) as typeof actual.withSupabaseRetry }
})

// Made-up people. Rosa is the one signed in (`SMOKE_AUTH_USER_ID`), so hers is the Me face.
const PEOPLE = vi.hoisted(() => [
  { id: 'smoke-auth-user-1', name: 'Rosa', email: 'rosa@example.com', role: 'dev' },
  { id: 'theo', name: 'Theo', email: 'theo@example.com', role: 'helpers' },
])
/** What the read of the people answers next, how often it was asked, and the hold a test lets go of. */
const peopleRead = vi.hoisted(() => ({
  answers: 'people' as 'people' | 'offline' | 'rejects' | 'refused' | 'held',
  asked: 0,
  letGo: null as (() => void) | null,
}))
vi.mock('../lib/supabase', () => {
  function readPeople(): Promise<unknown> {
    peopleRead.asked += 1
    const people = { data: PEOPLE, error: null }
    switch (peopleRead.answers) {
      // The fetch never reached the server, and the client answered it as a result.
      case 'offline':
        return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 })
      // The fetch threw, and nothing turned it into a result.
      case 'rejects':
        return Promise.reject(new TypeError('Failed to fetch'))
      // The server said no.
      case 'refused':
        return Promise.resolve({ data: null, error: { message: 'permission denied for table users', code: '42501' }, status: 403 })
      case 'held':
        return new Promise((resolve) => {
          peopleRead.letGo = () => resolve(people)
        })
      default:
        return Promise.resolve(people)
    }
  }
  function makeBuilder(table: string): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'neq', 'is', 'in', 'order', 'limit', 'insert', 'update', 'upsert']) builder[m] = () => builder
    // The window's own read of the role.
    builder.single = () => Promise.resolve({ data: table === 'users' ? { role: 'dev' } : null, error: null })
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) =>
      (table === 'users' ? readPeople() : Promise.resolve({ data: [], error: null })).then(f, r)
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(table) } }
})

import ChecklistAddModal from './ChecklistAddModal'
import { ChecklistAddModalProvider, useChecklistAddModal } from '../contexts/ChecklistAddModalContext'
import { renderWithProviders } from '../test/renderSmokeMocks'

/** The page's own press. */
function Page() {
  const modal = useChecklistAddModal()
  return (
    <button type="button" onClick={() => modal?.openAddModal()}>
      ＋ New task
    </button>
  )
}
const open = () =>
  renderWithProviders(
    <ChecklistAddModalProvider>
      <Page />
      <ChecklistAddModal />
    </ChecklistAddModalProvider>,
  )
const press = () => fireEvent.click(screen.getByRole('button', { name: '＋ New task' }))
const win = () => screen.getByRole('dialog', { name: 'New task' })
const faces = () => within(screen.getByTestId('new-task-faces'))
const note = () => screen.queryByTestId('new-task-people-note')
const settle = () => new Promise((r) => setTimeout(r, 30))

afterEach(() => {
  cleanup()
  peopleRead.answers = 'people'
  peopleRead.asked = 0
  peopleRead.letGo = null
})

describe('the New task window and the read of the people (finding 479)', () => {
  it('a read that is fine draws the faces and the list, with no note', async () => {
    open()
    press()
    await waitFor(() => expect(faces().getByRole('button', { name: 'Me' })).toBeTruthy())
    expect(within(win()).getByPlaceholderText('Search people…')).toBeTruthy()
    expect(within(win()).getAllByText('Theo').length).toBeGreaterThan(0)
    expect(note()).toBeNull()
    expect(screen.queryByText(NEW_TASK_PEOPLE_READING)).toBeNull()
  })

  it('a read that comes back with an error says why and offers Retry, and never reads No matches', async () => {
    peopleRead.answers = 'offline'
    open()
    press()
    await waitFor(() => expect(note()).toBeTruthy())
    expect(within(note()!).getByText(OFFLINE_READ_MESSAGE)).toBeTruthy()
    expect(within(note()!).getByRole('button', { name: 'Retry' })).toBeTruthy()
    // The full list is in the window whether or not it is open, so its empty line would be found here.
    expect(screen.queryByText('No matches')).toBeNull()
    expect(faces().queryByRole('button', { name: 'Me' })).toBeNull()

    // The signal is back. Retry reads again, and the people take their places.
    peopleRead.answers = 'people'
    fireEvent.click(within(note()!).getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(faces().getByRole('button', { name: 'Me' })).toBeTruthy())
    expect(peopleRead.asked).toBe(2)
    expect(note()).toBeNull()
    expect(within(win()).getByPlaceholderText('Search people…')).toBeTruthy()
  })

  it('a read that rejects is caught, and reads the same', async () => {
    peopleRead.answers = 'rejects'
    open()
    press()
    await waitFor(() => expect(note()).toBeTruthy())
    expect(within(note()!).getByText(OFFLINE_READ_MESSAGE)).toBeTruthy()
    expect(within(note()!).getByRole('button', { name: 'Retry' })).toBeTruthy()
    expect(screen.queryByText('No matches')).toBeNull()
  })

  it('a refusal shows its reason with no Retry', async () => {
    peopleRead.answers = 'refused'
    open()
    press()
    await waitFor(() => expect(note()).toBeTruthy())
    expect(within(note()!).getByText("You don't have access to this people list.")).toBeTruthy()
    expect(within(note()!).queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(screen.queryByText('No matches')).toBeNull()
  })

  it('a later read that fails keeps the people already read', async () => {
    open()
    press()
    await waitFor(() => expect(faces().getByRole('button', { name: 'Me' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New task' })).toBeNull())

    // The second open's read loses the signal.
    peopleRead.answers = 'offline'
    press()
    await settle()
    await settle()
    expect(peopleRead.asked).toBe(2)
    expect(faces().getByRole('button', { name: 'Me' })).toBeTruthy()
    expect(within(win()).getAllByText('Theo').length).toBeGreaterThan(0)
    expect(note()).toBeNull()
    expect(screen.queryByText('No matches')).toBeNull()
  })

  it('while the first read is on its way the list says so, and never No matches', async () => {
    peopleRead.answers = 'held'
    open()
    press()
    await settle()
    expect(within(win()).getByText(NEW_TASK_PEOPLE_READING)).toBeTruthy()
    expect(screen.queryByText('No matches')).toBeNull()
    expect(note()).toBeNull()

    peopleRead.letGo?.()
    await waitFor(() => expect(faces().getByRole('button', { name: 'Me' })).toBeTruthy())
    expect(screen.queryByText(NEW_TASK_PEOPLE_READING)).toBeNull()
  })
})
