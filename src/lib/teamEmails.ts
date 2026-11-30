/**
 * What the team sees (Settings, dev-only, punch list #60, v2.4142): every email the app sends
 * someone on the team — the 26 `team` and `internal` rows of the outbound catalog — as a
 * person's week: when it lands, who gets it, the subject with sample values filled in, and how
 * the tab can show it. Pure data and pure functions; the tab, the tests and the guard agree.
 *
 * A row renders one of three ways:
 *   sample — a builder the browser can run on the sample company (What customers see's way)
 *   real   — the edge function's own preview mode over live rows, as it would go out now
 *   soon   — the HTML is built inside the function; nothing renders until it is lifted into a
 *            kernel (one digest per PR in the train)
 *
 * `teamEmails.test.ts` is the guard: every `team`/`internal` catalog row is here, and every row
 * here is in the catalog, so the next team email cannot ship invisible.
 */
import type { UserRole } from '../types/userRole'
import { emailStreamCardId, type EmailStreamKey } from './emailLogStreamLink'
import { lienStatusMonthDay } from '../../supabase/functions/_shared/lienDeskStatus'
import { ymdAddDays } from '../../supabase/functions/_shared/appTimeZone'

export type TeamEmailWhenKind = 'morning' | 'event' | 'weekly' | 'once'

export const TEAM_EMAIL_WHEN_LABELS: Record<TeamEmailWhenKind, { title: string; subtitle: string }> = {
  morning: { title: 'Every morning', subtitle: 'the digests, before the day starts' },
  event: { title: 'When something happens', subtitle: 'sent the moment it does' },
  weekly: { title: 'Every week', subtitle: 'on a schedule' },
  once: { title: 'Once, or on request', subtitle: 'the first day, and what you ask for' },
}

export const TEAM_EMAIL_WHEN_ORDER: readonly TeamEmailWhenKind[] = ['morning', 'event', 'weekly', 'once']

/** The digests whose edge function has a `preview` mode the browser can call (and a `test_send`). */
export type TeamRealPreviewStream = 'crew_day' | 'money_waiting' | 'payment_forecast' | 'billed_awaiting' | 'your_week'

export type TeamSampleEmailId =
  | 'money_waiting'
  | 'crew_day'
  | 'payment_forecast'
  | 'billed_awaiting'
  | 'weekly_money'
  | 'weekly_movement'
  | 'paid_job'
  | 'ready_to_bill'
  | 'schedule_day'
  | 'schedule_share'
  | 'recurring_job_report'
  | 'report_email'
  | 'bank_return'
  | 'ct_roster_audit'
  | 'signed_agreement_staff'
  | 'estimate_accepted_staff'
  | 'gc_word_ask'
  | 'gc_money_monday'
  | 'people_week'
  | 'bridge_weekly_sheet'
  | 'gc_office_notice'
  | 'lien_desk_summary'
  | 'bid_room_activity_staff'
  | 'portal_request_staff'
  | 'contract_for_signature'
  | 'contract_reminder'
  | 'contract_signed_copy'
  | 'contract_signed_notice'
  | 'invitation'
  | 'sign_in'
  | 'task_reminder_fallback'
  | 'workflow_notifications'
  | 'test_email'

export type TeamEmailRender =
  | { kind: 'sample'; sample: TeamSampleEmailId }
  | { kind: 'real'; stream: TeamRealPreviewStream }
  | { kind: 'soon'; note: string }

/** How the app decides who gets a row: a role gate in the sender, a list on Settings, or the event's own people. */
export type TeamRecipientsDecidedBy = 'role' | 'setting' | 'event'

export type TeamEmailRecipients = {
  /** The roles that can receive it. A `setting` row lists the roles the setting may pick from. */
  roles: readonly UserRole[]
  decidedBy: TeamRecipientsDecidedBy
  /** The rule in the office's words. */
  rule: string
  /** For `setting` rows: which list on Emails & reports decides. */
  list?: TeamRecipientList
}

