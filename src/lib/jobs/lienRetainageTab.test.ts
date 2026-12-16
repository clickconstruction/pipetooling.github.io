import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { retainageDeadlineFor } from './lienDeadlines'
import {
  LIEN_RETAINAGE_TAB_CHANGE_DAY_DOOR,
  LIEN_RETAINAGE_TAB_DAY_DOOR,
  LIEN_RETAINAGE_TAB_DESK_DOOR,
  LIEN_RETAINAGE_TAB_DONE,
  LIEN_RETAINAGE_TAB_GC_DOOR,
  LIEN_RETAINAGE_TAB_HELD_DOOR,
  LIEN_RETAINAGE_TAB_LANDING,
  LIEN_RETAINAGE_TAB_NO_GC,
  LIEN_RETAINAGE_TAB_NO_HELD,
  LIEN_RETAINAGE_TAB_NONE,
  LIEN_RETAINAGE_TAB_NONE_NEXT,
  LIEN_RETAINAGE_TAB_NOTE,
  LIEN_RETAINAGE_TAB_PAGE_DOOR,
  LIEN_RETAINAGE_TAB_UNCOLLECTIBLE,
  buildLienRetainageTab,
  retainageContractFacts,
  retainageDeskStanding,
  retainageGoesTo,
  retainageMailedAgainst,
  type LienRetainageTabInput,
} from './lienRetainageTab'

// Every name, number and day here is made up. Today is 2026-12-03.
const TODAY = '2026-12-03'
const ENDED = '2026-11-13'
const DEADLINE = retainageDeadlineFor(ENDED)
// The desk's list holds the job, as on a job opened from the desk or one the database answered yes for.
const base: LienRetainageTabInput = { todayYmd: TODAY, contractEndedOn: ENDED, held: 4180, goesTo: 'The owner and ZZ Test Builder', hasGc: true, canOpenDesk: true, onDesk: true, fromDeskRow: false, canEditJob: true }
const tab = (over: Partial<LienRetainageTabInput> = {}) => buildLienRetainageTab({ ...base, ...over })
const lines = (t: ReturnType<typeof tab>) => t.lines.map((l) => [l.label, l.amount != null ? l.amount : l.value, l.tone ?? ''])

