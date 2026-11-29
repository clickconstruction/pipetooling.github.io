// @vitest-environment jsdom
/**
 * The New task window and the writes after the task's own row (finding 488). Send makes the task, reads each person's
 * place in their list, puts the people on the task and makes its day rows. The two writes threw their answers away,
 * and the read could throw with nothing to catch it. So a task could land with nobody on it, or on no day, and the
 * window closed as if it were sent. A refusal of the task's own row showed the server's bare words.
 *
 * Before the mend every failing case below failed: the window closed over a half-made task, or Send did nothing.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { OFFLINE_ERROR_MESSAGE } from '../lib/networkErrorMessage'
import { NEW_TASK_HALF_SENT_DOOR, NEW_TASK_HALF_SENT_NO_SIGNAL } from '../lib/tasks/newTaskHalfSent'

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

// Made-up people. Rosa is the one signed in (`SMOKE_AUTH_USER_ID`), so the task is hers until a face is pressed.
const PEOPLE = vi.hoisted(() => [
  { id: 'smoke-auth-user-1', name: 'Rosa', email: 'rosa@example.com', role: 'dev' },
  { id: 'theo', name: 'Theo', email: 'theo@example.com', role: 'helpers' },
])
/** Which call fails next and how, and every write the window made, in order. */
const calls = vi.hoisted(() => ({
  fails: null as null | 'task' | 'order' | 'people' | 'day' | 'dayPeople' | 'alerts',
  how: 'refused' as 'refused' | 'offline',
  wrote: [] as string[],
}))
vi.mock('../lib/supabase', () => {
  // A result's error is a plain object parsed from the answer, never an Error.
  const failure = () =>
    calls.how === 'offline'
      ? { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }
      : { data: null, error: { message: 'new row violates row-level security policy', code: '42501' }, status: 403 }
  const answer = (step: typeof calls.fails, data: unknown) => Promise.resolve(calls.fails === step ? failure() : { data, error: null, status: 200 })
  function makeBuilder(table: string): Record<string, unknown> {
    let op = 'select'
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'neq', 'is', 'in', 'order', 'limit']) builder[m] = () => builder
    for (const m of ['insert', 'update', 'upsert']) {
      builder[m] = () => {
        op = m
        calls.wrote.push(`${table}.${m}`)
        return builder
      }
    }
    builder.single = () => {
      if (table === 'checklist_items' && op === 'insert') return answer('task', { id: 'task-1' })
      if (table === 'checklist_instances' && op === 'upsert') return answer('day', { id: 'day-1' })
      // The window's own read of the role.
      return Promise.resolve({ data: table === 'users' ? { role: 'dev' } : null, error: null })
    }
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => {
      const result =
        table === 'users'
          ? Promise.resolve({ data: PEOPLE, error: null })
          : table === 'checklist_item_assignees'
            ? op === 'insert'
              ? answer('people', null)
              : answer('order', [])
            : table === 'checklist_instance_assignees' && op === 'insert'
              ? answer('dayPeople', null)
              : table === 'push_subscriptions'
                ? answer('alerts', [])
                : Promise.resolve({ data: [], error: null })
      return result.then(f, r)
    }
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(table) } }
})

import ChecklistAddModal from './ChecklistAddModal'
import { ChecklistAddModalProvider, useChecklistAddModal } from '../contexts/ChecklistAddModalContext'
import { renderWithProviders } from '../test/renderSmokeMocks'

const saved = vi.hoisted(() => ({ ids: [] as Array<string | undefined> }))

/** The page's own press, and what the app holds: open or not. */
function Page() {
  const modal = useChecklistAddModal()
  return (
    <div>
      <button type="button" onClick={() => modal?.openAddModal({ onSaved: (id?: string) => void saved.ids.push(id) })}>
        ＋ New task
      </button>
      <output data-testid="held">{modal?.isOpen ? 'open' : 'closed'}</output>
    </div>
  )
}
const WORDS = 'Flush the water heater'
const win = () => screen.queryByRole('dialog', { name: 'New task' })
const box = () => screen.getByPlaceholderText('What needs to be done?') as HTMLTextAreaElement
const alertWords = () => screen.queryByRole('alert')?.textContent ?? null
const settle = () => new Promise((r) => setTimeout(r, 30))

/** Open the window, type a task and press Send. */
async function typeAndSend() {
  renderWithProviders(
    <ChecklistAddModalProvider>
      <Page />
      <ChecklistAddModal />
    </ChecklistAddModalProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: '＋ New task' }))
  const send = await screen.findByRole('button', { name: 'Add to my list' })
  fireEvent.change(box(), { target: { value: WORDS } })
  calls.wrote.length = 0
  fireEvent.click(send)
}

