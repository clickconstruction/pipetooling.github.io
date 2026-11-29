// @vitest-environment jsdom
/**
 * The Edit task window and the writes after the task's own row (finding 505). Save writes the row, takes every person
 * off the task, puts the ticked people back, and makes the day rows follow. The two writes of the people threw their
 * answers away. With the first landed and the second refused, an edit took everybody off a task and closed as saved.
 *
 * Before the mend the three cases of the people failed: the window closed and said nothing. Every failure here is a
 * plain object, as a Supabase result's error is. Every person and task is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

vi.mock('../hooks/useIsMobile', () => ({ useIsMobile: () => false }))
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../lib/tasks/taskPlaceIo', () => ({ loadRecentTaskPlaces: () => Promise.resolve([]), loadTaskPlace: () => Promise.resolve(null) }))
vi.mock('../lib/tasks/taskMapIo', () => ({ loadTaskMapAlone: () => Promise.resolve(null) }))
vi.mock('./checklist/TaskMapField', () => ({ TaskMapPress: () => null, TaskMapSet: () => null }))
vi.mock('../lib/tasks/taskSpotPhotoIo', () => ({
  loadTaskSpotPhotoPath: () => Promise.resolve(null),
  putTaskSpotPhoto: () => Promise.resolve({ path: 'x' }),
  removeTaskSpotPhotoFile: () => Promise.resolve(),
  saveTaskSpotPhotoPath: () => Promise.resolve(null),
  taskSpotPhotoUrls: () => Promise.resolve(new Map()),
}))
vi.mock('./checklist/TaskSpotPhotoField', () => ({ TaskSpotPhotoField: () => <span>stub: photo press</span> }))
vi.mock('../lib/taskLinesIo', () => ({ loadItemLines: () => Promise.resolve([]), syncItemLines: () => Promise.resolve(null) }))
vi.mock('../utils/checklistOrder', () => ({ getNextDisplayOrders: () => Promise.resolve(new Map()) }))

/** Which write fails next and how, and every write the window made, in order. */
const calls = vi.hoisted(() => ({
  fails: null as null | 'off' | 'on' | 'days',
  how: 'refused' as 'refused' | 'offline',
  wrote: [] as string[],
  task: null as Record<string, unknown> | null,
}))
vi.mock('../lib/checklistEditRegenerate', () => ({
  applyEditRegeneration: () => {
    calls.wrote.push('days')
    return Promise.resolve(calls.fails === 'days' ? { ok: false, error: 'new row violates row-level security policy' } : { ok: true })
  },
}))

const ME = 'smoke-auth-user-1'
const ROSTER = [
  { id: ME, name: 'Rosa', email: 'rosa@example.com', role: 'dev' },
  { id: 'theo', name: 'Theo', email: 'theo@example.com', role: 'helpers' },
]
const TASK = {
  id: 'task-1',
  title: 'Grease the pump bearings',
  links: [] as string[],
  created_by_user_id: ME,
  repeat_type: 'once',
  repeat_days_of_week: null,
  repeat_days_after: null,
  repeat_end_date: null,
  start_date: '2031-03-17',
  due_date: null,
  show_until_completed: true,
  notify_on_complete_user_id: null,
  notify_creator_on_complete: true,
  reminder_time: null,
  reminder_scope: null,
  remind_day_before: false,
  escalate_after_days: null,
  created_at: '2031-03-10T15:00:00Z',
  updated_at: '2031-03-10T15:00:00Z',
  asks_for_photo: false,
}

vi.mock('../lib/supabase', () => {
  const failure = () =>
    calls.how === 'offline'
      ? { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }
      : { data: null, error: { message: 'new row violates row-level security policy', code: '42501' }, status: 403 }
  function makeBuilder(table: string) {
    let op = 'select'
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'is', 'order', 'limit', 'eq', 'in']) builder[m] = () => builder
    for (const m of ['insert', 'update', 'delete', 'upsert']) {
      builder[m] = () => {
        op = m
        calls.wrote.push(`${table}.${m}`)
        return builder
      }
    }
    builder.single = () => Promise.resolve({ data: table === 'checklist_items' ? calls.task : table === 'users' ? { role: 'dev' } : null, error: null })
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => {
      const people = table === 'checklist_item_assignees'
      const result =
        people && op === 'delete' && calls.fails === 'off'
          ? failure()
          : people && op === 'insert' && calls.fails === 'on'
            ? failure()
            : { data: table === 'users' ? ROSTER : people && op === 'select' ? [{ checklist_item_id: 'task-1', user_id: 'theo' }] : [], error: null, status: 200 }
      return Promise.resolve(result).then(f, r)
    }
    return builder
  }
  return { supabase: { from: (table: string) => makeBuilder(table) } }
})

