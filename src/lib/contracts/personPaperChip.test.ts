import { describe, expect, it } from 'vitest'
import { PERSON_PAPER_LINK_MADE_WORDS, personPaperChipLabel, personPaperChipTip, personPaperSendPressLabel } from './personPaperChip'

const MADE = '2026-11-30T15:00:00Z'

describe('People → Contracts: a paper whose link was made by hand (finding 692)', () => {
  it('the chip reads link made, never sent, and says nothing was emailed', () => {
    const doc = { status: 'sent', link_made_at: MADE }
    expect(personPaperChipLabel(doc)).toBe('link made')
    expect(personPaperChipTip(doc)).toBe(PERSON_PAPER_LINK_MADE_WORDS.tip)
  })

  it('its press reads Send, since the first email has not gone', () => {
    expect(personPaperSendPressLabel({ status: 'sent', link_made_at: MADE })).toBe('Send')
  })

  it('a paper that was emailed is as it was: sent, and Resend', () => {
    for (const doc of [{ status: 'sent', link_made_at: null }, { status: 'sent' }, { status: 'sent', link_made_at: '' }]) {
      expect(personPaperChipLabel(doc)).toBe('sent')
      expect(personPaperChipTip(doc)).toBeUndefined()
      expect(personPaperSendPressLabel(doc)).toBe('Resend')
    }
  })

  it('the mark means nothing off a waiting paper', () => {
    expect(personPaperChipLabel({ status: 'signed', link_made_at: MADE })).toBe('signed')
    expect(personPaperChipTip({ status: 'signed', link_made_at: MADE })).toBeUndefined()
    expect(personPaperChipLabel({ status: 'unsent', link_made_at: MADE })).toBe('unsent')
    expect(personPaperSendPressLabel({ status: 'unsent', link_made_at: MADE })).toBe('Send')
  })

  it('a paper with no row, or no status, reads unsent', () => {
    expect(personPaperChipLabel(null)).toBe('unsent')
    expect(personPaperChipLabel(undefined)).toBe('unsent')
    expect(personPaperChipLabel({ status: null })).toBe('unsent')
    expect(personPaperChipLabel({ status: '' })).toBe('unsent')
  })
})
