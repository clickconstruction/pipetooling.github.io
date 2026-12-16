// @vitest-environment jsdom
/**
 * Punch list #461, step 2: the paper a customer sees. The window draws each part with its count and our price,
 * tells the office over the paper what it holds back, and Print prints the page and keeps its copy. Every name,
 * count and price here is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { OurPricePaper } from '../../lib/materials/ourPricePaper'
import OurPricePaperModal from './OurPricePaperModal'

const paper: OurPricePaper = {
  lines: [
    { key: 'a', name: 'Copper tee', pieces: 300, ourPrice: 1962 },
    { key: 'b', name: 'Wax ring', pieces: 7, ourPrice: 7.04 },
  ],
  total: 1969.04,
  pieces: 307,
  held: { noPriceRows: 1, noPricePieces: 5, leftOutRows: 1 },
}

afterEach(cleanup)

function open(over: Partial<Parameters<typeof OurPricePaperModal>[0]> = {}) {
  const print = vi.fn(() => true)
  const onClose = vi.fn()
  renderWithProviders(<OurPricePaperModal site={{ id: 'dev1', name: 'ZZ Test Site' }} paper={paper} blocked={null} todayYmd="2026-12-02" onClose={onClose} print={print} {...over} />)
  return { print, onClose, win: screen.getByRole('dialog', { name: 'Materials on site at our price' }) }
}

describe('OurPricePaperModal — the paper a customer sees', () => {
  it('draws each part with its count and our price, and the total', () => {
    const { win } = open()
    const sheet = within(win).getByTestId('our-price-paper')
    const lines = within(sheet).getAllByTestId('our-price-line')
    expect(lines.map((l) => l.textContent)).toEqual(['Copper tee300$1,962.00', 'Wax ring7$7.04'])
    expect(within(sheet).getByTestId('our-price-total').textContent).toBe('$1,969.04')
    expect(sheet.textContent).toContain('ZZ Test Site')
    expect(sheet.textContent).toContain('2 parts · 307 pieces')
    expect(sheet.textContent).toContain('As of December 2, 2026.')
    // A paper has no theme: it is light on a dark screen too.
    expect(sheet.getAttribute('data-theme')).toBe('light')
  })

  it('tells the office what is held back, over the paper and never on it', () => {
    const { win } = open()
    const held = within(win).getByTestId('our-price-held')
    expect(held.textContent).toMatch(/1 part has no price yet/)
    expect(held.textContent).toMatch(/1 row was set aside as not a part/)
    const sheet = within(win).getByTestId('our-price-paper')
    expect(sheet.contains(held)).toBe(false)
    expect(sheet.textContent).not.toMatch(/no price|set aside|cost|multipl|Worth/i)
  })

  it('Print prints the page and keeps its copy, filed under the site', () => {
    const { win, print } = open()
    fireEvent.click(within(win).getByTestId('our-price-print'))
    expect(print).toHaveBeenCalledTimes(1)
    const [html, filing] = print.mock.calls[0] as unknown as [string, { kind: string; title: string; source: { table: string; id: string } }]
    expect(html).toContain('<h1>Materials on site at our price</h1>')
    expect(html).toContain('Total at our price')
    expect(html).not.toMatch(/no price yet|set aside/)
    expect(filing).toEqual({ kind: 'materials_our_price', title: 'Materials on site at our price, ZZ Test Site', source: { table: 'developments', id: 'dev1' } })
    expect(within(win).getByTestId('our-price-printed').textContent).toMatch(/A copy is kept in Documents/)
  })

  it('a blocked print window is said, and nothing is claimed kept', () => {
    const print = vi.fn(() => false)
    const { win } = open({ print })
    fireEvent.click(within(win).getByTestId('our-price-print'))
    expect(within(win).getByTestId('our-price-printed').textContent).toMatch(/did not open/)
  })

  it('with no paper the window says why, and Print is dead', () => {
    const { win, print } = open({ paper: null, blocked: 'Set the multiplier on the Ledger value tile first. This paper is drawn from it.' })
    expect(within(win).getByTestId('our-price-blocked').textContent).toMatch(/Set the multiplier/)
    const press = within(win).getByTestId('our-price-print') as HTMLButtonElement
    expect(press.disabled).toBe(true)
    fireEvent.click(press)
    expect(print).not.toHaveBeenCalled()
    expect(within(win).queryByTestId('our-price-paper')).toBeNull()
  })

  it('Close and a press on the backdrop close the window', () => {
    const { win, onClose } = open()
    fireEvent.click(within(win).getByRole('button', { name: 'Close' }))
    fireEvent.click(win.parentElement!)
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
