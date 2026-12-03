// @vitest-environment jsdom
/**
 * Render smoke for the Board's fold (punch list #483 step 2, finding 863): **Fold ▴** at the right end of the line
 * that names the columns, the folded Board's one line with **Show the flow ▾**, the fold kept for the login on the
 * device, and a phone or a Board with no login left as it was.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import LienBoard from './LienBoard'
import { buildLienBoard } from '../../lib/jobs/lienBoard'
import { LIEN_BOARD_FOLD_STORAGE_KEY } from '../../lib/jobs/lienBoardFold'
import type { LienDeskEntry, LienDeskPile } from '../../lib/jobs/lienDesk'
import type { LienAffidavitEntry, LienAffidavitPile } from '../../lib/jobs/lienDeskAffidavits'

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

// Every job, name and day here is made up.
function notice(jobId: string, pile: LienDeskPile, over: Partial<LienDeskEntry> = {}): LienDeskEntry {
  return { jobId, customerId: 'c1', gcCustomerId: 'gc1', openBalance: 1000, hasOwner: true, propertyKind: '', months: [], datedFromCreation: false, dueMonths: ['2026-08'], missedMonths: [], missedUnrecorded: [], affidavitDay: null, affidavitDaysLeft: null, earliestDeadline: '2026-11-20', daysLeft: 5, severity: 'amber', item: null, policy: 'ask', pile, ...over }
}
function affidavit(jobId: string, pile: LienAffidavitPile, over: Partial<LienAffidavitEntry> = {}): LienAffidavitEntry {
  return { jobId, isSub: true, lastMonth: '2026-07', lastMonthFromCreation: false, deadline: '2026-12-15', daysLeft: 30, severity: 'quiet', openBalance: 1000, customerId: 'c1', gcCustomerId: 'gc1', propertyKind: '', gates: [{ key: 'owner', ok: true, label: 'owner' }], ready: true, item: null, pile, ...over }
}
const board = () =>
  buildLienBoard({
    todayYmd: '2026-11-15',
    notices: [notice('2104', 'to_draft'), notice('2105', 'to_draft')],
    affidavits: [affidavit('2111', 'ready')],
    retainage: [],
    jobNumber: (id) => id,
    jobName: (id) => `ZZ Test ${id}`,
    gcName: () => 'ZZ Test Builders',
    leaderName: 'Sam',
  })

const q = (sel: string) => document.querySelector<HTMLElement>(sel)
const all = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel))

describe('LienBoard · the fold to the tiles (punch list #483 step 2)', () => {
  it('starts open, with Fold ▴ at the end of the last column head’s line and nowhere else', () => {
    render(<LienBoard board={board()} isMobile={false} columnsOnly foldFor="u1" />)
    expect(all('[data-lien-board-fold]').map((b) => b.textContent)).toEqual(['Fold ▴'])
    const heads = all('[data-lien-board-heading]')
    expect(heads[heads.length - 1]!.querySelector('[data-lien-board-fold]')).not.toBeNull()
    expect(q('[data-lien-board-folded]')).toBeNull()
    expect(all('[data-lien-board-bin]').length).toBeGreaterThan(0)
  })

  it('a press folds the bins away, keeps the tiles, and says what the flow holds with the way back', () => {
    render(<LienBoard board={board()} isMobile={false} columnsOnly foldFor="u1" />)
    fireEvent.click(q('[data-lien-board-fold]')!)
    expect(all('[data-lien-board-bin]')).toEqual([])
    expect(all('[data-lien-board-heading]')).toEqual([])
    expect(q('[data-lien-board-tiles]')).not.toBeNull()
    expect(q('[data-lien-board-folded-words]')!.textContent).toBe('The flow is folded · 3 papers in 2 bins')
    expect(q('[data-lien-board-unfold]')!.textContent).toBe('Show the flow ▾')
    expect(window.localStorage.getItem(`${LIEN_BOARD_FOLD_STORAGE_KEY}:u1`)).toBe('1')
    // The way back opens the bins and forgets the fold.
    fireEvent.click(q('[data-lien-board-unfold]')!)
    expect(all('[data-lien-board-bin]').length).toBeGreaterThan(0)
    expect(q('[data-lien-board-folded]')).toBeNull()
    expect(window.localStorage.getItem(`${LIEN_BOARD_FOLD_STORAGE_KEY}:u1`)).toBeNull()
  })

  it('opens folded for the login that folded it, and open for another login on the same device', () => {
    window.localStorage.setItem(`${LIEN_BOARD_FOLD_STORAGE_KEY}:u1`, '1')
    const first = render(<LienBoard board={board()} isMobile={false} columnsOnly foldFor="u1" />)
    expect(q('[data-lien-board-folded]')).not.toBeNull()
    expect(all('[data-lien-board-bin]')).toEqual([])
    first.unmount()
    render(<LienBoard board={board()} isMobile={false} columnsOnly foldFor="u2" />)
    expect(q('[data-lien-board-folded]')).toBeNull()
    expect(all('[data-lien-board-bin]').length).toBeGreaterThan(0)
  })

  it('a Board with no login, and a phone’s Board, draw no fold and are never folded', () => {
    window.localStorage.setItem(`${LIEN_BOARD_FOLD_STORAGE_KEY}:u1`, '1')
    const plain = render(<LienBoard board={board()} isMobile={false} columnsOnly />)
    expect(q('[data-lien-board-fold]')).toBeNull()
    expect(q('[data-lien-board-folded]')).toBeNull()
    plain.unmount()
    render(<LienBoard board={board()} isMobile foldFor="u1" />)
    expect(q('[data-lien-board-fold]')).toBeNull()
    expect(q('[data-lien-board-folded]')).toBeNull()
  })
})
