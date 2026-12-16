import { describe, expect, it } from 'vitest'
import { HIRE_LINK_WORDS, hireDeadReason, hirePlan, inviteHireBody, type HireInput } from './hireWrites'

const base: HireInput = {
  name: 'Ana Ruiz',
  kind: 'helper',
  email: 'ana@example.com',
  invite: true,
  startInTraining: false,
  startDate: '2026-09-22',
  hourlyWage: 22,
  isSalary: false,
  workdayStart: '08:00',
  packetTemplateId: null,
}
const devCaps = { canInvite: true, canAccessPay: true, canAccessContracts: true, canSetSchedule: true }

describe('hirePlan', () => {
  it('an hourly helper with a login: invite (born linked), then pay', () => {
    const { steps, problems } = hirePlan(base, devCaps)
    expect(problems).toEqual([])
    expect(steps.map((s) => s.id)).toEqual(['account', 'pay'])
    expect(steps[0]!.detail).toContain('ana@example.com')
  })

  it('a salaried hire adds the workday step after pay, with or without a login (punch list #260: the template belongs to the users row)', () => {
    const { steps } = hirePlan({ ...base, isSalary: true, hourlyWage: 30 }, devCaps)
    expect(steps.map((s) => s.id)).toEqual(['account', 'pay', 'workday'])
    const noLogin = hirePlan({ ...base, isSalary: true, hourlyWage: 30, invite: false, email: '' }, devCaps)
    expect(noLogin.problems).toEqual([])
    expect(noLogin.steps.map((s) => s.id)).toEqual(['roster', 'pay', 'workday'])
    expect(noLogin.steps[0]!.detail).toContain('no login')
  })

  it('a hirer who is not a dev or the controller saves no workday: standing hours are theirs to set (punch list #429)', () => {
    const owner = { canInvite: false, canAccessPay: true, canAccessContracts: true, canSetSchedule: false }
    const plan = hirePlan({ ...base, isSalary: true, hourlyWage: 30, invite: false, email: '', workdayStart: '' }, owner)
    expect(plan.steps.map((s) => s.id)).toEqual(['roster', 'pay'])
    // The start is not asked for, so an empty one is no problem.
    expect(plan.problems).toEqual([])
    expect(hirePlan({ ...base, isSalary: true, hourlyWage: 30, workdayStart: '' }, devCaps).problems).toContain('Pick the workday start time.')
  })

  it('no email means a roster row, not an invite; a packet adds the paperwork step', () => {
    const { steps, problems } = hirePlan({ ...base, email: '', invite: false, packetTemplateId: 'tpl-1' }, devCaps)
    expect(problems).toEqual([])
    expect(steps.map((s) => s.id)).toEqual(['roster', 'pay', 'packet'])
  })

  it('a pay row with no wage cannot be paid — the plan refuses it (the 2026-09-21 Training Helper)', () => {
    expect(hirePlan({ ...base, hourlyWage: null }, devCaps).problems).toContain('An hourly wage is required — a pay row with no wage cannot be paid.')
    expect(hirePlan({ ...base, isSalary: true, hourlyWage: 0 }, devCaps).problems).toContain('A salaried hire needs the hourly rate the flat 8-hour day is priced at.')
    // A primary is never paid through the pay tables: no pay step, no wage needed.
    const primary = hirePlan({ ...base, kind: 'primary', hourlyWage: null }, devCaps)
    expect(primary.problems).toEqual([])
    expect(primary.steps.map((s) => s.id)).toEqual(['account'])
  })

  it('a non-dev cannot send the invite, and a viewer without pay access gets no pay step', () => {
    const { problems } = hirePlan(base, { canInvite: false, canAccessPay: true, canAccessContracts: true, canSetSchedule: false })
    expect(problems.some((p) => p.startsWith('Only a dev can send the invite'))).toBe(true)
    const { steps } = hirePlan({ ...base, invite: false, email: '' }, { canInvite: false, canAccessPay: false, canAccessContracts: false, canSetSchedule: false })
    expect(steps.map((s) => s.id)).toEqual(['roster'])
  })

  it('names, emails and dates are checked before anything is written', () => {
    const { problems } = hirePlan({ ...base, name: ' ', email: 'not-an-email', startDate: 'soon' }, devCaps)
    expect(problems).toEqual(expect.arrayContaining(['A name is required.', 'That email does not look right.', 'Pick a start date.']))
  })
})

