import { describe, expect, it } from 'vitest'
import { paperIsEmptyCopy, paperIsOut, paperIsUnsentWordsCopy, unassignClears, unassignConfirm, unassignPlan, unassignedWords, type UnassignPaper } from './personPaperUnassign'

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
    expect(unassignPlan(papers)).toMatchObject({ remove: ['empty'], words: [], keptOut: 1 })
    expect(unassignPlan([])).toEqual({ remove: [], empty: [], words: [], keptOut: 0 })
  })

  it('says what was cleared beside what stayed', () => {
    expect(unassignedWords(0, 1)).toBe('Packet unassigned. 1 paper that was never sent was cleared.')
    expect(unassignedWords(2, 3)).toBe('Packet unassigned. 3 papers that were never sent were cleared. 2 papers that are out for signature stay with them.')
  })

  it('says what stayed', () => {
    expect(unassignedWords(0)).toBe('Packet unassigned.')
    expect(unassignedWords(1)).toBe('Packet unassigned. 1 paper that is out for signature stays with them.')
    expect(unassignedWords(3)).toBe('Packet unassigned. 3 papers that are out for signature stay with them.')
  })
})

describe('an Unassign also clears a never-sent copy of words the packet made, behind a confirm (mend M3)', () => {
  const PACKET = new Set(['t1', 't2'])
  const words = (over: Partial<UnassignPaper> = {}): UnassignPaper => copy({ id: 'w', document_name: 'Safety Rules', signing_body_html: '<p>Words.</p>', canonical_document_url: 'https://example.com/b', applied_contract_template_document_id: 't1', ...over })

  it('counts a copy the packet made: unsent, never out, its words and nothing a person added', () => {
    expect(paperIsUnsentWordsCopy(words(), PACKET)).toBe(true)
  })

  it('keeps a paper made another way or handed out by another packet, whatever its name', () => {
    expect(paperIsUnsentWordsCopy(words({ applied_contract_template_document_id: null }), PACKET)).toBe(false)
    expect(paperIsUnsentWordsCopy(words({ applied_contract_template_document_id: 'other' }), PACKET)).toBe(false)
    expect(paperIsUnsentWordsCopy(words(), new Set())).toBe(false)
  })

  it('keeps a paper that is out, signed, or holds a file, a note or the office’s half', () => {
    for (const kept of [words({ status: 'sent', sent_at: '2026-12-07T09:00:00Z' }), words({ link_made_at: '2026-12-07T09:00:00Z' }), words({ signer_last_viewed_at: '2026-12-07T09:05:00Z' }), words({ status: 'signed', signed_at: '2026-12-01T00:00:00Z' }), words({ url: 'https://example.com/a.pdf' }), words({ note: 'On file.' }), words({ office_completed_at: '2026-12-01T00:00:00Z' })]) {
      expect(paperIsUnsentWordsCopy(kept, PACKET)).toBe(false)
    }
  })

  it('leaves a copy with a link and no words where it was: the pick names a paper of words', () => {
    expect(paperIsUnsentWordsCopy(words({ signing_body_html: '  ' }), PACKET)).toBe(false)
  })

  it('plans them apart from the empty copies, by name', () => {
    const papers = [copy({ id: 'empty' }), words({ id: 'w1' }), words({ id: 'w2', document_name: '  ', applied_contract_template_document_id: 't2' }), words({ id: 'out', status: 'sent', sent_at: '2026-12-07T09:00:00Z' })]
    expect(unassignPlan(papers, PACKET)).toMatchObject({ remove: ['empty'], words: [{ id: 'w1', name: 'Safety Rules' }, { id: 'w2', name: 'A paper with no name' }], keptOut: 1 })
    // With no packet named, no copy of words goes: the rule before the pick.
    expect(unassignPlan(papers).words).toEqual([])
  })

  it('asks nothing when no copy of words would go', () => {
    expect(unassignConfirm({ packetName: 'New Hire', personName: 'Sam Sample', plan: unassignPlan([copy({ id: 'empty' })], PACKET) })).toBeNull()
  })

  it('names what goes and what stays, and the press names the act', () => {
    const one = unassignConfirm({ packetName: 'New Hire', personName: 'Sam Sample', plan: { remove: [], empty: [], words: [{ id: 'w1', name: 'Safety Rules' }], keptOut: 0 } })
    expect(one).toEqual({
      title: 'Unassign New Hire from Sam Sample?',
      message: '1 paper that was never sent goes, with its words: Safety Rules.\nA change made to the words on their copy goes with it.',
      confirmLabel: 'Unassign and clear 1 paper',
      danger: true,
    })
    const many = unassignConfirm({ packetName: 'New Hire', personName: 'Sam Sample', plan: { remove: [], empty: [], words: [{ id: 'w1', name: 'Safety Rules' }, { id: 'w2', name: 'Tool Policy' }, { id: 'w3', name: 'Handbook' }], keptOut: 1 } })
    expect(many?.message).toBe('3 papers that were never sent go, with their words: Safety Rules, Tool Policy and Handbook.\nA change made to the words on their copies goes with them.\n1 paper that is out for signature stays with them.')
    expect(many?.confirmLabel).toBe('Unassign and clear 3 papers')
  })

  it('names and counts the empty copies that go beside a copy of words (finding 1033)', () => {
    const plan = unassignPlan([copy({ id: 'e1', document_name: 'Tool List' }), words({ id: 'w1' }), copy({ id: 'out', status: 'sent', sent_at: '2026-12-07T09:00:00Z' })], PACKET)
    expect(plan.empty).toEqual([{ id: 'e1', name: 'Tool List' }])
    expect(unassignClears(plan)).toBe(2)
    const one = unassignConfirm({ packetName: 'New Hire', personName: 'Sam Sample', plan })
    expect(one?.message).toBe('2 papers that were never sent go: Safety Rules and Tool List. Safety Rules goes with its words.\nA change made to the words on their copy goes with it.\n1 paper that is out for signature stays with them.')
    expect(one?.confirmLabel).toBe('Unassign and clear 2 papers')
    const two = unassignConfirm({ packetName: 'New Hire', personName: 'Sam Sample', plan: { remove: ['e1', 'e2'], empty: [{ id: 'e1', name: 'Tool List' }, { id: 'e2', name: 'W-4' }], words: [{ id: 'w1', name: 'Safety Rules' }, { id: 'w2', name: 'Handbook' }], keptOut: 0 } })
    expect(two?.message).toBe('4 papers that were never sent go: Safety Rules, Handbook, Tool List and W-4. Safety Rules and Handbook go with their words.\nA change made to the words on their copies goes with them.')
    expect(two?.confirmLabel).toBe('Unassign and clear 4 papers')
    // Empty copies alone still ask nothing, and the toast counts them.
    expect(unassignConfirm({ packetName: 'New Hire', personName: 'Sam Sample', plan: unassignPlan([copy({ id: 'e1' }), copy({ id: 'e2' })], PACKET) })).toBeNull()
    expect(unassignedWords(0, 2)).toBe('Packet unassigned. 2 papers that were never sent were cleared.')
  })
})