describe('the Lien window’s Retainage tab (punch list #486, finding 848)', () => {
  it('the last day to send is the lien kernel’s own day', () => {
    expect(DEADLINE).toBe('2026-12-14')
  })

  it('a notice still to send says where it stands on the desk, its days as values, what comes next and the one door', () => {
    const t = tab({ pile: 'awaiting' })
    expect(t.state).toBe('to_send')
    expect(t.standing).toBe('The retainage notice is drafted. It waits for approval.')
    expect(lines(t)).toEqual([
      ['Our contract ended', 'Nov 13', ''],
      ['Last day to send', 'Dec 14', ''],
      ['Days left', '11 days', ''],
      ['Retainage held', 4180, ''],
      ['Goes to', 'The owner and ZZ Test Builder', ''],
    ])
    expect(t.next).toBe('Next: the leader approves it on the Lien desk. Then the office mails it.')
    expect(t.doors).toEqual([{ key: 'desk', label: LIEN_RETAINAGE_TAB_DESK_DOOR, primary: true }])
    expect(t.note).toBe(LIEN_RETAINAGE_TAB_NOTE)
  })

  it('each pile on the desk has its own words, and a window that does not know the pile says only that it is still to send', () => {
    expect(tab({ pile: 'to_draft' }).standing).toBe('The retainage notice is not drafted yet.')
    expect(tab({ pile: 'ready' }).next).toBe('Next: the office prints and mails it from the Lien desk.')
    expect(tab({ pile: 'needs_owner' }).standing).toBe('The retainage notice needs the owner of the property first.')
    expect(tab({ pile: 'held' }).standing).toBe('The retainage notice is held on the Lien desk.')
    for (const pile of [null, undefined, 'clock_not_started', 'sent', 'missed'] as const) expect([tab({ pile }).standing, tab({ pile }).next]).toEqual(['The retainage notice is still to send.', 'Next: it is drafted, approved and mailed on the Lien desk.'])
    // The Next line already says where the notice is made, so the note under the doors is left out and nothing is said twice.
    expect(tab({ pile: null }).note).toBe('')
    expect(tab({ pile: 'to_draft' }).note).toBe(LIEN_RETAINAGE_TAB_NOTE)
  })

  it('leaves out a line the window cannot say, and says the last day and no retainage plainly', () => {
    expect(lines(tab({ held: null, goesTo: '' })).map((l) => l[0])).toEqual(['Our contract ended', 'Last day to send', 'Days left'])
    expect(lines(tab({ held: 0 }))[3]).toEqual(['Retainage held', 'none recorded', ''])
    expect(lines(tab({ todayYmd: DEADLINE }))[2]).toEqual(['Days left', 'today is the last day', ''])
    expect(lines(tab({ todayYmd: '2026-12-13' }))[2]).toEqual(['Days left', '1 day', ''])
    expect(tab({ canOpenDesk: false }).doors).toEqual([])
  })

  it('a mailed notice says its day, how it stood against the last day, each copy, and that nothing is waiting', () => {
    const t = tab({ mailed: { ymd: '2026-12-02', copies: [{ who: 'Owner of record', line: 'Certified mail ending 4417' }, { who: 'Original contractor', line: 'Certified mail ending 4424' }], hasPage: true } })
    expect(t.state).toBe('mailed')
    expect(plainSentence(t.standing)).toBe('The retainage notice was mailed Dec 2.')
    expect(lines(t)).toEqual([
      ['Our contract ended', 'Nov 13', ''],
      ['Last day to send', 'Dec 14', ''],
      ['Mailed', 'Dec 2, 12 days early', ''],
      ['To the owner of record', 'Certified mail ending 4417', ''],
      ['To the original contractor', 'Certified mail ending 4424', ''],
    ])
    expect(t.next).toBe(LIEN_RETAINAGE_TAB_DONE)
    // Finding 873: a mailed notice leaves the desk's list after its 30 days, so the desk door stands only from the desk's own row.
    expect(t.doors).toEqual([{ key: 'page', label: LIEN_RETAINAGE_TAB_PAGE_DOOR, primary: true }])
    expect(tab({ mailed: { ymd: '2026-12-02', copies: [], hasPage: true }, fromDeskRow: true }).doors).toEqual([{ key: 'page', label: LIEN_RETAINAGE_TAB_PAGE_DOOR, primary: true }, { key: 'desk', label: LIEN_RETAINAGE_TAB_DESK_DOOR, primary: false }])
    expect(t.note).toBe('')
  })

  it('a mailed notice with no page to draw keeps the desk’s door alone from the desk’s row, and one mailed late says so in red', () => {
    const late = tab({ mailed: { ymd: '2026-12-17', copies: [], hasPage: false }, todayYmd: '2026-12-20', fromDeskRow: true })
    expect(late.doors).toEqual([{ key: 'desk', label: LIEN_RETAINAGE_TAB_DESK_DOOR, primary: true }])
    expect(tab({ mailed: { ymd: '2026-12-17', copies: [], hasPage: false }, todayYmd: '2026-12-20' }).doors).toEqual([])
    expect(lines(late)[2]).toEqual(['Mailed', 'Dec 17, 3 days late', 'red'])
    expect([retainageMailedAgainst('2026-12-14', '2026-12-14'), retainageMailedAgainst('2026-12-13', '2026-12-14'), retainageMailedAgainst('x', '2026-12-14')]).toEqual(['on the last day', '1 day early', ''])
    // A mailed notice on a job whose contract day was cleared since still reads as mailed.
    expect(lines(tab({ contractEndedOn: null, mailed: { ymd: '2025-12-02', copies: [], hasPage: true } }))).toEqual([['Mailed', 'Dec 2, 2025', '']])
  })

  it('a job with no day our contract ended says no retainage is recorded and offers the day’s door to the office alone', () => {
    const t = tab({ contractEndedOn: null })
    expect([t.state, t.standing, t.next, t.note]).toEqual(['none', LIEN_RETAINAGE_TAB_NONE, LIEN_RETAINAGE_TAB_NONE_NEXT, ''])
    expect(t.lines).toEqual([])
    expect(t.doors).toEqual([{ key: 'contract_end', label: LIEN_RETAINAGE_TAB_DAY_DOOR, primary: true }])
    expect(tab({ contractEndedOn: '', canEditJob: false }).doors).toEqual([])
    expect(tab({ contractEndedOn: 'soon' }).state).toBe('none')
  })

  it('a window that has closed says the day it closed, in red, and offers no draft', () => {
    const t = tab({ todayYmd: '2026-12-20', pile: 'missed' })
    expect(t.state).toBe('closed')
    expect(plainSentence(t.standing)).toBe('The last day to send the retainage notice was Dec 14. No mailed notice is on record.')
    expect(lines(t)[2]).toEqual(['Days left', '6 days past', 'red'])
    expect(t.next).toContain('It does not give legal advice.')
    expect(t.note).toBe('')
    // A day in another year says its year.
    expect(plainSentence(tab({ todayYmd: '2027-01-05' }).standing)).toBe('The last day to send the retainage notice was Dec 14, 2026. No mailed notice is on record.')
  })

  it('names who the notice goes to only on a job under a GC', () => {
    expect(retainageGoesTo(true, ' ZZ Test Builder ')).toBe('The owner and ZZ Test Builder')
    expect(retainageGoesTo(true, null)).toBe('The owner and the general contractor')
    expect(retainageGoesTo(false, 'ZZ Test Builder')).toBe('')
  })
})

