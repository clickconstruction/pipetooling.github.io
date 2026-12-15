// @vitest-environment jsdom
/**
 * Render smoke for the punch list page's search (v2.7263): one field beside the View choice that
 * narrows the cards in both views, carried in the address as `?q=`, cleared by one press or Escape,
 * with an empty state that names the search and offers to clear it. The board is a fixed set of
 * cards here, not the folder, so the counts are known.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import { useNavigate } from 'react-router-dom'
import { renderWithProviders } from '../test/renderSmokeMocks'
import type { BoardItem } from '../lib/todos/todoBoard'

// The row of tabs reads the newest month of the Scoreboard's record for a login that may open it. Not this page's to test.
vi.mock('../lib/scoreboard/scoreboardMonthsIo', () => ({ loadNewestScoreMonth: async () => null, newestScoreMonthKnown: () => undefined }))

const { items } = vi.hoisted(() => {
  const row = (over: Partial<BoardItem>): BoardItem => ({
    slug: 'a',
    number: 1,
    flagged: false,
    group: 'ready',
    name: 'A row',
    file: 'to-dos/a.md',
    pointer: false,
    summary: 's',
    next: 'n',
    size: 'S',
    blocker: 'none',
    ver: '',
    opinion: '',
    mockups: [],
    artifacts: [],
    mockup: 'waiting',
    mockupNote: '',
    ...over,
  })

  const items: BoardItem[] = [
    row({ slug: 'receipt', number: 299, group: 'ready', name: 'A receipt by text', summary: 'A PDF on a phone.', next: 'Send the first one.', ver: 'v2.7120', ask: { who: 'office', kind: 'look', question: 'Read the new receipt.' } }),
    row({ slug: 'ledger', number: 347, group: 'gated', name: 'Subs Ledger', summary: 'Match a payment to the bank line.', next: 'The owner picks.', ver: 'v2.7239' }),
    row({ slug: 'bill', number: 343, group: 'close', name: 'Bill a customer', summary: 'Who gets the bill.', next: 'Delete the folder.', flagged: true }),
    row({ slug: 'pointer', number: 5, group: 'gated', pointer: true, size: 'a sitting', name: 'Owner decisions pending', summary: 'A standing list.', next: 'Read it.' }),
  ]
  return { items }
})

vi.mock('virtual:punch-list', () => ({
  default: { validated: { date: '2026-11-14', version: 'v2.7260' }, openItems: 3, items },
}))
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../hooks/usePunchListPicks', () => ({
  usePunchListPicks: () => ({
    picks: { receipt: { pick: 'change', answersAsk: 'Check the first draft.', note: 'Old note.', at: '', by: 'u1', byName: 'Max Sample' } },
    shared: true,
    save: async () => {},
  }),
}))
// The ticks have a smoke of their own (PunchList.ticks.render.test.tsx); here nobody has ticked a card.
vi.mock('../hooks/usePunchListTicks', () => ({
  usePunchListTicks: () => ({
    claims: { byCard: new Map(), ticked: new Set<number>(), wiped: [] },
    ticked: new Set<number>(),
    failure: null,
    loading: false,
    reload: async () => {},
    toggle: async () => {},
    stillOn: async () => {},
  }),
}))

import PunchList from './PunchList'

const field = () => screen.getByTestId('punch-search') as HTMLInputElement
const groupRows = () => screen.queryAllByTestId('punch-flagged').length + document.querySelectorAll('article.punch-row').length
/** The grouped row that carries a name; the Shortlist and the Burndown say the name too, so the rows are read apart. */
const rowNamed = (name: string): Element | null => [...document.querySelectorAll('article.punch-row')].find((a) => a.textContent?.includes(name)) ?? null
const numberRows = () => screen.getAllByTestId('punch-number-row').map((li) => li.getAttribute('data-number'))

describe('PunchList answers on the board', () => {
  it.each(['group', 'number'])('describes the unanswered control in the %s view', (view) => {
    renderWithProviders(<PunchList />, { route: `/punch-list?view=${view}&q=299` })
    if (view === 'number') fireEvent.click(screen.getByTestId('punch-number-next'))
    const group = screen.getByRole('group', { name: 'Answer for A receipt by text', description: 'Question changed' })
    expect(within(group).getAllByRole('button', { pressed: false })).toHaveLength(3)
    expect(screen.queryByDisplayValue('Old note.')).toBeNull()
  })
})