/** The recipient lists the tab reads for "A person" (the same rows Emails & reports edits). */
export type TeamRecipientList = 'paid_job' | 'ready_to_bill' | 'signed_agreements' | 'portal_requests' | 'recurring_job_report'

/** What fills the sample subject: the viewer's name where the email says one, and today. */
export type TeamSampleContext = {
  /** "2026-09-29" — today in the app's calendar zone, for the subjects that print the raw date. */
  todayYmd: string
  /** "Sep 29, 2026" — today as the emails print it. */
  dateLabel: string
  /** "Sep 21" — the Monday of the current week, as the weekly emails print it. */
  weekStartLabel: string
  /** "Sep 27" (or "Oct 4" across a month) — that week's Sunday. */
  weekEndLabel: string
  /** The first name the subject addresses (the account man, the invitee). */
  firstName: string
}

/** `YYYY-MM-DD` (+ days) → `Tue, Sep 29`, as the Schedule share email prints its range. */
export function shortDayLabel(ymd: string, plusDays: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) return ymd
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + plusDays))
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

/** The Sun–Sat week holding `ymd`, as `YYYY-MM-DD` — the Job activity report's weekly window. */
export function sunSatWeekOf(ymd: string): { start: string; end: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) return { start: ymd, end: ymd }
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  const sun = new Date(d.getTime() - d.getUTCDay() * 86_400_000)
  const sat = new Date(sun.getTime() + 6 * 86_400_000)
  return { start: sun.toISOString().slice(0, 10), end: sat.toISOString().slice(0, 10) }
}

export type TeamEmail = {
  /** The `EMAIL_CATALOG` id — one row per catalog row. */
  id: string
  label: string
  when: { kind: TeamEmailWhenKind; label: string; order: number }
  recipients: TeamEmailRecipients
  sampleSubject: (ctx: TeamSampleContext) => string
  render: TeamEmailRender
  /** A digest whose function also has a `preview` / `test_send` mode keeps its real-one doors beside the sample (v2.4161). */
  real?: TeamRealPreviewStream
  /** Where the words or the recipients are changed. */
  manage: { tabId: string; anchorId?: string; label: string }
  /** The Settings or data the email reflects — the reason to look after a change. */
  reflects: string[]
  /** The help guide that covers it (a slug in src/content/help), when one exists. */
  guide?: string
}

const OFFICE: readonly UserRole[] = ['dev', 'master_technician', 'assistant', 'controller']
const OFFICE_AND_PRIMARY: readonly UserRole[] = ['dev', 'master_technician', 'assistant', 'controller', 'primary']
const EVERYONE: readonly UserRole[] = ['dev', 'master_technician', 'assistant', 'controller', 'estimator', 'primary', 'superintendent', 'helpers', 'subcontractor']

const stream = (key: EmailStreamKey, label: string) => ({ tabId: 'settings-emails', anchorId: emailStreamCardId(key), label })
const emails = (label: string) => ({ tabId: 'settings-emails', label })
const templates = (label: string) => ({ tabId: 'settings-templates', label })