describe('a door lands where its words say (finding 873)', () => {
  const doors = (over: Partial<LienRetainageTabInput>) => tab(over).doors.map((d) => [d.key, d.label])
  const off = { onDesk: false } as const

  it('a desk door is drawn only while the desk’s list holds the job, in every state', () => {
    expect(doors({})).toEqual([['desk', LIEN_RETAINAGE_TAB_DESK_DOOR]])
    expect(doors({ todayYmd: '2026-12-20' })).toEqual([['desk', LIEN_RETAINAGE_TAB_DESK_DOOR]])
    for (const over of [{}, { todayYmd: '2026-12-20' }, { contractEndedOn: null }, { held: 0 }, { hasGc: false }, { mailed: { ymd: '2026-12-02', copies: [], hasPage: true } }] as const) {
      expect(tab({ ...off, ...over }).doors.some((d) => d.key === 'desk')).toBe(false)
    }
    // The opener cannot reach the desk: no desk door even on a listed job.
    expect(doors({ canOpenDesk: false })).toEqual([])
  })

  it('no retainage on a job with a GC: the day’s door goes to Edit Job, on our contract', () => {
    const t = tab({ ...off, contractEndedOn: null })
    expect(t.doors).toEqual([{ key: 'contract_end', label: LIEN_RETAINAGE_TAB_DAY_DOOR, primary: true }])
    expect(LIEN_RETAINAGE_TAB_LANDING.contract_end).toBe('lien-contract')
    // The same door whether or not the desk lists the job: one landing for the press.
    expect(doors({ contractEndedOn: null })).toEqual([['contract_end', LIEN_RETAINAGE_TAB_DAY_DOOR]])
  })

  it('no retainage on a job with no GC: the words say why, and the door adds the general contractor', () => {
    const t = tab({ ...off, contractEndedOn: null, hasGc: false, goesTo: '' })
    expect([t.state, t.standing, t.next]).toEqual(['none', LIEN_RETAINAGE_TAB_NONE, LIEN_RETAINAGE_TAB_NO_GC])
    expect(t.doors).toEqual([{ key: 'gc', label: LIEN_RETAINAGE_TAB_GC_DOOR, primary: true }])
    expect(LIEN_RETAINAGE_TAB_LANDING.gc).toBe('gc')
    expect(tab({ ...off, contractEndedOn: null, hasGc: false, canEditJob: false }).doors).toEqual([])
  })

  it('closed: the desk while it still lists the job, then the office changes the day in Edit Job', () => {
    expect(doors({ todayYmd: '2026-12-20' })).toEqual([['desk', LIEN_RETAINAGE_TAB_DESK_DOOR]])
    expect(doors({ ...off, whyOff: 'past_window', todayYmd: '2027-01-05' })).toEqual([['contract_end', LIEN_RETAINAGE_TAB_CHANGE_DAY_DOOR]])
    expect(doors({ ...off, whyOff: 'past_window', todayYmd: '2027-01-05', canEditJob: false })).toEqual([])
    // With no GC over it Edit Job has no row for the day, so the door adds the GC.
    expect(doors({ ...off, todayYmd: '2027-01-05', hasGc: false })).toEqual([['gc', LIEN_RETAINAGE_TAB_GC_DOOR]])
  })

  it('still to send, and no retainage held is recorded: no desk door, the office sets the retainage held', () => {
    const t = tab({ ...off, whyOff: 'no_retainage', held: 0 })
    expect([t.state, t.standing, t.next, t.note]).toEqual(['to_send', 'The retainage notice is still to send.', LIEN_RETAINAGE_TAB_NO_HELD, ''])
    expect(t.doors).toEqual([{ key: 'held', label: LIEN_RETAINAGE_TAB_HELD_DOOR, primary: true }])
    expect(LIEN_RETAINAGE_TAB_LANDING.held).toBe('lien-contract')
    // The same before the database has answered, and when the window holds no figure.
    expect(doors({ ...off, held: null })).toEqual([['held', LIEN_RETAINAGE_TAB_HELD_DOOR]])
    expect(doors({ ...off, held: 0, canEditJob: false })).toEqual([])
  })

  it('still to send, off the list for another reason: no door, and an uncollectible job says so', () => {
    const waiting = tab({ ...off })
    expect([waiting.next, waiting.doors]).toEqual(['Next: it is drafted, approved and mailed on the Lien desk.', []])
    const gone = tab({ ...off, whyOff: 'uncollectible' })
    expect([gone.next, gone.doors]).toEqual([LIEN_RETAINAGE_TAB_UNCOLLECTIBLE, []])
    expect(doors({ ...off, hasGc: false })).toEqual([['gc', LIEN_RETAINAGE_TAB_GC_DOOR]])
  })

  it('the desk’s answer: its own row knows, a yes is a yes, and anything short of a yes is no', () => {
    expect(retainageDeskStanding(true, null)).toEqual({ onDesk: true, whyOff: null })
    expect(retainageDeskStanding(false, { on_desk: true, why_off: null })).toEqual({ onDesk: true, whyOff: null })
    expect(retainageDeskStanding(false, { on_desk: false, why_off: 'past_window' })).toEqual({ onDesk: false, whyOff: 'past_window' })
    // Not landed, failed, or no row for a person outside the office.
    expect(retainageDeskStanding(false, null)).toEqual({ onDesk: false, whyOff: null })
    expect(retainageDeskStanding(false, undefined)).toEqual({ onDesk: false, whyOff: null })
    // A reason this client does not know is no reason, and never a yes.
    expect(retainageDeskStanding(false, { on_desk: null, why_off: 'something_new' })).toEqual({ onDesk: false, whyOff: null })
  })

  it('a job the desk leaves out for this viewer has no desk door, whatever the database says (finding 1002)', () => {
    // A ZZ test job, for everyone but a dev who switched them on: the database's yes does not know the switch.
    expect(retainageDeskStanding(false, { on_desk: true, why_off: null }, true)).toEqual({ onDesk: false, whyOff: null })
    expect(retainageDeskStanding(false, { on_desk: false, why_off: 'past_window' }, true)).toEqual({ onDesk: false, whyOff: null })
    // Opened from the desk's own row, the desk is showing the job.
    expect(retainageDeskStanding(true, null, true)).toEqual({ onDesk: true, whyOff: null })
  })

  it('every door’s words are held to the plain-words rules, and each key has a landing', () => {
    for (const w of [LIEN_RETAINAGE_TAB_NO_GC, LIEN_RETAINAGE_TAB_NO_HELD, LIEN_RETAINAGE_TAB_UNCOLLECTIBLE]) {
      for (const sentence of w.split(/(?<=\.)\s+/)) expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(20)
      expect(w).not.toMatch(/[—;()]/)
    }
    expect(Object.keys(LIEN_RETAINAGE_TAB_LANDING).sort()).toEqual(['contract_end', 'desk', 'gc', 'held', 'page'])
  })
})