/** The window is still there with what was typed, and Send is live again. */
function expectWindowKept() {
  expect(win()).toBeTruthy()
  expect(screen.getByTestId('held').textContent).toBe('open')
  expect(box().value).toBe(WORDS)
  expect((screen.getByRole('button', { name: 'Add to my list' }) as HTMLButtonElement).disabled).toBe(false)
}

afterEach(() => {
  cleanup()
  calls.fails = null
  calls.how = 'refused'
  calls.wrote.length = 0
  saved.ids.length = 0
})

describe('New task and the writes after the task (finding 488)', () => {
  it('control: with every write answered the window closes and the page is told the task', async () => {
    await typeAndSend()
    await waitFor(() => expect(win()).toBeNull())
    expect(calls.wrote).toEqual(['checklist_items.insert', 'checklist_item_assignees.insert', 'checklist_instances.upsert', 'checklist_instance_assignees.insert'])
    expect(saved.ids).toEqual(['task-1'])
  })

  it('a refused task says it was not sent and why, in the app’s own words', async () => {
    calls.fails = 'task'
    await typeAndSend()
    await waitFor(() => expect(alertWords()).toBe("The task was not sent. You don't have access to this record."))
    expectWindowKept()
    // Nothing landed, so nothing is told and nothing follows.
    expect(calls.wrote).toEqual(['checklist_items.insert'])
    expect(saved.ids).toEqual([])
  })

  it('a task that never reached the server says nothing was saved', async () => {
    calls.fails = 'task'
    calls.how = 'offline'
    await typeAndSend()
    await waitFor(() => expect(alertWords()).toBe(OFFLINE_ERROR_MESSAGE))
    expectWindowKept()
  })

  it('people who were not put on the task: the window stays and says so, with its reason and its door', async () => {
    calls.fails = 'people'
    await typeAndSend()
    await waitFor(() =>
      expect(alertWords()).toBe(`The task was made, but nobody was put on it. You don't have permission to save task people. ${NEW_TASK_HALF_SENT_DOOR}`),
    )
    expectWindowKept()
    // It stopped there, and the page behind is told the task that was made.
    expect(calls.wrote).toEqual(['checklist_items.insert', 'checklist_item_assignees.insert'])
    expect(saved.ids).toEqual(['task-1'])
  })

  it('a lost signal after the task was made never says nothing was saved', async () => {
    calls.fails = 'people'
    calls.how = 'offline'
    await typeAndSend()
    await waitFor(() => expect(alertWords()).toBe(`The task was made, but nobody was put on it. ${NEW_TASK_HALF_SENT_NO_SIGNAL} ${NEW_TASK_HALF_SENT_DOOR}`))
    expect(alertWords()).not.toContain('nothing was saved')
    expectWindowKept()
  })

  it('the read of each person’s place that fails is caught: Send no longer does nothing', async () => {
    calls.fails = 'order'
    await typeAndSend()
    await waitFor(() =>
      expect(alertWords()).toBe(`The task was made, but nobody was put on it. You don't have access to this task list order. ${NEW_TASK_HALF_SENT_DOOR}`),
    )
    expectWindowKept()
    expect(calls.wrote).toEqual(['checklist_items.insert'])
  })

  it('a day row that did not land says the days were not all saved', async () => {
    calls.fails = 'day'
    await typeAndSend()
    await waitFor(() =>
      expect(alertWords()).toBe(`The task was made, but not all of its days were saved. You don't have permission to save task days. ${NEW_TASK_HALF_SENT_DOOR}`),
    )
    expectWindowKept()
    expect(saved.ids).toEqual(['task-1'])
  })

  it('a day row’s people that did not land say the same', async () => {
    calls.fails = 'dayPeople'
    await typeAndSend()
    await waitFor(() => expect(alertWords()).toContain('The task was made, but not all of its days were saved.'))
    expectWindowKept()
  })
})

describe('New task and the read of who gets a phone alert (finding 488)', () => {
  const remind = async () => {
    renderWithProviders(
      <ChecklistAddModalProvider>
        <Page />
        <ChecklistAddModal />
      </ChecklistAddModalProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: '＋ New task' }))
    await screen.findByRole('button', { name: 'Add to my list' })
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-add-press="remind"]')!)
    fireEvent.click(screen.getByRole('button', { name: 'Morning 7:00' }))
  }

  it('control: a read that answers nobody says no phone alerts are set up', async () => {
    await remind()
    await waitFor(() => expect(screen.queryByText(/no phone alerts set up/)).toBeTruthy())
  })

  it('a read that fails says nothing of anyone’s phone', async () => {
    calls.fails = 'alerts'
    await remind()
    await settle()
    await settle()
    expect(screen.queryByText(/no phone alerts set up/)).toBeNull()
  })
})
