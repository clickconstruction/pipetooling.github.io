/** The pay week's four stops (punch list #524, way 2). Every name and amount here is made up. */
import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { plainWordsFailures } from '../plainWords'
import { payWeekHeldLine, payWeekStops, type PayWeekReport, type PayWeekStopsInput } from './payWeekStops'

const week = { start: '2026-12-20', end: '2026-12-26' }
const person = (name: string, hours: number, estGross: number) => ({ person: name, hours, estGross })
const report = (id: string, name: string, net: number, paid = 0): PayWeekReport => ({
  id,
  person: name,
  hours: 30,
  figures: { net, paid, remaining: Math.max(0, net - paid), state: paid >= net ? 'paid' : paid > 0 ? 'partial' : 'unpaid', delay: { kind: 'none' } },
})
const base: PayWeekStopsInput = {
  week,
  people: [person('Ana Sample', 32, 976), person('Ben Sample', 29.5, 619.5), person('Cruz Sample', 29, 1102), person('Dee Nohours', 0, 0)],
  missing: ['Ana Sample', 'Ben Sample', 'Cruz Sample'],
  reports: [],
  hoursRead: true,
  pending: { count: 0, byPerson: {} },
  pendingError: null,
  generating: false,
  failures: [],
  canOpenHours: true,
}
const stop = (out: ReturnType<typeof payWeekStops>, key: string) => out.stops.find((s) => s.key === key)!
const words = (s: string | null) => (s === null ? null : plainSentence(s))

