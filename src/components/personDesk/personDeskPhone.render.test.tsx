// @vitest-environment jsdom
/**
 * A person's sheet on a phone (finding 583): the chip that holds a paper's name wraps inside its column, and each
 * link the sheet draws as a button wears the mark that stands it 44 px tall. jsdom lays nothing out, so this holds
 * the styles and the marks; the simulator's measure on a bench proves the fit.
 */
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Chip, DESK_LINK_PRESS, DESK_PICK_FITS } from './personDeskShared'

afterEach(() => cleanup())

const LONG = 'ZZ Test subcontractor master services agreement and site rules, revision 4'

describe('a chip that holds a paper’s name (finding 583)', () => {
  it('wraps inside its column when asked to: it never widens the row it stands in', () => {
    render(<Chip tone="green" wrap>{LONG}</Chip>)
    const chip = screen.getByText(LONG)
    expect(chip.style.whiteSpace).toBe('normal')
    expect(chip.style.maxWidth).toBe('100%')
    expect(chip.style.overflowWrap).toBe('anywhere')
    expect(parseFloat(chip.style.minWidth)).toBe(0)
  })

  it('every other chip stays on one line, as it was', () => {
    render(<Chip tone="green">signed</Chip>)
    const chip = screen.getByText('signed')
    expect(chip.style.whiteSpace).toBe('nowrap')
    expect(chip.style.maxWidth).toBe('')
  })

  it('the Paperwork card’s On file row asks for it', () => {
    const src = readFileSync('src/components/personDesk/sections/PersonDeskPaperworkSection.tsx', 'utf8')
    expect(src).toContain('<Chip key={l.id} tone={TONE[l.state]} title={l.detail} wrap>')
  })
})

describe('a pick box in a sheet’s row (finding 662)', () => {
  it('takes its column’s width at most, and may shrink under its longest choice', () => {
    expect(DESK_PICK_FITS).toEqual({ maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' })
  })

  it('the Paperwork card’s Add a packet… pick wears it', () => {
    const src = readFileSync('src/components/personDesk/sections/PersonDeskPaperworkSection.tsx', 'utf8')
    expect(src).toContain(`style={{ fontSize: '0.8125rem', padding: '0.1rem 0.3rem', ...DESK_PICK_FITS }} aria-label="Packet to assign">`)
  })
})

describe('the sheet’s links drawn as buttons (finding 583)', () => {
  it('the mark is the one the sheet’s phone rule reads', () => {
    expect(DESK_LINK_PRESS).toEqual({ 'data-desk-press': '' })
  })

  it('each such link in the sheet’s sections and its head wears the mark', () => {
    const files = ['sections/PersonDeskFieldSection', 'sections/PersonDeskPaperworkSection', 'sections/PersonDeskHoursSection', 'sections/PersonDeskRecordsSection', 'sections/PersonDeskPaySection', 'PersonDeskHeader']
    let marked = 0
    for (const file of files) {
      const src = readFileSync(`src/components/personDesk/${file}.tsx`, 'utf8')
      // A link styled with the sheet's press style and no mark is the fault: it stays 26 px on a phone.
      // A router link is a link too: the simulator found **Logbook** 26.5 px tall, a `<Link to=…>` the first build missed.
      const bare = src.match(/<(?:a href|Link to)=[^\n]*? style=\{\{ \.\.\.(?:BTN[A-Z_]*|HEAD_PRESS), textDecoration: 'none' \}\}/g)?.filter((tag) => !tag.includes('{...DESK_LINK_PRESS}')) ?? []
      expect(bare, file).toEqual([])
      marked += src.split('{...DESK_LINK_PRESS}').length - 1
    }
    expect(marked).toBe(11)
  })
})
