import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HURDLE_TARGET_HREF } from '../scorecard/hurdle'
import { HURDLE_TARGET_DOOR_WORDS } from '../scorecard/hurdleTargetDoor'
import { pricingRulesFlagIn } from './pricingRulesAddress'

const BOARD = readFileSync(resolve(__dirname, '../../components/bids/BidsBidBoardTab.tsx'), 'utf8')

describe('the address that opens Pricing rules (v2.8781)', () => {
  it('rules=1 opens the window and the flag is dropped, with the rest of the address kept', () => {
    expect(pricingRulesFlagIn('?tab=bid-board&rules=1')).toEqual({ open: true, rest: '?tab=bid-board' })
    expect(pricingRulesFlagIn('?rules=1')).toEqual({ open: true, rest: '' })
    expect(pricingRulesFlagIn('?rules=1&tab=bid-board&q=gun+dog')).toEqual({ open: true, rest: '?tab=bid-board&q=gun+dog' })
  })

  it('any other address leaves the window shut and the search as it was', () => {
    for (const search of ['', '?tab=bid-board', '?tab=bid-board&rules=0', '?tab=bid-board&rules=', '?tab=bid-board&rule=1']) {
      expect(pricingRulesFlagIn(search)).toEqual({ open: false, rest: search })
    }
  })

  it('the Scores tab’s shortcut is that address, and its words no longer send a person to a press on the Bid Board', () => {
    const url = new URL(HURDLE_TARGET_HREF, 'https://app.example')
    expect(url.pathname).toBe('/bids')
    expect(url.searchParams.get('tab')).toBe('bid-board')
    expect(pricingRulesFlagIn(url.search).open).toBe(true)
    expect(HURDLE_TARGET_DOOR_WORDS.setIn).not.toMatch(/Bid Board/)
    expect(HURDLE_TARGET_DOOR_WORDS.door).toBe('Open Pricing rules')
  })

  it('the Bid Board still mounts the window for the address, and draws no press for it', () => {
    expect(BOARD).toContain('pricingRulesFlagIn(window.location.search)')
    expect(BOARD).toContain('{pricingRulesOpen ? <BidDifficultyPriceModal role={boardRole} onClose={() => setPricingRulesOpen(false)} /> : null}')
    // The one call left that opens it is the address's effect.
    expect(BOARD.match(/setPricingRulesOpen\(true\)/g)).toHaveLength(1)
    expect(BOARD).not.toContain('DIFFICULTY_PRICE_WORDS')
  })
})