describe('payWeekStops', () => {
  it('names the week, the people with pay due and the total, an estimate while a report is missing', () => {
    const out = payWeekStops(base)
    expect(out.head).toEqual({ title: 'Pay week Dec 20–26', weekWord: 'w52', people: 3, total: 2697.5, estimated: true })
    expect(out.stops.map((s) => [s.number, s.title])).toEqual([[1, 'Hours'], [2, 'Pay reports'], [3, 'Pay'], [4, 'Bank']])
  })

  it('Monday morning: hours approved, the reports are next and the press counts them', () => {
    const out = payWeekStops(base)
    expect(stop(out, 'hours').state).toBe('done')
    expect(words(stop(out, 'hours').line)).toBe('90.50 h approved.')
    const reports = stop(out, 'reports')
    expect(reports.state).toBe('now')
    expect(words(reports.line)).toBe('3 people have hours and no report.')
    expect(reports.presses).toEqual([
      { key: 'generate', label: 'Generate 3 reports', dead: false, weight: 'main' },
      { key: 'draft', label: 'Draft payroll Dec 20–26', dead: false, weight: 'quiet' },
    ])
    expect(out.ready).toEqual(['Ana Sample', 'Ben Sample', 'Cruz Sample'])
    expect(out.held).toEqual([])
    expect(out.heldLine).toBeNull()
    expect(stop(out, 'pay').state).toBe('later')
    expect(words(stop(out, 'pay').line)).toBe('The reports come first.')
    expect(stop(out, 'bank').presses).toEqual([])
  })

  it('hours that wait hold only their own people: the rest still go, and the held are named with the reason', () => {
    const out = payWeekStops({ ...base, pending: { count: 5, byPerson: { 'Ana Sample': 3, 'Ben Sample': 2 } } })
    const hours = stop(out, 'hours')
    expect(hours.state).toBe('held')
    expect(words(hours.line)).toBe('5 sessions wait on approval for 2 people.')
    expect(hours.note).toBe('Unapproved time is not paid.')
    expect(hours.presses).toEqual([{ key: 'approvals', label: 'Open 5 approvals', dead: false, weight: 'main' }])
    const reports = stop(out, 'reports')
    expect(reports.state).toBe('later')
    expect(reports.presses[0]).toEqual({ key: 'generate', label: 'Generate 1 report', dead: false, weight: 'main' })
    expect(words(reports.note)).toBe('1 person is ready now.')
    expect(out.ready).toEqual(['Cruz Sample'])
    expect(out.held).toEqual(['Ana Sample', 'Ben Sample'])
    expect(words(out.heldLine)).toBe('Held: Ana Sample and Ben Sample. Hours wait on approval.')
  })

  it('a session that waits for someone with a report already holds nobody', () => {
    const out = payWeekStops({ ...base, missing: ['Cruz Sample'], reports: [report('r1', 'Ana Sample', 976)], pending: { count: 1, byPerson: { 'Ana Sample': 1 } } })
    expect(out.ready).toEqual(['Cruz Sample'])
    expect(out.held).toEqual([])
    expect(words(stop(out, 'hours').line)).toBe('1 session waits on approval for 1 person.')
    expect(stop(out, 'hours').presses[0]?.label).toBe('Open 1 approval')
  })

  it('with every missing person held the Generate press is dead and says what to do', () => {
    const out = payWeekStops({ ...base, missing: ['Ana Sample'], pending: { count: 2, byPerson: { 'Ana Sample': 2 } } })
    const reports = stop(out, 'reports')
    expect(reports.presses[0]).toEqual({ key: 'generate', label: 'Generate reports', dead: true, weight: 'main' })
    expect(reports.note).toBe('Nothing is ready to generate. Approve the hours first.')
    expect(words(out.heldLine)).toBe('Held: Ana Sample. Hours wait on approval.')
  })

  it('while the waiting hours are not counted nobody is called ready, and the window is the press', () => {
    const counting = payWeekStops({ ...base, pending: null })
    expect(stop(counting, 'hours').state).toBe('reading')
    expect(counting.ready).toEqual([])
    expect(stop(counting, 'reports').presses).toEqual([{ key: 'draft', label: 'Draft payroll Dec 20–26', dead: false, weight: 'main' }])

    const failed = payWeekStops({ ...base, pending: null, pendingError: 'The network dropped. Try again.' })
    expect(stop(failed, 'hours').state).toBe('held')
    expect(stop(failed, 'hours').note).toBe('The network dropped. Try again.')
    expect(stop(failed, 'hours').presses[0]?.label).toBe('Open approvals')
  })

  it('offers no door to Hours for a login that cannot open it', () => {
    const out = payWeekStops({ ...base, canOpenHours: false, pending: { count: 2, byPerson: { 'Ana Sample': 2 } } })
    expect(stop(out, 'hours').presses).toEqual([])
  })

  it('before the hours are read the reports stop counts nobody', () => {
    const out = payWeekStops({ ...base, hoursRead: false, people: [], missing: [] })
    expect(stop(out, 'reports').state).toBe('reading')
    expect(stop(out, 'reports').presses).toEqual([])
  })

  it('during a run the Generate press is dead', () => {
    const reports = stop(payWeekStops({ ...base, generating: true }), 'reports')
    expect(reports.line).toBe('Making the reports.')
    expect(reports.presses[0]?.dead).toBe(true)
  })

  it('stop 3: counts the paid, sums what is left and puts the open reports first', () => {
    const out = payWeekStops({
      ...base,
      missing: [],
      reports: [report('a', 'Ana Sample', 976, 976), report('b', 'Ben Sample', 619.5), report('c', 'Cruz Sample', 1102, 400)],
    })
    expect(out.head).toMatchObject({ people: 3, total: 2697.5, estimated: false })
    expect(stop(out, 'reports').state).toBe('done')
    expect(words(stop(out, 'reports').line)).toBe('3 reports made.')
    const pay = stop(out, 'pay')
    expect(pay.state).toBe('now')
    expect(words(pay.line)).toBe('1 of 3 paid.')
    expect(words(pay.note)).toBe('$1,321.50 to send.')
    expect(out.payRows.map((r) => [r.person, r.amount, r.stateWords, r.canRecord])).toEqual([
      ['Ben Sample', 619.5, 'Unpaid', true],
      ['Cruz Sample', 702, 'Partial', true],
      ['Ana Sample', 976, 'Paid', false],
    ])
    // Money has been sent, so the door to Tally is offered though Pay is not finished.
    expect(stop(out, 'bank').state).toBe('later')
    expect(stop(out, 'bank').presses).toEqual([{ key: 'tally', label: 'Open Tally', dead: false, weight: 'quiet' }])
  })

  it('with everyone paid the week is on Bank', () => {
    const out = payWeekStops({ ...base, missing: [], reports: [report('a', 'Ana Sample', 976, 976), report('b', 'Ben Sample', 619.5, 619.5)] })
    expect(out.stops.map((s) => s.state)).toEqual(['done', 'done', 'done', 'now'])
    expect(stop(out, 'bank').presses).toEqual([{ key: 'tally', label: 'Open Tally', dead: false, weight: 'main' }])
    expect(words(stop(out, 'pay').line)).toBe('2 of 2 paid.')
    expect(stop(out, 'pay').note).toBeNull()
  })

  it('a week with nobody in it says nothing waits, and ticks nothing', () => {
    const out = payWeekStops({ ...base, people: [person('Dee Nohours', 0, 0)], missing: [] })
    expect(out.head).toMatchObject({ people: 0, total: 0, estimated: false })
    expect(out.stops.map((s) => s.state)).toEqual(['later', 'later', 'later', 'later'])
    expect(out.stops.slice(0, 3).map((s) => s.line)).toEqual(['Nothing waiting on approval.', 'Nothing waiting on a report.', 'Nothing waiting on payment.'])
  })

  it('heads the reports that did not generate', () => {
    expect(payWeekStops({ ...base, failures: [{ person: 'Ben Sample', why: 'No wage is set.' }] }).failuresHead).toBe('1 report did not generate. It stays here with the reason.')
    expect(payWeekStops(base).failuresHead).toBeNull()
  })

  it('names three held people in one line', () => {
    expect(words(payWeekHeldLine(['Ana Sample', 'Ben Sample', 'Cruz Sample']))).toBe('Held: Ana Sample, Ben Sample and Cruz Sample. Hours wait on approval.')
  })

  it('keeps every line to plain words', () => {
    const outs = [
      payWeekStops(base),
      payWeekStops({ ...base, pending: { count: 5, byPerson: { 'Ana Sample': 3, 'Ben Sample': 2 } } }),
      payWeekStops({ ...base, pending: null, hoursRead: false }),
      payWeekStops({ ...base, generating: true }),
      payWeekStops({ ...base, missing: [], reports: [report('b', 'Ben Sample', 619.5), report('a', 'Ana Sample', 976, 976)] }),
      payWeekStops({ ...base, people: [], missing: [] }),
    ]
    for (const out of outs) {
      for (const s of out.stops) for (const line of [s.line, s.note]) if (line) expect(plainWordsFailures(plainSentence(line)), line).toEqual([])
      if (out.heldLine) expect(plainWordsFailures(plainSentence(out.heldLine)), out.heldLine).toEqual([])
    }
  })
})
