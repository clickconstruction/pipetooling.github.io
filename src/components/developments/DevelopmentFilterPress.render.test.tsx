// @vitest-environment jsdom
/**
 * The development filter's press and its drawn menu (`to-dos/development-filter/mockup.html`, option A):
 * the grey house, the chip with its ×, the hollow house for the records with no development, the menu's
 * rows with their counts, the foot's two doors, the search box from eight developments, and the keys.
 * Made-up developments.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEVELOPMENT_FILTER_NONE, type DevelopmentFilterRecord } from '../../lib/developments/developmentFilterMenu'
import { DevelopmentFilterPress, type DevelopmentFilterPressProps } from './DevelopmentFilterPress'

afterEach(cleanup)

const inDev = (id: string, name: string, n = 1): DevelopmentFilterRecord[] => Array.from({ length: n }, () => ({ development: { id, name } }))
const loose = (n: number): DevelopmentFilterRecord[] => Array.from({ length: n }, () => ({ development: null }))

/** One real development, one ZZ test one, and three bids in none. */
const SMALL = [...inDev('harlow', 'Harlow Ranch', 2), ...inDev('zz', 'ZZ Test development'), ...loose(3)]
const NAMES = ['Tallgrass Estates', 'Cedar Bend Lofts', 'Harlow Ranch', 'Quarry Hill', 'Old Mill Row', 'Sagemoor Phase 2', 'Ridgeway Flats', 'Larkspur Crossing']
const LONG = [...NAMES.flatMap((name, i) => inDev(`d${i}`, name)), ...loose(2)]

function renderPress(over: Partial<DevelopmentFilterPressProps> = {}) {
  const onChange = vi.fn()
  render(<DevelopmentFilterPress records={SMALL} filter="" onChange={onChange} noun={{ one: 'bid', many: 'bids' }} {...over} />)
  return onChange
}
const house = () => screen.getByRole('button', { name: /^Filter by development/ })
const row = (name: RegExp | string) => screen.getByRole('menuitemradio', { name })

