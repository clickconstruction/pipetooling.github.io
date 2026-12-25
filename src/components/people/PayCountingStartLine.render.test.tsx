// @vitest-environment jsdom
/**
 * Render smoke for the sentence that says where pay is counted from (punch list #467): the day is a press for
 * whoever may change it and plain bold for everyone else, and an open field says what the change would do.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { PayCountingStartLine, PayCountingStartShort } from './PayCountingStartLine'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { PayCountingStart } from '../../hooks/usePayCountingStart'

afterEach(cleanup)

const dayHours = [
  { personName: 'Dana', workDate: '2026-02-03', hours: 10 },
  { personName: 'Dana', workDate: '2026-03-10', hours: 5 },
]
const counting = (over: Partial<PayCountingStart>): PayCountingStart => ({ start: '2026-04-01', loaded: true, canChange: true, save: vi.fn(async () => {}), ...over })
const line = (c: PayCountingStart) => <PayCountingStartLine counting={c} dayHours={dayHours} payStubs={[]} wageForPerson={() => 20} />

describe('PayCountingStartLine', () => {
  it('reads the day in its sentence, as a press for whoever may change it', () => {
    renderWithProviders(line(counting({})))
    expect(document.querySelector('[data-pay-counting-start="2026-04-01"]')?.textContent).toBe('Counting pay from Apr 1, 2026. Hours before that are not counted.')
    expect(screen.getByRole('button', { name: /the day pay is counted from/i })).toBeTruthy()
  })

  it('is plain bold, with no press, for someone who cannot change it', () => {
    renderWithProviders(line(counting({ canChange: false })))
    expect(screen.queryByRole('button')).toBeNull()
    expect(document.querySelector('[data-value="worked-out"]')?.textContent).toBe('Apr 1, 2026')
  })

  it('says every hour is counted when no day is set', () => {
    renderWithProviders(line(counting({ start: null })))
    expect(document.querySelector('[data-pay-counting-start]')?.textContent).toBe('Counting pay from the first hour on file. Every hour on no pay report is counted as owed.')
  })

  it('says what a change would do before it is kept, and keeps the typed day', async () => {
    const c = counting({})
    renderWithProviders(line(c))
    fireEvent.click(screen.getByRole('button', { name: /the day pay is counted from/i }))
    const field = document.querySelector('input[type="date"]') as HTMLInputElement
    expect(field.value).toBe('2026-04-01')
    fireEvent.change(field, { target: { value: '2026-03-01' } })
    expect(await screen.findByText('Moving the start to Mar 1, 2026 brings back 1 person, 1 week and about $100.00 of hours with no report.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await vi.waitFor(() => expect(c.save).toHaveBeenCalledWith('2026-03-01'))
    await vi.waitFor(() => expect(document.querySelector('input[type="date"]')).toBeNull())
  })
})

describe('PayCountingStartShort', () => {
  it('says the day in four words with the day a door to Offsets, and is nothing when no day is set', () => {
    renderWithProviders(<PayCountingStartShort start="2026-04-01" canChange />)
    expect(document.querySelector('[data-pay-counting-start]')?.textContent).toBe('Counting pay from Apr 1, 2026')
    expect(screen.getByRole('link', { name: /Change the day pay is counted from, on Offsets/ }).getAttribute('href')).toBe('/people?tab=offsets')
    cleanup()
    renderWithProviders(<PayCountingStartShort start={null} canChange />)
    expect(document.querySelector('[data-pay-counting-start]')).toBeNull()
  })

  it('is plain bold for someone who cannot change the day', () => {
    renderWithProviders(<PayCountingStartShort start="2026-04-01" canChange={false} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(document.querySelector('[data-value="worked-out"]')?.textContent).toBe('Apr 1, 2026')
  })
})

/**
 * The day's press is drawn 24 px tall, the height of its line, and a phone reaches it over 44 px: every value's
 * press grows a 44 px touch area above and below its words (`ValuesInPlace.render.test.tsx` holds that rule). A
 * browser measures the drawn box, so this holds that nothing on the sentence takes the touch area away
 * (punch list #520, where the press measured 133 by 24 at 375 px and its reach 141 by 44).
 */
describe('the day pay is counted from, under a thumb', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')
  const own = css.split('\n').filter((l) => l.includes('.payCountingStart') && l.includes('{'))

  it('keeps the line’s height at a desk and leaves the phone’s 44 px touch area alone', () => {
    expect(own).toContain('.payCountingStart button.vipChange { min-height: 24px; }')
    for (const l of own) {
      expect(l).not.toContain('::after')
      expect(l).not.toContain('overflow')
    }
  })
})
