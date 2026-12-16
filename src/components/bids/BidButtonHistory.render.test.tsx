// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import type { MouseEvent } from 'react'
import { BidButtonHistory } from './BidButtonHistory'
import { BidEvaluateChecklistModal } from './BidEvaluateChecklistModal'
import { useBidClicks } from '../../hooks/useBidClicks'
import { bidPress, type ClickRow } from '../../lib/bids/bidClicks'

const { insert, from, viewing } = vi.hoisted(() => ({
  insert: vi.fn(), from: vi.fn(), viewing: vi.fn(),
}))
vi.mock('../../lib/supabase', () => ({ supabase: { from } }))
vi.mock('../../lib/impersonationSession', () => ({ isImpersonationSessionActive: viewing }))
const id = 'aaaabbbb-1111-4222-8333-444455556666'
afterEach(() => { cleanup(); vi.resetAllMocks() })

it('tags a real Bids button at compile time', () => {
  render(<BidEvaluateChecklistModal onClose={() => {}} />)
  const hit = bidPress(screen.getByText('Close'), { tab: 'counts', bidId: id })
  expect(hit).toEqual({ target: 'counts/BidEvaluateChecklistModal/close', bidId: id })
})

it('records only real user events, survives failed inserts and reads by bid in press order', async () => {
  const rows: ClickRow[] = []
  const query = {
    insert,
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    like: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    limit: vi.fn(async () => ({ data: [...rows].reverse(), error: null })),
  }
  from.mockReturnValue(query)
  insert.mockImplementation(async (row: ClickRow) => { rows.push(row); return { error: null, data: null } })
  const { result } = renderHook(() => useBidClicks('actor', 'estimator', { tab: 'pricing', bidId: id }))
  const button = document.createElement('button')
  button.dataset.bidAction = 'Letter/generate'
  const press = (isTrusted = true) => result.current({ target: button, isTrusted } as unknown as MouseEvent)
  press(false)
  viewing.mockReturnValueOnce(true)
  press()
  expect(from).not.toHaveBeenCalled()
  press()
  button.dataset.bidAction = 'Sent/confirm-sent-date'
  press()
  await waitFor(() => expect(rows).toHaveLength(2))
  expect(from).toHaveBeenCalledWith('ui_nav_clicks')
  insert.mockRejectedValueOnce(new Error('offline'))
  expect(() => press()).not.toThrow()
  render(<BidButtonHistory bids={[{ id, bid_number: 'Example', project_name: 'Demo', bid_date_sent: null }]} />)
  expect(query.select).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Button history'))
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: id } })
  const items = await screen.findAllByRole('listitem')
  expect(items.map(item => item.querySelector('strong')?.textContent)).toEqual(['Generate', 'Confirm sent date'])
  expect(query.like).toHaveBeenCalledWith('from_path', '/bids?bidId=' + id + '&visit=%')
  expect(screen.queryByText(/actor/)).toBeNull()
  expect(bidPress(screen.getByText('Refresh'), { tab: 'bid-board' })).toBeNull()
})