describe('the contract facts the tab counts from (finding 874)', () => {
  it('takes the window’s own read over the opener’s row, which can be a save behind', () => {
    expect(retainageContractFacts({ lien_contract_ended_on: '2026-11-20', lien_retainage_held: 1250 }, { lien_contract_ended_on: null, lien_retainage_held: null })).toEqual({ contractEndedOn: '2026-11-20', held: 1250 })
    // A day taken off in Edit Job reads as off, not as the opener's older day.
    expect(retainageContractFacts({ lien_contract_ended_on: null, lien_retainage_held: null }, { lien_contract_ended_on: '2026-11-20', lien_retainage_held: 1250 })).toEqual({ contractEndedOn: null, held: null })
  })

  it('stands on the opener’s row until the read lands, and when the read holds no such column', () => {
    expect(retainageContractFacts(null, { lien_contract_ended_on: '2026-11-20T00:00:00Z', lien_retainage_held: '980.50' })).toEqual({ contractEndedOn: '2026-11-20', held: 980.5 })
    expect(retainageContractFacts({}, { lien_contract_ended_on: '2026-11-20', lien_retainage_held: 0 })).toEqual({ contractEndedOn: '2026-11-20', held: 0 })
    expect(retainageContractFacts(null, null)).toEqual({ contractEndedOn: null, held: null })
  })
})