describe('PunchList search', () => {
  it('opens on the search the address carries and narrows the groups to the matching cards', () => {
    renderWithProviders(<PunchList />, { route: '/punch-list?q=ledger' })
    expect(field().value).toBe('ledger')
    for (const panel of ['punch-queue', 'punch-burndown']) {
      expect(field().compareDocumentPosition(screen.getByTestId(panel)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    expect(document.querySelectorAll('article.punch-row').length).toBe(1)
    expect(rowNamed('Subs Ledger')).toBeTruthy()
    expect(rowNamed('A receipt by text')).toBeNull()
    // The Shortlist keeps only the matching row, and a group with none is left out.
    expect(screen.getByTestId('punch-shortlist-gated')).toBeTruthy()
    expect(screen.queryByTestId('punch-shortlist-ready')).toBeNull()
    expect(screen.queryByTestId('punch-flagged')).toBeNull()
  })

  it('keeps the space between words as each character is typed', () => {
    renderWithProviders(<PunchList />, { route: '/punch-list?view=group' })
    for (const letter of 'owner decision') {
      fireEvent.change(field(), { target: { value: field().value + letter } })
    }
    expect(field().value).toBe('owner decision')
    expect(document.querySelectorAll('article.punch-row').length).toBe(2)
  })

  it('keeps a space at the end of a word across a view change', () => {
    renderWithProviders(<PunchList />, { route: '/punch-list?view=number&q=bank+' })
    expect(field().value).toBe('bank ')
    expect(numberRows()).toEqual(['347'])
    fireEvent.click(screen.getByRole('button', { name: 'By group' }))
    fireEvent.change(field(), { target: { value: field().value + 'line' } })
    expect(field().value).toBe('bank line')
    expect(rowNamed('Subs Ledger')).toBeTruthy()
  })

  it('restores the unfinished phrase on Back after following another search link', () => {
    function HistoryButtons() {
      const navigate = useNavigate()
      return (
        <>
          <button onClick={() => navigate('/punch-list?q=receipt')}>Other search</button>
          <button onClick={() => navigate(-1)}>Go back</button>
        </>
      )
    }
    renderWithProviders(<><HistoryButtons /><PunchList /></>, { route: '/punch-list?q=bank' })
    fireEvent.change(field(), { target: { value: 'bank ' } })
    fireEvent.click(screen.getByText('Other search'))
    expect(field().value).toBe('receipt')
    fireEvent.click(screen.getByText('Go back'))
    expect(field().value).toBe('bank ')
  })

  it('narrows as the person types, by number, version or group, and clears with one press', () => {
    renderWithProviders(<PunchList />, { route: '/punch-list' })
    expect(document.querySelectorAll('article.punch-row').length).toBe(4)
    fireEvent.change(field(), { target: { value: '#343' } })
    expect(document.querySelectorAll('article.punch-row').length).toBe(1)
    expect(screen.getByTestId('punch-flagged')).toBeTruthy()
    fireEvent.change(field(), { target: { value: 'v2.7120' } })
    expect(rowNamed('A receipt by text')).toBeTruthy()
    expect(document.querySelectorAll('article.punch-row').length).toBe(1)
    fireEvent.change(field(), { target: { value: 'owner decision' } })
    expect(document.querySelectorAll('article.punch-row').length).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(field().value).toBe('')
    expect(document.querySelectorAll('article.punch-row').length).toBe(4)
    expect(groupRows()).toBeGreaterThan(0)
  })

  it('says so when nothing matches in the groups, offers to clear the search, and Escape empties the field', () => {
    renderWithProviders(<PunchList />, { route: '/punch-list?q=zzqq' })
    const empty = within(screen.getByTestId('punch-group-empty'))
    expect(empty.getByText('No cards match ‘zzqq’.')).toBeTruthy()
    expect(screen.queryByTestId('punch-shortlist')).toBeNull()
    fireEvent.keyDown(field(), { key: 'Escape' })
    expect(field().value).toBe('')
    expect(screen.queryByTestId('punch-group-empty')).toBeNull()
    fireEvent.change(field(), { target: { value: 'zzqq' } })
    fireEvent.click(within(screen.getByTestId('punch-group-empty')).getByRole('button', { name: 'Clear the search' }))
    expect(field().value).toBe('')
    expect(document.querySelectorAll('article.punch-row').length).toBe(4)
  })

  it('composes with the Show filters: a search on top of Unsorted leaves the standing list out', () => {
    renderWithProviders(<PunchList />, { route: '/punch-list?q=owner' })
    expect(document.querySelectorAll('article.punch-row').length).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: /^Unsorted/ }))
    expect(document.querySelectorAll('article.punch-row').length).toBe(1)
    expect(rowNamed('Subs Ledger')).toBeTruthy()
  })

  it('narrows By number the same way, counts the shown cards, and keeps the search across a view press', () => {
    renderWithProviders(<PunchList />, { route: '/punch-list?view=number&q=ledger' })
    expect(numberRows()).toEqual(['347'])
    expect(screen.getByTestId('punch-number-shown').textContent).toBe('1 of 4 cards')
    fireEvent.change(field(), { target: { value: 'zzqq' } })
    const byNumber = within(screen.getByTestId('punch-by-number'))
    expect(byNumber.getByText('No cards match ‘zzqq’.')).toBeTruthy()
    fireEvent.click(byNumber.getByRole('button', { name: 'Clear the search' }))
    expect(field().value).toBe('')
    expect(screen.getByTestId('punch-number-shown').textContent).toBe('4 cards')
    fireEvent.change(field(), { target: { value: '299' } })
    fireEvent.click(screen.getByRole('button', { name: 'By group' }))
    expect(field().value).toBe('299')
    expect(document.querySelectorAll('article.punch-row').length).toBe(1)
    expect(rowNamed('A receipt by text')).toBeTruthy()
  })
})