export const TEAM_EMAILS: readonly TeamEmail[] = [
  // ---- Every morning ----
  {
    id: 'crew_day',
    label: 'Who worked',
    when: { kind: 'morning', label: 'Every weekday morning', order: 1 },
    recipients: { roles: OFFICE, decidedBy: 'role', rule: 'Every dev, leader, assistant and controller — the function picks them by role.' },
    sampleSubject: (c) => `Who worked — ${c.dateLabel} · 6 people · 40.4 h · 3 reports · 3 flags`,
    render: { kind: 'sample', sample: 'crew_day' },
    real: 'crew_day',
    manage: emails('Emails & reports → Who worked'),
    reflects: ['Who worked wording (Email templates)', 'today’s dispatch'],
  },
  {
    id: 'money_waiting',
    label: 'Money waiting',
    when: { kind: 'morning', label: 'Every weekday morning', order: 2 },
    recipients: { roles: OFFICE_AND_PRIMARY, decidedBy: 'role', rule: 'Devs, leaders, assistants, controllers and the primary — the function picks them by role.' },
    sampleSubject: (c) => `Money waiting — ${c.dateLabel}`,
    render: { kind: 'sample', sample: 'money_waiting' },
    real: 'money_waiting',
    manage: emails('Emails & reports → Money waiting'),
    reflects: ['Money waiting wording (Email templates)', 'the Moneyfill weekly-close queues'],
  },
  {
    id: 'payment_forecast',
    label: 'Payment forecast',
    when: { kind: 'morning', label: 'Every weekday morning', order: 3 },
    recipients: { roles: OFFICE_AND_PRIMARY, decidedBy: 'role', rule: 'Devs, leaders, assistants, controllers and the primary — the function picks them by role.' },
    sampleSubject: (c) => `Payment forecast — ${c.dateLabel} — $43,020 past expected · $8,200 this week`,
    render: { kind: 'sample', sample: 'payment_forecast' },
    real: 'payment_forecast',
    manage: emails('Emails & reports → Payment forecast'),
    reflects: ['payment promises and pay speeds on the Pipeline'],
  },
  {
    id: 'schedule_day',
    label: 'Dispatch schedule — one day',
    when: { kind: 'morning', label: 'The morning of the day you asked for', order: 4 },
    recipients: { roles: EVERYONE, decidedBy: 'event', rule: 'Whoever asked for a day’s schedule from Dispatch (Email me this day).' },
    sampleSubject: (c) => `Dispatch schedule — ${c.todayYmd} (America/Chicago)`,
    render: { kind: 'sample', sample: 'schedule_day' },
    manage: stream('schedule_day', 'Emails & reports → Schedule day'),
    reflects: ['the day’s dispatch board'],
  },

  // ---- When something happens ----
  {
    id: 'paid_job',
    label: 'Payment recorded',
    when: { kind: 'event', label: 'When a payment is recorded', order: 10 },
    recipients: { roles: OFFICE_AND_PRIMARY, decidedBy: 'setting', list: 'paid_job', rule: 'The people ticked on Emails & reports → Paid job.' },
    sampleSubject: () => 'Payment recorded — J1054 · Sam Sample · Water heater replacement',
    render: { kind: 'sample', sample: 'paid_job' },
    manage: stream('paid', 'Emails & reports → Paid job'),
    reflects: ['Paid job wording (Email templates)'],
  },
  {
    id: 'ready_to_bill',
    label: 'Ready to bill',
    when: { kind: 'event', label: 'When a job moves to Ready to Bill', order: 11 },
    recipients: { roles: OFFICE_AND_PRIMARY, decidedBy: 'setting', list: 'ready_to_bill', rule: 'The people ticked on Emails & reports → Ready to bill (email or push, per person).' },
    sampleSubject: () => 'Ready to bill — J1054 · Sam Sample · Water heater replacement',
    render: { kind: 'sample', sample: 'ready_to_bill' },
    manage: stream('ready_to_bill', 'Emails & reports → Ready to bill'),
    reflects: ['Ready to bill wording (Email templates)'],
  },
  {
    id: 'bank_return',
    label: 'Check returned',
    when: { kind: 'event', label: 'When the bank returns a deposit', order: 12 },
    recipients: { roles: OFFICE, decidedBy: 'role', rule: 'Every dev, leader, assistant and controller — the webhook picks them by role.' },
    sampleSubject: () => 'Check returned · $13,680 · J1057 Hunter Homes – gas line · Insufficient funds',
    render: { kind: 'sample', sample: 'bank_return' },
    manage: emails('Emails & reports'),
    reflects: ['the bank feed (Mercury)'],
  },
  {
    id: 'signed_agreement_staff',
    label: 'Signed agreement',
    when: { kind: 'event', label: 'When a customer or GC signs', order: 13 },
    recipients: { roles: OFFICE_AND_PRIMARY, decidedBy: 'setting', list: 'signed_agreements', rule: 'The people ticked on Emails & reports → Signed agreements (leaders and estimators by default).' },
    sampleSubject: () => 'Sample Contracting signed $56,343 · Cedar Bend Apartments',
    render: { kind: 'sample', sample: 'signed_agreement_staff' },
    manage: stream('signed_agreements', 'Emails & reports → Signed agreements'),
    reflects: ['the auto-create-a-job switches'],
    guide: 'estimate-accepted-notifications',
  },
  {
    id: 'estimate_accepted_staff',
    label: 'Estimate accepted',
    when: { kind: 'event', label: 'When a customer accepts an estimate', order: 14 },
    recipients: { roles: OFFICE_AND_PRIMARY, decidedBy: 'setting', list: 'signed_agreements', rule: 'The same list as Signed agreements — an accepted estimate is one.' },
    sampleSubject: () => 'Sam Sample signed $4,380 · Water heater replacement',
    render: { kind: 'sample', sample: 'estimate_accepted_staff' },
    manage: stream('signed_agreements', 'Emails & reports → Signed agreements'),
    reflects: ['the auto-create-a-job switches'],
    guide: 'estimate-accepted-notifications',
  },
  {
    id: 'bid_room_activity_staff',
    label: 'Bid room activity',
    when: { kind: 'event', label: 'When a GC opens, signs or declines in a bid room', order: 15 },
    recipients: { roles: ['dev', 'master_technician', 'estimator'], decidedBy: 'event', rule: 'The bid’s leader and whoever sent the room.' },
    sampleSubject: () => 'Bid room — Cedar Bend Apartments',
    render: { kind: 'sample', sample: 'bid_room_activity_staff' },
    manage: emails('sign-bid-room (hardcoded)'),
    reflects: [],
  },
  {
    id: 'portal_request_staff',
    label: 'Customer-portal request',
    when: { kind: 'event', label: 'When a customer asks for something from their portal', order: 16 },
    recipients: { roles: OFFICE_AND_PRIMARY, decidedBy: 'setting', list: 'portal_requests', rule: 'The people ticked on Emails & reports → Portal requests.' },
    sampleSubject: () => 'Portal request — Sam Sample',
    render: { kind: 'sample', sample: 'portal_request_staff' },
    manage: emails('Emails & reports → Portal requests'),
    reflects: [],
  },
  {
    id: 'workflow_notifications',
    label: 'Workflow stage notice',
    when: { kind: 'event', label: 'When a stage is assigned, done or reopened', order: 17 },
    recipients: { roles: EVERYONE, decidedBy: 'event', rule: 'The person a stage is assigned to, or the next one up — eleven templates, one per moment.' },
    sampleSubject: () => 'Rough-in assigned to you — Water heater replacement',
    render: { kind: 'sample', sample: 'workflow_notifications' },
    manage: templates('Email templates → Workflow'),
    reflects: ['the eleven workflow templates (Email templates)'],
  },
  {
    id: 'task_reminder_fallback',
    label: 'Task reminder',
    when: { kind: 'event', label: 'When a reminder is due and you have no push device', order: 18 },
    recipients: { roles: EVERYONE, decidedBy: 'event', rule: 'Whoever the checklist task is for, only when a push cannot reach them.' },
    sampleSubject: () => 'Task reminder',
    render: { kind: 'sample', sample: 'task_reminder_fallback' },
    manage: emails('send-scheduled-reminders (hardcoded)'),
    reflects: ['the checklist'],
  },
  {
    id: 'report_email',
    label: 'Field report',
    when: { kind: 'event', label: 'When a report you subscribe to is filed', order: 19 },
    recipients: { roles: EVERYONE, decidedBy: 'setting', rule: 'Anyone subscribed to that report template (Emails & reports → Report subscriptions).' },
    sampleSubject: () => 'Job completion — 1054 · Water heater replacement',
    render: { kind: 'sample', sample: 'report_email' },
    manage: emails('Emails & reports → Report subscriptions'),
    reflects: ['report templates'],
  },
  {
    id: 'schedule_share',
    label: 'Dispatch schedule share',
    when: { kind: 'event', label: 'When someone shares a schedule range', order: 20 },
    recipients: { roles: EVERYONE, decidedBy: 'event', rule: 'Whoever the sharer picked.' },
    sampleSubject: (c) => `Dispatch schedule — ${shortDayLabel(c.todayYmd, 0)} – ${shortDayLabel(c.todayYmd, 2)}`,
    render: { kind: 'sample', sample: 'schedule_share' },
    manage: emails('Dispatch → Share'),
    reflects: ['the dispatch board'],
  },
  {
    id: 'gc_office_notice',
    label: 'The office’s GC notices',
    when: { kind: 'event', label: 'Two days before a GC bill day, and when a pay application waits 5 days on the architect', order: 21 },
    recipients: { roles: ['dev', 'master_technician', 'controller'], decidedBy: 'event', rule: 'The GC job’s project manager when they are on the money team, else the company’s owner.' },
    sampleSubject: () => 'Bill day for Sample Retail Shell is Oct 25',
    render: { kind: 'sample', sample: 'gc_office_notice' },
    manage: { tabId: 'settings-jobs', anchorId: 'settings-jobs-gc-office-notices', label: 'Jobs, bills and liens → Email the office’s GC notices' },
    reflects: ['the GC job’s pay applications', 'its trades’ waivers'],
    guide: 'bill-the-customer-on-a-gc-job',
  },

  // ---- Every week ----
  {
    id: 'your_week_email',
    label: 'Your week',
    when: { kind: 'weekly', label: 'Mondays at 6 AM', order: 29 },
    recipients: { roles: ['primary', 'helpers', 'superintendent', 'master_technician'], decidedBy: 'event', rule: 'Each person the office picked a week signal for on their People desk, at their own address. Off until a dev turns the Monday email on.' },
    sampleSubject: (c) => `Your week, ${c.weekStartLabel} to ${c.weekEndLabel}: 29 of your last 30 jobs`,
    render: { kind: 'real', stream: 'your_week' },
    manage: { tabId: 'settings-what-the-team-sees', label: 'What the team sees → The Monday email' },
    reflects: ['the Your week card on the home (punch list #255)'],
  },
  {
    id: 'weekly_money',
    label: 'Weekly money movement',
    when: { kind: 'weekly', label: 'Mondays', order: 30 },
    recipients: { roles: ['dev', 'controller'], decidedBy: 'role', rule: 'Devs and controllers — the function picks them by role; one-off sends can be asked for.' },
    sampleSubject: (c) => `Weekly money movement — ${c.weekStartLabel} – ${c.weekEndLabel}`,
    render: { kind: 'sample', sample: 'weekly_money' },
    manage: stream('weekly_money', 'Emails & reports → Weekly money'),
    reflects: ['the Weekly Money Movement report'],
  },
  {
    id: 'weekly_movement',
    label: 'Weekly movement',
    when: { kind: 'weekly', label: 'Mondays', order: 31 },
    recipients: { roles: OFFICE_AND_PRIMARY, decidedBy: 'role', rule: 'Devs, leaders, assistants, controllers and the primary — by role.' },
    sampleSubject: (c) => `Weekly movement — ${c.weekStartLabel} – ${c.weekEndLabel} — Click Plumbing and Electrical`,
    render: { kind: 'sample', sample: 'weekly_movement' },
    manage: stream('weekly_movement', 'Emails & reports → Weekly movement'),
    reflects: ['the movement report'],
  },
  {
    id: 'billed_awaiting',
    label: 'Billed awaiting payment',
    when: { kind: 'weekly', label: 'On its schedule, or when asked', order: 32 },
    recipients: { roles: OFFICE_AND_PRIMARY, decidedBy: 'role', rule: 'Devs, leaders, assistants, controllers and the primary — by role.' },
    sampleSubject: (c) => `Billed awaiting payment — ${c.dateLabel} — $56,944.00 due`,
    render: { kind: 'sample', sample: 'billed_awaiting' },
    real: 'billed_awaiting',
    manage: stream('billed', 'Emails & reports → Billed awaiting'),
    reflects: ['Billed awaiting wording (Email templates)', 'Billed Awaiting Payment on the Pipeline'],
  },
  {
    id: 'gc_word_ask',
    label: 'Where do your GCs stand?',
    when: { kind: 'weekly', label: 'Wednesdays, when the office asks', order: 33 },
    recipients: { roles: OFFICE, decidedBy: 'event', rule: 'The account man the office asks — the link to answer for his GCs.' },
    sampleSubject: (c) => `${c.firstName}, where do your 7 GCs stand? — $312,500 owed`,
    render: { kind: 'sample', sample: 'gc_word_ask' },
    manage: emails('GC Review → Ask'),
    reflects: ['GC Review’s worklist'],
    guide: 'run-your-gc-statement-round',
  },
  {
    id: 'gc_money_monday',
    label: 'Our GC money',
    when: { kind: 'weekly', label: 'On the days its people pick', order: 34 },
    recipients: { roles: ['dev', 'master_technician', 'controller'], decidedBy: 'role', rule: 'The money team: devs, leaders and the controller, each on the days they or a teammate pick.' },
    sampleSubject: (c) => `Our GC money, ${shortDayLabel(c.todayYmd, 0).replace(',', '')}`,
    render: { kind: 'sample', sample: 'gc_money_monday' },
    manage: stream('gc_money_monday', 'GC projects → Money → The Monday money email'),
    reflects: ['the bills on our GC jobs', 'Money in GC projects'],
    guide: 'get-our-gc-money-by-email-each-week',
  },
  {
    id: 'people_week',
    label: 'The team’s week',
    when: { kind: 'weekly', label: 'On the day its reader picks, Monday as it ships', order: 35 },
    recipients: { roles: ['dev', 'master_technician', 'assistant', 'controller', 'primary'], decidedBy: 'role', rule: 'Whoever asks for it, about the people they picked on Review or the Team’s open tasks card.' },
    sampleSubject: () => 'The team’s week · Nov 2 to 8',
    render: { kind: 'sample', sample: 'people_week' },
    manage: stream('people_week', 'Checklist → Review → ✉ Email me their week'),
    reflects: ['the task cards’ moves, lines and photos', 'the Roadmap', 'the jobs each person clocked on'],
    guide: 'get-a-monday-email-of-your-peoples-week',
  },
  {
    id: 'bridge_weekly_sheet',
    label: 'The Bridge, what to do now, every Monday',
    when: { kind: 'weekly', label: 'Monday at 6 AM Central, while the Weekly email switch on the Bridge is on', order: 35 },
    recipients: { roles: ['dev', 'master_technician'], decidedBy: 'role', rule: 'The owner and every dev with a real account, each at their own address, and nobody else — the function picks them by role.' },
    sampleSubject: (c) => `The Bridge, the week of ${c.weekStartLabel}–${c.weekEndLabel}: Bill is the narrowest step. Cash balance $48.4k. Made last week $31.0k.`,
    render: { kind: 'sample', sample: 'bridge_weekly_sheet' },
    manage: emails('The Bridge → The flow → Weekly email'),
    reflects: ['the Bridge’s first screen: the tiles, the two balances, the strip of pipe and What to do now with its moves'],
    guide: 'the-bridge',
  },
  {
    id: 'recurring_job_report',
    label: 'Job activity report',
    when: { kind: 'weekly', label: 'On each schedule’s days and time', order: 34 },
    recipients: { roles: EVERYONE, decidedBy: 'setting', list: 'recurring_job_report', rule: 'The people on each schedule (Emails & reports → Job reports).' },
    sampleSubject: (c) => `Job activity summary — week ${sunSatWeekOf(c.todayYmd).start} to ${sunSatWeekOf(c.todayYmd).end}`,
    render: { kind: 'sample', sample: 'recurring_job_report' },
    manage: stream('digest', 'Emails & reports → Job reports'),
    reflects: ['each schedule’s scope'],
  },
  {
    id: 'ct_roster_audit',
    label: 'CT↔PT roster audit',
    when: { kind: 'weekly', label: 'Weekly', order: 35 },
    recipients: { roles: ['dev'], decidedBy: 'role', rule: 'Devs only — the function picks them by role.' },
    sampleSubject: () => 'CT↔PT roster audit: 2 items to look at',
    render: { kind: 'sample', sample: 'ct_roster_audit' },
    manage: emails('ct-roster-audit (cron)'),
    reflects: ['the CountTooling roster'],
  },

  // ---- Once, or on request ----
  {
    id: 'invitation',
    label: 'Invitation',
    when: { kind: 'once', label: 'When you are added to the roster', order: 40 },
    recipients: { roles: EVERYONE, decidedBy: 'event', rule: 'The person being invited.' },
    sampleSubject: () => 'Invitation to join ClickTooling',
    render: { kind: 'sample', sample: 'invitation' },
    manage: templates('Email templates → Invitation'),
    reflects: ['the Invitation template'],
    guide: 'add-someone-to-the-roster',
  },
  {
    id: 'sign_in',
    label: 'Sign-in link',
    when: { kind: 'once', label: 'Whenever you ask to sign in by email', order: 41 },
    recipients: { roles: EVERYONE, decidedBy: 'event', rule: 'The person signing in.' },
    sampleSubject: () => 'Sign in to ClickTooling',
    render: { kind: 'sample', sample: 'sign_in' },
    manage: templates('Email templates → Sign-in'),
    reflects: ['the Sign-in template'],
  },
  {
    id: 'contract_for_signature',
    label: 'Contract for signature',
    when: { kind: 'once', label: 'When the office sends a sub a contract to sign', order: 42 },
    recipients: { roles: ['subcontractor'], decidedBy: 'event', rule: 'The subcontractor asked to sign.' },
    sampleSubject: () => 'Please sign: Subcontractor agreement · Click Plumbing and Electrical',
    render: { kind: 'sample', sample: 'contract_for_signature' },
    manage: { tabId: 'settings-contracts', label: 'Contracts & terms' },
    reflects: ['the subcontractor agreement wording'],
  },
  {
    id: 'contract_reminder',
    label: 'Contract for signature, a reminder',
    when: { kind: 'once', label: 'Three days after a paper is sent and not signed, up to three times, while paper reminders are on', order: 42.5 },
    recipients: { roles: ['subcontractor'], decidedBy: 'event', rule: 'The person asked to sign, at the address the send kept.' },
    sampleSubject: () => 'Reminder: please sign Subcontractor agreement · Click Plumbing and Electrical',
    render: { kind: 'sample', sample: 'contract_reminder' },
    manage: { tabId: 'settings-people', label: 'People & teams → Paper reminders by email' },
    reflects: ['whether paper reminders are on'],
  },
  {
    id: 'contract_signed_copy',
    label: 'Your signed copy',
    when: { kind: 'once', label: 'When you sign an agreement the office emailed you', order: 42.7 },
    recipients: { roles: ['subcontractor'], decidedBy: 'event', rule: 'The person who signed, at the address the paper was sent to.' },
    sampleSubject: () => 'Your signed copy: Subcontractor agreement · Click Plumbing and Electrical',
    render: { kind: 'sample', sample: 'contract_signed_copy' },
    manage: { tabId: 'settings-contracts', label: 'Contracts & terms' },
    reflects: ['the paper as it was signed'],
  },
  {
    id: 'contract_signed_notice',
    label: 'An outside company signed',
    when: { kind: 'event', label: 'When an outside company signs a paper you emailed it', order: 42.8 },
    recipients: { roles: OFFICE, decidedBy: 'event', rule: 'Whoever pressed Send email on that paper. A paper handed over as a link alone tells nobody.' },
    sampleSubject: () => 'Sample Supply Co. signed Vendor NDA',
    render: { kind: 'sample', sample: 'contract_signed_notice' },
    manage: { tabId: 'settings-contracts', label: 'Contracts & terms' },
    reflects: ['who signed, the day, and the site the paper names'],
  },
  {
    id: 'test_email',
    label: 'Dev test email',
    when: { kind: 'once', label: 'When a dev presses Send test', order: 43 },
    recipients: { roles: ['dev'], decidedBy: 'event', rule: 'Whoever pressed Send test.' },
    sampleSubject: () => 'Test — whatever the tester typed',
    render: { kind: 'sample', sample: 'test_email' },
    manage: templates('Email templates → Test'),
    reflects: [],
  },
  {
    id: 'lien_desk_summary',
    label: 'Where the liens stand',
    when: { kind: 'once', label: 'When someone on the Lien desk sends it', order: 44 },
    recipients: { roles: OFFICE, decidedBy: 'event', rule: 'The people the sender picks on the Lien desk’s Share: devs, leaders, assistants and controllers.' },
    sampleSubject: (c) => `Liens, ${lienStatusMonthDay(c.todayYmd)}: 5 notices due, $54,860, first by ${lienStatusMonthDay(ymdAddDays(c.todayYmd, 14))}`,
    render: { kind: 'sample', sample: 'lien_desk_summary' },
    manage: emails('Lien desk → Share → Email a teammate'),
    reflects: ['the Lien desk’s notices, affidavits and Calendar'],
    guide: 'share-where-our-liens-stand',
  },
]

