import { describe, expect, it } from 'vitest'
import { JOB_WINDOW_BODY_SCROLL, jobWindowBarStandsDown, tabAfterNoteSheet } from './jobWindowSheets'

describe('jobWindowBarStandsDown', () => {
  it('keeps the bar while no sheet is up', () => {
    expect(jobWindowBarStandsDown({})).toBe(false)
    expect(jobWindowBarStandsDown({ status: false, more: false, note: false })).toBe(false)
  })

  it('stands the bar down for each of the window’s sheets, alone or together', () => {
    expect(jobWindowBarStandsDown({ note: true })).toBe(true)
    expect(jobWindowBarStandsDown({ status: true })).toBe(true)
    expect(jobWindowBarStandsDown({ more: true })).toBe(true)
    expect(jobWindowBarStandsDown({ status: true, more: true, note: true })).toBe(true)
  })

  it('reads a sheet the pane has not reported yet as shut', () => {
    expect(jobWindowBarStandsDown({ status: false, note: undefined })).toBe(false)
  })
})

describe('JOB_WINDOW_BODY_SCROLL', () => {
  it('scrolls the body and holds the scroll in, with no touch-scrolling layer to cut a sheet pinned from inside', () => {
    expect(JOB_WINDOW_BODY_SCROLL).toEqual({ overflowY: 'auto', overscrollBehavior: 'contain' })
    expect(Object.keys(JOB_WINDOW_BODY_SCROLL)).not.toContain('WebkitOverflowScrolling')
  })
})

describe('tabAfterNoteSheet (finding 537)', () => {
  it('a sheet shut with no note saved goes back to the tab the window stood on', () => {
    expect(tabAfterNoteSheet({ tab: 'edit', savesAtOpen: 0 }, 0)).toBe('edit')
    expect(tabAfterNoteSheet({ tab: 'bill', savesAtOpen: 2 }, 2)).toBe('bill')
  })
  it('a Save stays on the Job tab, where the note shows', () => {
    expect(tabAfterNoteSheet({ tab: 'edit', savesAtOpen: 0 }, 1)).toBeNull()
  })
  it('a sheet the bar did not open moves nothing', () => {
    expect(tabAfterNoteSheet(null, 0)).toBeNull()
    expect(tabAfterNoteSheet(null, 3)).toBeNull()
  })
})