describe('hirePlan — a password set now (PR D2)', () => {
  it('the login step says the password, and the two boxes must match', () => {
    const ok = hirePlan({ ...base, signInBy: 'password', password: 'secret12', passwordAgain: 'secret12' }, devCaps)
    expect(ok.problems).toEqual([])
    expect(ok.steps[0]).toMatchObject({ id: 'account', label: 'Login' })
    expect(hirePlan({ ...base, signInBy: 'password', password: 'secret12', passwordAgain: 'nope' }, devCaps).problems).toContain('The two passwords do not match.')
    expect(hirePlan({ ...base, signInBy: 'password', password: 'abc', passwordAgain: 'abc' }, devCaps).problems).toContain('Use at least 6 characters.')
  })

  it('an email link stays the default and asks for no password', () => {
    expect(hirePlan(base, devCaps).steps[0]).toMatchObject({ id: 'account', label: 'Invite' })
    expect(hirePlan({ ...base, signInBy: 'email', password: '' }, devCaps).problems).toEqual([])
  })
})

describe('hirePlan and the invite body, a link with no email (finding 988)', () => {
  it('the login step says a link is copied and no email goes out, and asks for no password', () => {
    const plan = hirePlan({ ...base, signInBy: 'link' }, devCaps)
    expect(plan.problems).toEqual([])
    expect(plan.steps[0]).toMatchObject({ id: 'account', label: 'Login' })
    expect(plan.steps[0]!.detail).toBe('ana@example.com as Helper, by a link you copy. No email goes out. The login and the roster row, linked')
  })

  it('still needs an email, since the login is made on it', () => {
    expect(hirePlan({ ...base, email: '', signInBy: 'link' }, devCaps).problems).toContain('An email is required to send an invite.')
  })

  it('the body carries send_email false for a link, and a mailed invite keeps the body it always had', () => {
    const args = { email: ' Ana@Example.com ', kind: 'helper' as const, name: ' Ana Ruiz ', startInTraining: false, startDate: '2026-09-22', redirectTo: 'https://clicktooling.com/accept-invite' }
    const mailed = inviteHireBody(args)
    expect(mailed).toEqual({ email: 'ana@example.com', role: 'helpers', name: 'Ana Ruiz', read_only: false, start_date: '2026-09-22', redirectTo: 'https://clicktooling.com/accept-invite' })
    expect('send_email' in mailed).toBe(false)
    expect(inviteHireBody({ ...args, linkOnly: true })).toEqual({ ...mailed, send_email: false })
  })

  it('the words under the link name the person', () => {
    expect(HIRE_LINK_WORDS.after(' Ana Ruiz ')).toBe('No email went. Give this link to Ana Ruiz. They choose a password from it.')
    expect(HIRE_LINK_WORDS.after('')).toBe('No email went. Give this link to them. They choose a password from it.')
  })
})

describe('hireDeadReason: a dead Hire says why (run 24’s remark on the Hire form)', () => {
  it('names the first thing to mend, in the form’s own words', () => {
    expect(hireDeadReason({ name: '  ', problems: ['A name is required.'], archivedMatch: false })).toBe('Type a name first.')
    expect(hireDeadReason({ name: 'ZZ Test Hire', problems: [], archivedMatch: true })).toBe('Bring them back, or say this is someone else.')
    const noWage = hirePlan({ ...base, name: 'ZZ Test Hire', hourlyWage: null }, { canInvite: true, canAccessPay: true, canAccessContracts: false, canSetSchedule: false }).problems
    expect(hireDeadReason({ name: 'ZZ Test Hire', problems: noWage, archivedMatch: false })).toBe('An hourly wage is required — a pay row with no wage cannot be paid.')
    // Two things wrong: the first is said, and the form's list holds the rest.
    expect(hireDeadReason({ name: 'ZZ Test Hire', problems: ['Pick a start date.', 'Pick the workday start time.'], archivedMatch: false })).toBe('Pick a start date.')
  })

  it('says nothing when Hire can be pressed', () => {
    expect(hireDeadReason({ name: 'ZZ Test Hire', problems: [], archivedMatch: false })).toBeNull()
  })
})