export function teamEmailById(id: string): TeamEmail | undefined {
  return TEAM_EMAILS.find((e) => e.id === id)
}

/** The rows a role can receive, in the tab's order. */
export function teamEmailsForRole(role: UserRole): TeamEmail[] {
  return TEAM_EMAILS.filter((e) => e.recipients.roles.includes(role)).sort((a, b) => a.when.order - b.when.order)
}

/** The recipient lists Emails & reports keeps, as user ids — what "A person" reads. A list the tab could not load is `null` (fall back to the role). */
export type TeamRecipientLists = Partial<Record<TeamRecipientList, readonly string[] | null>>

/** Whether one person gets a row: a `setting` row asks its list; the rest ask the role. */
export function personGetsTeamEmail(email: TeamEmail, person: { id: string; role: UserRole }, lists: TeamRecipientLists): boolean {
  if (!email.recipients.roles.includes(person.role)) return false
  if (email.recipients.decidedBy !== 'setting' || !email.recipients.list) return true
  const list = lists[email.recipients.list]
  if (list == null) return true
  return list.includes(person.id)
}

export function teamEmailsForPerson(person: { id: string; role: UserRole }, lists: TeamRecipientLists): TeamEmail[] {
  return TEAM_EMAILS.filter((e) => personGetsTeamEmail(e, person, lists)).sort((a, b) => a.when.order - b.when.order)
}

