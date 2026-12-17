// @vitest-environment jsdom
/** The trade picker in the Bids header: what it draws, its keys, and what a pick tells the page. */
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { TradePicker } from './TradePicker'

const TRADES = [
  { id: 'p', name: 'Plumbing' },
  { id: 'e', name: 'Electrical' },
  { id: 'h', name: 'HVAC' },
]

afterEach(cleanup)

function Host({ onPick, trades = TRADES, start = 'p', off = false }: { onPick: (id: string) => void; trades?: typeof TRADES; start?: string; off?: boolean }) {
  const [id, setId] = useState(start)
  return (
    <>
      <TradePicker trades={trades} selectedId={id} off={off} onPick={(next) => { onPick(next); setId(next) }} />
      <button type="button">Elsewhere</button>
    </>
  )
}

const press = (name = 'Trade: Plumbing') => screen.getByRole('button', { name })
const rows = () => screen.getAllByRole('menuitemradio')
const menu = () => screen.queryByRole('menu', { name: 'Trade' })
const focused = () => document.activeElement as HTMLElement
const key = (k: string) => fireEvent.keyDown(focused(), { key: k })

describe('TradePicker', () => {
  it('closed, it is one button with the trade on screen, its icon beside its name', () => {
    render(<Host onPick={vi.fn()} />)
    expect(press().textContent).toBe('Plumbing')
    expect(press().querySelector('svg.lucide-droplets')).toBeTruthy()
    expect(press().getAttribute('aria-haspopup')).toBe('menu')
    expect(press().getAttribute('aria-expanded')).toBe('false')
    expect(menu()).toBeNull()
    expect(screen.queryByText('Electrical')).toBeNull()
  })

  it('a press opens every trade, each with its own icon and name, the one that is on marked and focused', () => {
    render(<Host onPick={vi.fn()} />)
    fireEvent.click(press())
    expect(press().getAttribute('aria-expanded')).toBe('true')
    expect(rows().map((r) => r.textContent)).toEqual(['Plumbing', 'Electrical', 'HVAC'])
    expect(rows().map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false'])
    expect(rows().map((r) => r.querySelector('svg')!.classList[1])).toEqual(['lucide-droplets', 'lucide-zap', 'lucide-fan'])
    expect(focused()).toBe(rows()[0])
  })

  it('picking another trade tells the page once, closes, and gives the button the focus', () => {
    const onPick = vi.fn()
    render(<Host onPick={onPick} />)
    fireEvent.click(press())
    fireEvent.click(rows()[2]!)
    expect(onPick.mock.calls).toEqual([['h']])
    expect(menu()).toBeNull()
    expect(focused()).toBe(press('Trade: HVAC'))
  })

  it('picking the trade that is already on closes and tells the page nothing', () => {
    const onPick = vi.fn()
    render(<Host onPick={onPick} />)
    fireEvent.click(press())
    fireEvent.click(rows()[0]!)
    expect(onPick).not.toHaveBeenCalled()
    expect(menu()).toBeNull()
  })

  it('the keys: an arrow opens it on the trade that is on, the arrows go round, Home and End jump', () => {
    render(<Host onPick={vi.fn()} start="e" />)
    press('Trade: Electrical').focus()
    key('ArrowDown')
    expect(focused().textContent).toBe('Electrical')
    key('ArrowDown')
    expect(focused().textContent).toBe('HVAC')
    key('ArrowDown')
    expect(focused().textContent).toBe('Plumbing')
    key('ArrowUp')
    expect(focused().textContent).toBe('HVAC')
    key('Home')
    expect(focused().textContent).toBe('Plumbing')
    key('End')
    expect(focused().textContent).toBe('HVAC')
  })

  it('Escape closes it, changes nothing, returns the focus and goes no further', () => {
    const onPick = vi.fn()
    const under = vi.fn()
    render(<div onKeyDown={under}><Host onPick={onPick} /></div>)
    fireEvent.click(press())
    key('ArrowDown')
    under.mockClear()
    key('Escape')
    expect(menu()).toBeNull()
    expect(focused()).toBe(press())
    expect(onPick).not.toHaveBeenCalled()
    expect(under).not.toHaveBeenCalled()
  })

  it('a press outside, a second press on the button and Tab each close it', () => {
    render(<Host onPick={vi.fn()} />)
    fireEvent.click(press())
    fireEvent.click(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(menu()).toBeNull()
    fireEvent.click(press())
    fireEvent.click(press())
    expect(menu()).toBeNull()
    fireEvent.click(press())
    key('Tab')
    expect(menu()).toBeNull()
  })

  it('a person with one trade reads a plain label with nothing to press', () => {
    render(<Host onPick={vi.fn()} trades={TRADES.slice(1, 2)} start="e" />)
    expect(screen.getByRole('group', { name: 'Trade: Electrical' }).querySelector('svg.lucide-zap')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Trade|Electrical/ })).toBeNull()
  })

  it('on Builder Review it is off and does not open, and turning it off shuts an open menu', () => {
    const { rerender } = render(<Host onPick={vi.fn()} />)
    fireEvent.click(press())
    rerender(<Host onPick={vi.fn()} off />)
    expect(menu()).toBeNull()
    expect((press() as HTMLButtonElement).disabled).toBe(true)
  })

  it('a trade with no icon of its own still draws one', () => {
    render(<Host onPick={vi.fn()} trades={[...TRADES, { id: 'f', name: 'Fire sprinkler' }]} />)
    fireEvent.click(press())
    expect(rows()[3]!.querySelector('svg.lucide-hammer')).toBeTruthy()
  })
})
