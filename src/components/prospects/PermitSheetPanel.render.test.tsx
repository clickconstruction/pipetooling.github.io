// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ContactHistory, ResearchPermitRow } from '../../lib/research/permitResearch'
import type { SheetChangeInsert, SheetChangeRow } from '../../lib/research/permitSheet'

// Every name, street and number here is made up.
const io = vi.hoisted(() => ({ loadSheetChanges: vi.fn(), keepSheetChange: vi.fn(), keepSheetChanges: vi.fn(), loadSkimDecks: vi.fn() }))
vi.mock('../../lib/research/permitSheetIo', () => io)
// The answers under the sheet have a smoke of their own: here none was given.
const lessonsIo = vi.hoisted(() => ({ loadSheetAnswers: vi.fn(async (): Promise<unknown[]> => []) }))
vi.mock('../../lib/research/sheetLessonsIo', () => lessonsIo)

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { skimDeck, skimScore, type SkimContext } from '../../lib/research/permitSkim'
import { resetPermitSheet } from '../../lib/research/permitSheetStore'
import { PermitSheetPanel } from './PermitSheetPanel'

function row(id: string, over: Partial<ResearchPermitRow> = {}): ResearchPermitRow {
  return {
    id,
    city: 'San Antonio',
    source: 'sa-applied',
    permit_number: `COM-${id}`,
    permit_type: 'Commercial Project Application',
    stage: 'applied',
    residential: false,
    work_type: 'New commercial',
    project_name: null,
    address: `${id} SAMPLE ST`,
    zip: '78245',
    lat: 29.5,
    lng: -98.6,
    submitted_on: '2026-11-06',
    issued_on: null,
    filed_on: '2026-11-06',
    declared_value: 2_100_000,
    area_sf: 18_400,
    contact: 'Ridgeway Builders',
    plumber: null,
    plumber_permit_on: null,
    verdict: null,
    verdict_reason: null,
    verdict_look_again_on: null,
    verdict_prospect_id: null,
    verdict_by: null,
    verdict_by_name: null,
    verdict_at: null,
    ...over,
  }
}
const won: ContactHistory = { key: 'ridgewaybuilders', bids: 5, won: 3, last_bid_on: '2026-06-01', on_deck: false }
const ctx: SkimContext = { todayYmd: '2026-11-10', office: { lat: 29.42, lng: -98.49 }, history: new Map([[won.key, won]]) }
// One near the office, and two about 44 miles out: Acceptable today by their miles alone.
const rows = [row('100'), row('200', { lat: 29.75, lng: -98.9 }), row('300', { lat: 29.76, lng: -98.9 })]

let n = 0
function kept(insert: SheetChangeInsert): SheetChangeRow {
  n++
  return { id: `c${n}`, key: insert.key, value: insert.value, previous: insert.previous, undoes: insert.undoes, changed_by: 'u1', changed_at: `2026-12-02T16:00:${String(n).padStart(2, '0')}Z` }
}

const draw = (isMobile = false) => renderWithProviders(<PermitSheetPanel userId="u1" isMobile={isMobile} todayYmd="2026-11-10" nameOf={(id) => (id === 'u1' ? 'Dana K.' : null)} />)

