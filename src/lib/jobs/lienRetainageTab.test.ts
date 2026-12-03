import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { retainageDeadlineFor } from './lienDeadlines'
import { LIEN_RETAINAGE_TAB_DAY_DOOR, LIEN_RETAINAGE_TAB_DESK_DOOR, LIEN_RETAINAGE_TAB_DONE, LIEN_RETAINAGE_TAB_NONE, LIEN_RETAINAGE_TAB_NONE_NEXT, LIEN_RETAINAGE_TAB_NOTE, LIEN_RETAINAGE_TAB_PAGE_DOOR, buildLienRetainageTab, retainageContractFacts, retainageGoesTo, retainageMailedAgainst, type LienRetainageTabInput } from './lienRetainageTab'

// Every name, number and day here is made up. Today is 2026-12-03.
const TODAY = '2026-12-03'
const ENDED = '2026-11-13'
const DEADLINE = retainageDeadlineFor(ENDED)
const base: LienRetainageTabInput = { todayYmd: TODAY, contractEndedOn: ENDED, held: 4180, goesTo: 'The owner and ZZ Test Builder', canOpenDesk: true, canSetDay: true }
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
    expect(t.doors).toEqual([{ key: 'page', label: LIEN_RETAINAGE_TAB_PAGE_DOOR, primary: true }, { key: 'desk', label: LIEN_RETAINAGE_TAB_DESK_DOOR, primary: false }])
    expect(t.note).toBe('')
  })

  it('a mailed notice with no page to draw keeps the desk’s door alone, and one mailed late says so in red', () => {
    const late = tab({ mailed: { ymd: '2026-12-17', copies: [], hasPage: false }, todayYmd: '2026-12-20' })
    expect(late.doors).toEqual([{ key: 'desk', label: LIEN_RETAINAGE_TAB_DESK_DOOR, primary: true }])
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
    expect(tab({ contractEndedOn: '', canSetDay: false }).doors).toEqual([])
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
