import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PHONE_PRESS_MIN_HEIGHT, PICK_BOX_THUMB } from './phonePress'

/**
 * Finding 482: fourteen pick boxes took their 44 px from a floor alone. Safari on an iPhone gives a native pick box
 * whose height is left to it a least height of its own, over the page's, so each stood about 36 px there while a
 * desk's browser read 44 (findings 335 and 454 are the same fact). jsdom lays nothing out and a desk's browser reads
 * 44 either way, so this holds the height where each floor stands: three lines of the stylesheet and nine pick
 * boxes in six files. The simulator's look proves the fit.
 */
const flat = (s: string) => s.replace(/\s+/g, ' ')
const css = flat(readFileSync('src/index.css', 'utf8'))

/** Every `<select …>` opening tag of a file, braces counted so an arrow inside a prop does not end it. */
function pickBoxTags(path: string): string[] {
  const src = readFileSync(path, 'utf8')
  const tags: string[] = []
  let at = src.indexOf('<select')
  while (at >= 0) {
    let end = at
    let depth = 0
    for (; end < src.length; end++) {
      const c = src[end]
      if (c === '{') depth++
      else if (c === '}') depth--
      else if (c === '>' && depth === 0) break
    }
    tags.push(flat(src.slice(at, end + 1)))
    at = src.indexOf('<select', end)
  }
  return tags
}

describe('a pick box a fingertip tall takes a height (finding 482)', () => {
  it('the shared style sets the height and keeps the floor, with padding counted inside', () => {
    expect(PICK_BOX_THUMB).toEqual({ minHeight: PHONE_PRESS_MIN_HEIGHT, height: PHONE_PRESS_MIN_HEIGHT, boxSizing: 'border-box' })
    expect(PHONE_PRESS_MIN_HEIGHT).toBe(44)
  })

  it('the three floors of the stylesheet each have a height beside them', () => {
    // Values in place on a phone, and on the Write someone up sheet at any width.
    expect(css).toContain('.vipInput, .vipKeep, .vipCancel { min-height: 44px; }')
    expect(css).toContain(' select.vipInput { height: 44px; } ')
    expect(css).toContain('[data-write-up-sheet] select.vipInput { height: 44px; }')
    // Prospects' Convert tab on a phone.
    expect(css).toContain('.prospectsConvert select.convertSelect { height: 44px; }')
  })

  it.each([
    ['src/components/jobs/JobPaperSettingsWindow.tsx', 3],
    ['src/components/jobs/LienScanBatchWindow.tsx', 2],
    ['src/components/contracts/KeptPaperBuilderWindow.tsx', 1],
    ['src/components/portal/PortalJobPaperPropose.tsx', 1],
    ['src/components/jobs/ar/ArCloseOut.tsx', 1],
    ['src/components/clock/MissedClockInModal.tsx', 1],
  ])('%s: its %i pick boxes take the height', (path, count) => {
    const tags = pickBoxTags(path)
    expect(tags.length).toBe(count)
    for (const tag of tags) expect(tag).toContain('PICK_BOX_THUMB')
  })

  it('the pick boxes that take the stylesheet’s height wear its class', () => {
    const hours = pickBoxTags('src/components/personDesk/sections/PersonDeskWorkingHoursRow.tsx')
    expect(hours.length).toBe(3)
    for (const tag of hours) expect(tag).toContain('className="vipInput"')
    for (const tag of pickBoxTags('src/components/prospects/ProspectsConvertTab.tsx')) expect(tag).toContain('className="convertSelect"')
  })
})
