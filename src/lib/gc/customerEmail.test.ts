/**
 * Our emails to a GC customer and its architect (O4b): the words (./customerEmail.ts), and what `gc-customer-email`
 * reads from a request and wraps around them (supabase/functions/_shared/gcCustomerEmails.ts).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  buildGcCustomerEmail,
  bytesBase64,
  gcContractAttachmentName,
  gcJobsPortalUrl,
  GC_CUSTOMER_EMAIL_CONTRACT_PORTAL_WORDS,
  gcCustomerEmailCc,
  gcCustomerEmailCopyKinds,
  gcCustomerEmailMaxLines,
  gcCustomerEmailPortalOn,
  gcCustomerEmailPortalWords,
  gcCustomerEmailTestSubject,
  gcEmailTableRow,
  gcWeeklyReportLines,
  GC_CUSTOMER_EMAIL_ADDRESS,
  GC_CUSTOMER_EMAIL_FILED_AS,
  GC_CUSTOMER_EMAIL_FRAMED,
  GC_CUSTOMER_EMAIL_GATE,
  GC_CUSTOMER_EMAIL_TEST_TYPE,
  GC_CUSTOMER_EMAIL_FROM_NAME,
  GC_CUSTOMER_EMAIL_KINDS,
  GC_CUSTOMER_EMAIL_MAX_PDF_BASE64,
  GC_CUSTOMER_EMAIL_PORTAL_LINE,
  GC_CUSTOMER_EMAIL_SOURCE,
  GC_CUSTOMER_EMAIL_TO,
  parseCustomerEmail,
} from '../../../supabase/functions/_shared/gcCustomerEmails'
import {
  certifiedMail,
  certifiedMailFacts,
  certifyAskMail,
  changeOrderMail,
  changeOrderMailFacts,
  changeOrderReminderMail,
  remindedWords,
  contractMail,
  contractMailFacts,
  emailedWords,
  gcCustomerEmailRefusal,
  gcCustomerEmailRefusalWords,
  interestBillMail,
  interestBillMailFacts,
  payAppMail,
  payAppMailFacts,
  readCustomerEmailAnswer,
  type CertifiedMailFacts,
  type ChangeOrderMailFacts,
  type PayAppMailFacts,
} from './customerEmail'
import { ownerExpectPaidOn } from './ownerBilling'
import { straightInterestRow } from './ownerBillingInterest'
import type { ChangeOrder } from './types'
import { sentKindGroup } from '../sent/sentCopies'
import { isPayApplicationCopy } from '../aiaPayApplicationHistory'
import { money, weekdayDate } from './words'
import { GC_COMPANY } from './company'
import { initialGcState } from './schedule/testState'

const facts: PayAppMailFacts = {
  job: 'Fair Oaks Shops, Building D',
  greeting: 'Elena',
  owner: 'Cibolo Creek Partners',
  architect: 'Garza Architects',
  number: 3,
  final: false,
  due: 48600,
  periodTo: '2026-10-25',
  retainagePct: 10,
}

describe('the words of a pay application\'s emails', () => {
  it('asks the customer for what it bills, says the architect certifies first, and sends the waiver on its own', () => {
    expect(payAppMail(facts)).toEqual({
      subject: `Pay application 3 for Fair Oaks Shops, Building D, ${money(48600)}`,
      lines: [
        'Hello Elena,',
        `Pay application 3 for Fair Oaks Shops, Building D asks for ${money(48600)}. It bills the work done through Oct 25, less the 10% you hold and the bills before it.`,
        'Garza Architects certifies it first. We will tell you when they do.',
        'Our conditional lien waiver comes in its own email.',
        'The pay application is attached.',
      ],
    })
  })

  it('asks for what they held on the final one', () => {
    expect(payAppMail({ ...facts, final: true }).lines[1]).toBe(`Our final pay application for Fair Oaks Shops, Building D asks for the ${money(48600)} you held. Every line is done.`)
  })

  it('asks the architect to certify it, by reply', () => {
    expect(certifyAskMail(facts)).toEqual({
      subject: 'Please certify pay application 3 for Fair Oaks Shops, Building D',
      lines: [
        'Hello Garza Architects,',
        `Pay application 3 for Fair Oaks Shops, Building D asks Cibolo Creek Partners for ${money(48600)}, for the work done through Oct 25.`,
        'The G702 and G703 are attached.',
        'Please certify it, or tell us what you would change. Reply to this email with your certificate.',
      ],
    })
  })

  it('reads the facts off the job and its bill, greeting the customer as the reminder does', () => {
    const state = initialGcState()
    const project = state.projects.find((p) => p.id === 'fairoaksd')!
    const app = project.ownerBilling!.payApps![0]!
    const f = payAppMailFacts(state, project, app)
    expect([f.job, f.owner, f.architect, f.number, f.due]).toEqual([project.name, project.owner, project.architect, app.number, app.due])
    expect(f.greeting.length).toBeGreaterThan(0)
  })
})

describe('the greeting on every email to the customer (the walk\'s step 8)', () => {
  const firstLines = (contact: string) => {
    const state = initialGcState()
    const project = state.projects.find((p) => p.id === 'fairoaksd')!
    const laid = { ...state, customers: state.customers.map((c) => (c.id === project.customerId ? { ...c, contact } : c)) }
    const app = project.ownerBilling!.payApps![0]!
    const co: ChangeOrder = { id: 'co-2', number: 2, description: 'Move the grease trap', reason: 'owner', schedule: '+2 days', packageId: null, cost: 900, price: 990, pctDone: 0, status: 'sent', sentOn: '2026-10-01', answeredOn: null, days: 2 }
    return [
      payAppMail(payAppMailFacts(laid, project, app)).lines[0],
      certifiedMail(certifiedMailFacts(laid, project, app, app.due, '2026-10-01')).lines[0],
      changeOrderMail(changeOrderMailFacts(laid, project, co)).lines[0],
      interestBillMail(interestBillMailFacts(laid, project, 100)).lines[0],
      contractMail(contractMailFacts(laid, project, { mode: 'first', price: 1000, signBy: '2026-10-09', note: '' })).lines[0],
    ]
  }

  it('greets their contact by first name, and with no contact names no one: never the company\'s first word', () => {
    expect(new Set(firstLines('Elena Ruiz'))).toEqual(new Set(['Hello Elena,']))
    expect(new Set(firstLines(''))).toEqual(new Set(['Hello,']))
  })
})

describe('the words of the certified bill', () => {
  const cert: CertifiedMailFacts = { job: facts.job, greeting: 'Elena', architect: 'Garza Architects', number: 3, final: false, asked: 48600, certified: 48600, expectOn: '2026-11-20' }

  it('says what the architect certified and when we expect it, and asks for their day: no Pay', () => {
    expect(certifiedMail(cert)).toEqual({
      subject: `Garza Architects certified pay application 3, ${money(48600)}`,
      lines: [
        'Hello Elena,',
        `Garza Architects certified pay application 3 for Fair Oaks Shops, Building D at ${money(48600)}.`,
        `We expect it by ${weekdayDate('2026-11-20')}.`,
        'Reply with the day you will pay.',
      ],
    })
  })

  it('says what was cut and that it comes back on the next bill, never on the final one', () => {
    const cut = certifiedMail({ ...cert, certified: 45000, expectOn: null })
    expect(cut.lines.slice(2)).toEqual([`That is ${money(3600)} less than we asked. It comes back on the next bill once the work is done.`, 'Reply with the day you will pay.'])
    expect(certifiedMail({ ...cert, final: true, certified: 45000 }).lines[2]).toBe(`That is ${money(3600)} less than we asked.`)
    expect(certifiedMail({ ...cert, final: true }).subject).toBe(`Garza Architects certified our final pay application, ${money(48600)}`)
  })

  it('expects it by the certificate’s day plus their usual days, as the window does', () => {
    const state = initialGcState()
    const project = state.projects.find((p) => p.id === 'fairoaksd')!
    const app = project.ownerBilling!.payApps![0]!
    const f = certifiedMailFacts(state, project, app, 40000, '2026-10-30')
    expect([f.asked, f.certified, f.number]).toEqual([app.due, 40000, app.number])
    expect(f.expectOn).toBe(ownerExpectPaidOn(state, project, { ...app, certified: 40000, certifiedOn: '2026-10-30' }))
  })
})

describe('the words of a change order to sign', () => {
  const co: ChangeOrderMailFacts = { job: facts.job, greeting: 'Elena', number: 2, description: 'Add a coffee bar cabinet, per the customer. ', price: 1100, days: 3, timeOnly: false }

  it('says the change, what it adds to the price and the job, and asks them to sign by reply', () => {
    expect(changeOrderMail(co)).toEqual({
      subject: `Change order 2 for Fair Oaks Shops, Building D, +${money(1100)}`,
      lines: [
        'Hello Elena,',
        'Change order 2 for Fair Oaks Shops, Building D is ready for your signature: Add a coffee bar cabinet, per the customer.',
        `It adds ${money(1100)} to your price.`,
        'It adds 3 days to the job.',
        'Reply to sign it, or with any questions.',
      ],
    })
  })

  it('the reminder says it still waits, the day it went, and the day the held work is planned for (punch list #507)', () => {
    expect(changeOrderReminderMail(co, '2026-10-01', '2026-11-30')).toEqual({
      subject: 'Reminder: change order 2 for Fair Oaks Shops, Building D waits on your signature',
      lines: [
        'Hello Elena,',
        'Change order 2 for Fair Oaks Shops, Building D still waits on your signature: Add a coffee bar cabinet, per the customer.',
        'We sent it on Oct 1.',
        `It adds ${money(1100)} to your price.`,
        'It adds 3 days to the job.',
        `This work waits on your signature. It is planned for ${weekdayDate('2026-11-30')}.`,
        'Reply to sign it, or with any questions.',
      ],
    })
    // No day it went and no held work on the schedule: those two lines are left out.
    expect(changeOrderReminderMail({ ...co, days: 0 }, null, null).lines).toEqual([
      'Hello Elena,',
      'Change order 2 for Fair Oaks Shops, Building D still waits on your signature: Add a coffee bar cabinet, per the customer.',
      `It adds ${money(1100)} to your price.`,
      'Reply to sign it, or with any questions.',
    ])
  })

  it('every email about a change order after the first is a reminder, said with its last day', () => {
    expect(remindedWords([])).toBeNull()
    expect(remindedWords([{ on: '2026-10-01' }])).toBeNull()
    expect(remindedWords([{ on: '2026-10-01' }, { on: '2026-10-08' }])).toBe('Reminded on Oct 8.')
    expect(remindedWords([{ on: '2026-10-01' }, { on: '2026-10-08' }, { on: '2026-10-12' }])).toBe('Reminded 2 times, last on Oct 12.')
  })

  it('takes a credit off the price, and a time extension changes no price', () => {
    const credit = changeOrderMail({ ...co, price: -500, days: 0 })
    expect(credit.subject).toBe(`Change order 2 for Fair Oaks Shops, Building D, −${money(500)}`)
    expect(credit.lines.slice(2)).toEqual([`It takes ${money(500)} off your price.`, 'Reply to sign it, or with any questions.'])
    const time = changeOrderMail({ ...co, price: 0, days: 1, timeOnly: true })
    expect(time.subject).toBe('Change order 2 for Fair Oaks Shops, Building D, 1 day more')
    expect(time.lines.slice(2, 4)).toEqual(['It does not change your price.', 'It adds 1 day to the job.'])
  })

  it('reads the facts off the change order', () => {
    const state = initialGcState()
    const project = state.projects.find((p) => p.id === 'fairoaksd')!
    const order: ChangeOrder = { id: 'co-2', number: 2, description: 'Move the grease trap', reason: 'owner', schedule: '+2 days', packageId: null, cost: 900, price: 990, pctDone: 0, status: 'sent', sentOn: '2026-10-01', answeredOn: null, days: 2 }
    expect(changeOrderMailFacts(state, project, order)).toEqual({ job: project.name, greeting: payAppMailFacts(state, project, project.ownerBilling!.payApps![0]!).greeting, number: 2, description: 'Move the grease trap', price: 990, days: 2, timeOnly: false })
    expect(changeOrderMailFacts(state, project, { ...order, daysOnChart: [] }).timeOnly).toBe(true)
  })
})

describe('the words of an interest bill (O6b-2; its rows since v2.6158, punch list #217 outside-5)', () => {
  const rows = [
    straightInterestRow({ number: 2, dueOn: '2026-09-01', paidOn: '2026-10-03', open: 45_000, pctPerMonth: 1.5, today: '2026-10-30' }),
    straightInterestRow({ number: 3, dueOn: '2026-10-02', paidOn: null, open: 39_400, pctPerMonth: 1.5, today: '2026-10-30' }),
  ]
  const total = rows[0]!.amount + rows[1]!.amount

  it('carries the sum as its rows: each late bill, due, paid or open, the days late, what was open, the arithmetic, and the total under a rule; no Pay', () => {
    expect(interestBillMail({ job: facts.job, greeting: 'Elena', amount: total, pctPerMonth: 1.5, rows })).toEqual({
      subject: `Interest on late bills for Fair Oaks Shops, Building D, ${money(total)}`,
      lines: [
        'Hello Elena,',
        'Two bills on Fair Oaks Shops, Building D went past the day the contract made them due. Interest runs at 1.5% a month from that day.',
        '| Bill | Due | Paid | Days late | Open | Interest |',
        '| Pay application 2 | Sep 1 | Oct 3 | 32 | $45,000 | $675 × 32⁄30.4 = $710 |',
        '| Pay application 3 | Oct 2 | open | 28 | $39,400 | $591 × 28⁄30.4 = $544 |',
        '|= Interest to today |  |  |  |  | $1,254 |',
        'A month counts as 30.4 days, a twelfth of a year.',
        'Reply with the day you will pay.',
      ],
    })
    // One bill reads in the singular; an earlier interest bill's share is named when this one asks for less than the total.
    const one = interestBillMail({ job: 'J', greeting: 'E', amount: 300, pctPerMonth: 1.5, rows: [rows[0]!] })
    expect(one.lines[1]).toBe('One bill on J went past the day the contract made it due. Interest runs at 1.5% a month from that day.')
    expect(one.lines.slice(-2)).toEqual([`Our earlier interest bills asked for ${money(rows[0]!.amount - 300)} of it. This bill asks for ${money(300)}.`, 'Reply with the day you will pay.'])
  })

  it('with no rows says the sum alone, as before', () => {
    expect(interestBillMail({ job: facts.job, greeting: 'Elena', amount: 284.92, pctPerMonth: 1.5, rows: [] }).lines).toEqual([
      'Hello Elena,',
      'Some of your bills on Fair Oaks Shops, Building D went past the day they were due by the contract.',
      `The interest on them comes to ${money(284.92)}, at 1.5% a month.`,
      'Reply with the day you will pay.',
    ])
    expect(interestBillMail({ job: 'J', greeting: 'E', amount: 10, pctPerMonth: null, rows: [] }).lines[2]).toBe(`The interest on them comes to ${money(10)}.`)
  })

  it('reads the rate and the rows off the job', () => {
    const state = initialGcState()
    const project = { ...state.projects.find((p) => p.id === 'fairoaksd')!, ownerLateInterest: { pctPerMonth: 1.5 }, ownerPayDays: 5 }
    const f = interestBillMailFacts(state, project, 100)
    expect(f).toMatchObject({ job: project.name, amount: 100, pctPerMonth: 1.5 })
    expect(f.rows.map((r) => [r.number, r.dueOn, r.days])).toEqual([[1, '2026-07-30', 33], [2, '2026-08-30', 32], [3, '2026-09-30', 2]])
  })

  it('the frame draws a run of table lines as one table, figures on the right, the sum row under a rule; text readers get the cells joined by dots', () => {
    const mail = interestBillMail({ job: 'J', greeting: 'Elena', amount: total, pctPerMonth: 1.5, rows })
    const email = buildGcCustomerEmail({ subject: mail.subject, lines: mail.lines, signer: 'Robert', gc: GC_CUSTOMER_EMAIL_FROM_NAME })
    expect(email.html.match(/<table/g)).toHaveLength(1)
    expect(email.html).toContain('<th style="padding:6px;border-bottom:2px solid #16283c;font-size:12px;color:#5a6b7e;font-weight:600;text-align:right">Days late</th>')
    expect(email.html).toContain('text-align:left">Pay application 2</td>')
    expect(email.html).toContain('<td colspan="5" style="padding:9px 6px;border-top:2px solid #16283c;font-size:14px;font-weight:bold;text-align:left">Interest to today</td><td colspan="1"')
    expect(email.html).not.toContain('| Bill')
    expect(email.text).toContain('Bill · Due · Paid · Days late · Open · Interest\nPay application 2 · Sep 1 · Oct 3 · 32 · $45,000 · $675 × 32⁄30.4 = $710\n')
    expect(email.text).toContain('Interest to today · $1,254\n\nA month counts as 30.4 days')
    // The lines are plain strings the request carries as any other: the interest bill may run to 80 of them.
    expect([gcCustomerEmailMaxLines('interest_bill'), gcCustomerEmailMaxLines('reminder')]).toEqual([80, 30])
    expect(gcEmailTableRow('| a | b |')).toEqual({ cells: ['a', 'b'], sum: false })
    expect(gcEmailTableRow('|= Sum |  | $1 |')).toEqual({ cells: ['Sum', '', '$1'], sum: true })
    expect(gcEmailTableRow('A line with | a bar in it.')).toBeNull()
  })
})

describe('the window’s line for each email that went', () => {
  it('names who got the pay application, then who got the certified bill, each once', () => {
    expect(emailedWords([])).toEqual([])
    expect(
      emailedWords([
        { what: 'payApp', to: 'Cibolo Creek Partners', on: '2026-07-25' },
        { what: 'payApp', to: 'Garza Architects', on: '2026-07-25' },
        { what: 'certified', to: 'Cibolo Creek Partners', on: '2026-08-02' },
        { what: 'certified', to: 'Cibolo Creek Partners', on: '2026-08-03' },
      ]),
    ).toEqual(['Emailed to Cibolo Creek Partners and Garza Architects on Jul 25.', 'The certified bill was emailed to Cibolo Creek Partners on Aug 2.'])
  })
})

describe('what gc-customer-email reads and sends', () => {
  const ok = { projectId: '11111111-1111-4111-8111-111111111111', kind: 'pay_app', sourceId: '22222222-2222-4222-8222-222222222222', subject: 'Pay application 3', lines: ['Hello Elena,', 'It asks for $1.'] }

  it('takes a request with its form, and refuses one that is not whole', () => {
    const read = parseCustomerEmail({ ...ok, pdf: { filename: 'Fair Oaks pay application 3.pdf', base64: 'JVBERi0xLjQK' } })
    expect(read.ok && [read.req.kind, read.req.pdf?.filename]).toEqual(['pay_app', 'Fair Oaks pay application 3.pdf'])
    expect(parseCustomerEmail({ ...ok, kind: 'accept_work' }).ok).toBe(false)
    expect([parseCustomerEmail({ ...ok, kind: 'certified' }).ok, parseCustomerEmail({ ...ok, kind: 'change_order' }).ok]).toEqual([true, true])
    expect(parseCustomerEmail({ ...ok, projectId: 'not-an-id' }).ok).toBe(false)
    expect(parseCustomerEmail({ ...ok, lines: [] }).ok).toBe(false)
    expect(parseCustomerEmail({ ...ok, lines: ['Hello', ' '] }).ok).toBe(false)
    expect(parseCustomerEmail({ ...ok, pdf: { filename: 'form.exe', base64: 'JVBERi0xLjQK' } }).ok).toBe(false)
    expect(parseCustomerEmail({ ...ok, pdf: { filename: 'form.pdf', base64: 'A'.repeat(GC_CUSTOMER_EMAIL_MAX_PDF_BASE64 + 4) } }).ok).toBe(false)
    expect(parseCustomerEmail(null).ok).toBe(false)
  })

  it('sends each kind to its party about its row, the bills and reminders filed under Bills and the change order under Contracts', () => {
    const each = GC_CUSTOMER_EMAIL_KINDS.map((k) => [k, GC_CUSTOMER_EMAIL_TO[k], GC_CUSTOMER_EMAIL_SOURCE[k], GC_CUSTOMER_EMAIL_FILED_AS[k], sentKindGroup(GC_CUSTOMER_EMAIL_FILED_AS[k])])
    expect(each).toEqual([
      ['pay_app', 'customer', 'gc_owner_pay_apps', 'bill_gc_pay_app', 'bills'],
      ['certify_ask', 'architect', 'gc_owner_pay_apps', 'bill_gc_pay_app', 'bills'],
      ['certified', 'customer', 'gc_owner_pay_apps', 'bill_gc_certified', 'bills'],
      ['change_order', 'customer', 'gc_change_orders', 'job_contract_gc_change_order', 'contracts'],
      ['reminder', 'customer', 'gc_owner_pay_reminders', 'bill_gc_reminder', 'bills'],
      ['interest_bill', 'customer', 'gc_owner_interest_bills', 'bill_gc_interest', 'bills'],
      ['weekly', 'customer', 'gc_weekly_reports', 'field_report_gc_weekly', 'statements'],
      ['contract', 'customer', 'gc_owner_contract_sends', 'gc_owner_contract', 'other'],
      ['schedule', 'customer', 'gc_schedule_sends', 'field_report_gc_schedule', 'statements'],
    ])
    // Never the Pipeline's G702 workbook copy, whose history reads its own kind.
    expect(GC_CUSTOMER_EMAIL_KINDS.some((k) => isPayApplicationCopy({ kind: GC_CUSTOMER_EMAIL_FILED_AS[k] }))).toBe(false)
    expect(gcCustomerEmailCopyKinds('gc_owner_pay_apps')).toEqual(['bill_gc_pay_app', 'bill_gc_certified'])
    expect(gcCustomerEmailCopyKinds('gc_change_orders')).toEqual(['job_contract_gc_change_order'])
    expect(gcCustomerEmailCopyKinds('gc_owner_pay_reminders')).toEqual(['bill_gc_reminder'])
    expect(gcCustomerEmailCopyKinds('gc_owner_interest_bills')).toEqual(['bill_gc_interest'])
    expect(gcCustomerEmailCopyKinds('gc_weekly_reports')).toEqual(['field_report_gc_weekly'])
    expect(gcCustomerEmailCopyKinds('gc_owner_contract_sends')).toEqual(['gc_owner_contract'])
    expect(gcCustomerEmailCopyKinds('gc_schedule_sends')).toEqual(['field_report_gc_schedule'])
    expect(GC_CUSTOMER_EMAIL_KINDS.filter((k) => GC_CUSTOMER_EMAIL_PORTAL_LINE[k])).toEqual(['certified', 'reminder', 'interest_bill', 'weekly', 'contract', 'schedule'])
  })

  it('sends the weekly report as Building’s (U7b): its row decides who may, to the contact first, unframed, its portal line since PR 15b', () => {
    const others = GC_CUSTOMER_EMAIL_KINDS.filter((k) => k !== 'weekly' && k !== 'contract' && k !== 'schedule')
    expect(others.every((k) => GC_CUSTOMER_EMAIL_GATE[k] === 'moneyTeam' && GC_CUSTOMER_EMAIL_ADDRESS[k] === 'billing' && GC_CUSTOMER_EMAIL_FRAMED[k])).toBe(true)
    expect([GC_CUSTOMER_EMAIL_GATE.weekly, GC_CUSTOMER_EMAIL_ADDRESS.weekly, GC_CUSTOMER_EMAIL_FRAMED.weekly, GC_CUSTOMER_EMAIL_PORTAL_LINE.weekly]).toEqual(['row', 'contact', false, true])
    const read = parseCustomerEmail({ ...ok, kind: 'weekly' })
    expect(read.ok && read.req.kind).toBe('weekly')
  })

  it('sends the customer’s schedule as the Schedule’s (PR 15a): its row decides who may, to the contact, unframed, its portal line since PR 15b', () => {
    expect([GC_CUSTOMER_EMAIL_GATE.schedule, GC_CUSTOMER_EMAIL_ADDRESS.schedule, GC_CUSTOMER_EMAIL_FRAMED.schedule, GC_CUSTOMER_EMAIL_PORTAL_LINE.schedule]).toEqual(['row', 'contact', false, true])
    expect(parseCustomerEmail({ ...ok, kind: 'schedule' })).toMatchObject({ ok: true, req: { kind: 'schedule', pdf: null } })
    // A line a stage and a date to meet: a long job's letter goes, where a bill's 31 lines do not.
    const long = Array.from({ length: 31 }, (_, i) => `Line ${i + 1}.`)
    expect(gcCustomerEmailMaxLines('schedule')).toBe(80)
    expect(parseCustomerEmail({ ...ok, kind: 'schedule', lines: long }).ok).toBe(true)
    expect(parseCustomerEmail({ ...ok, kind: 'weekly', lines: long }).ok).toBe(false)
    expect(parseCustomerEmail({ ...ok, kind: 'schedule', lines: [...long, ...long, ...long] }).ok).toBe(false)
    // The function reads the letter's row as the caller, sends the row's words, and writes its log back on the row.
    const fn = readFileSync(resolve(__dirname, '../../../supabase/functions/gc-customer-email/index.ts'), 'utf8')
    expect(fn).toContain("await anon.from('gc_schedule_sends').select('id, project_id, subject, lines, email_send_log_id, created_at')")
    expect(fn).toContain("if (letter.email_send_log_id && !m.test) return refuse('alreadySent')")
    expect(fn).toContain("source === 'gc_weekly_reports' || source === 'gc_schedule_sends') && sent.resendEmailId")
  })

  it('links their schedule from the letter and the Friday report (PR 15b), on Building’s two conditions, in its own words', () => {
    // Never when the row copies the architect, and only on a job with a schedule drawn.
    expect(gcCustomerEmailPortalOn({ kind: 'weekly', copyArchitect: false, scheduleDrawn: true })).toBe(true)
    expect(gcCustomerEmailPortalOn({ kind: 'weekly', copyArchitect: true, scheduleDrawn: true })).toBe(false)
    expect(gcCustomerEmailPortalOn({ kind: 'weekly', copyArchitect: false, scheduleDrawn: false })).toBe(false)
    expect(gcCustomerEmailPortalOn({ kind: 'schedule', copyArchitect: false, scheduleDrawn: true })).toBe(true)
    expect(gcCustomerEmailPortalOn({ kind: 'schedule', copyArchitect: false, scheduleDrawn: false })).toBe(false)
    // The bills keep their line as before, and the kinds with none have none.
    expect(gcCustomerEmailPortalOn({ kind: 'certified', copyArchitect: false, scheduleDrawn: false })).toBe(true)
    expect(gcCustomerEmailPortalOn({ kind: 'pay_app', copyArchitect: false, scheduleDrawn: true })).toBe(false)
    expect([gcCustomerEmailPortalWords('schedule'), gcCustomerEmailPortalWords('weekly'), gcCustomerEmailPortalWords('contract'), gcCustomerEmailPortalWords('certified')]).toEqual([
      'You can see your schedule in your portal:',
      'You can see your schedule in your portal:',
      GC_CUSTOMER_EMAIL_CONTRACT_PORTAL_WORDS,
      undefined,
    ])
    // Unframed, the line lands after the letter's own sign-off, and never with a card's offer.
    const email = buildGcCustomerEmail({ subject: 'Your schedule on Fair Oaks', lines: ['Hello Elena,', 'Call me with any question.', 'Robert Douglas, Click Construction'], signer: 'Robert', gc: 'Click Construction', framed: false, portalUrl: 'https://my.clickplumbing.com/fair-oaks', portalWords: gcCustomerEmailPortalWords('schedule'), cardFee: 8666.37 })
    expect(email.text).toBe('Hello Elena,\n\nCall me with any question.\n\nRobert Douglas, Click Construction\n\nYou can see your schedule in your portal: https://my.clickplumbing.com/fair-oaks')
    expect(email.text).not.toMatch(/card/i)
    const fn = readFileSync(resolve(__dirname, '../../../supabase/functions/gc-customer-email/index.ts'), 'utf8')
    expect(fn).toContain("admin.from('gc_schedules').select('project_id').eq('project_id', m.projectId).maybeSingle()")
    expect(fn).toContain("if (m.kind === 'contract' || gcCustomerEmailPortalOn({ kind: m.kind, copyArchitect, scheduleDrawn })) {")
  })

  it('sends our contract (B6-d-iii-b): the money team’s, to the contact first, framed, its portal line required, never a PDF from the window', () => {
    expect([GC_CUSTOMER_EMAIL_GATE.contract, GC_CUSTOMER_EMAIL_ADDRESS.contract, GC_CUSTOMER_EMAIL_FRAMED.contract, GC_CUSTOMER_EMAIL_PORTAL_LINE.contract]).toEqual(['moneyTeam', 'contact', true, true])
    expect(parseCustomerEmail({ ...ok, kind: 'contract' })).toMatchObject({ ok: true, req: { kind: 'contract', pdf: null } })
    expect(parseCustomerEmail({ ...ok, kind: 'contract', pdf: { filename: 'c.pdf', base64: 'JVBERi0xLjQK' } })).toEqual({ ok: false })
    const email = buildGcCustomerEmail({ subject: 'Your contract for Fair Oaks', lines: ['Hello Elena,'], signer: 'Rosa', gc: 'Click Construction', portalUrl: 'https://my.clickplumbing.com/fair-oaks', portalWords: GC_CUSTOMER_EMAIL_CONTRACT_PORTAL_WORDS })
    expect(email.text).toContain('Read it and sign it in your portal: https://my.clickplumbing.com/fair-oaks')
  })

  it('links a GC job’s email only where their GC jobs show: the merged link first, then a customer view, never a GC view', () => {
    const app = 'https://clicktooling.com'
    const short = 'https://my.clickplumbing.com/'
    expect(gcJobsPortalUrl([{ audience: 'all', token: 'tok-all' }], 'fair-oaks', app, short)).toBe('https://my.clickplumbing.com/fair-oaks')
    expect(gcJobsPortalUrl([{ audience: 'all', token: 'tok-all' }], null, app, short)).toBe('https://clicktooling.com/portal?t=tok-all')
    expect(gcJobsPortalUrl([{ audience: 'customer', token: 'tok-c' }, { audience: 'gc', token: 'tok-g' }], 'x', app, short)).toBe('https://clicktooling.com/portal?t=tok-c')
    expect(gcJobsPortalUrl([{ audience: 'gc', token: 'tok-g' }], 'x', app, short)).toBeNull()
    expect(gcJobsPortalUrl([{ audience: 'all', token: 'tok-all', revoked_at: '2026-10-01T00:00:00Z' }], 'x', app, short)).toBeNull()
  })

  it('a bill to a customer whose only link is a GC view goes with no portal line, never a link to a page without it', () => {
    const only = gcJobsPortalUrl([{ audience: 'gc', token: 'tok-g' }], 'oak-ridge', 'https://clicktooling.com', 'https://my.clickplumbing.com/')
    expect(only).toBeNull()
    const email = buildGcCustomerEmail({ subject: 'Hart Architects certified pay application 3, $288,879', lines: ['Hello Elena,'], signer: 'Rosa', gc: 'Click Construction', portalUrl: only, cardFee: 8666.37 })
    expect(email.text).not.toContain('portal')
    expect(email.text).not.toContain('card fee')
    // Both senders of a GC job's email read the link by that rule alone; only our contract refuses without one.
    for (const path of ['../../../supabase/functions/gc-customer-email/index.ts', '../../../supabase/functions/gc-office-notices/index.ts']) {
      const src = readFileSync(resolve(__dirname, path), 'utf8')
      expect(src).not.toContain('loadPortalReturnUrl(')
      expect(src).toContain('gcJobsPortalUrl(')
    }
    const fn = readFileSync(resolve(__dirname, '../../../supabase/functions/gc-customer-email/index.ts'), 'utf8')
    expect(fn).toContain("if (m.kind === 'contract' || gcCustomerEmailPortalOn({ kind: m.kind, copyArchitect, scheduleDrawn })) {")
    expect(fn).toContain("if (m.kind === 'contract' && !portalUrl) return refuse('noPortal')")
  })

  it('attaches the contract under the office’s file name, always a PDF, and as base64 of its bytes', () => {
    expect(gcContractAttachmentName('Clinic contract v2.pdf')).toBe('Clinic contract v2.pdf')
    expect(gcContractAttachmentName('Owner/GC agreement: final!.PDF')).toBe('Owner GC agreement final.pdf')
    expect(gcContractAttachmentName('***')).toBe('Our contract.pdf')
    expect(bytesBase64(new TextEncoder().encode('abc'))).toBe('YWJj')
  })

  it('words our contract’s email: the first, a reminder and a new price, each with its day and the file', () => {
    const base = { job: 'Fair Oaks', greeting: 'Elena', price: 187000, signBy: '2026-10-16', note: '' }
    expect(contractMail({ ...base, mode: 'first' })).toEqual({
      subject: 'Your contract for Fair Oaks',
      lines: [
        'Hello Elena,',
        'Thank you for choosing us for Fair Oaks. Here is our contract for it: $187,000.',
        `Please sign it by ${weekdayDate('2026-10-16')}.`,
        'The contract is attached. Your bills and change orders for the job will be in your portal too.',
      ],
    })
    expect(contractMail({ ...base, mode: 'reminder', note: ' Call me with questions. ' }).lines).toEqual([
      'Hello Elena,',
      'Our contract for Fair Oaks is still waiting on your signature: $187,000.',
      `Please sign it by ${weekdayDate('2026-10-16')}.`,
      'Call me with questions.',
      'The contract is attached. Your bills and change orders for the job will be in your portal too.',
    ])
    expect(contractMail({ ...base, mode: 'newPrice' }).subject).toBe('Your contract for Fair Oaks, with our new price')
  })

  it('never puts a card line on our contract: it is not a bill, and the function offers the card only for a certified bill or a reminder', () => {
    const email = buildGcCustomerEmail({ subject: 'Your contract for Fair Oaks', lines: ['Hello Elena,'], signer: 'Rosa', gc: 'Click Construction', portalUrl: 'https://my.clickplumbing.com/fair-oaks', portalWords: GC_CUSTOMER_EMAIL_CONTRACT_PORTAL_WORDS, cardFee: 8666.37 })
    expect(email.text).not.toMatch(/card/i)
    expect(email.html).not.toMatch(/card/i)
    const fn = readFileSync(resolve(__dirname, '../../../supabase/functions/gc-customer-email/index.ts'), 'utf8')
    expect(fn).toContain("if (portalUrl && billId && (m.kind === 'certified' || m.kind === 'reminder')) {")
  })

  it('says each new refusal of our contract’s email in the window’s words', () => {
    expect(gcCustomerEmailRefusal('noPortal')).toBe('They have no portal link yet. Send it from their window first.')
    expect(gcCustomerEmailRefusal('fileChanged')).toBe('The contract file changed after it was sent. Send it again with the file.')
    expect(gcCustomerEmailRefusal('notNewest')).toBe('A newer contract went after this one. Send the newest one.')
    expect(gcCustomerEmailRefusal('alreadySigned')).toBe('They signed our contract already.')
    expect(gcCustomerEmailRefusal('tooLarge')).toBe('The contract is too large to email. Their portal has it.')
  })

  it('splits a weekly report into its paragraphs, each keeping its own lines', () => {
    const body = 'Hi Dana,\n\nHere is where it stands.\r\n\r\nAt a glance\n- Finish: about Fri Dec 18.\n- 62% done.\n  \nThanks,\nRosa\nClick Construction'
    expect(gcWeeklyReportLines(body)).toEqual(['Hi Dana,', 'Here is where it stands.', 'At a glance\n- Finish: about Fri Dec 18.\n- 62% done.', 'Thanks,\nRosa\nClick Construction'])
  })

  it('frames nothing around an unframed email, escapes its text and keeps its line breaks', () => {
    const email = buildGcCustomerEmail({ subject: 'Fair Oaks · week of Oct 5', lines: ['Hi Dana,', 'At a glance\n- Under <budget> & on time.', 'Thanks,\nRosa\nClick Construction'], signer: 'Robert', gc: 'Click Construction', framed: false })
    expect(email.text).toBe('Hi Dana,\n\nAt a glance\n- Under <budget> & on time.\n\nThanks,\nRosa\nClick Construction')
    expect(email.html).toContain('At a glance<br>- Under &lt;budget&gt; &amp; on time.')
    expect(email.html).not.toContain('Under <budget>')
    expect(email.html).not.toContain('Thank you,')
    // A framed one keeps the signature as before.
    expect(buildGcCustomerEmail({ subject: 'S', lines: ['Hello Elena,'], signer: 'Robert', gc: 'Click Construction' }).text).toBe('Hello Elena,\n\nThank you,\nRobert\nClick Construction')
  })

  it('makes a test copy of any kind: [TEST] before the subject, its own email type, and nobody copied', () => {
    expect(gcCustomerEmailTestSubject(' Fair Oaks · week of Oct 5 ')).toBe('[TEST] Fair Oaks · week of Oct 5')
    expect(GC_CUSTOMER_EMAIL_TEST_TYPE).toBe('gc_customer_email_test')
    const read = parseCustomerEmail({ ...ok, test: true })
    expect(read.ok && read.req.test).toBe(true)
    const plain = parseCustomerEmail({ ...ok, test: 'yes' })
    expect(plain.ok && plain.req.test).toBeUndefined()
    expect(gcCustomerEmailCc({ copyArchitect: true, test: true, architectAddress: 'arch@mesquite.com', address: 'dana@cibolo.com' })).toEqual([])
  })

  it('copies the architect on a weekly report that says so, at an address of its own', () => {
    const base = { copyArchitect: true, test: false, architectAddress: ' arch@mesquite.com ', address: 'dana@cibolo.com' }
    expect(gcCustomerEmailCc(base)).toEqual(['arch@mesquite.com'])
    expect(gcCustomerEmailCc({ ...base, copyArchitect: false })).toEqual([])
    expect(gcCustomerEmailCc({ ...base, architectAddress: '' })).toEqual([])
    expect(gcCustomerEmailCc({ ...base, architectAddress: 'DANA@cibolo.com' })).toEqual([])
  })

  it('adds the customer’s portal link before the signature when there is one, and only an https one', () => {
    const email = buildGcCustomerEmail({ subject: 'S', lines: ['Hello Elena,'], signer: 'Robert', gc: 'Click Construction', portalUrl: 'https://my.clickplumbing.com/cibolo' })
    expect(email.text).toBe('Hello Elena,\n\nYou can see this bill in your portal: https://my.clickplumbing.com/cibolo\n\nThank you,\nRobert\nClick Construction')
    expect(email.html).toContain('You can see this bill in your portal: <a href="https://my.clickplumbing.com/cibolo"')
    expect(email.html).toContain('>my.clickplumbing.com/cibolo</a>')
    for (const portalUrl of [null, '', 'javascript:alert(1)', 'http://x.test/p']) {
      expect(buildGcCustomerEmail({ subject: 'S', lines: ['Hi'], signer: 'R', gc: 'G', portalUrl }).text).not.toContain('portal')
    }
  })

  it('sends under the name on our G702, never the Pipeline company', () => {
    expect(GC_CUSTOMER_EMAIL_FROM_NAME).toBe(GC_COMPANY.name)
  })

  it('frames the lines under our name and signs it, escaping what it prints', () => {
    const email = buildGcCustomerEmail({ subject: ' Pay application 3 ', lines: ['Hello <Elena>,', 'It asks for $1 & more.'], signer: 'Robert', gc: 'Click Construction' })
    expect(email.subject).toBe('Pay application 3')
    expect(email.text).toBe('Hello <Elena>,\n\nIt asks for $1 & more.\n\nThank you,\nRobert\nClick Construction')
    expect(email.html).toContain('Hello &lt;Elena&gt;,')
    expect(email.html).toContain('It asks for $1 &amp; more.')
    expect(email.html).toContain('Thank you,<br>Robert<br>Click Construction')
  })

  it('reads the answer, or the refusal from the error body, and says each refusal in words', () => {
    expect(readCustomerEmailAnswer({ to: 'Cibolo Creek Partners', email: 'ap@cibolo.test' }, null)).toEqual({ ok: true, to: 'Cibolo Creek Partners', email: 'ap@cibolo.test' })
    expect(readCustomerEmailAnswer(null, { error: 'noEmail' })).toEqual({ ok: false, key: 'noEmail' })
    // U7b: the architect copied, and a test copy to the sender.
    expect(readCustomerEmailAnswer({ to: 'Cibolo', email: 'elena@cibolo.test', copied: true, test: true }, null)).toEqual({ ok: true, to: 'Cibolo', email: 'elena@cibolo.test', copied: true, test: true })
    expect(readCustomerEmailAnswer(null, { error: 'mystery', detail: 'x' })).toEqual({ ok: false, key: 'failed', detail: 'x' })
    expect(gcCustomerEmailRefusal('noEmail')).toBe('There is no email address on file for them. Add one on the customer, then send it again.')
    // Finding 1095: a send the mail service refused shows the service's reason, and offers a second press only when one can work.
    expect(gcCustomerEmailRefusalWords({ key: 'sendFailed', detail: ' Invalid `to` field.\n Use a real address ' })).toBe('The email service refused it. It said: Invalid `to` field. Use a real address.')
    expect(gcCustomerEmailRefusalWords({ key: 'sendFailed', detail: 'That domain takes no mail.' })).toBe('The email service refused it. It said: That domain takes no mail.')
    expect(gcCustomerEmailRefusalWords({ key: 'sendFailed', detail: 'x'.repeat(300) })).toHaveLength('The email service refused it. It said: '.length + 200)
    expect(gcCustomerEmailRefusalWords({ key: 'sendFailed' })).toBe('The email service refused it and gave no reason.')
    expect(gcCustomerEmailRefusalWords({ key: 'sendFailed', detail: 'Resend said no' })).toBe('The email service refused it and gave no reason.')
    for (const busy of ['Resend 503', 'Resend 429', 'Too many requests', 'You have exceeded the rate limit.']) expect(gcCustomerEmailRefusalWords({ key: 'sendFailed', detail: busy })).toBe('The email service is busy. Try again in a minute.')
    expect(gcCustomerEmailRefusalWords({ key: 'sendFailed', detail: 'Resend 403' })).toBe('The email service refused it. It said: Resend 403.')
    expect(gcCustomerEmailRefusalWords({ key: 'noEmail', detail: 'x' })).toBe(gcCustomerEmailRefusal('noEmail'))
    expect(gcCustomerEmailRefusalWords({ key: 'failed' })).toBe('The email was not sent.')
    for (const words of [gcCustomerEmailRefusalWords({ key: 'sendFailed' }), gcCustomerEmailRefusalWords({ key: 'sendFailed', detail: 'Resend 403' })]) expect(words).not.toMatch(/try again/i)
    expect(readCustomerEmailAnswer(null, { error: 'notCertified' })).toEqual({ ok: false, key: 'notCertified' })
    expect([gcCustomerEmailRefusal('notSent'), gcCustomerEmailRefusal('otherProject'), gcCustomerEmailRefusal('alreadySent')]).toEqual([
      'That change order is not waiting on their signature.',
      'That belongs to another job.',
      'That reminder went already.',
    ])
  })
  it('looks for a row kind’s send in the log before it sends, so a failed write-back never emails twice (the double-send guard)', () => {
    const fn = readFileSync(resolve(process.cwd(), 'supabase/functions/gc-customer-email/index.ts'), 'utf8')
    const guard = fn.indexOf('gcCustomerEmailLoggedAlready(logs')
    const send = fn.indexOf('await sendEmailViaResend(')
    expect(guard).toBeGreaterThan(0)
    expect(guard).toBeLessThan(send)
    expect(fn).toContain(".eq('email_type', GC_CUSTOMER_EMAIL_TYPE)")
    expect(fn).toContain("if (rowKind && !m.test && rowMadeAt)")
    for (const table of ['gc_weekly_reports', 'gc_schedule_sends', 'gc_owner_pay_reminders']) expect(fn).toMatch(new RegExp(`from\\('${table}'\\)\\.select\\('[^']*created_at'\\)`))
  })

})
