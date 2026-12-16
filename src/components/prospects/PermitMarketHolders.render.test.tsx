// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { answerBook, type CustomerName } from '../../lib/research/builderAnswers'
import type { NameAnswerRow } from '../../lib/research/nameAnswers'
import type { BuilderRow } from '../../lib/research/permitBuilders'
import { RESEARCH_CITIES } from '../../lib/research/permitResearch'

/**
 * Permits, Market: who holds the work, by company (punch list #465, step 5). The box alone: what it
 * reads, its bars, a name tied to a customer drawn as ours, a phone, and a read that fails. The Market
 * smoke holds the press that opens a builder's sheet.
 *
 * Every company and number here is made up.
 */
const research = vi.hoisted(() => ({ loadBuildersOf: vi.fn() }))
vi.mock('../../lib/research/permitResearchIo', () => research)
// The names a person folded together (punch list #465, step 6). None unless a case says so.
const namesIo = vi.hoisted(() => ({ loadBuilderNameAnswers: vi.fn(), recordBuilderNameAnswers: vi.fn() }))
vi.mock('../../lib/research/builderNamesIo', () => namesIo)
import { WhoHoldsByCompany } from './PermitMarketHolders'

const TODAY = '2026-12-04'
const CUSTOMERS: CustomerName[] = [{ id: 'c1', name: 'Sable Creek Construction' }]
const row = (key: string, name: string, permits: number, declared: number | null, over: Partial<BuilderRow> = {}): BuilderRow => ({ key, name, sample_contact: null, kind: null, mark: null, mark_reason: null, mark_by_name: null, mark_at: null, permits, open: 0, last_permit_on: null, plumber: null, plumber_jobs: 0, bids: 0, won: 0, last_bid_on: null, declared, ...over })
const ROWS: BuilderRow[] = [row('halden', 'Halden Commercial Group', 10, 500000, { bids: 3, won: 1 }), row('sable', 'Sable Creek Construction', 20, 300000), row('juniper', 'Juniper Ridge Partners', 10, 200000), row('quiet', 'Quiet Street Homes', 10, null)]
const tie: NameAnswerRow = { id: 'a1', builder_key: 'sable', customer_id: 'c1', answer: 'works_for', scope: 'all', permit_id: null, name: 'Sable Creek Construction', answered_by: 'u2', answered_at: '2026-11-09T18:00:00Z' }
const ground = (rows: NameAnswerRow[] = []) => ({ book: answerBook(rows, CUSTOMERS), bids: [], me: 'u1', people: new Map<string, string>() })
const onOpenBuilder = vi.fn()
const draw = (over: { isMobile?: boolean; tied?: boolean } = {}) => renderWithProviders(<WhoHoldsByCompany ground={ground(over.tied ? [tie] : [])} todayYmd={TODAY} isMobile={over.isMobile ?? false} onOpenBuilder={onOpenBuilder} />)
const box = () => document.querySelector('[data-market-holders]') as HTMLElement | null
const holders = () => [...document.querySelectorAll('[data-market-holder]')].map((el) => `${el.getAttribute('data-market-holder')}:${el.getAttribute('data-ours')}`)

beforeEach(() => {
  research.loadBuildersOf.mockReset().mockResolvedValue(ROWS)
  onOpenBuilder.mockReset()
  namesIo.loadBuilderNameAnswers.mockReset().mockResolvedValue(null)
})
afterEach(cleanup)

describe('Who holds the work, by company', () => {
  it('reads Builders’ rows over every city once, and draws the names by dollars with the note over them', async () => {
    draw()
    await waitFor(() => expect(box()?.getAttribute('data-market-holders')).toBe('read'))
    expect(research.loadBuildersOf).toHaveBeenCalledTimes(1)
    expect(research.loadBuildersOf).toHaveBeenCalledWith(RESEARCH_CITIES)
    expect(screen.getByRole('heading', { name: /Who holds the work, by company/ }).textContent).toContain('all five cities')
    expect(holders()).toEqual(['halden:yes', 'sable:no', 'juniper:no'])
    expect(document.querySelector('[data-market-holders-note]')?.textContent).toBe('1 of these 3 is ours. It holds 50.0% of the dollars declared and 20.0% of the permits. The 2 not ours yet hold 50.0% of the dollars declared and 60.0% of the permits. The rest is spread over 1 smaller name.')
    // The longest share on the board is the full track, and every bar is cut to it.
    const bars = [...document.querySelectorAll('[data-market-holder="halden"] [data-holder-bar]')].map((el) => `${el.getAttribute('data-holder-bar')}:${(el as HTMLElement).style.width}`)
    expect(bars).toEqual(['dollars:100%', 'permits:40%'])
    expect(screen.getByRole('img', { name: 'Sable Creek Construction: 30.0% of the dollars declared, 40.0% of the permits, not ours yet' })).toBeTruthy()
  })

  it('draws a name someone tied to a customer as ours', async () => {
    draw({ tied: true })
    await waitFor(() => expect(holders()).toEqual(['halden:yes', 'sable:yes', 'juniper:no']))
  })

  it('holds two names a person said are one company as one, under the name with the most permits', async () => {
    namesIo.loadBuilderNameAnswers.mockResolvedValue([{ id: 'n1', builder_key: 'juniper', other_key: 'sable', answer: 'same', name: 'Juniper Ridge Partners', other_name: 'Sable Creek Construction', answered_by: 'u2', answered_at: '2026-12-01T18:00:00Z' }])
    draw()
    await waitFor(() => expect(holders()).toEqual(['halden:yes', 'sable:no']))
    // 300,000 and 200,000 of the 1,000,000 declared, and 20 and 10 of the 50 permits.
    expect(screen.getByRole('img', { name: 'Sable Creek Construction: 50.0% of the dollars declared, 60.0% of the permits, not ours yet' })).toBeTruthy()
  })

  it('hands a pressed name to Market', async () => {
    draw({ isMobile: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Juniper Ridge Partners' }))
    expect(onOpenBuilder).toHaveBeenCalledWith('juniper')
  })

  it('draws nothing before the read is on the database, and nothing while no name declares a dollar', async () => {
    research.loadBuildersOf.mockResolvedValue(null)
    draw()
    await waitFor(() => expect(research.loadBuildersOf).toHaveBeenCalledTimes(1))
    expect(box()).toBeNull()
  })

  it('says why when the read fails, and reads again on Retry', async () => {
    research.loadBuildersOf.mockRejectedValueOnce(new Error('Could not read the builders: the connection dropped'))
    draw()
    await waitFor(() => expect(box()?.getAttribute('data-market-holders')).toBe('error'))
    expect(screen.getByText(/the connection dropped/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(box()?.getAttribute('data-market-holders')).toBe('read'))
    expect(research.loadBuildersOf).toHaveBeenCalledTimes(2)
  })
})
