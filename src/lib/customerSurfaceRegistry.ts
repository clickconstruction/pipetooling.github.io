/**
 * The registry of every outside-facing surface — each public route in `App.tsx` and each edge
 * function that sends email or a text — and where it appears on Settings → What customers see (v2.3505).
 *
 * The tab drifted for a month because nothing asked "is it on What customers see?" when a room
 * or a sender shipped. `customerSurfaceRegistry.test.ts` reads the real route table and the real
 * functions folder and fails CI when a surface has no entry here, when an entry names a step that
 * does not exist, or when an entry names a route or function that no longer exists. A surface
 * that genuinely does not belong on the tab (sign-in, invites, the office's own reports) is
 * listed with `exempt` and the reason, so the count stays honest.
 *
 * How the office sees each one as the outsider does (the real page in preview, a draft through
 * the page's own components, a sample through the real kernels): `docs/GLOSSARY.md` → What customers see.
 *
 * Pure data + pure functions; the test supplies the file contents.
 */
import type { Journey, JourneyId } from './customerJourneys'

export type SurfaceAudience = 'homeowner' | 'gc' | 'sub' | 'house' | 'firm' | 'owner' | 'staff'

export type SurfacePlace = { journeyId: JourneyId; stepId: string }

export type SurfaceEntry = {
  kind: 'route' | 'sender'
  /** A public route path exactly as `App.tsx` spells it, or an edge-function folder name. */
  ref: string
  audience: SurfaceAudience
  /** The journey step(s) the surface appears as. A route may back a live and a done state. */
  steps?: SurfacePlace[]
  /** Why it is not on the tab. Required when `steps` is empty. */
  exempt?: string
}

const H = (stepId: string): SurfacePlace => ({ journeyId: 'homeowner', stepId })
const G = (stepId: string): SurfacePlace => ({ journeyId: 'gc', stepId })
const S = (stepId: string): SurfacePlace => ({ journeyId: 'sub', stepId })
const HS = (stepId: string): SurfacePlace => ({ journeyId: 'house', stepId })
const F = (stepId: string): SurfacePlace => ({ journeyId: 'firm', stepId })
/** The lien letters (punch list #326): what the owner of a property and their builder get on an unpaid job. */
const L = (stepId: string): SurfacePlace => ({ journeyId: 'lien', stepId })

