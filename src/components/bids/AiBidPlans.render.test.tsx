// @vitest-environment jsdom
/**
 * AI mode's Plans (punch list #517). On a phone (finding 15) the sheets and the links fold behind one button, so the
 * drawing has the screen. Human's plan tools are here too (finding 14): the tools themselves are `BidPlanTools`, pinned
 * by `BidPlansPanel.render.test.tsx`, and this pins what AI mode does with them. No drawing is read here: plan-fetch
 * never answers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
const read = vi.hoisted(() => ({
  pages: [
    { page: 1, sheet_no: 'P1.0', title: 'Plumbing notes', text: 'GENERAL NOTES', has_text: true, source: 'robot' },
    { page: 2, sheet_no: 'P2.1', title: 'First floor', text: 'WATER HEATER WH-1 IN CLOSET', has_text: true, source: 'robot' },
  ],
  substrate: {
    sheets: [{ page: 1, sheet_no: 'P1.0', schedules: [{ schedule_type: 'plumbing_fixture', rows: [{ tag: 'WH-1', description: 'Water heater' }] }] }],
  },
  input: null as null | { shellBidId: string | null; canWrite: boolean; readSet?: () => Promise<Blob> },
}))
vi.mock('../../hooks/usePlanPages', () => ({
  usePlanPages: (input: typeof read.input) => {
    read.input = input
    return { state: { kind: 'ready', pages: read.pages, source: null, readAt: null }, substrate: read.substrate, reload: () => {} }
  },
}))
const thread = vi.hoisted(() => ({ ask: vi.fn(async () => null), enabled: false }))
vi.mock('../../hooks/usePlanQuestions', () => ({
  usePlanQuestions: (input: { enabled: boolean }) => {
    thread.enabled = input.enabled
    return { rows: [], ask: thread.ask, makeRfi: vi.fn(), reload: vi.fn() }
  },
}))
const toast = vi.hoisted(() => ({ showToast: vi.fn() }))
vi.mock('../../contexts/ToastContext', () => ({ useToastContext: () => toast }))

import type { ComponentProps } from 'react'
import { AiBidPlans } from './AiBidPlans'

const addPlans = vi.fn()
function Plans(props: Partial<ComponentProps<typeof AiBidPlans>>) {
  return (
    <AiBidPlans bid={bid()} shellBidId="shell-1" canWrite userId="me" shadowSealed={null} fixturesReady={false} addPlans={addPlans} {...props} />
  )
}
const bid = (extra: Partial<BidWithBuilder> = {}) =>
  ({ id: 'b1', project_name: 'Harbor View', plans_link: 'https://drive.google.com/file/d/sample/view', ...extra }) as BidWithBuilder
const unfold = () => screen.getByRole('button', { name: 'Sheets and links' })
const fold = () => screen.queryByRole('region', { name: 'Sheets and links' })

beforeEach(() => {
  fetched.calls = 0
  addPlans.mockClear()
  thread.ask.mockClear()
})
afterEach(cleanup)

describe('AI mode · Plans on a phone', () => {
  beforeEach(() => stubWindowWidth(375))

  it('starts with the drawing alone, and one button opens the sheets and the links', () => {
    render(<Plans />)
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
    render(<Plans />)
    fireEvent.click(unfold())
    fireEvent.click(screen.getByRole('button', { name: /P2\.1/ }))
    expect(fold()).toBeNull()
    expect(document.activeElement).toBe(unfold())
    fireEvent.click(unfold())
    expect(screen.getByRole('button', { name: /P2\.1/ }).getAttribute('aria-current')).toBe('page')
    expect(fetched.calls).toBe(1)
  })

  it('Escape folds them and leaves the open bid where it is', () => {
    render(<Plans />)
    fireEvent.click(unfold())
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'floor' } })
    // `fireEvent` answers false when the key was taken, which is what the open bid's own listener asks.
    expect(fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' })).toBe(false)
    expect(fold()).toBeNull()
    fireEvent.click(unfold())
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('floor')
  })

  it('keeps the links in sight when there is no drawing to make room for', () => {
    render(<Plans bid={bid({ plans_link: 'https://example.com/set' })} />)
    expect(screen.queryByRole('button', { name: 'Sheets and links' })).toBeNull()
    expect(screen.getByRole('link', { name: /Open original/ })).toBeTruthy()
  })
})

it('at a desk the links and the sheet index stay beside the drawing', () => {
  stubWindowWidth(1280)
  render(<Plans />)
  expect(screen.getByRole('link', { name: /Open original/ })).toBeTruthy()
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.queryByRole('button', { name: 'Sheets and links' })).toBeNull()
})

describe('AI mode · Plans has Human’s plan tools', () => {
  const box = () => screen.getByRole('searchbox', { name: 'Search the plans' })
  const type = (words: string) => fireEvent.change(box(), { target: { value: words } })
  const sheets = () => [...document.querySelectorAll('.planIndex ol b')].map((e) => e.textContent)
  const current = () => document.querySelector('.planIndex ol [aria-current="page"] b')?.textContent
  beforeEach(() => stubWindowWidth(1280))

  it('finds a word on a sheet, and Open sheet goes to that sheet', () => {
    render(<Plans />)
    expect(current()).toBe('P1.0')
    type('water heater')
    expect(screen.getByTestId('plans-answer').textContent).toContain('P2.1')
    expect(sheets()).toEqual(['P1.0', 'P2.1'])
    fireEvent.click(screen.getByRole('button', { name: 'Open sheet' }))
    expect(current()).toBe('P2.1')
  })

  it('still finds a sheet by its name in the same box', () => {
    render(<Plans />)
    type('first floor')
    expect(sheets()).toEqual(['P2.1'])
  })

  it('shows the schedules the robot read, from the bid’s own shell', () => {
    render(<Plans />)
    expect(read.input?.shellBidId).toBe('shell-1')
    fireEvent.click(screen.getByRole('button', { name: /^Schedules/ }))
    expect(screen.getByTestId('plans-schedule').textContent).toContain('Water heater')
  })

  it('asks the robot only on a press', async () => {
    render(<Plans />)
    type('is there a grease interceptor')
    expect(thread.ask).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ask the robot to look' }))
    await waitFor(() => expect(toast.showToast).toHaveBeenCalledWith('Asked. The robot looks on its next round.', 'success'))
    expect(thread.ask).toHaveBeenCalledWith('is there a grease interceptor')
  })

  it('leaves the thread unread while another tab of the bid is on screen, or the tools are folded on a phone', () => {
    const { rerender, unmount } = render(<Plans />)
    expect(thread.enabled).toBe(true)
    rerender(<Plans shown={false} />)
    expect(thread.enabled).toBe(false)
    unmount()
    stubWindowWidth(375)
    render(<Plans />)
    expect(screen.queryByRole('searchbox')).toBeNull()
    fireEvent.click(unfold())
    expect(thread.enabled).toBe(true)
  })

  it('reads an unread set’s words from the copy the drawing already asked for', () => {
    render(<Plans />)
    expect(fetched.calls).toBe(1)
    void read.input!.readSet!()
    expect(fetched.calls).toBe(1)
  })

  it('offers Add plans when there is no drawing', () => {
    render(<Plans bid={bid({ plans_link: null })} />)
    expect(screen.getByText('No drawings linked to this bid.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add plans' }))
    expect(addPlans).toHaveBeenCalledTimes(1)
    cleanup()
    render(<Plans bid={bid({ plans_link: null, count_tooling_link: 'https://example.com/ct' })} />)
    expect(screen.getByText('This bid has no primary Drive drawing.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add plans' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /CountTooling project/ })).toBeTruthy()
  })
})
