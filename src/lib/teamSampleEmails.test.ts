import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TEAM_EMAILS, type TeamSampleEmailId } from './teamEmails'
import { TEAM_TEMPLATE_DEFAULTS, buildTeamSampleEmail, renderTemplateEmail, type TeamSampleContext } from './teamSampleEmails'

const ctx: TeamSampleContext = {
  rows: [],
  origin: 'https://clicktooling.com',
  todayYmd: '2026-09-29',
  dateLabel: 'Sep 29, 2026',
  sender: { name: 'Wendi Douglas', email: 'perla@clickplumbing.example', phone: '(512) 555-0142' },
  templates: [],
  recipient: { name: 'Malachi Sample', email: 'malachi@example.com', role: 'controller' },
}

const SAMPLE_IDS = TEAM_EMAILS.flatMap((e) => (e.render.kind === 'sample' ? [e.render.sample] : [])) as TeamSampleEmailId[]

describe('team sample emails (What the team sees)', () => {
  it('every sample row builds a subject and an HTML body', () => {
    expect(SAMPLE_IDS.length).toBe(32)
    for (const id of SAMPLE_IDS) {
      const m = buildTeamSampleEmail(id, ctx)
      expect(m.subject.trim().length, id).toBeGreaterThan(3)
      expect(m.html.length, id).toBeGreaterThan(20)
      expect(m.subject, id).not.toMatch(/\{\{/)
      expect(m.html, id).not.toMatch(/\{\{/)
    }
  })
  it('Money waiting is the digest\u2019s own renderer over the sample company (v2.4161)', () => {
    const m = buildTeamSampleEmail('money_waiting', ctx)
    expect(m.subject).toBe('Money waiting — 3 customers off pace, $51,220 open')
    expect(m.html).toContain('Sheffield')
    expect(m.html).toContain('https://clicktooling.com/jobs?jobDetail=job-1')
    expect(m.text).toContain('slowest first')
  })
  it('Who worked is the digest\u2019s own renderer over a busy sample day (v2.4163)', () => {
    const m = buildTeamSampleEmail('crew_day', ctx)
    expect(m.subject).toMatch(/^Who worked — .* · 6 people · /)
    expect(m.html).toContain('Cedar Bend Apartments')
    expect(m.text).toContain('Subs on site today')
    expect(m.text).toContain("Sam's Plumbing LLC")
  })
  it('Payment forecast is the digest\u2019s own renderer over the sample bills (v2.4164)', () => {
    const m = buildTeamSampleEmail('payment_forecast', ctx)
    expect(m.subject).toMatch(/^Payment forecast — /)
    expect(m.html).toContain('https://clicktooling.com/jobs?jobDetail=job-1')
    expect(m.text).toContain('open bills')
  })
  it('Billed awaiting is the report\u2019s own renderer over the aged sample bills (lift 4)', () => {
    const m = buildTeamSampleEmail('billed_awaiting', ctx)
    expect(m.subject).toBe('Billed awaiting payment — Tue, Sep 29, 2026 — $56,944.00 due')
    expect(m.html).toContain('Sample Contracting')
    expect(m.html).toContain('https://clicktooling.com/jobs?jobDetail=job-1')
    expect(m.text).toContain('Grand total due: $56,944.00')
  })
  it('Weekly money movement is the report\u2019s own renderer over a sample week (lift 5)', () => {
    const m = buildTeamSampleEmail('weekly_money', ctx)
    expect(m.subject).toBe('Weekly money movement — Sep 28 – Oct 4')
    expect(m.html).toContain('Made money this week')
    expect(m.html).toContain('Lost money this week')
    expect(m.text).toContain('Not on jobs:')
  })
  it('Weekly movement is the report\u2019s own renderer over a sample week (lift 6)', () => {
    const m = buildTeamSampleEmail('weekly_movement', ctx)
    expect(m.subject).toBe('Weekly movement — Sep 28 – Oct 4 — Click Plumbing and Electrical')
    expect(m.html).toContain('Moved to Billed')
    expect(m.html).toContain('Sent back')
    expect(m.text).toContain('6 moves · 5 jobs')
  })
  it('Paid job and Ready to bill are the function\u2019s own renderers over the sample jobs (lift 7)', () => {
    const paid = buildTeamSampleEmail('paid_job', ctx)
    expect(paid.subject).toMatch(/1054/)
    expect(paid.html).toContain('Water heater replacement')
    const rtb = buildTeamSampleEmail('ready_to_bill', ctx)
    expect(rtb.subject).toMatch(/1057/)
    expect(rtb.html).toContain('Kim Tech')
  })
  it('the Dispatch schedule is the function\u2019s own builder over the sample day (lift 8)', () => {
    const built = buildTeamSampleEmail('schedule_day', ctx)
    expect(built.subject).toBe('Dispatch schedule — 2026-09-29 (America/Chicago)')
    expect(built.html).toContain('Ana Lead')
    expect(built.text).toContain('Kim Tech')
  })
  it('the Schedule share is the function\u2019s own builder over three sample days (lift 9)', () => {
    const built = buildTeamSampleEmail('schedule_share', ctx)
    expect(built.subject).toBe('Dispatch schedule — Tue, Sep 29 – Thu, Oct 1')
    expect(built.html).toContain('Repipe estimate')
    expect(built.text).toContain('Kim Tech')
  })
  it('the Job activity report is the function\u2019s own renderer over the sample week (lift 10)', () => {
    const built = buildTeamSampleEmail('recurring_job_report', ctx)
    expect(built.subject).toBe('Job activity summary — week 2026-09-27 to 2026-10-03')
    expect(built.html).toContain('1054 · Water heater replacement')
    expect(built.text).toContain('Ana Lead: 18.50h')
  })
  it('the Field report is the function\u2019s own builder over the sample report (lift 11)', () => {
    const built = buildTeamSampleEmail('report_email', ctx)
    expect(built.subject).toBe('Job completion — 1054 · Water heater replacement')
    expect(built.html).toContain('[signature captured]')
    expect(built.text).toContain('Ana Lead')
  })
  it('the Check returned notice is the webhook\u2019s own builder over the sample deposit (lift 12)', () => {
    const built = buildTeamSampleEmail('bank_return', ctx)
    // v2.4320: one notice per case, the words in plain sentences.
    expect(built.subject).toBe('A check came back · Hunter Homes · $13,680')
    expect(built.text.startsWith("The bank sent back Hunter Homes' $13,680 check.")).toBe(true)
    expect(built.text).toContain('The reason is Insufficient funds.')
    expect(built.text).toContain('The bank took it Sep 26.')
    expect(built.text).toContain('It is still counted as paid on J1057 Hunter Homes – gas line.')
    expect(built.html).toContain(`${ctx.origin}/jobs?tab=stages&amp;edit=job-5&amp;editFocus=payments`)
  })
  it('the roster audit is the function\u2019s own renderer over the sample diff (lift 13 — every row renders live)', () => {
    const built = buildTeamSampleEmail('ct_roster_audit', ctx)
    expect(built.subject).toBe('CT↔PT roster audit: 2 items to look at')
    expect(built.html).toContain('Kim Tech')
    expect(built.text).toContain('sent as HTML only')
  })
  it('the signed-agreement notice is the real builder over the sample GC', () => {
    const m = buildTeamSampleEmail('signed_agreement_staff', ctx)
    expect(m.subject).toContain('Sample Contracting signed $56,343')
    expect(m.html).toContain('Cedar Bend Apartments')
  })
  it('the account man’s ask names his GCs and the total', () => {
    const m = buildTeamSampleEmail('gc_word_ask', ctx)
    expect(m.html).toContain('Sample Contracting')
    expect(m.html).toContain('Sheffield')
  })
  it('the template emails use the live row when there is one, the sender’s default when not', () => {
    const fallback = buildTeamSampleEmail('sign_in', ctx)
    expect(fallback.subject).toBe('Sign in to ClickTooling')
    expect(fallback.html).toContain('Hi Malachi Sample,')
    expect(fallback.html).toContain('https://clicktooling.com/auth/sign-in?token=sample')
    const live = buildTeamSampleEmail('sign_in', { ...ctx, templates: [{ template_type: 'sign_in', subject: 'Your link, {{name}}', body: 'Tap: {{link}}' }] })
    expect(live.subject).toBe('Your link, Malachi Sample')
    expect(live.html).toBe('<p>Tap: https://clicktooling.com/auth/sign-in?token=sample</p>')
  })
  it('the invitation fills the role', () => {
    const m = buildTeamSampleEmail('invitation', ctx)
    expect(m.html).toContain('as a controller')
  })
  it('renderTemplateEmail escapes the body and keeps paragraphs', () => {
    const m = renderTemplateEmail({ subject: 'S {{a}}', body: 'One <b>\n\nTwo {{a}}' }, { a: 'x' })
    expect(m.subject).toBe('S x')
    expect(m.html).toBe('<p>One &lt;b&gt;</p><p>Two x</p>')
    expect(m.text).toBe('One <b>\n\nTwo x')
  })
  it('the defaults are the senders’ own strings (read from their source)', () => {
    const root = resolve(__dirname, '../..')
    for (const [type, fn] of [
      ['invitation', 'invite-user'],
      ['sign_in', 'send-sign-in-email'],
    ] as const) {
      const src = readFileSync(resolve(root, `supabase/functions/${fn}/index.ts`), 'utf8')
      expect(src, `${fn} subject`).toContain(`const DEFAULT_SUBJECT = '${TEAM_TEMPLATE_DEFAULTS[type]!.subject}'`)
      expect(src, `${fn} body`).toContain(JSON.stringify(TEAM_TEMPLATE_DEFAULTS[type]!.body).replace(/^"|"$/g, '').replace(/\\"/g, '"'))
    }
  })
})
