// @vitest-environment jsdom
/**
 * Messages, cut 2: the who-has-it pill (v2.5289). Its words for nobody, me and a teammate, the picker's rows with what
 * each teammate holds open, and a pick that hands it on, puts it back, or changes nothing. The people are the
 * prototype's demo people. Since v2.8768 the picker is a small window with *I'll take it* as its one filled press, and
 * a Follow up row draws the pill as a face.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FollowUpContact } from '../../lib/followUp/followUpRows'
import type { QueueContact } from '../../lib/followUp/queue'
import { OFFICE_HOURS, type OfficeHours } from '../../lib/messages/hasRule'
import { WhoHasItPill, type Teammate, type WhoHasItPillProps } from './WhoHasItPill'

afterEach(cleanup)

const ME: Teammate = { id: 'u-robert', name: 'Robert', role: 'estimator' }
const ROSA: Teammate = { id: 'u-rosa', name: 'Rosa', role: 'assistant' }
/** The real team's shape (v2.6506): an owner, a dev, a controller and a second estimator beside Rosa. */
const MALACHI: Teammate = { id: 'u-malachi', name: 'Malachi', role: 'master_technician' }
const WILLIAM: Teammate = { id: 'u-william', name: 'William', role: 'dev' }
const CAL: Teammate = { id: 'u-cal', name: 'Cal', role: 'controller' }
const WENDI: Teammate = { id: 'u-wendi', name: 'Wendi', role: 'estimator' }
const WIDE_TEAM = [ME, WILLIAM, ROSA, MALACHI, WENDI, CAL]

const greg = (patch: Partial<FollowUpContact> = {}): FollowUpContact => ({
  id: 'greg',
  kind: 'trade',
  name: 'Greg Paulk',
  company: 'Hillside Excavation',
  state: 'waiting',
  has: null,
  hasUserId: null,
  hasSince: null,
  hasHow: null,
  ...patch,
})

/** Rosa holds Priya open; Elena is done, so she is not counted. */
const EVERYONE: QueueContact[] = [
  greg(),
  { id: 'priya', kind: 'customer', name: 'Dr. Priya Raman', state: 'waiting', has: 'Rosa' },
  { id: 'elena', kind: 'customer', name: 'Elena Marchetti', state: 'done', has: 'Rosa' },
]

function renderPill(contact: FollowUpContact, over: Partial<WhoHasItPillProps> = {}) {
  const onHand = vi.fn()
  render(<WhoHasItPill contact={contact} me={ME} team={[ME, ROSA]} everyone={EVERYONE} todayYmd="2026-10-02" nowIso="2026-10-02T17:00:00.000Z" onHand={onHand} {...over} />)
  return onHand
}