describe('DevelopmentFilterPress, closed', () => {
  it('nothing picked: a house alone, named for a hover and a screen reader, with no ×', () => {
    renderPress()
    expect(house().getAttribute('aria-label')).toBe('Filter by development')
    expect(house().getAttribute('title')).toBe('Filter by development')
    expect(house().textContent).toBe('')
    expect(house().getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: 'Show all developments' })).toBeNull()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('one picked: the chip reads the name, and its × shows every record again in one press', () => {
    const onChange = renderPress({ filter: 'harlow' })
    expect(house().textContent).toBe('Harlow Ranch')
    expect(house().getAttribute('aria-label')).toBe('Filter by development: Harlow Ranch')
    fireEvent.click(screen.getByRole('button', { name: 'Show all developments' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('no development set: the same chip with its words, short on a narrow phone line and whole to a screen reader', () => {
    renderPress({ filter: DEVELOPMENT_FILTER_NONE })
    expect(house().textContent).toBe('No development set')
    cleanup()
    renderPress({ filter: DEVELOPMENT_FILTER_NONE, phone: true, narrow: true })
    expect(house().textContent).toBe('None set')
    expect(house().getAttribute('aria-label')).toBe('Filter by development: No development set')
  })

  it('a pick the board no longer holds still reads as a filter that can be cleared', () => {
    const onChange = renderPress({ filter: 'gone' })
    expect(house().textContent).toBe('Development')
    fireEvent.click(screen.getByRole('button', { name: 'Show all developments' }))
    expect(onChange).toHaveBeenCalledWith('')
  })
})

describe('DevelopmentFilterPress, the menu', () => {
  it('opens on a press with a count on every row, the tick on All developments and the ZZ one last', () => {
    renderPress()
    fireEvent.click(house())
    expect(house().getAttribute('aria-expanded')).toBe('true')
    const rows = screen.getAllByRole('menuitemradio')
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['All developments, 6 bids', 'Harlow Ranch, 2 bids', 'ZZ Test development, 1 bid', 'No development set, 3 bids'])
    expect(rows.map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false', 'false'])
    expect(row(/^ZZ Test development/).textContent).toContain('test')
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('a pick sets the filter and closes the menu; the pick already on changes nothing', () => {
    const onChange = renderPress()
    fireEvent.click(house())
    fireEvent.click(row(/^Harlow Ranch/))
    expect(onChange).toHaveBeenCalledWith('harlow')
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(house())
    fireEvent.click(row(/^All developments/))
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('No development set picks the records with none', () => {
    const onChange = renderPress()
    fireEvent.click(house())
    fireEvent.click(row(/^No development set/))
    expect(onChange).toHaveBeenCalledWith(DEVELOPMENT_FILTER_NONE)
  })

  it('the chip’s name opens the menu with its own row ticked', () => {
    renderPress({ filter: 'harlow' })
    fireEvent.click(house())
    expect(row(/^Harlow Ranch/).getAttribute('aria-checked')).toBe('true')
    expect(row(/^All developments/).getAttribute('aria-checked')).toBe('false')
  })

  it('a press anywhere else closes it', () => {
    renderPress()
    fireEvent.click(house())
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('draws rows a thumb can take on a phone', () => {
    renderPress({ phone: true })
    fireEvent.click(house())
    expect(row(/^Harlow Ranch/).style.minHeight).toBe('44px')
    cleanup()
    renderPress()
    fireEvent.click(house())
    expect(row(/^Harlow Ranch/).style.minHeight).toBe('36px')
  })
})

describe('DevelopmentFilterPress, the foot', () => {
  it('has no doors unless the host passes them', () => {
    renderPress({ filter: 'harlow' })
    fireEvent.click(house())
    expect(screen.queryAllByRole('menuitem')).toEqual([])
  })

  it('opens the picked development, and offers that door only while one is picked', () => {
    const onOpen = vi.fn()
    renderPress({ filter: 'harlow', onOpen })
    fireEvent.click(house())
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open Harlow Ranch' }))
    expect(onOpen).toHaveBeenCalledWith({ id: 'harlow', name: 'Harlow Ranch' })
    expect(screen.queryByRole('menu')).toBeNull()
    cleanup()
    renderPress({ onOpen })
    fireEvent.click(house())
    expect(screen.queryByRole('menuitem', { name: /^Open/ })).toBeNull()
    cleanup()
    renderPress({ filter: DEVELOPMENT_FILTER_NONE, onOpen })
    fireEvent.click(house())
    expect(screen.queryByRole('menuitem', { name: /^Open/ })).toBeNull()
  })

  it('opens the list in Settings for someone who may manage it', () => {
    const onManage = vi.fn()
    renderPress({ onManage })
    fireEvent.click(house())
    fireEvent.click(screen.getByRole('menuitem', { name: 'Manage developments' }))
    expect(onManage).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('DevelopmentFilterPress, the keys', () => {
  it('↓ on the press opens the menu on the ticked row; ↓ and Enter pick the next', () => {
    const onChange = renderPress()
    fireEvent.keyDown(house(), { key: 'ArrowDown' })
    const menu = screen.getByRole('menu')
    expect(document.activeElement).toBe(menu)
    expect(row(/^All developments/).hasAttribute('data-lit')).toBe(true)
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(row(/^Harlow Ranch/).hasAttribute('data-lit')).toBe(true)
    expect(menu.getAttribute('aria-activedescendant')).toBe(row(/^Harlow Ranch/).id)
    fireEvent.keyDown(menu, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith('harlow')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(house())
  })

  it('the house keeps the focus when a pick turns it into a chip, and when the × turns it back', () => {
    function Board() {
      const [filter, setFilter] = useState('')
      return <DevelopmentFilterPress records={SMALL} filter={filter} onChange={setFilter} noun={{ one: 'bid', many: 'bids' }} />
    }
    render(<Board />)
    const before = house()
    fireEvent.keyDown(before, { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Enter' })
    expect(house().textContent).toBe('Harlow Ranch')
    expect(house()).toBe(before)
    expect(document.activeElement).toBe(house())
    fireEvent.click(screen.getByRole('button', { name: 'Show all developments' }))
    expect(house()).toBe(before)
    expect(house().textContent).toBe('')
  })

  it('opens lit on the pick, End reaches the foot and Home the top', () => {
    const onManage = vi.fn()
    renderPress({ filter: 'zz', onManage, onOpen: vi.fn() })
    fireEvent.click(house())
    const menu = screen.getByRole('menu')
    expect(row(/^ZZ Test development/).hasAttribute('data-lit')).toBe(true)
    fireEvent.keyDown(menu, { key: 'End' })
    expect(screen.getByRole('menuitem', { name: 'Manage developments' }).hasAttribute('data-lit')).toBe(true)
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    expect(screen.getByRole('menuitem', { name: 'Open ZZ Test development' }).hasAttribute('data-lit')).toBe(true)
    fireEvent.keyDown(menu, { key: 'Home' })
    expect(row(/^All developments/).hasAttribute('data-lit')).toBe(true)
    fireEvent.keyDown(menu, { key: 'End' })
    fireEvent.keyDown(menu, { key: ' ' })
    expect(onManage).toHaveBeenCalledTimes(1)
  })

  it('Escape closes it, changes nothing, hands the focus back and stops at the menu', () => {
    const onChange = renderPress()
    const boardEscape = vi.fn()
    const listen = (e: KeyboardEvent) => {
      if (e.key === 'Escape') boardEscape()
    }
    document.addEventListener('keydown', listen)
    try {
      fireEvent.click(house())
      fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' })
      fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
      expect(screen.queryByRole('menu')).toBeNull()
      expect(onChange).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(house())
      expect(boardEscape).not.toHaveBeenCalled()
    } finally {
      document.removeEventListener('keydown', listen)
    }
  })
})

describe('DevelopmentFilterPress, the round shape of the Pipeline’s bar', () => {
  const box = () => house().parentElement as HTMLElement

  it('is a round button the size of the bar’s own, and a pill with a pick', () => {
    renderPress({ shape: 'round' })
    expect(box().style.borderRadius).toBe('999px')
    expect(box().style.height).toBe('2.1rem')
    expect(box().style.minWidth).toBe('2.1rem')
    cleanup()
    renderPress({ shape: 'round', filter: 'harlow' })
    expect(box().style.borderRadius).toBe('999px')
    expect(box().style.height).toBe('26px')
    expect(house().textContent).toBe('Harlow Ranch')
    expect(screen.getByRole('button', { name: 'Show all developments' })).toBeTruthy()
  })

  it('the square shape stays the Bid Board’s 36 px box', () => {
    renderPress()
    expect(box().style.borderRadius).toBe('4px')
    expect(box().style.height).toBe('36px')
  })

  it('takes a thumb on a phone in both shapes: the pad reaches 44 px from what is drawn', () => {
    const pad = () => house().querySelector('span[aria-hidden]:last-child') as HTMLElement
    renderPress({ phone: true })
    expect(pad().style.inset).toBe('-4px 0')
    cleanup()
    renderPress({ phone: true, shape: 'round' })
    expect(pad().style.inset).toBe('-5px 0')
    cleanup()
    renderPress({ phone: true, shape: 'round', filter: 'harlow' })
    expect(pad().style.inset).toBe('-9px 0')
  })
})

describe('DevelopmentFilterPress, a board still reading its rows', () => {
  it('draws … for every count and names a row by its words alone', () => {
    renderPress({ counting: true })
    fireEvent.click(house())
    expect(screen.getAllByRole('menuitemradio').map((r) => r.getAttribute('aria-label'))).toEqual(['All developments', 'Harlow Ranch', 'ZZ Test development', 'No development set'])
    expect(row('Harlow Ranch').textContent).toBe('Harlow Ranch…')
  })

  it('tells the host when the menu opens and closes', () => {
    const onOpenChange = vi.fn()
    renderPress({ onOpenChange })
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    fireEvent.click(house())
    expect(onOpenChange).toHaveBeenLastCalledWith(true)
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
  })
})

describe('DevelopmentFilterPress, the search box', () => {
  it('appears from eight developments, takes the keys at a desk and narrows the list as it is typed in', () => {
    const onChange = renderPress({ records: LONG })
    fireEvent.click(house())
    const box = screen.getByRole('textbox', { name: 'Find a development…' })
    expect(document.activeElement).toBe(box)
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(NAMES.length + 2)
    fireEvent.change(box, { target: { value: 'ranch' } })
    expect(screen.getAllByRole('menuitemradio').map((r) => r.getAttribute('aria-label'))).toEqual(['All developments, 10 bids', 'Harlow Ranch, 1 bid', 'No development set, 2 bids'])
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith('d2')
  })

  it('waits for a tap on a phone, so the keyboard does not cover the list', () => {
    renderPress({ records: LONG, phone: true })
    fireEvent.click(house())
    expect(document.activeElement).toBe(screen.getByRole('menu'))
  })

  it('says when no development matches, picks nothing on Enter, and offers the way back', () => {
    const onChange = renderPress({ records: LONG })
    fireEvent.click(house())
    const box = screen.getByRole('textbox', { name: 'Find a development…' })
    fireEvent.change(box, { target: { value: 'zebra' } })
    expect(screen.getByText('No developments match ‘zebra’.')).toBeTruthy()
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(NAMES.length + 2)
  })
})
