import { describe, expect, it } from 'vitest'
import type { LienNextUpAction, LienNextUpKind } from './lienNextUp'
import { LIEN_ROW_PAPER_WIDTH_PX, LIEN_ROW_PAPER_WORDS, lienRowPaper, lienRowPaperWords } from './lienRowPaperWords'

const of = (kind: LienNextUpKind, action: LienNextUpAction) => lienRowPaperWords({ kind, action })

describe('lienRowPaperWords (punch list #460, call 11)', () => {
  it('a notice says Monthly notice at every step, a closed window and a returned envelope among them', () => {
    const steps: LienNextUpAction[] = ['find_owner', 'draft', 'approve', 'sign', 'confirm_pen', 'send', 'send_run', 'add_tracking', 'record_mailing', 'review_hold', 'note_missed', 'draft_late', 'mail_needs_you']
    for (const action of steps) expect(of('notice', action)).toBe('Monthly notice')
  })

  it('what follows a mailed notice is a reminder on a notice, never a notice to send', () => {
    for (const action of ['courtesy', 'letter_two', 'promise'] as const) {
      expect(lienRowPaper({ kind: 'notice', action })).toBe('reminder')
      expect(of('notice', action)).toBe('Reminder on a notice')
    }
  })

  it('an affidavit says Lien affidavit, the copies of a filed one among them', () => {
    for (const action of ['fix_property', 'send_notice', 'draft', 'approve', 'file_affidavit', 'record_service', 'review_hold'] as const) expect(of('affidavit', action)).toBe('Lien affidavit')
  })

  it('retainage nobody recorded is Retainage, and the notice’s own steps are Retainage notice', () => {
    expect(of('retainage', 'record_retainage')).toBe('Retainage')
    for (const action of ['find_owner', 'draft', 'approve', 'send', 'review_hold'] as const) expect(of('retainage', action)).toBe('Retainage notice')
  })

  it('a paid lien says Release of a lien, and a lien near its suit day says Lien in place', () => {
    for (const action of ['make_release', 'mail_release_copy', 'await_bank'] as const) expect(of('release', action)).toBe('Release of a lien')
    expect(of('suit', 'call_counsel')).toBe('Lien in place')
  })

  it('no two papers share their words, and none is the bare word the chip said before', () => {
    const words = Object.values(LIEN_ROW_PAPER_WORDS)
    expect(new Set(words).size).toBe(words.length)
    for (const bare of ['Notice', 'Affidavit', 'Release', 'Lien', 'Run']) expect(words).not.toContain(bare)
  })

  it('the chip column holds the longest words at the chip’s size', () => {
    // 0.68rem bold is under 6.4 px a letter, and the chip adds 14 px of padding.
    const longest = Math.max(...Object.values(LIEN_ROW_PAPER_WORDS).map((w) => w.length))
    expect(LIEN_ROW_PAPER_WIDTH_PX).toBeGreaterThanOrEqual(Math.ceil(longest * 6) + 14)
  })
})