export const CUSTOMER_SURFACES: readonly SurfaceEntry[] = [
  // ---- public routes (App.tsx, outside ProtectedRoute) ----
  { kind: 'route', ref: '/sign-in', audience: 'staff', exempt: 'Staff sign-in.' },
  { kind: 'route', ref: '/dev-login', audience: 'staff', exempt: 'Dev-only password-free login; production redirects it to sign-in.' },
  { kind: 'route', ref: '/reset-password', audience: 'staff', exempt: 'Staff password reset.' },
  { kind: 'route', ref: '/reset-password-confirm', audience: 'staff', exempt: 'Staff password reset, second step.' },
  { kind: 'route', ref: '/accept-invite', audience: 'staff', exempt: 'A new staff account accepting its invite.' },
  { kind: 'route', ref: '/task', audience: 'staff', exempt: 'The iOS home-screen install helper for task-capable staff.' },
  { kind: 'route', ref: '/r/:code', audience: 'staff', exempt: 'A card holder on the team sends the receipt for one of their own card charges (punch list #299); no customer sees it.' },
  { kind: 'route', ref: '/files/:source/:id', audience: 'staff', exempt: 'A kept file\'s lasting link for the office team: it signs in on its own and opens nothing for anyone else.' },
  { kind: 'route', ref: '/estimate/accept', audience: 'homeowner', steps: [H('estimate-page'), H('estimate-thankyou')] },
  // #281 (v2.6678): the estimate text's short link, my.clickplumbing.com/e/<code>, lands on the same page with the code in the path.
  { kind: 'route', ref: '/e/:code', audience: 'homeowner', steps: [H('estimate-page'), H('estimate-thankyou')] },
  { kind: 'route', ref: '/estimate/terms', audience: 'homeowner', steps: [H('estimate-terms')] },
  { kind: 'route', ref: '/contract/sign', audience: 'homeowner', steps: [H('job-contract-page'), H('job-contract-signed')] },
  { kind: 'route', ref: '/hazmat-notice', audience: 'homeowner', steps: [H('hazmat-notice')] },
  { kind: 'route', ref: '/portal', audience: 'homeowner', steps: [H('customer-portal'), G('gc-portal'), G('gc-portal-secrecy'), G('gc-portal-schedule'), G('gc-portal-sign-contract'), G('gc-portal-change-order'), G('gc-portal-accept-work')] },
  { kind: 'route', ref: '/p/:slug', audience: 'homeowner', steps: [H('customer-portal'), G('gc-portal'), G('gc-portal-secrecy'), G('gc-portal-schedule'), G('gc-portal-sign-contract'), G('gc-portal-change-order'), G('gc-portal-accept-work')] },
  { kind: 'route', ref: '/pay/:id', audience: 'homeowner', steps: [H('pay-code')] },
  // #294 (v2.6797): a cage or box label's QR, prts.co/b/<code>. Whoever stands at the box reads what is in it; no customer journey has it.
  { kind: 'route', ref: '/b/:code', audience: 'staff', exempt: 'The box label page: whose a cage or box on a job site is and how to reach the office, for whoever scans its QR; what is inside needs a sign-in. Not a customer surface.' },
  { kind: 'route', ref: '/b', audience: 'staff', exempt: 'Scan a label, where bare prts.co lands: type a box code. Not a customer surface.' },
  // #319: a First look's link, the page where a caller adds photos and a video of the problem. On the tab since v2.7017, with the ask that carries it.
  { kind: 'route', ref: '/show/:code', audience: 'homeowner', steps: [H('first-look-page'), H('first-look-thanks')] },
  // #345 (v2.7223): a painted map, shared: the way in and what is where, for a customer or a driver.
  { kind: 'route', ref: '/way/:code', audience: 'homeowner', steps: [H('painted-map-page')] },
  // #404: a Document builder link, a job's published insurance sheet for a sub and their agent. The tab that makes one is a dev's for now.
  { kind: 'route', ref: '/d/:code', audience: 'sub', steps: [S('insurance-sheet-link')] },
  { kind: 'route', ref: '/rate', audience: 'homeowner', steps: [H('rating-ask'), H('rating-thanks'), H('rating-better')] },
  { kind: 'route', ref: '/bid-room', audience: 'gc', steps: [G('bid-room'), G('bid-room-signed')] },
  { kind: 'route', ref: '/submittal', audience: 'gc', steps: [G('submittal-room'), G('submittal-decided')] },
  { kind: 'route', ref: '/sub', audience: 'sub', steps: [S('sub-portal')] },
  { kind: 'route', ref: '/s/:slug', audience: 'sub', steps: [S('sub-portal')] },
  { kind: 'route', ref: '/t/:token', audience: 'sub', steps: [S('gc-trade-portal')] },
  { kind: 'route', ref: '/f/:link', audience: 'sub', steps: [S('gc-file-link')] },
  // A link to a few of a job's photos (punch list #501): whoever the person on the job sent it to, with no sign-in.
  { kind: 'route', ref: '/ph/:link', audience: 'homeowner', steps: [H('job-photo-link')] },
  { kind: 'route', ref: '/contract/accept', audience: 'sub', steps: [S('sub-contract'), S('sub-contract-signed')] },
  // A signing code's page (punch list #458): a walk-up says who they are here, then signs on /contract/accept.
  { kind: 'route', ref: '/contract/code', audience: 'sub', steps: [S('sub-contract')] },
  // The same page at the short address a code is drawn with since v2.9162 (punch list #471), and that address cut off.
  { kind: 'route', ref: '/g/s/:token', audience: 'sub', steps: [S('sub-contract')] },
  { kind: 'route', ref: '/g/s', audience: 'sub', steps: [S('sub-contract')] },
  { kind: 'route', ref: '/q/:token', audience: 'house', steps: [HS('quote-page'), HS('quote-submitted')] },
  // The same page with its key cut off (finding 612): it says the link is incomplete.
  { kind: 'route', ref: '/q', audience: 'house', steps: [HS('quote-page')] },
  { kind: 'route', ref: '/legal', audience: 'firm', steps: [F('firm-portal')] },
  { kind: 'route', ref: '/legal/confirm', audience: 'firm', steps: [F('firm-confirmed-page')] },
  { kind: 'route', ref: '/ask', audience: 'staff', exempt: 'An account man answering where his GCs stand — staff, reached by a link so he need not sign in.' },

  // ---- email senders (supabase/functions/*/index.ts that call Resend) ----
  { kind: 'sender', ref: 'send-estimate-to-customer', audience: 'homeowner', steps: [H('estimate-email')] },
  { kind: 'sender', ref: 'send-job-contract', audience: 'homeowner', steps: [H('job-contract-email')] },
  { kind: 'sender', ref: 'remind-job-contracts', audience: 'homeowner', steps: [H('job-contract-reminder')] },
  { kind: 'sender', ref: 'sign-job-contract', audience: 'homeowner', steps: [H('job-contract-signed'), H('job-contract-signed-email')] },
  { kind: 'sender', ref: 'share-job-contract', audience: 'homeowner', steps: [H('job-contract-paper-email'), H('job-contract-signed-email')] },
  { kind: 'sender', ref: 'send-stripe-invoice', audience: 'homeowner', steps: [H('bill-email')] },
  { kind: 'sender', ref: 'send-physical-invoice-email', audience: 'homeowner', steps: [H('bill-by-email')] },
  { kind: 'sender', ref: 'send-hazmat-notice-email', audience: 'homeowner', steps: [H('hazmat-notice')] },
  { kind: 'sender', ref: 'send-lien-filing-email', audience: 'owner', steps: [H('demand-letter'), L('lien-cover-letter'), L('owner-notice'), L('lien-courtesy-email-owner'), L('lien-courtesy-email-gc'), L('lien-letter-paid-out'), L('lien-letter-quiet'), L('lien-affidavit'), L('lien-release-of-record'), L('lien-demand-letter'), L('lien-retainage')] },
  { kind: 'sender', ref: 'send-lien-release-email', audience: 'homeowner', steps: [H('lien-release')] },
  { kind: 'sender', ref: 'send-bid-room-link', audience: 'gc', steps: [G('bid-room-email'), G('bid-room-revised-email')] },
  // Stage 5a (v2.3528): the office's answer to a question asked on the review room — lands in the reviewer's inbox with their own room link.
  { kind: 'sender', ref: 'send-submittal-reply-email', audience: 'gc', steps: [G('submittal-room')] },
  // v2.5026 (Submittals decision 11): a named reviewer's own room link, from the Share step or the box on the Share window.
  { kind: 'sender', ref: 'send-submittal-room-link', audience: 'gc', steps: [G('submittal-room-email')] },
  { kind: 'sender', ref: 'sign-bid-room', audience: 'gc', steps: [G('bid-room-signed')] },
  { kind: 'sender', ref: 'send-bid-pricing-package', audience: 'gc', steps: [G('pricing-package-email')] },
  { kind: 'sender', ref: 'send-test-report', audience: 'gc', steps: [G('test-report-email')] },
  { kind: 'sender', ref: 'send-gc-statement-email', audience: 'gc', steps: [G('gc-statement-email')] },
  { kind: 'sender', ref: 'gc-statement-email-dispatch', audience: 'gc', steps: [G('gc-statement-email')] },
  { kind: 'sender', ref: 'send-contract-for-signature', audience: 'sub', steps: [S('sub-contract-email')] },
  { kind: 'sender', ref: 'remind-person-papers', audience: 'sub', steps: [S('sub-contract-email')] },
  { kind: 'sender', ref: 'send-rfq-email', audience: 'house', steps: [HS('quote-email')] },
  { kind: 'sender', ref: 'send-supply-house-job-account', audience: 'house', steps: [HS('job-account-email')] },
  // The move window (punch list #132 PR 3): the ask to move still-current charges onto job accounts.
  { kind: 'sender', ref: 'request-job-account-move', audience: 'house', steps: [HS('job-account-move-email')] },
  { kind: 'sender', ref: 'legal-notify-dispatch', audience: 'firm', steps: [F('firm-now-email'), F('firm-digest-email')] },
  { kind: 'sender', ref: 'submit-legal-portal', audience: 'firm', steps: [F('firm-confirm-email')] },
  { kind: 'sender', ref: 'legal-send-firm-link', audience: 'firm', steps: [F('firm-welcome-email')] },
  // GC mode (v2.4799): the office's question about the plans, to the owner's architect on the customer record.
  { kind: 'sender', ref: 'gc-plan-question-email', audience: 'owner', steps: [G('plan-question-email')] },
  // GC mode (the Building lane's U4b): a trade's submittal, to the owner's architect on the customer record.
  { kind: 'sender', ref: 'gc-architect-email', audience: 'owner', steps: [G('submittal-email'), G('rfi-email')] },
  // GC mode (P3-a): every email to a trade partner company, from one sender.
  { kind: 'sender', ref: 'gc-trade-email', audience: 'sub', steps: [S('gc-trade-email')] },
  // Punch list #499: a vendor who applied on our public site is mailed the link to their page, in the same trade email frame.
  { kind: 'sender', ref: 'site-vendor', audience: 'sub', steps: [S('gc-trade-email')] },
  // #404: the Document builder's send. A job's insurance sheet goes to a trade as the same trade email, with the sheet's own link in it. The Sub NDA goes to a GC as an email to their own page (#416).
  { kind: 'sender', ref: 'document-builder-send', audience: 'sub', steps: [S('gc-trade-email'), S('insurance-sheet-link'), G('gc-secrecy-email')] },
  { kind: 'sender', ref: 'send-sub-paper-email', audience: 'sub', steps: [S('sub-papers-email')] },
  // Punch list #439: a site's proof packet, who signed for the site, emailed to a person on file at the site's client.
  { kind: 'sender', ref: 'send-site-proof-email', audience: 'owner', steps: [G('gc-site-proof-email')] },
  // GC mode (O4b): our emails to a GC project's customer and its architect, from one sender.
  { kind: 'sender', ref: 'gc-customer-email', audience: 'owner', steps: [G('gc-pay-app-email'), G('gc-certify-ask-email'), G('gc-certified-email'), G('gc-change-order-email'), G('gc-reminder-email'), G('gc-interest-bill-email'), G('gc-weekly-report-email'), G('gc-schedule-email'), G('gc-contract-email')] },
  // Messages (cut 3): an email from the reply box in a person's thread, to a customer, an architect or a trade partner.
  { kind: 'sender', ref: 'messages-email', audience: 'owner', steps: [G('gc-reply-email'), S('sub-reply-email')] },
  // Messages cut 5: a text from the company number, through Quo. The reply box's text and the webhook's answer to HELP.
  { kind: 'sender', ref: 'quo-send', audience: 'owner', steps: [G('gc-text'), S('sub-text'), H('booked-text'), H('estimate-text'), H('rating-text'), L('lien-courtesy-text-owner'), L('lien-courtesy-text-gc')] },
  { kind: 'sender', ref: 'quo-webhook', audience: 'owner', steps: [G('gc-text'), S('sub-text')] },
  // Messages cut 5: the morning reminders the app sends itself from the company number, one step at a time, off until the
  // owner turns a step on. The same text, opt-out line and thread as the office's own.
  { kind: 'sender', ref: 'messages-nudge-dispatch', audience: 'owner', steps: [G('gc-text'), S('sub-text'), H('rating-text')] },
  // Punch list #299, PR 2: the receipt text goes to a card's holder on the team, from the company number, off until the
  // owner turns it on. No customer is texted by it.
  { kind: 'sender', ref: 'receipt-request', audience: 'staff', exempt: 'Texts a card holder on the team a receipt link when a charge posts to their card (punch list #299); no customer sees it.' },
  { kind: 'sender', ref: 'submit-portal-request', audience: 'staff', exempt: 'Tells the office a portal request came in; the customer sees the portal\'s own thank-you.' },
  { kind: 'sender', ref: 'billed-report-email', audience: 'staff', exempt: 'The office\'s Billed Awaiting Payment report.' },
  { kind: 'sender', ref: 'crew-day-email-dispatch', audience: 'staff', exempt: 'The crew\'s day email.' },
  { kind: 'sender', ref: 'ct-roster-audit', audience: 'staff', exempt: 'Weekly roster drift audit to every dev.' },
  { kind: 'sender', ref: 'invite-user', audience: 'staff', exempt: 'Staff account invites.' },
  { kind: 'sender', ref: 'money-waiting-email-dispatch', audience: 'staff', exempt: 'The office\'s Money waiting list.' },
  { kind: 'sender', ref: 'notify-lien-approval', audience: 'staff', exempt: 'Tells the leader a lien notice or affidavit awaits his approval or his signature, by push or else email; a reminder texts him the link too, from the company number. No customer sees it.' },
  { kind: 'sender', ref: 'messages-notify', audience: 'staff', exempt: 'Tells the approvers a contract clause change waits on them, by push and email, and the editor how it was decided.' },
  { kind: 'sender', ref: 'payment-forecast-email-dispatch', audience: 'staff', exempt: 'The office\'s Payment forecast.' },
  { kind: 'sender', ref: 'schedule-share-dispatch', audience: 'staff', exempt: 'Schedule shares go to app users.' },
  { kind: 'sender', ref: 'paid-job-email', audience: 'staff', exempt: 'Internal paid-job notice to three staff ids, never the payer.' },
  { kind: 'sender', ref: 'mercury-webhook', audience: 'staff', exempt: 'The office\'s "a check came back" notice (v2.3804; every return since v2.4320), never the payer.' },
  { kind: 'sender', ref: 'ar-returned-checks', audience: 'staff', exempt: 'The hourly sweep\'s "a check came back" notice for returns the webhook did not tell (v2.4320), never the payer.' },
  { kind: 'sender', ref: 'stripe-webhook', audience: 'staff', exempt: 'The office\'s notice of a card dispute or a failed bank debit on a Stripe bill (v2.4950), never the payer.' },
  { kind: 'sender', ref: 'send-scheduled-reminders', audience: 'staff', exempt: 'Reminders to app users.' },
  { kind: 'sender', ref: 'send-report-email', audience: 'staff', exempt: 'Report subscriptions for the office.' },
  { kind: 'sender', ref: 'recurring-job-report-dispatch', audience: 'staff', exempt: 'Recurring job reports to app users.' },
  { kind: 'sender', ref: 'recurring-job-report-test-send', audience: 'staff', exempt: 'A test send of a recurring job report to the signed-in user.' },
  { kind: 'sender', ref: 'schedule-day-email-dispatch', audience: 'staff', exempt: 'The schedule-day email to app users.' },
  { kind: 'sender', ref: 'send-sign-in-email', audience: 'staff', exempt: 'Magic sign-in links for staff.' },
  { kind: 'sender', ref: 'send-workflow-notification', audience: 'staff', exempt: 'Workflow step notifications to app users.' },
  { kind: 'sender', ref: 'statement-round-email-dispatch', audience: 'staff', exempt: 'The office\'s "Your statement round" email.' },
  { kind: 'sender', ref: 'gc-money-monday-email', audience: 'staff', exempt: 'The money team\'s Monday email about our GC jobs.' },
  { kind: 'sender', ref: 'people-week-email', audience: 'staff', exempt: 'The Monday email of the team’s week, to the staff member who asked for it (v2.6603).' },
  { kind: 'sender', ref: 'bridge-weekly-sheet', audience: 'staff', exempt: 'The Bridge\'s Monday sheet, mailed to every dev on Monday morning by the weekly send (v2.5883).' },
  { kind: 'sender', ref: 'your-week-email', audience: 'staff', exempt: 'Your week\'s Monday email, last week\'s card mailed to each of our own people the office picked a signal for (v2.6607, punch list #255).' },
  // The office's GC notices (O10b): the architect's reminder is outside; the project manager's two are staff mail. The
  // customer's notice before a bill is due (O12b) is outside too.
  { kind: 'sender', ref: 'gc-office-notices', audience: 'owner', steps: [G('gc-certify-reminder-email'), G('gc-due-soon-email')] },
  { kind: 'sender', ref: 'gc-word-ask', audience: 'staff', exempt: 'The ask-by-link email to an account man — the office asking its own people.' },
  { kind: 'sender', ref: 'send-lien-desk-summary', audience: 'staff', exempt: 'Where the liens stand — the Lien desk’s Share emailing the people who use the desk.' },
  { kind: 'sender', ref: 'sync-resend-emails', audience: 'staff', exempt: 'Dev tooling: mirrors the Resend log.' },
  { kind: 'sender', ref: 'test-email', audience: 'staff', exempt: 'Settings → Email templates & testing.' },
  { kind: 'sender', ref: 'weekly-movement-email-dispatch', audience: 'staff', exempt: 'The office\'s weekly stage-moves report.' },
  { kind: 'sender', ref: 'weekly-money-email-dispatch', audience: 'staff', exempt: 'The office\'s weekly money report.' },
]

