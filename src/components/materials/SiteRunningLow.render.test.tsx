// @vitest-environment jsdom
/**
 * Running low on the site's materials screen (punch list #503, PR 2a): the rows as handed in, the Settings number as
 * a press for a dev and plain for everyone else, and the note when the pace is a floor.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { PACE_IS_A_FLOOR, partPace, type RunningLowRow } from '../../lib/materials/runningLow'
import type { SitePartRow } from '../../lib/materials/siteRollup'
import SiteRunningLow from './SiteRunningLow'

const hold = (containerId: string, label: string, onHand: number): SitePartRow['boxes'][number] => ({ containerId, label, jobId: 'ja', jobLabel: 'J1042 · Juniper Ridge, phase 2', placeName: 'Laydown yard', spelling: 'x', partKey: 'text:x', onHand, lineCountedAt: null, due: false, cannotFind: 0, short: 0 })
function low(name: string, onHand: number, used: number, boxes: SitePartRow['boxes']): RunningLowRow {
  const key = `words:${name}`
  const row: SitePartRow | null = boxes.length ? { key, name, partId: null, manufacturer: null, spellings: [{ name, pieces: onHand }], total: onHand, boxes, cannotFind: 0, short: 0, due: false, countedAt: null, memberKeys: [key] } : null
  return { ...partPace({ onHand, used, usedRows: 3 }), key, name, partId: null, manufacturer: null, row }
}
const rows = [low('Closet flange', 0, 12, []), low('No-hub coupling 4"', 2, 6, [hold('c2', 'C2', 2)]), low('2" 90 PVC', 6, 18, [hold('a1', 'A1', 3), hold('b7', 'B7', 1), hold('b8', 'B8', 1), hold('b9', 'B9', 1)])]
const boxHref = (jobId: string, containerId: string) => `/tally?job=${jobId}&box=${containerId}`

describe('SiteRunningLow', () => {
  it('draws each low part with what is on hand, its pace, its boxes, its days left and the count to ask for', () => {
    renderWithProviders(<SiteRunningLow rows={rows} lowUnderDays={7} whole canSet={false} onKeepDays={async () => {}} boxHref={boxHref} />)
    const section = screen.getByRole('region', { name: 'Running low' })
    const drawn = [...section.querySelectorAll('[data-running-low-row]')]
    expect(drawn.map((el) => within(el as HTMLElement).getByTestId('running-low-days-left').textContent)).toEqual(['none left', 'about 4 days left', 'about 4 days left'])
    const coupling = drawn[1] as HTMLElement
    expect(coupling.textContent).toContain('2 on hand')
    expect(coupling.textContent).toContain('3 used a week')
    expect(within(coupling).getByTestId('running-low-ask').textContent).toBe('6 covers two more weeks')
    expect(within(coupling).getByRole('link', { name: 'C2 · 2' }).getAttribute('href')).toBe('/tally?job=ja&box=c2')
    // Three boxes are named and the rest are counted.
    expect((drawn[2] as HTMLElement).textContent).toContain('and 1 more')
    // A part used down to none has no box to name.
    expect(within(drawn[0] as HTMLElement).queryByRole('link')).toBeNull()
    expect(screen.queryByText(PACE_IS_A_FLOOR)).toBeNull()
  })

  it('draws nothing with no part low', () => {
    renderWithProviders(<SiteRunningLow rows={[]} lowUnderDays={7} whole canSet onKeepDays={async () => {}} boxHref={boxHref} />)
    expect(screen.queryByTestId('site-running-low')).toBeNull()
  })

  it('a dev changes the Settings number where it sits', async () => {
    const keep = vi.fn(async () => {})
    renderWithProviders(<SiteRunningLow rows={rows} lowUnderDays={7} whole canSet onKeepDays={keep} boxHref={boxHref} />)
    fireEvent.click(screen.getByRole('button', { name: '7 days, days left that count as low, press to change' }))
    const field = screen.getByRole('spinbutton')
    fireEvent.change(field, { target: { value: '10' } })
    expect(screen.getByText('A part would be low under 10 days left.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(keep).toHaveBeenCalledWith(10))
  })

  it('everyone else reads the number plain, with who sets it', () => {
    renderWithProviders(<SiteRunningLow rows={rows} lowUnderDays={7} whole canSet={false} onKeepDays={async () => {}} boxHref={boxHref} />)
    expect(screen.queryByRole('button', { name: /press to change/ })).toBeNull()
    expect(screen.getByRole('region', { name: 'Running low' }).textContent).toContain('Under 7 days')
    expect(screen.getByText('set by a dev')).toBeTruthy()
  })

  it('says the pace is a floor when the ledger read stopped inside the last two weeks', () => {
    renderWithProviders(<SiteRunningLow rows={rows} lowUnderDays={7} whole={false} canSet={false} onKeepDays={async () => {}} boxHref={boxHref} />)
    expect(screen.getByRole('note').textContent).toBe(PACE_IS_A_FLOOR)
  })
})
