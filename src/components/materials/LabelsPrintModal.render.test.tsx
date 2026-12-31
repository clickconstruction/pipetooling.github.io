// @vitest-environment jsdom
/**
 * Render smoke for Print labels (punch list #294, v2.6801): the sheet per box as before; Tape draws one strip per box at
 * the tape's size with the press counting them; a chip leaves a box out; the format and the width are remembered; the
 * CSV press hands a file to the download.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import LabelsPrintModal from './LabelsPrintModal'
import type { Container, ContainerLine } from '../../lib/materials/onSite'

vi.mock('../../lib/materials/photoShare', () => ({ downloadFile: vi.fn() }))
import { downloadFile } from '../../lib/materials/photoShare'

const A1 = '1a2b3c4d-0000-4000-8000-000000009003'
const B3 = '4f2a9c18-0000-4000-8000-000000000003'
const container = (id: string, label: string, kind: Container['kind'], extra: Partial<Container> = {}): Container => ({ id, jobId: 'j1', label, kind, where: '', locationId: null, lat: null, lng: null, retiredAt: null, createdAt: '2026-11-01T00:00:00Z', ...extra })
const containers = [container(A1, 'A1', 'cage', { locationId: 'p1' }), container(B3, 'B3', 'cage', { where: 'by the north stair' })]
const lines: ContainerLine[] = [{ containerId: A1, partKey: 'text:3/4" copper 90', partId: null, partName: '3/4" copper 90', manufacturer: 'Mueller', onHand: 42, lastTouchedAt: null, lastTouchedBy: null, lastCountAt: null, lastCountBy: null, lastCountDiff: null, cannotFindSinceCount: 0 }]
const places = [{ id: 'p1', name: 'Level 2' }]

function setup(only: string | null = null) {
  const print = vi.fn()
  renderWithProviders(<LabelsPrintModal jobLabel="Oak Hollow Apartments Building C" containers={containers} lines={lines} places={places} only={only} onClose={() => {}} print={print} />)
  return { print }
}

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('LabelsPrintModal', () => {
  it('opens on the sheets, one per box, with the dashed code and the press counting them', () => {
    const { print } = setup()
    expect(screen.getAllByTestId('labels-sheet')).toHaveLength(2)
    expect(screen.getAllByTestId('labels-sheet')[0]!.textContent).toContain('1A2B-3C4D')
    expect(screen.getByTestId('labels-print').textContent).toBe('Print 2 labels')
    fireEvent.click(screen.getByTestId('labels-print'))
    expect(print).toHaveBeenCalledTimes(1)
  })

  it('repeats the right identity on every sheet and restores one preview per box after printing', () => {
    const parts = Array.from({ length: 46 }, (_, i) => ({ ...lines[0]!, partKey: 'part-' + i, partName: 'Elbow ' + i }))
    const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const rows = this.querySelectorAll('tbody tr').length
      return { height: this.tagName === 'TR' ? 30 : 210 + rows * 30 } as DOMRect
    })
    try {
      renderWithProviders(<LabelsPrintModal jobLabel="Bluebird Court" containers={containers} lines={parts} places={places} only={null} onClose={() => {}} />)
      const preview = screen.getAllByTestId('labels-sheet').map(s => s.innerHTML)
      for (let pass = 0; pass < 2; pass++) {
        fireEvent(window, new Event('beforeprint'))
        const sheets = screen.getAllByTestId('labels-sheet')
        expect(sheets).toHaveLength(3)
        expect(sheets.map(s => s.querySelector('th')?.textContent)).toEqual(['In this cage · Sheet 1 of 2', 'In this cage · Sheet 2 of 2', 'In this cage'])
        expect(sheets.map(s => s.querySelector('svg')?.nextElementSibling?.textContent)).toEqual(['1A2B-3C4D', '1A2B-3C4D', '4F2A-9C18'])
        expect(sheets.flatMap(s => Array.from(s.querySelectorAll('tbody tr')).map(tr => tr.firstChild?.textContent?.split(' · ')[0]).filter(Boolean))).toEqual(parts.map(p => p.partName))
        expect(document.querySelector('.on-site-label-measure')).toBeNull()
      }
      fireEvent(window, new Event('afterprint'))
      expect(screen.getAllByTestId('labels-sheet').map(s => s.innerHTML)).toEqual(preview)
    } finally {
      measure.mockRestore()
    }
  })

  describe('paper print events', () => {
    const before = () => fireEvent(window, new Event('beforeprint'))
    const after = () => fireEvent(window, new Event('afterprint'))
    const button = () => screen.getByTestId('labels-print') as HTMLButtonElement
    const picked = () => screen.getAllByTestId('labels-pick').map(p => p.getAttribute('aria-pressed'))
    const codes = () => screen.queryAllByTestId('labels-sheet').map(s => s.querySelector('svg')?.nextElementSibling?.textContent)

    // A1 has one part. B3 has an empty grid. Vary their fit independently, even after the window opens.
    function paper(part = false, heading = false, boxes = containers) {
      const held = { part, heading }
      const print = vi.fn()
      const mark = vi.fn()
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const height = (row: Element) => held.part && row.textContent?.includes('Mueller') ? 751 : 30
        if (this.tagName === 'TR') return { height: height(this) } as DOMRect
        const top = held.heading && this.querySelector('svg')?.nextElementSibling?.textContent === '4F2A-9C18' ? 980 : 210
        return { height: top + Array.from(this.querySelectorAll('tbody tr')).reduce((sum, row) => sum + height(row), 0) } as DOMRect
      })
      const draw = () => (
        <LabelsPrintModal jobLabel="Bluebird Court"
          containers={boxes.map(c => c.id === B3 && held.heading ? { ...c, where: 'Long location' } : { ...c })}
          lines={lines.map(l => held.part ? { ...l, partName: 'Long part' } : { ...l })}
          places={[...places]} only={null} onClose={() => {}} print={print} mark={mark} />
      )
      const view = renderWithProviders(draw())
      return { print, mark, held, refresh: () => view.rerender(draw()) }
    }
    afterEach(() => { vi.restoreAllMocks() })

    it('rechecks late changes and prints each newly ready box only once over two partial retries', () => {
      const C5 = 'abcd1234-0000-4000-8000-000000000005'
      const { print, mark, held, refresh } = paper(false, false, [...containers, container(C5, 'C5', 'box')])
      fireEvent.click(button())
      held.part = true
      held.heading = true
      for (let pass = 0; pass < 2; pass++) {
        before()
        expect(codes()).toEqual(['ABCD-1234'])
      }
      expect(mark).not.toHaveBeenCalled()
      after()
      after()
      expect(mark.mock.calls).toEqual([[[C5], expect.any(String)]])
      expect(picked()).toEqual(['true', 'true', 'false'])
      expect(button().disabled).toBe(true)
      fireEvent.click(button())
      expect(print).toHaveBeenCalledTimes(1)
      held.part = false
      refresh()
      expect(button().textContent).toMatch(/1 label.*1 held/)
      expect(screen.getByTestId('labels-held').querySelector('strong')?.textContent).toBe('1 held. Check these labels before trying again.')
      fireEvent.click(button())
      before()
      expect(codes()).toEqual(['1A2B-3C4D'])
      after()
      expect(picked()).toEqual(['false', 'true', 'false'])
      expect(screen.getByTestId('labels-held-item').textContent).toContain('4F2A-9C18')
      held.heading = false
      refresh()
      expect(screen.queryByTestId('labels-held')).toBeNull()
      fireEvent.click(button())
      before()
      expect(codes()).toEqual(['4F2A-9C18'])
      after()
      expect(print).toHaveBeenCalledTimes(3)
      expect(mark.mock.calls).toEqual([C5, A1, B3].map(id => [[id], expect.any(String)]))
    })

    it('keeps an unchanged run across a parent render but never marks a direct browser print', () => {
      const { print, mark, refresh } = paper()
      before()
      after()
      expect(mark).not.toHaveBeenCalled()
      expect(print).not.toHaveBeenCalled()
      expect(picked()).toEqual(['true', 'true'])
      fireEvent.click(button())
      before()
      refresh()
      expect(codes()).toEqual(['1A2B-3C4D', '4F2A-9C18'])
      after()
      after()
      expect(print).toHaveBeenCalledTimes(1)
      expect(mark.mock.calls).toEqual([[[A1, B3], expect.any(String)]])
    })

    it('lists every hold, disables the press and gives a shortcut only a warning when nothing fits', () => {
      const { print, mark } = paper(true, true)
      expect(screen.getByTestId('labels-held').querySelector('strong')?.textContent).toBe('No labels ready. Shorten the text noted below and try again. 2 held.')
      expect(button().textContent).toMatch(/0 labels.*2 held/)
      expect(screen.queryByTestId('labels-mark-said')).toBeNull()
      const reasons = screen.getAllByTestId('labels-held-item').map(i => i.textContent)
      expect(reasons).toHaveLength(2)
      expect(reasons[0]).toMatch(/1A2B-3C4D.*part 1/i)
      expect(reasons[1]).toMatch(/4F2A-9C18.*heading/i)
      expect(button().disabled).toBe(true)
      fireEvent.click(button())
      before()
      expect(codes()).toEqual([])
      expect(document.querySelector('.on-site-labels-warning')?.textContent).toBeTruthy()
      after()
      expect(picked()).toEqual(['true', 'true'])
      expect(print).not.toHaveBeenCalled()
      expect(mark).not.toHaveBeenCalled()
    })

    it('keeps a cancelled partial run recoverable without reporting physical success', () => {
      const { print, mark } = paper(true)
      fireEvent.click(button())
      before()
      // Native cancellation emits the same close event as printing. Let the person undo the mark.
      after()
      expect(screen.getByTestId('labels-paper-note').textContent).toMatch(/Check the paper.*again/)
      expect(screen.getByTestId('labels-marked').textContent).toContain('Did they not print?')
      fireEvent.click(screen.getByTestId('labels-mark-off'))
      expect(mark.mock.calls).toEqual([[[B3], expect.any(String)], [[B3], null]])
      fireEvent.click(screen.getAllByTestId('labels-pick')[1]!)
      expect(picked()).toEqual(['true', 'true'])
      expect(button().disabled).toBe(false)
      expect(print).toHaveBeenCalledTimes(1)
    })

    it('cancels every pending mark when no label still fits at the last measurement', () => {
      const { mark, held } = paper()
      fireEvent.click(button())
      held.part = true
      held.heading = true
      before()
      expect(codes()).toEqual([])
      after()
      expect(mark).not.toHaveBeenCalled()
      expect(picked()).toEqual(['true', 'true'])
      expect(screen.getAllByTestId('labels-held-item')).toHaveLength(2)
    })

    it('never arms marks for a browser shortcut, including one after an interrupted app press', () => {
      const { print, mark } = paper(true)
      expect(button().textContent).toMatch(/1 label.*1 held/)
      expect(screen.queryByTestId('labels-mark-said')).toBeNull()
      fireEvent.click(button())
      before()
      // No afterprint. A new shortcut is a separate request.
      fireEvent.keyDown(window, { key: 'p', ctrlKey: true })
      before()
      expect(codes()).toEqual(['4F2A-9C18'])
      after()
      after()
      expect(picked()).toEqual(['true', 'false'])
      expect(print).toHaveBeenCalledTimes(1)
      expect(mark).not.toHaveBeenCalled()
    })

    it('disarms a missing close on a selection change and marks only the next press', () => {
      const { print, mark } = paper()
      fireEvent.click(button())
      before()
      fireEvent.click(screen.getAllByTestId('labels-pick')[0]!)
      after()
      expect(mark).not.toHaveBeenCalled()
      expect(picked()).toEqual(['false', 'true'])
      fireEvent.click(button())
      before()
      after()
      after()
      expect(print).toHaveBeenCalledTimes(2)
      expect(mark.mock.calls).toEqual([[[B3], expect.any(String)]])
    })

    it('retains every pick and no pending mark if opening the print window throws', () => {
      const { print, mark } = paper(true)
      print.mockImplementationOnce(() => { throw new Error('Print unavailable') })
      fireEvent.click(button())
      expect(screen.getByTestId('labels-paper-note').textContent).toContain('interrupted')
      after()
      expect(picked()).toEqual(['true', 'true'])
      expect(mark).not.toHaveBeenCalled()
      fireEvent.click(button())
      before()
      after()
      expect(print).toHaveBeenCalledTimes(2)
      expect(mark.mock.calls).toEqual([[[B3], expect.any(String)]])
    })
  })

  it('Tape draws one strip per box at the tape size, the width chips change it, and the pick is remembered', () => {
    setup()
    fireEvent.click(screen.getByTestId('labels-output-tape'))
    const strips = screen.getAllByTestId('labels-tape')
    expect(strips).toHaveLength(2)
    // A1 and B3 are two characters: the strip is cut to the address's first line, 41 mm where it was 72
    expect(strips[0]!.style.width).toBe('41mm')
    expect(strips[0]!.style.height).toBe('24mm')
    // the address on two lines, the code on the second, and no line of words under it (Taunya's ask of 2026-11-15)
    expect(within(strips[1]!).getAllByTestId('labels-tape-address-line').map((el) => el.textContent)).toEqual(['PRTS.CO/B/', '4F2A-9C18'])
    expect(strips[1]!.textContent).toBe('B3PRTS.CO/B/4F2A-9C18')
    expect(document.body.textContent).not.toContain('Scan for what is inside')
    expect(screen.getByTestId('labels-print').textContent).toBe('Print 2 tape labels')
    expect((document.head.textContent ?? '') + (document.body.textContent ?? '')).toContain('size: 41mm 24mm')
    fireEvent.click(screen.getByRole('button', { name: '18 mm' }))
    expect(screen.getAllByTestId('labels-tape')[0]!.style.height).toBe('18mm')
    expect(localStorage.getItem('pt.labels.format')).toBe('tape')
    expect(localStorage.getItem('pt.labels.tapeWidthMm')).toBe('18')
    cleanup()
    setup()
    expect(screen.getAllByTestId('labels-tape')).toHaveLength(2)
  })

  it('keeps the chip words and shows the loose pile’s description on its paper sheet (#351)', () => {
    const R76 = '55556666-0000-4000-8000-000000000076'
    const boxes = [container(A1, 'A1', 'cage'), container(R76, 'R76', 'loose', { said: 'Kohler toilets' }), container(B3, 'B3', 'cage')]
    renderWithProviders(<LabelsPrintModal jobLabel="Oak Hollow Apartments Building C" containers={boxes} lines={lines} places={places} only={null} onClose={() => {}} print={() => {}} />)
    // A1 holds one kind of part: its name with no count. R76 reads a person's words. B3 is empty: the name alone.
    expect(screen.getAllByTestId('labels-pick').map((b) => b.textContent)).toEqual(['A1 · 3/4" copper 90', 'R76 · Kohler toilets', 'B3'])
    const sheets = screen.getAllByTestId('labels-sheet')
    expect(within(sheets[1]!).getByTestId('labels-pile-line').textContent).toBe('Kohler toilets')
    expect(screen.getAllByTestId('labels-pile-line')).toHaveLength(1)
  })

  it('uses the full parts line on a loose pile, keeps a person’s words first and leaves an empty pile blank', () => {
    const pile = container(A1, 'A1', 'loose', { said: '  ' })
    const empty = container(B3, 'B3', 'loose')
    const draw = (box: Container) => <LabelsPrintModal jobLabel="Bluebird Court" containers={[box, empty]} lines={lines} places={places} only={null} onClose={() => {}} />
    const view = renderWithProviders(draw(pile))
    const [first, second] = screen.getAllByTestId('labels-sheet')
    expect(within(first!).getByTestId('labels-pile-line').textContent).toBe('3/4" copper 90 · 42')
    expect(within(second!).queryByTestId('labels-pile-line')).toBeNull()
    const said = 'W'.repeat(80)
    view.rerender(draw({ ...pile, said }))
    expect(within(first!).getByTestId('labels-pile-line').textContent).toBe(said)
    expect(within(first!).getByText('42')).toBeTruthy()
    expect(within(first!).getByText('1A2B-3C4D')).toBeTruthy()
    expect(first!.querySelectorAll('tbody tr')).toHaveLength(10)
    fireEvent.click(screen.getByTestId('labels-output-tape'))
    expect(screen.queryByTestId('labels-pile-line')).toBeNull()
    expect(screen.getAllByTestId('labels-tape')[0]!.textContent).toBe('A1PRTS.CO/B/1A2B-3C4D')
  })

  it.each(['box', 'cage'] as const)('leaves the %s sheet unchanged with or without a description', (kind) => {
    const draw = (said: string) => <LabelsPrintModal jobLabel="Bluebird Court" containers={[container(A1, 'A1', kind, { said })]} lines={lines} places={places} only={A1} onClose={() => {}} />
    const view = renderWithProviders(draw(''))
    const before = screen.getByTestId('labels-sheet').innerHTML
    expect(screen.queryByTestId('labels-pile-line')).toBeNull()
    view.rerender(draw('Roof drains'))
    expect(screen.getByTestId('labels-sheet').innerHTML).toBe(before)
  })

  it('keeps a crowded loose pile compact on paper and distinguishes its short stencil from its contents', () => {
    const pile = container(A1, 'A1 OLD STOCK', 'loose', { said: 'W'.repeat(80) })
    const parts = Array.from({ length: 20 }, (_, i) => ({ ...lines[0]!, partKey: 'part-' + i, partName: 'Drain elbow ' + (i + 1) }))
    renderWithProviders(<LabelsPrintModal jobLabel="Bluebird Court" containers={[pile]} lines={parts} places={[]} only={null} onClose={() => {}} />)
    const sheet = screen.getByTestId('labels-sheet')
    expect(sheet.classList.contains('on-site-label-described')).toBe(true)
    expect(sheet.querySelectorAll('tbody tr')).toHaveLength(24)
    expect(within(sheet).getByText('A1')).toBeTruthy()
    expect(within(sheet).getByTestId('labels-pile-line').textContent).toBe(pile.said)
    expect(screen.getByTestId('labels-short-note').textContent).toBe('A1 OLD STOCK prints as A1. The large type shows just the letters and number.')
  })

  it('a label prints the letters and number alone, the chip keeps the whole name, and a line says so (v2.7195)', () => {
    const C7 = '11112222-0000-4000-8000-000000000007'
    const D9 = '33334444-0000-4000-8000-000000000009'
    const named = [container(A1, 'A1', 'cage'), container(C7, 'C7 3/4 PEX', 'cage'), container(D9, 'CONCRETE MIX', 'loose')]
    renderWithProviders(<LabelsPrintModal jobLabel="Oak Hollow Apartments Building C" containers={named} lines={[]} places={places} only={null} onClose={() => {}} print={() => {}} />)
    expect(screen.getAllByTestId('labels-pick').map((b) => b.textContent)).toEqual(['A1', 'C7 3/4 PEX', 'CONCRETE MIX'])
    const sheets = screen.getAllByTestId('labels-sheet')
    expect(sheets[1]!.textContent).toContain('C7')
    expect(sheets[1]!.textContent).not.toContain('PEX')
    expect(sheets[2]!.textContent).toContain('CONCRETE MIX')
    expect(screen.getByTestId('labels-short-note').textContent).toBe('C7 3/4 PEX prints as C7. The large type shows just the letters and number.')
    fireEvent.click(screen.getByTestId('labels-output-tape'))
    const strips = screen.getAllByTestId('labels-tape')
    expect(strips[1]!.textContent).toContain('C7')
    expect(strips[1]!.textContent).not.toContain('PEX')
    // Left out of the run, the line goes with it.
    fireEvent.click(screen.getAllByTestId('labels-pick')[1]!)
    expect(screen.queryByTestId('labels-short-note')).toBeNull()
  })

  it('through the print window a box is marked once that window closes, and the line takes the mark back (v2.7519)', () => {
    const mark = vi.fn()
    renderWithProviders(<LabelsPrintModal jobLabel="Oak Hollow Apartments Building C" containers={containers} lines={lines} places={places} only={null} onClose={() => {}} print={vi.fn()} mark={mark} />)
    fireEvent.click(screen.getByTestId('labels-print'))
    // The app cannot see the paper: the mark waits for the print window to close.
    expect(mark).not.toHaveBeenCalled()
    fireEvent(window, new Event('afterprint'))
    expect(mark).toHaveBeenCalledTimes(1)
    expect(mark.mock.calls[0]![0]).toEqual([A1, B3])
    expect(screen.getByTestId('labels-marked').textContent).toBe('2 boxes are now marked as labelled. Did they not print?Take the mark off 2 boxes')
    // A print window that closes again with no press before it marks nothing more.
    fireEvent(window, new Event('afterprint'))
    expect(mark).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByTestId('labels-mark-off'))
    expect(mark).toHaveBeenLastCalledWith([A1, B3], null)
    expect(screen.getByTestId('labels-marked').textContent).toBe('The mark is off 2 boxes.')
  })

  it('a box that wears a label the app did not print is marked by a press, which counts the ticked boxes with no mark (v2.7519)', () => {
    const mark = vi.fn()
    const some = [container(A1, 'A1', 'cage', { labelPrintedAt: '2026-11-17T15:00:00Z' }), container(B3, 'B3', 'cage')]
    renderWithProviders(<LabelsPrintModal jobLabel="Oak Hollow Apartments Building C" containers={some} lines={lines} places={places} only={null} onClose={() => {}} print={vi.fn()} mark={mark} />)
    expect(screen.getByTestId('labels-mark-said').textContent).toBe('Mark 1 box as labelled')
    fireEvent.click(screen.getByTestId('labels-mark-said'))
    expect(mark.mock.calls[0]![0]).toEqual([B3])
    expect(screen.getByTestId('labels-marked').textContent).toContain('1 box is now marked as labelled.')
    cleanup()
    // Every ticked box marked already: there is nothing to say.
    const all = some.map((c) => ({ ...c, labelPrintedAt: '2026-11-17T15:00:00Z' }))
    renderWithProviders(<LabelsPrintModal jobLabel="Oak Hollow Apartments Building C" containers={all} lines={lines} places={places} only={null} onClose={() => {}} print={vi.fn()} mark={mark} />)
    expect(screen.queryByTestId('labels-mark-said')).toBeNull()
  })

  it('a chip leaves a box out and the press counts what is left; none left makes it dead', () => {
    const { print } = setup()
    const picks = screen.getAllByTestId('labels-pick')
    fireEvent.click(picks[0]!)
    expect(screen.getAllByTestId('labels-sheet')).toHaveLength(1)
    expect(screen.getByTestId('labels-print').textContent).toBe('Print 1 label')
    fireEvent.click(picks[1]!)
    expect(screen.getByTestId('labels-print').textContent).toBe('Print labels')
    fireEvent.click(screen.getByTestId('labels-print'))
    expect(print).not.toHaveBeenCalled()
  })

  it('one box has no pick row and no CSV press; the CSV press on the whole job hands a file over', () => {
    setup(A1)
    expect(screen.queryAllByTestId('labels-pick')).toHaveLength(0)
    expect(screen.queryByText('Export the labels as a CSV')).toBeNull()
    cleanup()
    setup()
    fireEvent.click(screen.getByText('Export the labels as a CSV'))
    const file = vi.mocked(downloadFile).mock.calls[0]?.[0] as File
    expect(file.name).toMatch(/^labels-oak-hollow-apartments-building-c-\d{4}-\d{2}-\d{2}\.csv$/)
    expect(file.type).toBe('text/csv')
  })

  it('names the two outputs first, and Brother tape on a new computer lists the first-time steps (punch list #304)', () => {
    setup()
    const outputs = screen.getAllByRole('radio')
    expect(outputs.map((o) => o.textContent)).toEqual(['Paper sheetLetter sheets with lines to write on. Long lists continue on numbered sheets.', 'Brother tapeOne strip a box for the P-touch, for boxes that sit in the sun.Needs Chrome or Edge'])
    expect(outputs[0]!.getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByTestId('labels-tape-setup')).toBeNull()
    expect(screen.queryByTestId('labels-test-strip')).toBeNull()
    fireEvent.click(outputs[1]!)
    const steps = screen.getByTestId('labels-tape-setup')
    expect(steps.textContent).toContain('First time on this computer')
    expect(steps.textContent).toContain('USB cable')
    expect(steps.textContent).toContain('Brother’s driver')
    expect(steps.textContent).toContain('24 mm paper')
    expect(steps.querySelector('a')?.getAttribute('href')).toBe('/help?g=keep-track-of-the-material-in-the-cages-and-boxes-on-site#print-a-tape-label')
    expect(screen.getByTestId('labels-count-words').textContent).toBe('2 boxes, one strip each.')
  })

  it('a browser with no USB reach says so on the tape choice, and hands over the link for Chrome (v2.6865)', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    setup()
    expect(screen.getByTestId('labels-needs-browser').textContent).toBe('Needs Chrome or Edge')
    expect(screen.queryByTestId('labels-no-usb')).toBeNull()
    fireEvent.click(screen.getByTestId('labels-output-tape'))
    const note = screen.getByTestId('labels-no-usb')
    expect(note.textContent).toContain('Open this page in Chrome or Edge on a computer.')
    expect(note.textContent).toContain('Brother makes no Mac driver')
    expect(screen.queryByTestId('labels-connect')).toBeNull()
    fireEvent.click(screen.getByTestId('labels-copy-link'))
    await waitFor(() => expect(note.textContent).toContain('Link copied. Paste it into Chrome or Edge.'))
    expect(writeText).toHaveBeenCalledWith(window.location.href)
  })

  it('the test strip prints the first ticked box alone, then the list is whole again', () => {
    const { print } = setup()
    fireEvent.click(screen.getByTestId('labels-output-tape'))
    fireEvent.click(screen.getAllByTestId('labels-pick')[0]!)
    fireEvent.click(screen.getAllByTestId('labels-pick')[0]!)
    fireEvent.click(screen.getByTestId('labels-test-strip'))
    expect(print).toHaveBeenCalledTimes(1)
    expect(screen.getAllByTestId('labels-tape')).toHaveLength(1)
    expect(screen.getAllByTestId('labels-tape')[0]!.textContent).toContain('A1')
    fireEvent(window, new Event('afterprint'))
    expect(screen.getAllByTestId('labels-tape')).toHaveLength(2)
  })

  it('a computer that printed tape opens on tape with the choice folded, and Change and Printer setup bring it back', () => {
    const { print } = setup()
    fireEvent.click(screen.getByTestId('labels-output-tape'))
    fireEvent.click(screen.getByTestId('labels-print'))
    expect(print).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('pt.labels.tapePrintedYmd')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    cleanup()
    setup()
    const ready = screen.getByTestId('labels-tape-ready')
    expect(ready.textContent).toContain('Brother tape · 24 mm.')
    expect(ready.textContent).toContain('This computer printed tape last on')
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(screen.queryByTestId('labels-tape-setup')).toBeNull()
    expect(screen.getAllByTestId('labels-tape')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Printer setup' }))
    expect(screen.getByTestId('labels-tape-setup').textContent).toContain('Printer setup')
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    fireEvent.click(screen.getByTestId('labels-output-sheet'))
    expect(screen.getAllByTestId('labels-sheet')).toHaveLength(2)
    expect(screen.queryByTestId('labels-test-strip')).toBeNull()
  })

  it('None clears every box and Every box picks them all again; one box has neither, nor a test strip', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'None' }))
    expect(screen.queryAllByTestId('labels-sheet')).toHaveLength(0)
    expect(screen.getByTestId('labels-print').textContent).toBe('Print labels')
    fireEvent.click(screen.getByRole('button', { name: 'Every box' }))
    expect(screen.getAllByTestId('labels-sheet')).toHaveLength(2)
    cleanup()
    setup(A1)
    fireEvent.click(screen.getByTestId('labels-output-tape'))
    expect(screen.queryByRole('button', { name: 'None' })).toBeNull()
    expect(screen.queryByTestId('labels-test-strip')).toBeNull()
    expect(screen.getByTestId('labels-count-words').textContent).toBe('One strip: the QR, the stencil and the code.')
  })

  it('through the print window, copies of each puts a box’s copies on the paper after it (v2.6878)', () => {
    const { print } = setup()
    fireEvent.click(screen.getByTestId('labels-output-tape'))
    fireEvent.click(screen.getByTestId('labels-copies-more'))
    fireEvent.click(screen.getByTestId('labels-copies-more'))
    expect(screen.getByTestId('labels-copies').textContent).toBe('3')
    expect(screen.getByTestId('labels-print').textContent).toBe('Print 6 tape labels')
    // one strip a box on the screen; the copies wait for the paper, each right after its own box
    const first = screen.getAllByTestId('labels-tape')
    expect(first).toHaveLength(2)
    expect(screen.getAllByTestId('labels-tape-copy')).toHaveLength(4)
    expect(first[0]!.nextElementSibling?.getAttribute('data-testid')).toBe('labels-tape-copy')
    expect(first[0]!.nextElementSibling?.nextElementSibling?.getAttribute('data-testid')).toBe('labels-tape-copy')
    expect(first[0]!.nextElementSibling?.nextElementSibling?.nextElementSibling).toBe(first[1])
    fireEvent.click(screen.getByTestId('labels-print'))
    expect(print).toHaveBeenCalledTimes(1)
    // the lower bound holds, and a paper sheet has no copies
    fireEvent.click(screen.getByTestId('labels-copies-less'))
    fireEvent.click(screen.getByTestId('labels-copies-less'))
    expect((screen.getByTestId('labels-copies-less') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    fireEvent.click(screen.getByTestId('labels-output-sheet'))
    expect(screen.queryByTestId('labels-copies')).toBeNull()
  })

  it('a range is picked by its two ends, and two boxes need none (Taunya, 2026-11-15)', () => {
    setup()
    // two boxes: a chip each is quicker than a range
    expect(screen.queryByTestId('labels-range')).toBeNull()
    cleanup()
    const C2 = 'c2c2c2c2-0000-4000-8000-000000000002'
    const D4 = 'd4d4d4d4-0000-4000-8000-000000000004'
    const four = [...containers, container(C2, 'C2', 'box'), container(D4, 'D4', 'box')]
    renderWithProviders(<LabelsPrintModal jobLabel="Oak Hollow Apartments Building C" containers={four} lines={lines} places={places} only={null} onClose={() => {}} print={vi.fn()} />)
    const pressed = () => screen.getAllByTestId('labels-pick').map((c) => c.getAttribute('aria-pressed'))
    const from = screen.getByTestId('labels-range-from') as HTMLSelectElement
    const to = screen.getByTestId('labels-range-to') as HTMLSelectElement
    // every box is ticked: the ends read the first and the last
    expect(from.value).toBe(A1)
    expect(to.value).toBe(D4)
    expect(Array.from(from.options).map((o) => o.textContent)).toEqual(['A1', 'B3', 'C2', 'D4'])
    expect(screen.getByTestId('labels-range-count').textContent).toBe('4 of 4 boxes')
    fireEvent.change(from, { target: { value: B3 } })
    expect(pressed()).toEqual(['false', 'true', 'true', 'true'])
    expect(screen.getByTestId('labels-range-count').textContent).toBe('3 of 4 boxes')
    expect(screen.getByTestId('labels-print').textContent).toBe('Print 3 labels')
    fireEvent.change(to, { target: { value: C2 } })
    expect(pressed()).toEqual(['false', 'true', 'true', 'false'])
    expect(screen.getByTestId('labels-print').textContent).toBe('Print 2 labels')
    // a chip still leaves one box out, and the ends follow the ticks
    fireEvent.click(screen.getAllByTestId('labels-pick')[1]!)
    expect((screen.getByTestId('labels-range-from') as HTMLSelectElement).value).toBe(C2)
    // None: the ends read Pick a box, and an end picked runs to the list's far end
    fireEvent.click(screen.getByRole('button', { name: 'None' }))
    expect((screen.getByTestId('labels-range-from') as HTMLSelectElement).value).toBe('')
    expect(screen.getByTestId('labels-range-count').textContent).toBe('No box is ticked.')
    fireEvent.change(screen.getByTestId('labels-range-to'), { target: { value: B3 } })
    expect(pressed()).toEqual(['true', 'true', 'false', 'false'])
  })
})