describe('the sheet of what we want (punch list #464, step 2)', () => {
  beforeEach(() => {
    resetPermitSheet()
    io.loadSheetChanges.mockReset()
    io.keepSheetChange.mockReset()
    io.loadSkimDecks.mockReset()
    io.loadSheetChanges.mockResolvedValue([])
    io.keepSheetChange.mockImplementation(async (insert: SheetChangeInsert) => kept(insert))
    io.keepSheetChanges.mockReset().mockImplementation(async (inserts: SheetChangeInsert[]) => inserts.map(kept))
    io.loadSkimDecks.mockResolvedValue([{ cards: skimDeck(rows, ctx, 25_000), ctx }])
    lessonsIo.loadSheetAnswers.mockReset().mockResolvedValue([])
    window.localStorage.clear()
  })

  it("draws today's rules a line a subject, the numbers a person sets as presses and the ones that follow as bold", async () => {
    draw()
    const sheet = screen.getByRole('table')
    await waitFor(() => expect(screen.getByText('A change is counted over the 3 permits that wait on the skim, in every city.')).toBeTruthy())
    expect(within(sheet).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['', 'We want it', 'Acceptable', 'Likely not a fit'])
    expect(within(sheet).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Kind of work', 'Size', 'Distance', 'The builder', 'Timing'])
    for (const name of [
      '$250k, the size for We want it, press to change',
      '5,000, the area for We want it, press to change',
      '$25k, the size for Acceptable, press to change',
      '15, the miles for We want it, press to change',
      '50, the miles for Acceptable, press to change',
      '3, the bids with none won, press to change',
      '45, the days since it was filed, press to change',
    ]) {
      expect(within(sheet).getByRole('button', { name })).toBeTruthy()
    }
    // What follows from a person's number is worked out, never typed: a line leaves no gap between two bands.
    expect(within(sheet).getByText('Over', { exact: false }).textContent).toBe('Over 50 miles')
    expect(within(sheet).getByText('Under', { exact: false }).textContent).toBe('Under $25k')
    // The kinds of work and the Never line are picks, each its own press.
    for (const name of ['A new commercial building, the band for a new commercial building, press to change', 'An addition, the band for an addition, press to change', 'a remodel, the band for a remodel, press to change', 'Site work alone, the band for site work alone, press to change']) {
      expect(within(sheet).getByRole('button', { name })).toBeTruthy()
    }
    expect(screen.getByRole('button', { name: 'A name that only files permits for others, the Never line, press to change' })).toBeTruthy()
    expect(screen.getByText('lands in the last band with a red flag.')).toBeTruthy()
    expect(screen.getByText('Every line reads the rules the sheet opened with. A kept change is listed here with who made it.')).toBeTruthy()
  })

  it('moves a kind of work to another band in one write, and one Undo puts it back (the picks)', async () => {
    draw()
    await waitFor(() => expect(screen.getByText(/A change is counted over the 3 permits/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'a remodel, the band for a remodel, press to change' }))
    const field = screen.getByLabelText('the band for a remodel')
    expect(screen.getByText('Pick another. Nothing moves until you press Keep.')).toBeTruthy()
    fireEvent.change(field, { target: { value: 'not_fit' } })
    expect(document.querySelector('.vipPreview')?.textContent).toBe('Keep would move a remodel from Acceptable to Likely not a fit. No permit on the skim today would move.')
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))

    await waitFor(() =>
      expect(io.keepSheetChanges).toHaveBeenCalledWith([
        { key: 'acceptable_kinds', value: ['commercial addition'], previous: ['commercial addition', 'commercial remodel'], undoes: null },
        { key: 'not_fit_kinds', value: ['commercial site work', 'commercial remodel'], previous: ['commercial site work'], undoes: null },
      ]),
    )
    const said = await screen.findByRole('status')
    expect(said.textContent).toContain('A remodel moved from Acceptable to Likely not a fit. No permit on the skim moved.')
    // The sheet reads the move at once: the remodel leads the last band's cell, and the addition stands alone.
    expect(screen.getByRole('button', { name: 'A remodel, the band for a remodel, press to change' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'site work alone, the band for site work alone, press to change' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'An addition, the band for an addition, press to change' })).toBeTruthy()

    fireEvent.click(within(said).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(io.keepSheetChanges).toHaveBeenCalledTimes(2))
    const undo = io.keepSheetChanges.mock.calls[1]![0] as SheetChangeInsert[]
    expect(undo.map((u) => [u.key, u.value, u.undoes != null])).toEqual([
      ['acceptable_kinds', ['commercial addition', 'commercial remodel'], true],
      ['not_fit_kinds', ['commercial site work'], true],
    ])
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('A remodel moved from Likely not a fit to Acceptable.'))
  })

  it('refuses to leave We want it with no kind of work, and switches the Never line', async () => {
    draw()
    await waitFor(() => expect(screen.getByText(/A change is counted over the 3 permits/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'A new commercial building, the band for a new commercial building, press to change' }))
    fireEvent.change(screen.getByLabelText('the band for a new commercial building'), { target: { value: 'acceptable' } })
    expect(document.querySelector('.vipPreview')?.textContent).toBe('We want it must name a kind of work. Move another kind there first.')
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(io.keepSheetChanges).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    fireEvent.click(screen.getByRole('button', { name: 'A name that only files permits for others, the Never line, press to change' }))
    fireEvent.change(screen.getByLabelText('the Never line'), { target: { value: 'off' } })
    expect(document.querySelector('.vipPreview')?.textContent).toBe('Keep would read a name that only files permits for others like any other. No permit on the skim today would move.')
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(io.keepSheetChange).toHaveBeenCalledWith({ key: 'never_files_for_others', value: false, previous: true, undoes: null }))
    expect(await screen.findByText('is read like any other. The line is switched off.')).toBeTruthy()
  })

  it('says what a change would move before it is kept, keeps it, and undoes it', async () => {
    draw()
    await waitFor(() => expect(screen.getByText(/A change is counted over the 3 permits/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '50, the miles for Acceptable, press to change' }))
    const field = screen.getByLabelText('the miles for Acceptable')
    expect(screen.getByText('Type a new number. Nothing moves until you press Keep.')).toBeTruthy()
    fireEvent.change(field, { target: { value: '20' } })
    expect(document.querySelector('.vipPreview')?.textContent).toBe('Keep would change the miles for Acceptable from 50 to 20. 2 permits on the skim today would move from Acceptable to Likely not a fit.')
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))

    await waitFor(() => expect(io.keepSheetChange).toHaveBeenCalledWith({ key: 'acceptable_miles', value: 20, previous: 50, undoes: null }))
    const said = await screen.findByRole('status')
    expect(said.textContent).toContain('The miles for Acceptable went from 50 to 20. 2 permits on the skim moved from Acceptable to Likely not a fit.')
    expect(screen.getByRole('button', { name: '20, the miles for Acceptable, press to change' })).toBeTruthy()
    expect(within(screen.getByRole('table')).getByText('Over', { exact: false }).textContent).toBe('Over 20 miles')
    // The record says who and when.
    const record = screen.getByRole('list')
    expect(within(record).getByText(/Dana K\./)).toBeTruthy()

    fireEvent.click(within(said).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(io.keepSheetChange).toHaveBeenLastCalledWith({ key: 'acceptable_miles', value: 50, previous: 20, undoes: 'c' + (n - 1) }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('The miles for Acceptable went back from 20 to 50.'))
    expect(screen.getByRole('button', { name: '50, the miles for Acceptable, press to change' })).toBeTruthy()
    expect(within(screen.getByRole('list')).getByText(/undone/)).toBeTruthy()
  })

  it('refuses a number that makes no sense, in words, while it is typed and again at Keep', async () => {
    draw()
    await waitFor(() => expect(screen.getByText(/A change is counted over/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '50, the miles for Acceptable, press to change' }))
    fireEvent.change(screen.getByLabelText('the miles for Acceptable'), { target: { value: '10' } })
    const no = 'Acceptable must reach farther than We want it, which ends at 15 miles.'
    expect(screen.getByText(no)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(screen.getByRole('alert').textContent).toBe(no)
    expect(io.keepSheetChange).not.toHaveBeenCalled()
  })

  it('types dollars in thousands', async () => {
    draw()
    await waitFor(() => expect(screen.getByText(/A change is counted over/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '$250k, the size for We want it, press to change' }))
    const field = screen.getByLabelText('the size for We want it') as HTMLInputElement
    expect(field.value).toBe('250')
    fireEvent.change(field, { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(io.keepSheetChange).toHaveBeenCalledWith({ key: 'want_usd', value: 300_000, previous: 250_000, undoes: null }))
    expect(await screen.findByRole('button', { name: '$300k, the size for We want it, press to change' })).toBeTruthy()
  })

  it('keeps a change without its count when the skim cannot be read, and says so', async () => {
    io.loadSkimDecks.mockRejectedValue(new Error('the line dropped'))
    draw()
    await waitFor(() => expect(screen.getByText('The skim could not be read, so a change is kept without its count.')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '45, the days since it was filed, press to change' }))
    fireEvent.change(screen.getByLabelText('the days since it was filed'), { target: { value: '60' } })
    expect(document.querySelector('.vipPreview')?.textContent).toBe('Keep would change the days since it was filed from 45 to 60.')
  })

  it('stacks a line a block on a phone, each band under its name', async () => {
    draw(true)
    await waitFor(() => expect(screen.getByText(/A change is counted over/)).toBeTruthy())
    expect(screen.queryByRole('table')).toBeNull()
    const distance = screen.getByRole('group', { name: 'Distance' })
    expect(within(distance).getByText('We want it')).toBeTruthy()
    expect(within(distance).getByRole('button', { name: '15, the miles for We want it, press to change' })).toBeTruthy()
  })

  it('lists a change kept before, with an Undo on the one that stands', async () => {
    const first = kept({ key: 'fresh_days', value: 60, previous: 45, undoes: null })
    io.loadSheetChanges.mockResolvedValue([first])
    draw()
    const undo = await screen.findByRole('button', { name: 'Undo: The days since it was filed went from 45 to 60.' })
    expect(screen.getByRole('button', { name: '60, the days since it was filed, press to change' })).toBeTruthy()
    fireEvent.click(undo)
    await waitFor(() => expect(io.keepSheetChange).toHaveBeenCalledWith({ key: 'fresh_days', value: 45, previous: 60, undoes: first.id }))
  })

  it('keeps a number the answers offer as the sheet keeps any number, with its count and its Undo (step 5)', async () => {
    // Five permits kept though each declared under $25k: Acceptable is offered a lower start.
    lessonsIo.loadSheetAnswers.mockResolvedValue(
      Array.from({ length: 5 }, (_, at) => ({ card: skimScore(row(String(900 + at), { declared_value: 12_000 + at * 2_000, area_sf: null }), ctx), ctx, answer: 'keep', reasonCode: null })),
    )
    draw()
    const press = await screen.findByRole('button', { name: 'Set Acceptable to $10k' })
    // The count of what it would move on the skim is said before the press.
    await waitFor(() => expect(document.querySelector('[data-sheet-offer="acceptable_usd"]')!.textContent).toContain('No permit on the skim today would move.'))
    fireEvent.click(press)
    await waitFor(() => expect(io.keepSheetChange).toHaveBeenCalledTimes(1))
    expect(io.keepSheetChange.mock.calls[0]![0]).toMatchObject({ key: 'acceptable_usd', value: 10_000, previous: 25_000, undoes: null })
    // Kept: the sheet reads the new number, the answers agree with it, and the panel's Undo stands.
    await waitFor(() => expect(document.querySelector('[data-sheet-lessons-agree]')!.textContent).toBe('All 5 permits answered in the last 30 days agree with the sheet.'))
    expect(screen.getByRole('status').textContent).toContain('No permit on the skim moved.')
    expect(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' })).toBeTruthy()
  })
})
