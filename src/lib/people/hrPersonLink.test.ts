import { describe, expect, it } from 'vitest'
import { HR_LINK_UNKNOWN_WORDS, NO_HR_LANDING, dropHrPersonParams, hrLinkLanding, hrPersonParams, hrPressMarks, readHrPersonLink, type HrPersonLink } from './hrPersonLink'
import { claimPersonDeskLink } from './personDeskLink'

const MARCUS = '11111111-1111-4111-8111-111111111111'
const DANNY = '22222222-2222-4222-8222-222222222222'

describe('readHrPersonLink', () => {
  it('opens a person the reader can see', () => {
    expect(readHrPersonLink(MARCUS, [DANNY, MARCUS])).toEqual({ kind: 'open', personId: MARCUS })
  })
  it('reads no link when the address carries none', () => {
    expect(readHrPersonLink(null, [MARCUS])).toEqual({ kind: 'none' })
    expect(readHrPersonLink('  ', [MARCUS])).toEqual({ kind: 'none' })
  })
  it('names an id that matches no one, or a person the reader may not see, as unknown', () => {
    expect(readHrPersonLink('33333333-3333-4333-8333-333333333333', [MARCUS])).toEqual({ kind: 'unknown' })
    expect(readHrPersonLink(MARCUS, [])).toEqual({ kind: 'unknown' })
  })
  it('opens the person whose login the id names, by the person’s own id (finding 503)', () => {
    const LOGIN = '44444444-4444-4444-8444-444444444444'
    const byLogin = new Map([[LOGIN, MARCUS]])
    expect(readHrPersonLink(LOGIN, [DANNY, MARCUS], byLogin)).toEqual({ kind: 'open', personId: MARCUS })
    // A person's own id is read first, and an id that is nobody's login is still unknown.
    expect(readHrPersonLink(DANNY, [DANNY, MARCUS], byLogin)).toEqual({ kind: 'open', personId: DANNY })
    expect(readHrPersonLink('33333333-3333-4333-8333-333333333333', [MARCUS], byLogin)).toEqual({ kind: 'unknown' })
  })
})

describe('hrPersonParams', () => {
  it('writes the person a press on the roster opens, keeping the page tab', () => {
    const next = hrPersonParams(new URLSearchParams('tab=hr'), MARCUS)
    expect(next.toString()).toBe(`tab=hr&person=${MARCUS}`)
  })
  it('keeps the theme on the same person and drops it on another', () => {
    const prev = new URLSearchParams(`tab=hr&person=${MARCUS}&theme=t1`)
    expect(hrPersonParams(prev, MARCUS).get('theme')).toBe('t1')
    expect(hrPersonParams(prev, DANNY).get('theme')).toBeNull()
    expect(hrPersonParams(prev, DANNY).get('person')).toBe(DANNY)
  })
  it('back to the roster takes the person and the theme off', () => {
    expect(hrPersonParams(new URLSearchParams(`tab=hr&person=${MARCUS}&theme=t1`), null).toString()).toBe('tab=hr')
  })
  it('leaving HR takes its person and theme off the address', () => {
    expect(dropHrPersonParams(new URLSearchParams(`tab=hr&person=${MARCUS}&theme=t1&view=x`)).toString()).toBe('tab=hr&view=x')
  })
  it('the unknown line is one plain sentence pair', () => {
    expect(HR_LINK_UNKNOWN_WORDS).not.toMatch(/[—–;()]/)
  })
})

describe('claimPersonDeskLink', () => {
  it('leaves a bare HR id on the address for People → HR', () => {
    // The fault: the global handler stripped every person=, so the HR link lost its person.
    expect(claimPersonDeskLink(new URLSearchParams(`tab=hr&person=${MARCUS}`))).toBeNull()
  })
  it('leaves the pay Ledger’s name key alone', () => {
    expect(claimPersonDeskLink(new URLSearchParams('tab=pay_stubs&view=ledger&person=marcus%20reed'))).toBeNull()
  })
  it('claims a desk key and takes its params off the address', () => {
    const claim = claimPersonDeskLink(new URLSearchParams(`tab=users&person=p:${MARCUS}&section=paperwork&flow=bring_back`))
    expect(claim?.open).toEqual({ personId: MARCUS, section: 'paperwork', flow: 'bring_back' })
    expect(claim?.next.toString()).toBe('tab=users')
  })
  it('claims a login key', () => {
    const claim = claimPersonDeskLink(new URLSearchParams(`person=u:${DANNY}`))
    expect(claim?.open).toEqual({ userId: DANNY, section: null, flow: null })
    expect(claim?.next.toString()).toBe('')
  })
})

describe('hrLinkLanding and hrPressMarks: a link that lands, and a press that does not (findings 497 and 546)', () => {
  const none: HrPersonLink = { kind: 'none' }
  const open = (personId: string): HrPersonLink => ({ kind: 'open', personId })
  const unknown: HrPersonLink = { kind: 'unknown' }

  it('a link to a person lands once, and a look at the same address again does not', () => {
    const first = hrLinkLanding(NO_HR_LANDING, open(MARCUS), MARCUS)
    expect(first.lands).toBe(true)
    // The roster read again: the same address, nothing new to land on.
    expect(hrLinkLanding(first.marks, open(MARCUS), MARCUS).lands).toBe(false)
  })

  it('a press on a name does not land when the address shows it', () => {
    const pressed = hrPressMarks(DANNY, null)
    expect(hrLinkLanding(pressed, open(DANNY), DANNY).lands).toBe(false)
  })

  it('a look at an address with no person, run after the press, leaves the press its mark (finding 546)', () => {
    // The order that failed in the merge queue: the press, then the look that follows the list's first draw, then
    // the address the press wrote. With one mark the second step cleared the first, and the third read as a link.
    const pressed = hrPressMarks(DANNY, null)
    const late = hrLinkLanding(pressed, none, null)
    expect(late.lands).toBe(false)
    const shown = hrLinkLanding(late.marks, open(DANNY), DANNY)
    expect(shown.lands).toBe(false)
    // The mark is spent once the address shows it.
    expect(shown.marks).toEqual({ landedFor: DANNY, ownWrite: null })
  })

  it('a press on the person the address already names waits for no write', () => {
    expect(hrPressMarks(DANNY, DANNY)).toEqual({ landedFor: DANNY, ownWrite: null })
  })

  it('back to the list and a link to the same person lands again', () => {
    const pressed = hrLinkLanding(hrPressMarks(DANNY, null), open(DANNY), DANNY).marks
    const back = hrLinkLanding(pressed, none, null).marks
    expect(hrLinkLanding(back, open(DANNY), DANNY).lands).toBe(true)
  })

  it('a login’s id lands once, and the address rewritten to the person’s own id does not land again', () => {
    const LOGIN = '44444444-4444-4444-8444-444444444444'
    const first = hrLinkLanding(NO_HR_LANDING, open(MARCUS), LOGIN)
    expect(first.lands).toBe(true)
    expect(hrLinkLanding(first.marks, open(MARCUS), MARCUS).lands).toBe(false)
  })

  it('a link that names no one lands once on its line', () => {
    const NOBODY = '33333333-3333-4333-8333-333333333333'
    const first = hrLinkLanding(NO_HR_LANDING, unknown, NOBODY)
    expect(first.lands).toBe(true)
    expect(hrLinkLanding(first.marks, unknown, NOBODY).lands).toBe(false)
  })
})
