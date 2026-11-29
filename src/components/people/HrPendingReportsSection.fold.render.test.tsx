// @vitest-environment jsdom
/**
 * People → HR's queue of pending reports, folded to one line while a file is open (finding 539, a walk of the pane).
 * Its **Show the queue** press said nothing of the queue being folded, and stood 27 px tall. The press now carries
 * `aria-expanded`, and on a phone it stands a thumb tall. Every name here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'

const narrow = vi.hoisted(() => ({ on: false }))
vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => narrow.on }))
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../../lib/people/writeUpPhotosIo', () => ({ loadReportPhotos: () => Promise.resolve([]) }))
const REPORT = vi.hoisted(() => ({
  id: 'r1',
  subject_person_id: 'p-marcus',
  author_user_id: 'u-dana',
  status: 'pending',
  created_at: '2026-11-20T15:00:00Z',
  press_id: null,
}))
vi.mock('../../lib/supabase', () => {
  function makeBuilder(): Record<string, unknown> {
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'gte', 'in', 'order', 'limit']) builder[m] = () => builder
    builder.then = (f?: (v: unknown) => unknown, r?: (e: unknown) => unknown) => Promise.resolve({ data: [REPORT], error: null }).then(f, r)
    return builder
  }
  return { supabase: { from: () => makeBuilder() } }
})

import { HrPendingReportsSection } from './HrPendingReportsSection'
import { renderWithProviders } from '../../test/renderSmokeMocks'

afterEach(() => {
  cleanup()
  narrow.on = false
})

const draw = (onExpand = vi.fn()) => {
  renderWithProviders(<HrPendingReportsSection nameForPerson={() => 'Marcus Reed'} onOpenPerson={vi.fn()} onFiled={vi.fn()} collapsed onExpand={onExpand} />)
  return onExpand
}

describe('HrPendingReportsSection · the folded line’s press (finding 539)', () => {
  it('says the queue is folded, and a press opens it', async () => {
    const onExpand = draw()
    const press = await screen.findByRole('button', { name: 'Show the queue' })
    expect(press.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(press)
    expect(onExpand).toHaveBeenCalledTimes(1)
  })

  it('stands a thumb tall on a phone, and is as it was at a desk', async () => {
    draw()
    expect((await screen.findByRole('button', { name: 'Show the queue' })).style.minHeight).toBe('')
    cleanup()
    narrow.on = true
    draw()
    expect((await screen.findByRole('button', { name: 'Show the queue' })).style.minHeight).toBe('44px')
  })
})
