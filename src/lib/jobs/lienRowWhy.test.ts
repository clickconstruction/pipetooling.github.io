import { describe, expect, it } from 'vitest'
import { lienRowWhy, type LienRowWhyInput, type LienRowWhyValue } from './lienRowWhy'
import type { LienNextUpAction, LienNextUpKind } from './lienNextUp'
import { plainWordsFailures, plainWordsSentences } from '../plainWords'
import { plainSentence, sentenceParts } from '../valuesInPlace'

// Every move a To do row can ask. A move added to `LienNextUpAction` fails the type check here until it has a sentence.
const EVERY_ACTION: Record<LienNextUpAction, true> = {
  find_owner: true,
  draft: true,
  approve: true,
  sign: true,
  confirm_pen: true,
  send: true,
  send_run: true,
  add_tracking: true,
  record_mailing: true,
  review_hold: true,
  letter_two: true,
  courtesy: true,
  promise: true,
  note_missed: true,
  fix_property: true,
  send_notice: true,
  draft_late: true,
  file_affidavit: true,
  record_service: true,
  mail_needs_you: true,
  record_retainage: true,
  make_release: true,
  mail_release_copy: true,
  await_bank: true,
  call_counsel: true,
}
const ACTIONS = Object.keys(EVERY_ACTION) as LienNextUpAction[]
const PAPERS: LienNextUpKind[] = ['notice', 'affidavit', 'retainage', 'release', 'suit']

/** The facts a branch of the row builder can hand over, each on and off, so every sentence the kernel can write is read. */
const FACTS: Array<Partial<LienRowWhyInput>> = [
  {},
  { canMove: true },
  { leader: 'Sam' },
  { canMove: true, leader: 'Sam', dueOn: '2026-12-15' },
  { dueOn: '2026-12-15', months: 'September 2026' },
  { dueOn: '2026-12-15', months: 'August and September 2026', owedOnRecord: true },
  { months: 'September 2026', windowClosed: true },
  { sentOn: '2026-11-27', leader: 'Sam' },
  { sentOn: '2026-11-27', canMove: true },
  { onWord: true },
  { pen: { mode: 'code', day: '2026-11-20', who: 'Wendi' } },
  { pen: { mode: 'pen', day: null, who: 'the office' } },
  { unsigned: true, leader: 'Sam' },
  { count: 3, unsignedCount: 0, dueOn: '2026-12-15' },
  { count: 3, unsignedCount: 1 },
  { count: 6, unsignedCount: 2, dueOn: '2026-12-15' },
  { holdUntil: '2026-12-05', dueOn: '2026-12-15' },
  { holdUntil: '2026-12-05' },
  { missing: ['public_owner'] },
  { missing: ['homestead'] },
  { missing: ['homestead_answer'], approved: true },
  { missing: ['contractor'] },
  { missing: ['owner', 'legal'], approved: true },
  { missing: ['notice'], noticeStanding: 'approved' },
  { missing: ['notice'], noticeStanding: 'printed', approved: true },
  { missing: ['notice'], noticeStanding: 'awaiting', leader: 'Sam' },
  { noticeStanding: 'approved', approved: true },
  { noticeStanding: 'to_send' },
  { noticeStanding: 'held', approved: true },
  { noticeStanding: 'needs_owner' },
  { noticeStanding: 'unrecorded' },
  { noticeStanding: 'late', approved: true },
  { serveStage: 'print', dueOn: '2026-11-30' },
  { serveStage: 'print', dueOn: '2026-11-28', late: true },
  { serveStage: 'record', dueOn: '2026-11-30' },
  { serveStage: 'record', dueOn: '2026-11-28', late: true },
  { daysOut: 1 },
  { daysOut: 10 },
  { remindedOn: '2026-11-12' },
  { paying: { lastPaidYmd: '2026-11-24', lastAmount: 1000, promisedYmd: null } },
  { paying: { lastPaidYmd: '2026-11-24', lastAmount: 1000, promisedYmd: '2026-12-10' } },
  { mail: { who: 'Owner of record', words: 'notice left, unclaimed so far' } },
]