import { ChecklistItemEditModal } from './ChecklistItemEditModal'
import { renderWithProviders } from '../test/renderSmokeMocks'

const told = vi.hoisted(() => ({ saved: 0 }))
const onTold = () => {
  told.saved += 1
}

/** Open the window on the task, change its words and press Save. */
async function editAndSave() {
  calls.task = { ...TASK }
  const onClose = vi.fn()
  const onSaved = vi.fn()
  const setError = vi.fn()
  window.addEventListener('checklist-item-saved', onTold)
  renderWithProviders(<ChecklistItemEditModal itemId="task-1" onClose={onClose} onSaved={onSaved} setError={setError} role="dev" />)
  const words = (await screen.findByLabelText('Task')) as HTMLTextAreaElement
  fireEvent.change(words, { target: { value: 'Grease both pump bearings' } })
  calls.wrote.length = 0
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  return { words, onClose, onSaved, setError }
}
const alertWords = () => screen.queryByRole('alert')?.textContent ?? null

afterEach(() => {
  cleanup()
  window.removeEventListener('checklist-item-saved', onTold)
  calls.fails = null
  calls.how = 'refused'
  calls.wrote.length = 0
  told.saved = 0
})

describe('Edit task and the writes after the task (finding 505)', () => {
  it('control: with every write answered the window closes as saved', async () => {
    const { onClose, onSaved } = await editAndSave()
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(calls.wrote).toEqual(['checklist_items.update', 'checklist_item_assignees.delete', 'checklist_item_assignees.insert', 'days'])
    expect(alertWords()).toBeNull()
  })

  it('people who could not be put back: the window stays and says nobody is on the task now', async () => {
    calls.fails = 'on'
    const { words, onClose, onSaved, setError } = await editAndSave()
    const said = "The task was saved, but nobody is on it now. You don't have permission to save task people. Press Save again to put its people back."
    await waitFor(() => expect(alertWords()).toBe(said))
    expect(setError).toHaveBeenLastCalledWith(said)
    expect(onClose).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
    // The words typed are kept, Save is live again, and it stopped before the day rows.
    expect(words.value).toBe('Grease both pump bearings')
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false)
    expect(calls.wrote).toEqual(['checklist_items.update', 'checklist_item_assignees.delete', 'checklist_item_assignees.insert'])
    // The lists behind read again: the task's own row did change.
    expect(told.saved).toBe(1)
  })

  it('people who could not be taken off are as they were, and nothing is put back over them', async () => {
    calls.fails = 'off'
    const { onClose } = await editAndSave()
    await waitFor(() =>
      expect(alertWords()).toBe("The task was saved, but its people were not changed. You don't have permission to save task people. Press Save again to finish it."),
    )
    expect(onClose).not.toHaveBeenCalled()
    expect(calls.wrote).toEqual(['checklist_items.update', 'checklist_item_assignees.delete'])
  })

  it('a lost signal after the row was saved never says nothing was saved', async () => {
    calls.fails = 'on'
    calls.how = 'offline'
    const { onClose } = await editAndSave()
    await waitFor(() => expect(alertWords()).toBe('The task was saved, but nobody is on it now. The signal dropped before it finished. Press Save again to put its people back.'))
    expect(alertWords()).not.toContain('nothing was saved')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('day rows that did not follow say so, with the server’s reason', async () => {
    calls.fails = 'days'
    const { onClose } = await editAndSave()
    await waitFor(() =>
      expect(alertWords()).toBe('The task was saved, but not all of its days were. new row violates row-level security policy. Press Save again to finish it.'),
    )
    expect(onClose).not.toHaveBeenCalled()
  })

  it('Save pressed again after a failure finishes the same task', async () => {
    calls.fails = 'on'
    const { onClose } = await editAndSave()
    await waitFor(() => expect(alertWords()).toContain('nobody is on it now'))
    calls.fails = null
    calls.wrote.length = 0
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    expect(calls.wrote).toEqual(['checklist_items.update', 'checklist_item_assignees.delete', 'checklist_item_assignees.insert', 'days'])
    expect(alertWords()).toBeNull()
  })
})