export function groupTeamEmailsByWhen(rows: readonly TeamEmail[]): Array<{ kind: TeamEmailWhenKind; rows: TeamEmail[] }> {
  return TEAM_EMAIL_WHEN_ORDER.map((kind) => ({ kind, rows: rows.filter((r) => r.when.kind === kind).sort((a, b) => a.when.order - b.when.order) })).filter((g) => g.rows.length > 0)
}

export type TeamEmailCoverage = { total: number; sample: number; real: number; soon: number }

export function teamEmailCoverage(rows: readonly TeamEmail[] = TEAM_EMAILS): TeamEmailCoverage {
  const c: TeamEmailCoverage = { total: rows.length, sample: 0, real: 0, soon: 0 }
  for (const r of rows) c[r.render.kind] += 1
  return c
}

/** "25 emails · 11 render live · 4 show the real one · 10 built on the server (next release)" */
export function teamCoverageLine(c: TeamEmailCoverage): string {
  const parts = [`${c.total} email${c.total === 1 ? '' : 's'}`]
  if (c.sample) parts.push(`${c.sample} render live`)
  if (c.real) parts.push(`${c.real} show the real one`)
  if (c.soon) parts.push(`${c.soon} built on the server (next release)`)
  return parts.join(' · ')
}

/** The From line every team email carries — the software's name, so one inbox tells an app notice from a customer thread. */
export const TEAM_EMAIL_FROM_LABEL = 'ClickTooling <team@noreply.clicktooling.com>'