describe('WhoHasItPill', () => {
  it('nobody has it: take it, or hand it to a teammate with what they hold', () => {
    const onHand = renderPill(greg())
    fireEvent.click(screen.getByRole('button', { name: 'Nobody has it · Take it' }))
    expect(screen.getByRole('dialog', { name: 'Who has it?' })).toBeTruthy()
    expect(screen.getByText('Nobody has Greg Paulk yet.')).toBeTruthy()
    expect(screen.getByText('Or hand it to someone')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^I'll take it/ }).textContent).toContain('So nobody else answers it too.')
    expect(screen.getByRole('menuitemradio', { name: /^Rosa/ }).textContent).toContain('office · holds 1 waiting')
    expect(screen.queryByRole('menuitemradio', { name: /^Nobody/ })).toBeNull()

    fireEvent.click(screen.getByRole('menuitemradio', { name: /^Rosa/ }))
    expect(onHand).toHaveBeenCalledWith('u-rosa')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('a teammate has it: take it from them or put it back, and picking them again changes nothing', () => {
    const onHand = renderPill(greg({ has: 'Rosa', hasUserId: 'u-rosa', hasSince: '2026-09-26T19:30:00.000Z', hasHow: 'took' }))
    const pill = screen.getByRole('button', { name: 'Rosa has this' })
    expect(pill.getAttribute('title')).toMatch(/^Rosa claimed it, so nobody else answers it\. Since .+\.$/)

    fireEvent.click(pill)
    expect(screen.getByRole('button', { name: /^I'll take it/ }).textContent).toContain('Rosa sees it move to you. The thread says so.')
    expect(screen.getByRole('menuitemradio', { name: /^Rosa/ }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^Rosa/ }))
    expect(onHand).not.toHaveBeenCalled()

    fireEvent.click(pill)
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^Nobody/ }))
    expect(onHand).toHaveBeenCalledWith(null)
  })

  it('mine: nothing to take, and Close or a press on the dim closes the window', () => {
    renderPill(greg({ has: 'Robert', hasUserId: 'u-robert', hasSince: '2026-10-02T15:00:00.000Z', hasHow: 'took' }))
    const pill = screen.getByRole('button', { name: 'Robert has this' })
    fireEvent.click(pill)
    expect(screen.getByRole('menu', { name: 'Who has Greg Paulk' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^I'll take it/ })).toBeNull()
    expect(screen.getByText('Hand it to someone')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(pill)
    const dim = screen.getByRole('dialog')
    fireEvent.mouseDown(dim)
    fireEvent.click(dim)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a press in the window never reaches the row under it, and Escape never reaches the window under it', () => {
    const rowPress = vi.fn()
    const under = vi.fn()
    window.addEventListener('keydown', under)
    try {
      render(
        <div onClick={rowPress}>
          <WhoHasItPill face contact={greg()} me={ME} team={[ME, ROSA]} everyone={EVERYONE} todayYmd="2026-10-02" nowIso="2026-10-02T17:00:00.000Z" onHand={vi.fn()} />
        </div>,
      )
      const face = screen.getByRole('button', { name: 'Nobody has it · Take it' })
      fireEvent.click(face)
      rowPress.mockClear()
      const dim = screen.getByRole('dialog')
      fireEvent.mouseDown(dim)
      fireEvent.click(dim)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(rowPress).not.toHaveBeenCalled()

      fireEvent.click(face)
      fireEvent.keyDown(screen.getByRole('textbox', { name: 'Find a teammate' }), { key: 'Escape' })
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(under).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(face)
    } finally {
      window.removeEventListener('keydown', under)
    }
  })

  it('waits while its press runs', () => {
    renderPill(greg(), { busy: true })
    expect((screen.getByRole('button', { name: 'Nobody has it · Take it' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('bare, in the thread header (v2.5542): the header control class in place of the border; a row keeps its border', () => {
    renderPill(greg(), { bare: true })
    const bare = screen.getByRole('button', { name: 'Nobody has it · Take it' })
    expect(bare.className).toBe('thread-head-control')
    expect(bare.style.border).toBe('')
    cleanup()
    renderPill(greg())
    const row = screen.getByRole('button', { name: 'Nobody has it · Take it' })
    expect(row.className).toBe('')
    expect(row.style.border).toContain('1px solid')
  })
})

/** Mon to Fri, 6 AM to 8 PM, as the mock-up's example person set it; Chicago, Wednesday 2026-10-28 at 11 PM (CDT). */
const WEEKDAYS: OfficeHours = { ...OFFICE_HOURS, days: [1, 2, 3, 4, 5], opens: '06:00', closes: '20:00', always: false }
const LATE_WED = '2026-10-29T04:00:00.000Z'

describe('WhoHasItPill: who is off (v2.6060, punch list #141 PR 4)', () => {
  it('says the holder is off until their hours open, and what that means', () => {
    renderPill(greg({ has: 'Rosa', hasUserId: 'u-rosa' }), { pushHours: new Map([['u-rosa', WEEKDAYS]]), nowIso: LATE_WED })
    const pill = screen.getByRole('button', { name: 'Rosa has this · off until 6 AM' })
    expect(pill.title).toBe('Rosa has the replies and is off until 6 AM. The office hears at once. Rosa sees what waited on their Dashboard at 6 AM.')
  })

  it('says you are off when it is yours and your hours are closed', () => {
    renderPill(greg({ has: 'Robert', hasUserId: 'u-robert' }), { pushHours: new Map([['u-robert', WEEKDAYS]]), nowIso: LATE_WED })
    const pill = screen.getByRole('button', { name: 'Robert has this · off until 6 AM' })
    expect(pill.title).toBe('You are off until 6 AM, so a push waits for you. The office hears at once. Your Dashboard lists what waited.')
  })

  it('with nobody holding it and every office member off, says the office is off, and still takes a press', () => {
    const onHand = renderPill(greg(), { pushHours: new Map([['u-robert', WEEKDAYS], ['u-rosa', WEEKDAYS]]), nowIso: LATE_WED })
    const pill = screen.getByRole('button', { name: 'Nobody has it · the office is off until 6 AM' })
    expect(pill.title).toBe('Everyone in the office is off until 6 AM. The reply waits on Needs a reply. Each of them sees it on their Dashboard at 6 AM. Press to take it or hand it to someone.')
    fireEvent.click(pill)
    fireEvent.click(screen.getByRole('button', { name: /^I'll take it/ }))
    expect(onHand).toHaveBeenCalledWith('u-robert')
  })

  it('reads as before while the holder is on, when a member has no row, and without the hours', () => {
    renderPill(greg({ has: 'Rosa', hasUserId: 'u-rosa' }), { pushHours: new Map([['u-rosa', WEEKDAYS]]), nowIso: '2026-10-28T15:00:00.000Z' })
    expect(screen.getByRole('button', { name: 'Rosa has this' })).toBeTruthy()
    cleanup()
    // Robert has no row: pushed any time, so the office is never off.
    renderPill(greg(), { pushHours: new Map([['u-rosa', WEEKDAYS]]), nowIso: LATE_WED })
    expect(screen.getByRole('button', { name: 'Nobody has it · Take it' })).toBeTruthy()
    cleanup()
    renderPill(greg({ has: 'Rosa', hasUserId: 'u-rosa' }), { nowIso: LATE_WED })
    expect(screen.getByRole('button', { name: 'Rosa has this' })).toBeTruthy()
  })
})

describe('WhoHasItPill: a face alone in a folded thread header (punch list #348)', () => {
  it('draws the holder’s initials and no words; the words are its name and its hover', () => {
    renderPill(greg({ has: 'Rosa', hasUserId: 'u-rosa', hasSince: '2026-09-26T19:30:00.000Z', hasHow: 'took' }), { bare: true, face: true })
    const face = screen.getByRole('button', { name: 'Rosa has this' })
    // Rosa and Robert would both draw R, so each takes the start of their name that parts them (`whoFace.ts`).
    expect(face.textContent).toBe('Ros')
    expect(face.getAttribute('data-who-kind')).toBe('theirs')
    expect(face.getAttribute('aria-label')).toBe('Rosa has this')
    expect(face.getAttribute('title')).toMatch(/^Rosa claimed it, so nobody else answers it\./)
    expect(face.className).toBe('thread-head-control')
    expect(face.style.padding).toBe('0px')
    expect(face.hasAttribute('data-who-face')).toBe(true)
  })

  it('nobody has it: a plus in an empty ring that opens the same window, and I’ll take it takes it', () => {
    const onHand = renderPill(greg(), { bare: true, face: true })
    const face = screen.getByRole('button', { name: 'Nobody has it · Take it' })
    expect(face.textContent).toBe('+')
    expect(face.getAttribute('data-who-kind')).toBe('nobody')
    fireEvent.click(face)
    expect(screen.getByText('Nobody has Greg Paulk yet.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^I'll take it/ }))
    expect(onHand).toHaveBeenCalledWith('u-robert')
  })

  it('mine: my letters on a solid fill inside a ring, so it reads apart from a teammate’s with no colour', () => {
    renderPill(greg({ has: 'Robert', hasUserId: 'u-robert' }), { bare: true, face: true })
    const face = screen.getByRole('button', { name: 'Robert has this' })
    expect(face.textContent).toBe('Rob')
    expect(face.getAttribute('data-who-kind')).toBe('mine')
    expect((face.firstElementChild as HTMLElement).style.boxShadow).toContain('#2563eb')
    cleanup()
    renderPill(greg({ has: 'Rosa', hasUserId: 'u-rosa' }), { bare: true, face: true })
    expect((screen.getByRole('button', { name: 'Rosa has this' }).firstElementChild as HTMLElement).style.boxShadow).toBe('')
  })

  it('wears a moon while the holder is off, and the window says who is off, since a phone has no hover', () => {
    renderPill(greg({ has: 'Rosa', hasUserId: 'u-rosa' }), { bare: true, face: true, pushHours: new Map([['u-rosa', WEEKDAYS]]), nowIso: LATE_WED })
    const face = screen.getByRole('button', { name: 'Rosa has this · off until 6 AM' })
    expect(face.textContent).toBe('Ros')
    expect(face.querySelector('[data-who-moon]')).toBeTruthy()
    fireEvent.click(face)
    expect(screen.getByRole('dialog').querySelector('[data-who-off]')?.textContent).toBe('Rosa has the replies and is off until 6 AM. The office hears at once. Rosa sees what waited on their Dashboard at 6 AM.')
    // The team's own list says it too, beside what each holds.
    expect(screen.getByRole('menuitemradio', { name: /^Rosa/ }).textContent).toContain('office · holds 1 waiting · off until 6 AM')
  })

  it('nobody has it and the whole office is off: the moon rides the empty ring', () => {
    renderPill(greg(), { bare: true, face: true, pushHours: new Map([['u-robert', WEEKDAYS], ['u-rosa', WEEKDAYS]]), nowIso: LATE_WED })
    const face = screen.getByRole('button', { name: 'Nobody has it · the office is off until 6 AM' })
    expect(face.textContent).toBe('+')
    expect(face.querySelector('[data-who-moon]')).toBeTruthy()
  })

  it('no moon and no line while nobody is off; the worded pill says it in words and wears no moon', () => {
    renderPill(greg({ has: 'Rosa', hasUserId: 'u-rosa' }), { bare: true, face: true })
    const face = screen.getByRole('button', { name: 'Rosa has this' })
    expect(face.querySelector('[data-who-moon]')).toBeNull()
    fireEvent.click(face)
    expect(screen.getByRole('dialog').querySelector('[data-who-off]')).toBeNull()
    expect(screen.getByRole('menuitemradio', { name: /^Rosa/ }).textContent).not.toContain('off until')
    cleanup()
    renderPill(greg({ has: 'Rosa', hasUserId: 'u-rosa' }), { bare: true, pushHours: new Map([['u-rosa', WEEKDAYS]]), nowIso: LATE_WED })
    const whole = screen.getByRole('button', { name: 'Rosa has this · off until 6 AM' })
    expect(whole.textContent).toBe('RosRosa has this · off until 6 AM')
    expect(whole.getAttribute('aria-label')).toBeNull()
    expect(whole.hasAttribute('data-who-face')).toBe(false)
    expect(whole.querySelector('[data-who-moon]')).toBeNull()
    fireEvent.click(whole)
    expect(screen.getByRole('dialog').querySelector('[data-who-off]')).toBeTruthy()
  })
})

describe('WhoHasItPill: the face on a Follow up row (v2.8768)', () => {
  it('draws no words and no border, in the row face’s own box, with the pill’s words as its name and its hover', () => {
    renderPill(greg({ has: 'Rosa', hasUserId: 'u-rosa', hasSince: '2026-09-26T19:30:00.000Z', hasHow: 'took' }), { face: true })
    const face = screen.getByRole('button', { name: 'Rosa has this' })
    expect(face.textContent).toBe('Ros')
    expect(face.className).toBe('whoFaceRow')
    expect(face.style.border).toBe('')
    expect(face.getAttribute('title')).toMatch(/^Rosa claimed it, so nobody else answers it\. Since /)
    expect((face.firstElementChild as HTMLElement).style.width).toBe('28px')
  })

  it('a kept row holds the face: dead, with reading again as its hover', () => {
    renderPill(greg(), { face: true, held: true })
    const face = screen.getByRole('button', { name: 'Nobody has it · Take it' }) as HTMLButtonElement
    expect(face.disabled).toBe(true)
    expect(face.className).toBe('whoFaceRow keptPress')
    expect(face.title).toBe('reading again…')
    fireEvent.click(face)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('two teammates never draw the same letters, on the face or in the list', () => {
    renderPill(greg({ has: 'Wendi', hasUserId: 'u-wendi' }), { face: true, team: WIDE_TEAM })
    const face = screen.getByRole('button', { name: 'Wendi has this' })
    expect(face.textContent).toBe('We')
    fireEvent.click(face)
    const letters = (name: RegExp) => screen.getByRole('menuitemradio', { name }).querySelector('[aria-hidden]')?.textContent
    expect([letters(/^Wendi/), letters(/^William/), letters(/^Cal/), letters(/^Nobody/)]).toEqual(['We', 'Wi', 'C', '+'])
  })
})

/** A phone's width: `useNarrowViewport640` reads matchMedia, which jsdom lacks, so a wide screen is the default. */
function phoneWidth(): () => void {
  const was = window.matchMedia
  window.matchMedia = ((q: string) => ({ matches: q.includes('640'), media: q, addEventListener: () => {}, removeEventListener: () => {}, onchange: null, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
  return () => {
    window.matchMedia = was
  }
}

/** A row's name line: the span after the hidden avatar, its first line. */
const rowName = (row: HTMLElement) => row.querySelector('[aria-hidden]')?.nextElementSibling?.firstElementChild?.textContent ?? ''

describe('WhoHasItPill: the menu finds a person and leads with the office (v2.6506)', () => {
  it('focuses the search box on open, lists the office and estimators first, then the owner and devs, each by name', () => {
    renderPill(greg(), { team: WIDE_TEAM })
    fireEvent.click(screen.getByRole('button', { name: 'Nobody has it · Take it' }))
    const box = screen.getByRole('textbox', { name: 'Find a teammate' }) as HTMLInputElement
    expect(document.activeElement).toBe(box)
    expect(box.placeholder).toBe('Type a name')
    expect(screen.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Office and estimators', 'Owner and devs'])
    expect(screen.getByRole('button', { name: /^I'll take it/ })).toBeTruthy()
    expect(screen.getAllByRole('menuitemradio').map(rowName)).toEqual(['Cal', 'Rosa', 'Wendi', 'Malachi', 'William'])
    expect(screen.getByRole('menuitemradio', { name: /^Cal/ }).textContent).toContain('controller · holds 0 waiting')
  })

  it('typing narrows the list by name, lights the run, and Enter hands it to the lit person', () => {
    const onHand = renderPill(greg(), { team: WIDE_TEAM })
    fireEvent.click(screen.getByRole('button', { name: 'Nobody has it · Take it' }))
    const box = screen.getByRole('textbox', { name: 'Find a teammate' })
    fireEvent.change(box, { target: { value: 'ro' } })
    expect(screen.getAllByRole('menuitemradio').map((r) => r.textContent)).toHaveLength(1)
    const rosa = screen.getByRole('menuitemradio', { name: /^Rosa/ })
    expect(rosa.querySelector('mark')?.textContent).toBe('Ro')
    expect(rosa.hasAttribute('data-lit')).toBe(true)
    expect(screen.queryByRole('button', { name: /^I'll take it/ })).toBeNull()
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onHand).toHaveBeenCalledWith('u-rosa')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('with nothing typed Enter takes it, and the arrows walk the rows before Enter', () => {
    const onHand = renderPill(greg(), { team: WIDE_TEAM })
    fireEvent.click(screen.getByRole('button', { name: 'Nobody has it · Take it' }))
    const box = screen.getByRole('textbox', { name: 'Find a teammate' })
    expect(screen.getByRole('button', { name: /^I'll take it/ }).hasAttribute('data-lit')).toBe(true)
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    expect(screen.getByRole('menuitemradio', { name: /^Rosa/ }).hasAttribute('data-lit')).toBe(true)
    fireEvent.keyDown(box, { key: 'ArrowUp' })
    fireEvent.keyDown(box, { key: 'ArrowUp' })
    fireEvent.keyDown(box, { key: 'ArrowUp' })
    expect(screen.getByRole('menuitemradio', { name: /^William/ }).hasAttribute('data-lit')).toBe(true)
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onHand).toHaveBeenCalledWith('u-william')
    cleanup()
    const onTake = renderPill(greg(), { team: WIDE_TEAM })
    fireEvent.click(screen.getByRole('button', { name: 'Nobody has it · Take it' }))
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Find a teammate' }), { key: 'Enter' })
    expect(onTake).toHaveBeenCalledWith('u-robert')
  })

  it('Escape closes the window, and a run that lands on nobody says so with Clear the search', () => {
    const onHand = renderPill(greg(), { team: WIDE_TEAM })
    fireEvent.click(screen.getByRole('button', { name: 'Nobody has it · Take it' }))
    const box = screen.getByRole('textbox', { name: 'Find a teammate' })
    fireEvent.change(box, { target: { value: 'zed' } })
    expect(screen.queryAllByRole('menuitemradio')).toHaveLength(0)
    expect(screen.getByText('No teammates match ‘zed’.')).toBeTruthy()
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onHand).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(5)
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Find a teammate' }), { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('on a phone the box is there but not focused, so the keyboard does not jump', () => {
    const restore = phoneWidth()
    try {
      renderPill(greg(), { team: WIDE_TEAM })
      fireEvent.click(screen.getByRole('button', { name: 'Nobody has it · Take it' }))
      const box = screen.getByRole('textbox', { name: 'Find a teammate' })
      expect(document.activeElement).not.toBe(box)
    } finally {
      restore()
    }
  })
})
