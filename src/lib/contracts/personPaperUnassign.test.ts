import { describe, expect, it } from 'vitest'
import { paperIsEmptyCopy, paperIsOut, unassignPlan, unassignedWords, type UnassignPaper } from './personPaperUnassign'

/** A copy as an assign makes it: unsent, with nothing on it. Every name here is made up. */
const copy = (over: Partial<UnassignPaper> = {}): UnassignPaper => ({
  id: 'p',
  status: 'unsent',
  url: null,
  signed_at: null,
  sent_at: null,
  link_made_at: null,
  signer_last_viewed_at: null,
  note: null,
  signing_body_html: null,
  canonical_document_url: null,
  office_completed_at: null,
  ...over,
})

describe('which papers an Unassign clears (finding 1000)', () => {
  it('clears a copy nobody used', () => {
    expect(paperIsEmptyCopy(copy())).toBe(true)
    expect(paperIsEmptyCopy(copy({ url: '  ', note: '' }))).toBe(true)
  })

  it('keeps a form that is out for signature, which holds no words, file or note until it is signed', () => {
    for (const out of [copy({ status: 'sent', sent_at: '2026-12-07T09:00:00Z' }), copy({ link_made_at: '2026-12-07T09:00:00Z' }), copy({ signer_last_viewed_at: '2026-12-07T09:05:00Z' }), copy({ status: 'sent' })]) {
      expect(paperIsOut(out)).toBe(true)
      expect(paperIsEmptyCopy(out)).toBe(false)
    }
  })

  it('keeps a paper that holds a file, words, a note, a signature day or the office’s half, as before', () => {
    for (const held of [copy({ url: 'https://example.com/a.pdf' }), copy({ signing_body_html: '<p>Words.</p>' }), copy({ note: 'On file.' }), copy({ canonical_document_url: 'https://example.com/b' }), copy({ signed_at: '2026-12-01T00:00:00Z' }), copy({ office_completed_at: '2026-12-01T00:00:00Z' })]) {
      expect(paperIsEmptyCopy(held)).toBe(false)
    }
  })

  it('never clears a signed or a received paper, or a status it does not know, and does not call them out', () => {
    for (const status of ['signed', 'received', '', null]) {
      expect(paperIsEmptyCopy(copy({ status }))).toBe(false)
    }
    expect(paperIsOut(copy({ status: 'signed', sent_at: '2026-12-01T00:00:00Z', signer_last_viewed_at: '2026-12-01T00:00:00Z' }))).toBe(false)
    expect(paperIsOut(copy({ status: 'received' }))).toBe(false)
  })

  it('plans the press: the empty copies go, and the papers that are out are counted', () => {
    const papers = [copy({ id: 'empty' }), copy({ id: 'out', status: 'sent', sent_at: '2026-12-07T09:00:00Z' }), copy({ id: 'words', signing_body_html: '<p>Words.</p>' }), copy({ id: 'signed', status: 'signed', signed_at: '2026-12-01T00:00:00Z' })]
    expect(unassignPlan(papers)).toEqual({ remove: ['empty'], keptOut: 1 })
    expect(unassignPlan([])).toEqual({ remove: [], keptOut: 0 })
  })

  it('says what stayed', () => {
    expect(unassignedWords(0)).toBe('Packet unassigned.')
    expect(unassignedWords(1)).toBe('Packet unassigned. 1 paper that is out for signature stays with them.')
    expect(unassignedWords(3)).toBe('Packet unassigned. 3 papers that are out for signature stay with them.')
  })
})