const all = (): Array<{ input: LienRowWhyInput; why: string }> =>
  ACTIONS.flatMap((action) => PAPERS.flatMap((paper) => FACTS.map((facts) => ({ input: { paper, action, ...facts }, why: lienRowWhy({ paper, action, ...facts }) }))))

describe('lienRowWhy (punch list #460): why a row is on To do, and what happens next', () => {
  it('every move on every paper has one or two sentences, whatever facts come with it', () => {
    for (const { input, why } of all()) {
      const plain = plainSentence(why)
      const sentences = plainWordsSentences(plain)
      expect(sentences.length, `${input.paper} ${input.action}: ${plain}`).toBeGreaterThanOrEqual(1)
      expect(sentences.length, `${input.paper} ${input.action}: ${plain}`).toBeLessThanOrEqual(2)
      expect(plain.trim(), `${input.paper} ${input.action}`).toBe(plain)
      expect(plain.endsWith('.'), `${input.paper} ${input.action}: ${plain}`).toBe(true)
    }
  })

  it('every sentence is plain words: none over 20 words, and no dash, semicolon, parenthesis or dot list', () => {
    for (const { why } of all()) expect(plainWordsFailures(plainSentence(why))).toEqual([])
  })

  it('no sentence judges the law (the card’s call 4): it says what the paper can do, never that a right is lost', () => {
    for (const { why } of all()) expect(plainSentence(why)).not.toMatch(/\bright(s)?\b|\blost\b|\blose\b|\bforfeit|\bwaive|\binvalid|§/i)
  })

  it('a value is marked with its kind, and only with a kind a screen knows', () => {
    const kinds: LienRowWhyValue[] = ['day', 'count', 'name', 'months', 'amount', 'fact']
    for (const { why } of all()) {
      for (const part of sentenceParts(why)) if (typeof part !== 'string') expect(kinds).toContain(part.kind)
      // No half-written mark is left in the words.
      expect(plainSentence(why)).not.toMatch(/[⟪⟫|]/)
    }
    const parts = sentenceParts<LienRowWhyValue>(lienRowWhy({ paper: 'notice', action: 'send', dueOn: '2026-12-15', months: 'September 2026' }))
    expect(parts.filter((p) => typeof p !== 'string')).toEqual([
      { kind: 'day', text: 'Dec 15' },
      { kind: 'months', text: 'September 2026' },
    ])
  })

  const plain = (f: LienRowWhyInput) => plainSentence(lienRowWhy(f))

  it('a notice: from no owner to the printer', () => {
    expect(plain({ paper: 'notice', action: 'find_owner', months: 'September 2026' })).toBe('The notice for September 2026 has no owner to mail to. Find the owner of record and it can be drafted.')
    expect(plain({ paper: 'notice', action: 'draft', months: 'September 2026' })).toBe('A notice is owed for September 2026 and none is drafted. Draft it and send it for approval.')
    expect(plain({ paper: 'notice', action: 'draft', months: 'September 2026', owedOnRecord: true })).toBe('A notice is on record, and September 2026 still has none. Draft one, or use a link below if that is wrong.')
    expect(plain({ paper: 'notice', action: 'draft', months: 'September 2026', windowClosed: true })).toBe('A notice is owed for September 2026 and none is drafted. An earlier window closed with nothing sent.')
    expect(plain({ paper: 'notice', action: 'send', dueOn: '2026-12-15', months: 'September 2026' })).toBe('The notice is approved and signed, ready for the printer. Mail it by Dec 15 so the work of September 2026 keeps its notice.')
    expect(plain({ paper: 'notice', action: 'send', unsigned: true, leader: 'Sam' })).toBe('The notice is approved and not signed. It cannot print until Sam signs it.')
    expect(plain({ paper: 'notice', action: 'review_hold', holdUntil: '2026-12-05', dueOn: '2026-12-15' })).toBe('The notice is on hold until Dec 5. Its last day is still Dec 15.')
  })

  it('an approval is the leader’s own on his screen, and a wait by name on the office’s', () => {
    expect(plain({ paper: 'notice', action: 'approve', canMove: true, sentOn: '2026-11-27' })).toBe('The notice was sent for your approval on Nov 27. The office cannot print it until you approve.')
    // How long it has waited rides in the sentence (v2.9134): the row said it beside its stage, and the sentence took that place.
    expect(plain({ paper: 'notice', action: 'approve', sentOn: '2026-11-27', waitedDays: 3, leader: 'Sam' })).toBe('The notice was sent to Sam for approval on Nov 27, 3 days ago. Nothing moves until Sam answers.')
    expect(plain({ paper: 'notice', action: 'approve', canMove: true, sentOn: '2026-11-29', waitedDays: 1 })).toBe('The notice was sent for your approval on Nov 29, 1 day ago. The office cannot print it until you approve.')
    expect(plain({ paper: 'notice', action: 'approve', sentOn: '2026-11-30', waitedDays: 0, leader: 'Sam' })).toBe('The notice was sent to Sam for approval on Nov 30. Nothing moves until Sam answers.')
    expect(plain({ paper: 'notice', action: 'approve', waitedDays: 3, leader: 'Sam' })).toBe('The notice was sent to Sam for approval. Nothing moves until Sam answers.')
    // Retainage nobody recorded says what the job shows, in the records' own words (v2.9134).
    expect(plain({ paper: 'retainage', action: 'record_retainage', canMove: true, evidence: ['$2,460.00 looks held', '3 bills paid at 90%'] })).toBe('The job shows $2,460.00 looks held and 3 bills paid at 90%. None is recorded, so no retainage clock runs.')
    expect(plain({ paper: 'retainage', action: 'record_retainage', canMove: true, evidence: [] })).toBe(plain({ paper: 'retainage', action: 'record_retainage', canMove: true }))
    expect(plain({ paper: 'affidavit', action: 'approve', canMove: true })).toBe('The affidavit was sent for your approval. The office cannot file it until you approve.')
    expect(plain({ paper: 'retainage', action: 'approve', leader: 'Sam', sentOn: '2026-11-27' })).toBe('The retainage notice was sent to Sam for approval on Nov 27. Nothing moves until Sam answers.')
    expect(plain({ paper: 'notice', action: 'approve' })).toBe('The notice was sent to the leader for approval. Nothing moves until the leader answers.')
    expect(plain({ paper: 'notice', action: 'sign', onWord: true })).toBe('The notice is approved on your word and not signed. The office cannot print it until you sign.')
    expect(plain({ paper: 'notice', action: 'confirm_pen', pen: { mode: 'code', day: '2026-11-20', who: 'Wendi' } })).toBe('The notice was signed with your code on Nov 20, on the screen of Wendi. Say that it was you.')
    expect(plain({ paper: 'notice', action: 'confirm_pen', pen: { mode: 'pen', day: null, who: 'the office' } })).toBe('A pen signature was recorded for you by the office. Say that it was you.')
  })

  it('a row that stands for several papers says how many and the first day among them', () => {
    expect(plain({ paper: 'notice', action: 'send_run', count: 3, dueOn: '2026-12-15' })).toBe('3 notices for this GC are approved and ready for the printer. The first last day among them is Dec 15.')
    expect(plain({ paper: 'notice', action: 'send_run', count: 3, unsignedCount: 1 })).toBe('3 notices for this GC are approved, and 1 still waits on a signature.')
    expect(plain({ paper: 'notice', action: 'record_mailing', count: 6 })).toBe('6 printed notices have no mail numbers, so they do not count as mailed yet. Enter each number, or take the print back.')
    expect(plain({ paper: 'affidavit', action: 'file_affidavit', count: 3, dueOn: '2026-12-15' })).toBe('3 affidavits are approved and ready to file as one stack. The first lien day among them is Dec 15.')
    expect(plain({ paper: 'affidavit', action: 'draft', count: 2 })).toBe('2 affidavits have every fact they need and are not sent for approval. Send them together, or open one to read it first.')
    expect(plain({ paper: 'affidavit', action: 'record_service', count: 2, dueOn: '2026-11-30' })).toBe('2 filed liens each owe a copy to the owner and the GC. The first is due Nov 30.')
  })

  it('an affidavit a fact holds says the fact, in the act kernel’s own words, and that an approval stands', () => {
    expect(plain({ paper: 'affidavit', action: 'fix_property', missing: ['public_owner'] })).toBe('The owner of record is a public body, so no lien attaches. Ask the attorney about the bond.')
    expect(plain({ paper: 'affidavit', action: 'fix_property', missing: ['contractor'] })).toBe('The general contractor has no address on file. The affidavit has to give one.')
    expect(plain({ paper: 'affidavit', action: 'fix_property', missing: ['contractor'], approved: true })).toBe('The general contractor has no address on file. The approval stands.')
    expect(plain({ paper: 'affidavit', action: 'send_notice', noticeStanding: 'approved' })).toBe('The affidavit waits on its notice, which is approved and not mailed yet. Print and mail the notice first.')
    expect(plain({ paper: 'affidavit', action: 'send_notice', noticeStanding: 'printed', approved: true })).toBe('The approved affidavit waits on its notice, which is printed and has no mail number yet. Enter the notice’s mail number first.')
    expect(plain({ paper: 'affidavit', action: 'send_notice', noticeStanding: 'awaiting', leader: 'Sam' })).toBe('The affidavit waits on its notice, which Sam has not approved yet. Nothing moves until Sam answers.')
    expect(plain({ paper: 'affidavit', action: 'send_notice' })).toBe('The notice window closed with no notice sent. A late notice can still go while the affidavit can be filed.')
  })

  it('a filed lien’s copies: owed by a day, then their mail numbers, and what to do once the day has passed', () => {
    expect(plain({ paper: 'affidavit', action: 'record_service', serveStage: 'print', dueOn: '2026-11-30' })).toBe('The lien is filed with the county. The owner and the GC are each owed a copy by Nov 30.')
    expect(plain({ paper: 'affidavit', action: 'record_service', serveStage: 'print', dueOn: '2026-11-28', late: true })).toBe('The lien is filed, and its copies were due Nov 28. Print and mail them today.')
    expect(plain({ paper: 'affidavit', action: 'record_service', serveStage: 'record', dueOn: '2026-11-30' })).toBe('The filed lien’s copies are printed and have no mail numbers yet. Enter them by Nov 30.')
  })

  it('a closed window, an envelope that came back and the reminders after a notice', () => {
    expect(plain({ paper: 'notice', action: 'note_missed' })).toBe('A notice window closed with nothing sent and nothing on record. A notice can no longer cover that month.')
    expect(plain({ paper: 'notice', action: 'draft_late', dueOn: '2026-12-15' })).toBe('Every notice window closed with nothing sent. A late notice can still go until Dec 15, the affidavit’s last day.')
    expect(plain({ paper: 'notice', action: 'mail_needs_you', mail: { who: 'Owner of record', words: 'returned to sender' } })).toBe('The envelope to the owner of record reads returned to sender. See what came back and choose what happens next.')
    expect(plain({ paper: 'notice', action: 'courtesy', daysOut: 10 })).toBe('The notice went out 10 days ago and nothing has come in. A plain reminder by email and text is next.')
    expect(plain({ paper: 'notice', action: 'letter_two', remindedOn: '2026-11-12' })).toBe('A reminder went out on Nov 12 and nothing came in. The attorney’s letter is next.')
    expect(plain({ paper: 'notice', action: 'promise', paying: { lastPaidYmd: '2026-11-24', lastAmount: 1000, promisedYmd: null } })).toBe('They paid $1,000 on Nov 24, so the reminders are paused. Ask what they promised for the rest.')
    expect(plain({ paper: 'notice', action: 'promise', paying: { lastPaidYmd: '2026-11-24', lastAmount: 1000, promisedYmd: '2026-12-10' } })).toBe('They paid $1,000 on Nov 24 and promised the rest by Dec 10. The reminders are paused until then.')
    expect(plain({ paper: 'retainage', action: 'record_retainage' })).toBe('The bills or the notes on the job say the GC holds retainage, and none is recorded. No retainage clock runs until it is.')
  })
})
