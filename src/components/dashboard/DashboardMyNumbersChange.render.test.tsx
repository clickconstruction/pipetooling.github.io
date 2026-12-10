// @vitest-environment jsdom
/**
 * Render smoke for My numbers' Change sheet (punch list #506, PR 3): the role's own short list is first, each number
 * says whether it is on, one press adds or takes off, and with six on a number that is off says why Add is dead.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

import { DashboardMyNumbersChange } from './DashboardMyNumbersChange'
import { MY_NUMBERS, MY_NUMBERS_WORDS, myNumberPickKey, myNumbersSheet, type MyNumberKey, type MyNumbersViewer } from '../../lib/dashboard/myNumbers'
import { renderWithProviders } from '../../test/renderSmokeMocks'

const owner: MyNumbersViewer = { role: 'master_technician', payApproved: true }
const on = (...keys: MyNumberKey[]) => keys.map((k) => ({ button_key: myNumberPickKey(k), visible: true }))
const row = (key: string) => document.querySelector<HTMLElement>(`[data-my-number-row="${key}"]`)

function draw(sheet: ReturnType<typeof myNumbersSheet>, over: { busyKey?: MyNumberKey | null; problem?: string | null; under?: string } = {}) {
  const pressed = { add: [] as string[], takeOff: [] as string[], closed: 0 }
  renderWithProviders(
    <DashboardMyNumbersChange
      sheet={sheet}
      busyKey={over.busyKey ?? null}
      problem={over.problem ?? null}
      onAdd={(k) => pressed.add.push(k)}
      onTakeOff={(k) => pressed.takeOff.push(k)}
      onClose={() => (pressed.closed += 1)}
      {...(over.under ? { under: over.under } : {})}
    />,
  )
  return pressed
}

describe('My numbers, the Change sheet', () => {
  it('draws the role’s short list first with what is on, and the count', () => {
    draw(myNumbersSheet({ role: 'estimator' }, []))
    expect(screen.getByRole('heading', { name: MY_NUMBERS_WORDS.suggested })).toBeTruthy()
    expect(screen.getByRole('heading', { name: MY_NUMBERS_WORDS.rest })).toBeTruthy()
    expect(document.querySelector('[data-my-numbers-count]')?.textContent).toBe('3 of 6')
    expect(row('bids-sent')?.dataset.myNumberOn).toBe('yes')
    expect(row('done-as-planned')?.dataset.myNumberOn).toBe('no')
    // A number the seat does not open is not on the sheet.
    expect(row('ready-to-bill')).toBeNull()
    expect(row('field-contribution')).toBeNull()
  })

  it('one press adds a number, and one takes a number off', () => {
    const pressed = draw(myNumbersSheet(owner, []))
    fireEvent.click(document.querySelector('[data-my-number-add="jobs-working"]')!)
    fireEvent.click(document.querySelector('[data-my-number-take-off="crew-in-use"]')!)
    expect(pressed).toMatchObject({ add: ['jobs-working'], takeOff: ['crew-in-use'] })
  })

  it('with six on, Add is dead and says why', () => {
    const pressed = draw(myNumbersSheet(owner, on(...MY_NUMBERS.slice(0, 6).map((n) => n.key))))
    const off = MY_NUMBERS.slice(6).map((n) => n.key)
    expect(off.length).toBeGreaterThan(0)
    for (const key of off) {
      const add = document.querySelector<HTMLButtonElement>(`[data-my-number-add="${key}"]`)!
      expect(add.disabled).toBe(true)
      expect(row(key)?.querySelector('[data-my-number-held]')?.textContent).toBe(MY_NUMBERS_WORDS.full)
      fireEvent.click(add)
    }
    expect(pressed.add).toEqual([])
    // Taking one off is still a live press.
    expect(document.querySelector<HTMLButtonElement>('[data-my-number-take-off="ready-to-bill"]')!.disabled).toBe(false)
  })

  it('holds every press while one saves, and says why a save failed', () => {
    const pressed = draw(myNumbersSheet(owner, []), { busyKey: 'jobs-working', problem: `${MY_NUMBERS_WORDS.saveFailed} No signal.` })
    expect(screen.getByRole('alert').textContent).toBe(`${MY_NUMBERS_WORDS.saveFailed} No signal.`)
    expect(document.querySelector<HTMLButtonElement>('[data-my-number-add="jobs-working"]')!.textContent).toBe('Saving…')
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-my-number-add], [data-my-number-take-off], [data-my-numbers-done]')) expect(b.disabled).toBe(true)
    expect(pressed.closed).toBe(0)
  })

  it('a person with nothing on may add any of them', () => {
    draw(myNumbersSheet(owner, [{ button_key: myNumberPickKey('jobs-working'), visible: false }]))
    expect(document.querySelector('[data-my-numbers-count]')?.textContent).toBe('0 of 6')
    expect(document.querySelectorAll('[data-my-number-take-off]').length).toBe(0)
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-my-number-add]')) expect(b.disabled).toBe(false)
  })

  it('its first line names the list of the page it opened over', () => {
    draw(myNumbersSheet(owner, []))
    expect(document.querySelector('[data-my-numbers-hint]')?.textContent).toBe('Keep up to 6 numbers under Needs you. Each one opens the page it comes from.')
  })

  it('over the short Dashboard the line says Waiting on you, that page’s list', () => {
    draw(myNumbersSheet(owner, []), { under: 'Waiting on you' })
    const line = document.querySelector('[data-my-numbers-hint]')?.textContent ?? ''
    expect(line).toBe('Keep up to 6 numbers under Waiting on you. Each one opens the page it comes from.')
    expect(line.includes('Needs you')).toBe(false)
  })

  it('Done closes the sheet', () => {
    const pressed = draw(myNumbersSheet(owner, []))
    fireEvent.click(document.querySelector('[data-my-numbers-done]')!)
    expect(pressed.closed).toBe(1)
  })
})
