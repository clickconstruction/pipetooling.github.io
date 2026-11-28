// @vitest-environment jsdom
/**
 * The job form's Development pick, with its question (punch list #439): leaving a development whose secrecy is on
 * asks first, opens on the press that keeps the job in, and changes nothing until the act's own button is pressed.
 * Every other change goes straight through. Made-up names only.
 */
import { useState } from 'react'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../test/renderSmokeMocks'
import { useLeaveSecretDevelopment } from './useLeaveSecretDevelopment'

const developments = [
  { id: 'dev-secret', name: 'Harlow Ranch' },
  { id: 'dev-open', name: 'Mill Creek' },
]

function Pick({ enabled = true, start = 'dev-secret', read }: { enabled?: boolean; start?: string | null; read: () => Promise<Set<string>> }) {
  const [developmentId, setDevelopmentId] = useState<string | null>(start)
  const pick = useLeaveSecretDevelopment({ enabled, developmentId, setDevelopmentId, developments, read })
  return (
    <select aria-label="Development" value={developmentId ?? ''} onChange={(e) => pick(e.target.value || null)}>
      <option value="">None</option>
      {developments.map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
        </option>
      ))}
    </select>
  )
}

const select = () => screen.getByLabelText('Development') as HTMLSelectElement
const secret = () => vi.fn(async () => new Set(['dev-secret']))
/** The read has been asked and its answer has landed in the hook. */
async function landed(read: { mock: { calls: unknown[] } }) {
  await waitFor(() => expect(read.mock.calls.length).toBe(1))
  await act(async () => {
    await Promise.resolve()
  })
}

afterEach(() => cleanup())

describe('useLeaveSecretDevelopment', () => {
  it('asks before a saved job leaves a secret development, and Keep it in changes nothing', async () => {
    const read = secret()
    renderWithProviders(<Pick read={read} />)
    await landed(read)
    fireEvent.change(select(), { target: { value: '' } })
    expect(await screen.findByText('Take this job out of Harlow Ranch?')).toBeTruthy()
    expect(screen.getByText(/this job opens at once to everyone, signed or not/)).toBeTruthy()
    // A red confirm: the focus is on the press that keeps the job in, so Enter keeps it shut.
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Keep it in'))
    // The pick has not moved while the question stands.
    expect(select().value).toBe('dev-secret')
    fireEvent.click(screen.getByRole('button', { name: 'Keep it in' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Keep it in' })).toBeNull())
    expect(select().value).toBe('dev-secret')
  })

  it('the act’s own button takes the job out', async () => {
    const read = secret()
    renderWithProviders(<Pick read={read} />)
    await landed(read)
    fireEvent.change(select(), { target: { value: 'dev-open' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Take it out and open the job' }))
    await waitFor(() => expect(select().value).toBe('dev-open'))
  })

  it('asks nothing when the development’s secrecy is off, when the job joins one, or when the job is not saved', async () => {
    const none = vi.fn(async () => new Set<string>())
    renderWithProviders(<Pick read={none} />)
    await landed(none)
    fireEvent.change(select(), { target: { value: '' } })
    expect(select().value).toBe('')
    expect(screen.queryByRole('button', { name: 'Keep it in' })).toBeNull()
    cleanup()

    const read = secret()
    renderWithProviders(<Pick read={read} start={null} />)
    await landed(read)
    fireEvent.change(select(), { target: { value: 'dev-secret' } })
    expect(select().value).toBe('dev-secret')
    expect(screen.queryByRole('button', { name: 'Keep it in' })).toBeNull()
    cleanup()

    const unread = secret()
    renderWithProviders(<Pick read={unread} enabled={false} />)
    fireEvent.change(select(), { target: { value: '' } })
    expect(select().value).toBe('')
    expect(unread).not.toHaveBeenCalled()
  })

  it('a read that fails asks nothing and never holds the change', async () => {
    const read = vi.fn(async () => Promise.reject(new Error('lost signal')))
    renderWithProviders(<Pick read={read} />)
    await landed(read)
    fireEvent.change(select(), { target: { value: '' } })
    expect(select().value).toBe('')
    expect(screen.queryByRole('button', { name: 'Keep it in' })).toBeNull()
  })
})