describe("PunchList under the Bridge's row of tabs (punch list #463, step 1)", () => {
  it('opens under the row with The Punch list lit as its one top heading, and a way back to the Bridge', () => {
    renderWithProviders(<PunchList />, { route: '/punch-list?view=number&q=ledger' })
    // first paint
    const row = screen.getByRole('navigation', { name: 'The Bridge and its sister pages' })
    const here = within(row).getByRole('link', { name: 'The Punch list' })
    expect(here.getAttribute('aria-current')).toBe('page')
    expect(within(row).getByRole('link', { name: 'The Bridge' }).getAttribute('href')).toBe('/bridge')
    // The open tab is the page's name: the large name under it is gone, and the line about main stays.
    const tops = screen.getAllByRole('heading', { level: 1 })
    expect(tops).toHaveLength(1)
    expect(tops[0]!.contains(here)).toBe(true)
    expect(screen.getByText('to-dos/ · read against main')).toBeTruthy()
    // The address still lands where it did: the view and the search it names.
    expect(field().value).toBe('ledger')
    for (const panel of ['punch-queue', 'punch-burndown']) {
      expect(field().compareDocumentPosition(screen.getByTestId(panel)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    expect(screen.getByTestId('punch-by-number')).toBeTruthy()
  })
})

describe("PunchList · a card's own address lands on the card (finding 898)", () => {
  /** jsdom has no scrollIntoView: stand one in and note which rows were asked to come into view. */
  const watchScrolls = () => {
    const landed: string[] = []
    const proto = Element.prototype as unknown as { scrollIntoView?: () => void }
    const before = proto.scrollIntoView
    proto.scrollIntoView = function (this: Element) {
      landed.push(this.id)
    }
    return { landed, restore: () => { proto.scrollIntoView = before } }
  }

  it('goes to the row in the groups', () => {
    const watch = watchScrolls()
    try {
      renderWithProviders(<PunchList />, { route: '/punch-list#n347' })
      expect(watch.landed).toEqual(['n347'])
      expect(document.getElementById('n347')?.textContent).toContain('Subs Ledger')
    } finally {
      watch.restore()
    }
  })

  it('goes to the row in By number', () => {
    const watch = watchScrolls()
    try {
      renderWithProviders(<PunchList />, { route: '/punch-list?view=number#n299' })
      expect(screen.getByTestId('punch-by-number')).toBeTruthy()
      expect(watch.landed).toEqual(['n299'])
    } finally {
      watch.restore()
    }
  })

  it('moves nothing for an address that names no card, or a card that is not on the board', () => {
    const watch = watchScrolls()
    try {
      renderWithProviders(<PunchList />, { route: '/punch-list' })
      renderWithProviders(<PunchList />, { route: '/punch-list#n9999' })
      expect(watch.landed).toEqual([])
    } finally {
      watch.restore()
    }
  })
})
