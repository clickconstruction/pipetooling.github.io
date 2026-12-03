import { describe, expect, it } from 'vitest'
import type { ContactHistory } from './permitResearch'
import { sheetReadEnded, skimInputsSettled, withAskedKeys, withHistoryRead } from './skimSettled'

// Every name here is made up.
const h = (key: string, bids: number, won = 0): ContactHistory => ({ key, bids, won, last_bid_on: '2026-06-01', on_deck: false })

describe('when the skim deck may draw (finding 853)', () => {
  it('waits for the office read and for the history of every name that waits', () => {
    const none = new Set<string>()
    expect(skimInputsSettled(['ridgewaybuilders'], none, true)).toBe(false)
    expect(skimInputsSettled(['ridgewaybuilders'], new Set(['ridgewaybuilders']), false)).toBe(false)
    expect(skimInputsSettled(['ridgewaybuilders'], new Set(['ridgewaybuilders']), true)).toBe(true)
    expect(skimInputsSettled(['ridgewaybuilders', 'calderfinch'], new Set(['ridgewaybuilders']), true)).toBe(false)
  })

  it('has nothing to wait for but the office when no name waits', () => {
    expect(skimInputsSettled([], new Set(), true)).toBe(true)
    expect(skimInputsSettled([], new Set(), false)).toBe(false)
  })

  it('waits for the sheet of what we want, and a sheet that could not be read holds nothing up (punch list #464, step 2)', () => {
    const asked = new Set(['ridgewaybuilders'])
    expect(skimInputsSettled(['ridgewaybuilders'], asked, true, false)).toBe(false)
    expect(skimInputsSettled(['ridgewaybuilders'], asked, true, true)).toBe(true)
    expect(sheetReadEnded({ ready: false, failure: null })).toBe(false)
    expect(sheetReadEnded({ ready: true, failure: null })).toBe(true)
    expect(sheetReadEnded({ ready: false, failure: 'The sheet could not be read.' })).toBe(true)
  })

  it('stays settled when an answer takes a name off the deck and an undo puts it back', () => {
    let asked = withAskedKeys(new Set(), ['ridgewaybuilders', 'calderfinch'])
    expect(skimInputsSettled(['calderfinch'], asked, true)).toBe(true)
    // The next read asks about the one name left. The name answered is still asked for.
    asked = withAskedKeys(asked, ['calderfinch'])
    expect(skimInputsSettled(['ridgewaybuilders', 'calderfinch'], asked, true)).toBe(true)
  })

  it('hands back the same set when a read asked about nothing new', () => {
    const asked = withAskedKeys(new Set(), ['ridgewaybuilders'])
    expect(withAskedKeys(asked, ['ridgewaybuilders'])).toBe(asked)
    expect(withAskedKeys(asked, [])).toBe(asked)
    expect([...withAskedKeys(asked, ['calderfinch'])].sort()).toEqual(['calderfinch', 'ridgewaybuilders'])
  })

  it('keeps a name the newer read left out, and takes the newer answer for a name it holds', () => {
    const held = new Map([h('ridgewaybuilders', 5, 3), h('calderfinch', 3)].map((r) => [r.key, r]))
    const read = new Map([h('calderfinch', 4)].map((r) => [r.key, r]))
    const out = withHistoryRead(held, read)
    expect(out.get('ridgewaybuilders')?.won).toBe(3)
    expect(out.get('calderfinch')?.bids).toBe(4)
    // A read that failed hands in nothing and takes nothing away.
    expect(withHistoryRead(held, new Map()).size).toBe(2)
  })
})