/**
 * The public routes in an `App.tsx` source: every `<Route path="/…">` between `<Routes>` and
 * `</Routes>` whose element is not wrapped in `ProtectedRoute`. Nested routes under the `/`
 * layout have no leading slash and are skipped; the layout route itself is skipped.
 */
export function publicRoutesFromAppSource(src: string): string[] {
  const start = src.indexOf('<Routes>')
  const end = src.indexOf('</Routes>')
  if (start < 0 || end < 0) return []
  const chunks = src.slice(start, end).split(/(?=<Route\b)/).slice(1)
  const out: string[] = []
  for (const c of chunks) {
    const m = c.match(/path="([^"]+)"/)
    if (!m) continue
    const path = m[1]!
    if (!path.startsWith('/') || path === '/') continue
    if (c.includes('ProtectedRoute')) continue
    out.push(path)
  }
  return out
}

/** The edge functions that send email: every `<name>/index.ts` that calls one of the shared Resend helpers, or Resend directly. */
export function resendSendersFromSources(functions: ReadonlyArray<{ name: string; source: string }>): string[] {
  return functions
    .filter((f) => f.source.includes('sendEmailViaResend') || f.source.includes('sendResendHtmlEmail') || f.source.includes('resend.com/emails'))
    .map((f) => f.name)
    .sort()
}

