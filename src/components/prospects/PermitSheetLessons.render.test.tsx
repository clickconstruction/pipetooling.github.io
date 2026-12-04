// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import type { ContactHistory, ResearchPermitRow } from '../../lib/research/permitResearch'

// Every name, street and number here is made up.
const io = vi.hoisted(() => ({ loadSheetAnswers: vi.fn() }))
vi.mock('../../lib/research/sheetLessonsIo', () => io)

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { TODAYS_SHEET, type FitSheet } from '../../lib/research/permitBand'
import { withSheetNumber } from '../../lib/research/permitSheet'
import { skimScore, type PassReasonCode, type SkimContext } from '../../lib/research/permitSkim'
import type { SheetAnswer } from '../../lib/research/sheetLessons'
import { PermitSheetLessons } from './PermitSheetLessons'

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
const answered = (id: string, answer: 'keep' | 'pass', reasonCode: PassReasonCode | null, over: Partial<ResearchPermitRow> = {}): SheetAnswer => ({ card: skimScore(row(id, over), ctx), ctx, answer, reasonCode })
const small = { declared_value: 9_000, area_sf: null }

const draw = (sheet: FitSheet = TODAYS_SHEET, isMobile = false) => renderWithProviders(<PermitSheetLessons sheet={sheet} todayYmd="2026-11-10" isMobile={isMobile} />)
const box = () => document.querySelector('[data-sheet-lessons]') as HTMLElement

describe('the answers under the sheet (punch list #464, step 5)', () => {
  beforeEach(() => {
    io.loadSheetAnswers.mockReset()
  })

  it('says the count in its heading and one paragraph a pattern, the passes first', async () => {
    io.loadSheetAnswers.mockResolvedValue([
      answered('100', 'pass', 'too_small', { declared_value: 300_000 }),
      answered('101', 'pass', 'too_small', { declared_value: 450_000 }),
      answered('102', 'pass', null),
      answered('200', 'keep', null, small),
      answered('300', 'keep', null), // agrees
    ])
    draw()
    await waitFor(() => expect(box().getAttribute('data-sheet-lessons')).toBe('held'))
    expect(io.loadSheetAnswers).toHaveBeenCalledTimes(1)
    expect(io.loadSheetAnswers).toHaveBeenCalledWith('2026-11-10')
    expect(document.querySelector('[data-sheet-lessons-heading]')!.textContent).toBe('In the last 30 days the answers and the sheet disagreed 4 times')
    const patterns = [...document.querySelectorAll('[data-sheet-lesson]')]
    expect(patterns.map((p) => p.getAttribute('data-sheet-lesson'))).toEqual(['pass:too_small', 'pass:none', 'keep:size'])
    expect(patterns.map((p) => p.textContent)).toEqual([
      '2 times a permit in We want it was passed as too small. Each declared $300k to $450k.',
      '1 time a permit in We want it was passed with no reason given.',
      '1 time a permit in Likely not a fit was kept. It declared $9,000.',
    ])
    expect(document.querySelector('[data-sheet-lessons-counted]')!.textContent).toBe('Counted over the 5 permits answered in that time, in every city. A pass of a permit in We want it is a disagreement. So is a keep of one in Likely not a fit.')
    // It counts and says. No change is offered, so nothing here is a press.
    expect(box().querySelectorAll('button')).toHaveLength(0)
  })

  it('counts against the sheet it is handed, with no second read', async () => {
    io.loadSheetAnswers.mockResolvedValue([answered('200', 'keep', null, small), answered('201', 'keep', null, small)])
    const first = draw()
    await waitFor(() => expect(document.querySelector('[data-sheet-lessons-heading]')!.textContent).toBe('In the last 30 days the answers and the sheet disagreed 2 times'))
    // Acceptable is set to start at $5k on the sheet: both keeps agree with it now.
    first.rerender(<PermitSheetLessons sheet={withSheetNumber(TODAYS_SHEET, 'acceptable_usd', 5_000)} todayYmd="2026-11-10" isMobile={false} />)
    await waitFor(() => expect(document.querySelector('[data-sheet-lessons-agree]')!.textContent).toBe('All 2 permits answered in the last 30 days agree with the sheet.'))
    expect(document.querySelector('[data-sheet-lessons-heading]')).toBeNull()
    expect(io.loadSheetAnswers).toHaveBeenCalledTimes(1)
  })

  it('says so where no permit was answered', async () => {
    io.loadSheetAnswers.mockResolvedValue([])
    draw()
    await waitFor(() => expect(document.querySelector('[data-sheet-lessons-agree]')!.textContent).toBe('The answers teach the sheet once permits are answered. None was answered in the last 30 days.'))
  })

  it('draws nothing where the permits cannot be read from the database yet', async () => {
    io.loadSheetAnswers.mockResolvedValue(null)
    draw()
    await waitFor(() => expect(document.querySelector('[data-sheet-lessons]')).toBeNull())
  })

  it('says why a read failed, and Retry reads again', async () => {
    io.loadSheetAnswers.mockRejectedValueOnce(new Error('Could not read the answered permits: the connection was lost'))
    io.loadSheetAnswers.mockResolvedValue([])
    draw(TODAYS_SHEET, true)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Could not read the answered permits: the connection was lost')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(document.querySelector('[data-sheet-lessons-agree]')).toBeTruthy())
    expect(io.loadSheetAnswers).toHaveBeenCalledTimes(2)
  })
})
