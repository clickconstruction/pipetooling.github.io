// @vitest-environment jsdom
/**
 * AI mode's Plans on a phone (punch list #517, finding 15): the sheets and the links fold behind one button, so the
 * drawing has the screen. At a desk they stay in sight. No drawing is read here: plan-fetch never answers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { stubWindowWidth } from '../../test/phoneWidth'

const fetched = vi.hoisted(() => ({ calls: 0 }))
vi.mock('../../lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: () => {
        fetched.calls += 1
        return new Promise(() => {})
      },
    },
  },
}))
const PAGES = vi.hoisted(() => [
  { page: 1, sheet_no: 'P1.0', title: 'Plumbing notes', text: '', has_text: false, source: 'robot' },
  { page: 2, sheet_no: 'P2.1', title: 'First floor', text: '', has_text: false, source: 'robot' },
])
vi.mock('../../hooks/usePlanPages', () => ({
  usePlanPages: () => ({ state: { kind: 'ready', pages: PAGES, source: null, readAt: null }, substrate: null, reload: () => {} }),
}))

import { AiBidPlans } from './AiBidPlans'

const bid = (extra: Partial<BidWithBuilder> = {}) =>
  ({ id: 'b1', project_name: 'Harbor View', plans_link: 'https://drive.google.com/file/d/sample/view', ...extra }) as BidWithBuilder
const unfold = () => screen.getByRole('button', { name: 'Sheets and links' })
const fold = () => screen.queryByRole('region', { name: 'Sheets and links' })

beforeEach(() => {
  fetched.calls = 0
})
afterEach(cleanup)

describe('AI mode · Plans on a phone', () => {
  beforeEach(() => stubWindowWidth(375))

  it('starts with the drawing alone, and one button opens the sheets and the links', () => {
    render(<AiBidPlans bid={bid()} />)
    expect(fold()).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(unfold().textContent).toContain('Sheets')
    fireEvent.click(unfold())
    expect(within(fold()!).getByRole('link', { name: /Open original/ })).toBeTruthy()
    expect(within(fold()!).getAllByRole('listitem')).toHaveLength(2)
    expect(document.activeElement).toBe(fold())
  })

  it('picking a sheet folds them again, and the drawing is not read twice', () => {
    render(<AiBidPlans bid={bid()} />)
    fireEvent.click(unfold())
    fireEvent.click(screen.getByRole('button', { name: /P2\.1/ }))
    expect(fold()).toBeNull()
    expect(document.activeElement).toBe(unfold())
    fireEvent.click(unfold())
    expect(screen.getByRole('button', { name: /P2\.1/ }).getAttribute('aria-current')).toBe('page')
    expect(fetched.calls).toBe(1)
  })

  it('Escape folds them and leaves the open bid where it is', () => {
    render(<AiBidPlans bid={bid()} />)
    fireEvent.click(unfold())
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'floor' } })
    // `fireEvent` answers false when the key was taken, which is what the open bid's own listener asks.
    expect(fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' })).toBe(false)
    expect(fold()).toBeNull()
    fireEvent.click(unfold())
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('floor')
  })

  it('keeps the links in sight when there is no drawing to make room for', () => {
    render(<AiBidPlans bid={bid({ plans_link: 'https://example.com/set' })} />)
    expect(screen.queryByRole('button', { name: 'Sheets and links' })).toBeNull()
    expect(screen.getByRole('link', { name: /Open original/ })).toBeTruthy()
  })
})

it('at a desk the links and the sheet index stay beside the drawing', () => {
  stubWindowWidth(1280)
  render(<AiBidPlans bid={bid()} />)
  expect(screen.getByRole('link', { name: /Open original/ })).toBeTruthy()
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.queryByRole('button', { name: 'Sheets and links' })).toBeNull()
})