/**
 * Functions that text someone from the company number (Messages cut 5): through the shared text path
 * (`_shared/quoLines.ts`'s `sendText`), or straight to Quo's send endpoint.
 */
export function textSendersFromSources(functions: ReadonlyArray<{ name: string; source: string }>): string[] {
  return functions
    .filter((f) => (f.source.includes('quoLines.ts') && f.source.includes('sendText(')) || f.source.includes('api.quo.com/v1/messages'))
    .map((f) => f.name)
    .sort()
}

/** Every way the registry, the route table, the functions folder and the journeys can disagree. */
export function surfaceRegistryProblems(input: {
  journeys: Journey[]
  entries: ReadonlyArray<SurfaceEntry>
  publicRoutes: string[]
  senders: string[]
}): string[] {
  const problems: string[] = []
  const stepIds = new Set(input.journeys.flatMap((j) => j.steps.map((s) => `${j.id}/${s.id}`)))
  const routes = new Set(input.entries.filter((e) => e.kind === 'route').map((e) => e.ref))
  const senders = new Set(input.entries.filter((e) => e.kind === 'sender').map((e) => e.ref))

  for (const r of input.publicRoutes) if (!routes.has(r)) problems.push(`public route ${r} has no entry in CUSTOMER_SURFACES — add its journey step, or an exempt reason`)
  for (const s of input.senders) if (!senders.has(s)) problems.push(`email sender ${s} has no entry in CUSTOMER_SURFACES — add its journey step, or an exempt reason`)
  for (const e of input.entries) {
    if (e.kind === 'route' && !input.publicRoutes.includes(e.ref)) problems.push(`registry route ${e.ref} is not a public route in App.tsx any more`)
    if (e.kind === 'sender' && !input.senders.includes(e.ref)) problems.push(`registry sender ${e.ref} is not an email-sending function any more`)
    const placed = (e.steps ?? []).length > 0
    if (!placed && !(e.exempt ?? '').trim()) problems.push(`${e.kind} ${e.ref} has neither a journey step nor an exempt reason`)
    if (placed && e.exempt) problems.push(`${e.kind} ${e.ref} is both placed and exempt — pick one`)
    for (const p of e.steps ?? []) if (!stepIds.has(`${p.journeyId}/${p.stepId}`)) problems.push(`${e.kind} ${e.ref} names step ${p.journeyId}/${p.stepId}, which is not in customerJourneys()`)
  }
  const seen = new Set<string>()
  for (const e of input.entries) {
    const k = `${e.kind}:${e.ref}`
    if (seen.has(k)) problems.push(`${k} is listed twice`)
    seen.add(k)
  }
  return problems
}

export type JourneyCoverage = { audiences: number; steps: number; rendered: number; paper: number; soon: number; external: number }

export function journeyCoverage(journeys: Journey[]): JourneyCoverage {
  const steps = journeys.flatMap((j) => j.steps)
  const count = (k: string) => steps.filter((s) => s.render.kind === k).length
  return {
    audiences: journeys.length,
    steps: steps.length,
    rendered: count('page') + count('email') + count('text'),
    paper: count('paper'),
    soon: count('soon'),
    external: count('external'),
  }
}

/** "39 steps across 5 audiences · 14 rendered live · 5 open as the PDF · 18 next release · 2 sent by another system" */
export function coverageLine(c: JourneyCoverage): string {
  const parts = [`${c.steps} steps across ${c.audiences} audiences`, `${c.rendered} rendered live`]
  if (c.paper > 0) parts.push(`${c.paper} open as the PDF`)
  if (c.soon > 0) parts.push(`${c.soon} next release`)
  if (c.external > 0) parts.push(`${c.external} sent by another system`)
  return parts.join(' · ')
}
