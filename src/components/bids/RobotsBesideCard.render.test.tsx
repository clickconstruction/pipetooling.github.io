// @vitest-environment jsdom
/**
 * Who is offered Beside me (punch list #468, step 2): the Console's card reads the one settings row, says the
 * two switches in words, and saves a press as the whole row.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { resetRobotsBesideForTest } from '../../lib/bids/robotsBesideStore'
import { RobotsBesideCard } from './RobotsBesideCard'

let stored: string | null = null
const upserts: Array<{ key: string; value_text: string }> = []
const settingReads = { n: 0 }

vi.mock('../../lib/supabase', () => {
  const users = [
    { id: 'u1', name: 'Dana Whitlock', email: 'dana@example.com' },
    { id: 'u2', name: null, email: 'lee@example.com' },
  ]
  const chain = (rows: unknown) => {
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'is', 'order']) q[m] = () => q
    q.maybeSingle = async () => ({ data: rows, error: null })
    q.then = (ok: (v: { data: unknown; error: null }) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok)
    return q
  }
  return {
    supabase: {
      from: (table: string) => {
        if (table === 'users') return chain(users)
        return {
          select: () => {
            settingReads.n++
            return chain(stored == null ? null : { value_text: stored })
          },
          upsert: (row: { key: string; value_text: string }) => {
            upserts.push(row)
            stored = row.value_text
            return chain([{ key: row.key }])
          },
        }
      },
    },
  }
})

beforeEach(() => {
  stored = null
  upserts.length = 0
  settingReads.n = 0
  resetRobotsBesideForTest()
})

describe('RobotsBesideCard', () => {
  it('with no row yet: live bids off, every estimator on, and one read of the row', async () => {
    renderWithProviders(<RobotsBesideCard />)
    await settle()
    await waitFor(() => expect(screen.getByTestId('robots-beside-people-words').textContent).toBe('All 2 people who bid are switched on.'))
    expect(screen.getByTestId('robots-beside-live-words').textContent).toBe('Only a ZZ bid can be Beside me. Every other bid reads as it did.')
    expect((screen.getByLabelText('Live bids too') as HTMLInputElement).checked).toBe(false)
    expect((screen.getByLabelText('Dana Whitlock') as HTMLInputElement).checked).toBe(true)
    expect(settingReads.n).toBe(1)
  })

  it('switching one person off saves the whole row and says the count', async () => {
    renderWithProviders(<RobotsBesideCard />)
    await settle()
    await waitFor(() => expect(screen.getByLabelText('lee@example.com')).toBeTruthy())
    fireEvent.click(screen.getByLabelText('lee@example.com'))
    await waitFor(() => expect(upserts).toEqual([{ key: 'robots_beside_v1', value_text: '{"liveBids":false,"off":["u2"]}' }]))
    await waitFor(() => expect(screen.getByTestId('robots-beside-people-words').textContent).toBe('1 of 2 people who bid are switched on.'))
    fireEvent.click(screen.getByLabelText('Live bids too'))
    await waitFor(() => expect(upserts[1]).toEqual({ key: 'robots_beside_v1', value_text: '{"liveBids":true,"off":["u2"]}' }))
    await waitFor(() => expect(screen.getByTestId('robots-beside-live-words').textContent).toBe('A new bid starts Beside me for every person switched on.'))
  })
})
