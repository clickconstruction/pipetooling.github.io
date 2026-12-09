/**
 * What customers see (Settings dev tab, v2.2758): the journeys — every surface a homeowner, a
 * general contractor and a subcontractor meets, in the order they meet them. Pure data so the
 * tab, the tests and the docs agree on what is rendered and where it comes from.
 *
 * A step renders one of four ways:
 *   page     — the real public page in an iframe, opened with the sample token
 *   email    — the real email builder, run in the browser over the live Settings
 *   external — sent by another system (Stripe), or typed by staff; named, not rendered
 *   paper    — a document built in the browser from the sample by the app's own builder (v2.3509):
 *              an HTML preview in the frame and the PDF the customer would open
 *   soon     — a surface this tab does not render yet (a "Next release" card)
 *
 * Every public route and every outside-facing email sender must have a step here or a named
 * exemption — `customerSurfaceRegistry.ts` is the registry and its test is the guard (v2.3505).
 * Five audiences since v2.3505: homeowner, general contractor, subcontractor, supply house, and
 * the collections law firm. A sixth group since punch list #326: the lien letters, every letter the
 * owner of a property and their builder get on an unpaid job, in the order it goes. The homeowner's
 * own collections paper still ends the homeowner's journey, where A person reads it.
 */
import { SAMPLE_TOKEN, SAMPLE_TOKEN_DONE, SAMPLE_TOKEN_GC, SAMPLE_TOKEN_LOW, SAMPLE_TOKEN_OWNER } from './customerSample'
import type { PaperId } from './journeys/paperSamples'

export type SampleEmailId = 'estimate' | 'bid-room' | 'bid-room-revised' | 'contract' | 'job-contract' | 'job-contract-paper' | 'job-contract-reminder' | 'job-contract-signed-copy' | 'test-report' | 'pricing-package' | 'gc-statement' | 'rfq-request' | 'job-account' | 'job-account-move' | 'legal-welcome' | 'legal-confirm' | 'legal-now' | 'legal-digest' | 'bill-email' | 'gc-plan-question' | 'gc-submittal' | 'gc-rfi' | 'gc-trade-email' | 'gc-pay-app' | 'gc-certify-ask' | 'gc-certify-reminder' | 'gc-certified' | 'gc-due-soon' | 'gc-change-order' | 'gc-reminder' | 'gc-interest-bill' | 'gc-weekly' | 'gc-schedule' | 'gc-contract' | 'gc-secrecy' | 'gc-site-proof' | 'submittal-room-link' | 'messages-reply' | 'lien-courtesy-owner' | 'lien-courtesy-gc'

/** Every email the tab builds in the browser — the order it builds them in. */
export const SAMPLE_EMAIL_IDS: readonly SampleEmailId[] = ['estimate', 'bid-room', 'bid-room-revised', 'contract', 'job-contract', 'job-contract-paper', 'job-contract-reminder', 'job-contract-signed-copy', 'test-report', 'pricing-package', 'gc-statement', 'rfq-request', 'job-account', 'job-account-move', 'legal-welcome', 'legal-confirm', 'legal-now', 'legal-digest', 'bill-email', 'gc-plan-question', 'gc-submittal', 'gc-rfi', 'gc-trade-email', 'gc-pay-app', 'gc-certify-ask', 'gc-certify-reminder', 'gc-certified', 'gc-due-soon', 'gc-change-order', 'gc-reminder', 'gc-interest-bill', 'gc-weekly', 'gc-schedule', 'gc-contract', 'gc-secrecy', 'gc-site-proof', 'submittal-room-link', 'messages-reply', 'lien-courtesy-owner', 'lien-courtesy-gc']

/** Every text the tab builds from the kernels' own words (Messages cut 5, `journeys/sampleTexts.ts`). */
export type SampleTextId = 'text-customer' | 'text-trade' | 'text-booked' | 'text-estimate' | 'text-rating' | 'text-first-look' | 'text-lien-courtesy-owner' | 'text-lien-courtesy-gc'

export const SAMPLE_TEXT_IDS: readonly SampleTextId[] = ['text-customer', 'text-trade', 'text-booked', 'text-estimate', 'text-rating', 'text-first-look', 'text-lien-courtesy-owner', 'text-lien-courtesy-gc']

export type JourneyStepRender =
  | { kind: 'page'; path: string; /** v2.3512: `path` is a full URL on another origin (a page an edge function serves). */ absolute?: boolean }
  | { kind: 'email'; email: SampleEmailId }
  | { kind: 'text'; text: SampleTextId }
  | { kind: 'paper'; paper: PaperId }
  | { kind: 'external'; note: string }
  | { kind: 'soon'; note: string }

export type JourneyStep = {
  id: string
  label: string
  /** What sends or serves it — the function or route, in the app's own words. */
  sublabel: string
  /** When in the relationship it happens. */
  when: string
  /** What the person can do on this surface, in the office's words (v2.3507). */
  customerCan: string
  /** The help guide that covers sending it: a slug in src/content/help (v2.3507). */
  guide: string
  /** The Settings this surface reflects — the reason to look at it after a change. */
  reflects: string[]
  render: JourneyStepRender
}

export type JourneyId = 'homeowner' | 'gc' | 'lien' | 'sub' | 'house' | 'firm'

/** One stage of a group that goes in a fixed order (the lien letters): its place, its name, and when it goes, in one plain sentence. */
export type JourneyStage = { n: string; name: string; when: string }

export type Journey = { id: JourneyId; title: string; subtitle: string; steps: JourneyStep[]; /** The order the group's letters go in, drawn over its cards. Absent on a journey with no fixed order. */ stages?: JourneyStage[] }

/**
 * The lien letters' order (punch list #326), as the Lien desk runs it: three letters before the lien, the lien, the
 * release. `n` is the number each step's `when` opens with; a blank `n` is a letter beside the order. The days are the
 * commercial clock's, with a house's earlier month said beside them.
 */
export const LIEN_STAGES: readonly JourneyStage[] = [
  { n: '1', name: 'Notice of claim', when: 'Certified mail to the owner and the builder, for each unpaid month. Due by the 15th of the third month after the work. On a house, the second month.' },
  { n: '2', name: 'Courtesy notice', when: 'A reminder by email and text. It goes on days 1 to 5 of the month the lien is due.' },
  { n: '3', name: 'Attorney’s letter', when: 'A second letter to the owner, 10 to 14 days after the notice, when nobody has paid or answered.' },
  { n: '4', name: 'Lien affidavit', when: 'Filed with the county clerk by the 15th of the fourth month after the last month worked. On a house, the third month.' },
  { n: '5', name: 'Release', when: 'Sent once the claim is paid. A filed affidavit also gets a release of record.' },
  { n: '', name: 'Final demand letter', when: 'Optional. A last demand with a pay by date, before an affidavit.' },
  { n: '', name: 'Retainage notice', when: 'Only for money the builder holds back. Due 30 days after our contract ends.' },
]

export const ESTIMATE_SAMPLE_PATH = `/estimate/accept?t=${SAMPLE_TOKEN}`
/** The pay page (punch list #35, v2.3754) renders a sample bill for the sample token and never forwards. */
export const PAY_SAMPLE_PATH = `/pay/${SAMPLE_TOKEN}`
/** The rating page (v2.5876) renders a sample ask for the sample token and never saves a tap. */
export const RATE_SAMPLE_PATH = `/rate?t=${SAMPLE_TOKEN}`
/** The review ask's answered pages (v2.5934, punch list #185): five stars with the Google ask, and two stars with the better question and the call. */
export const RATE_SAMPLE_DONE_PATH = `/rate?t=${SAMPLE_TOKEN_DONE}`
export const RATE_SAMPLE_LOW_PATH = `/rate?t=${SAMPLE_TOKEN_LOW}`
/** First look (punch list #319): the Show us the problem page before anything is added, and its thank-you. The sample opens no look and keeps no file. */
export const SHOW_US_SAMPLE_PATH = `/show/${SAMPLE_TOKEN}`
export const SHOW_US_SAMPLE_DONE_PATH = `/show/${SAMPLE_TOKEN_DONE}`
/** A painted map, shared (punch list #345): the page at /way/<code> with a made-up map. The sample reads no link. */
export const PAINTED_WAY_SAMPLE_PATH = `/way/${SAMPLE_TOKEN}`
/** A Document builder link (punch list #404): the page at /d/<code> with a made-up insurance sheet. The sample reads no link. */
export const BUILDER_LINK_SAMPLE_PATH = `/d/${SAMPLE_TOKEN}`
export const ESTIMATE_SAMPLE_DONE_PATH = `/estimate/accept?t=${SAMPLE_TOKEN_DONE}`
/** The public terms page reads the live Settings; the token is only so the tab treats it like every other sample page. */
export const ESTIMATE_TERMS_SAMPLE_PATH = `/estimate/terms?t=${SAMPLE_TOKEN}`
export const BID_ROOM_SAMPLE_PATH = `/bid-room?t=${SAMPLE_TOKEN}`
export const BID_ROOM_SAMPLE_DONE_PATH = `/bid-room?t=${SAMPLE_TOKEN_DONE}`
export const CUSTOMER_PORTAL_SAMPLE_PATH = `/portal?t=${SAMPLE_TOKEN}`
export const GC_PORTAL_SAMPLE_PATH = `/portal?t=${SAMPLE_TOKEN_GC}`
/** GC mode (O7c): the portal as the customer of a GC job we build sees it, with a change order and the work to accept. */
export const OWNER_PORTAL_SAMPLE_PATH = `/portal?t=${SAMPLE_TOKEN_OWNER}`
export const SUB_PORTAL_SAMPLE_PATH = `/sub?t=${SAMPLE_TOKEN}`
/** GC mode's trade partner portal (P1b-ii-b): `gc-trade-portal` answers the sample token with a made-up company. */
export const TRADE_PORTAL_SAMPLE_PATH = `/t/${SAMPLE_TOKEN}`
export const CONTRACT_SAMPLE_PATH = `/contract/accept?t=${SAMPLE_TOKEN}`
export const CONTRACT_SAMPLE_DONE_PATH = `/contract/accept?t=${SAMPLE_TOKEN_DONE}`
/** The customer's own agreement (v2.3510) — not the sub's contract above. */
export const JOB_CONTRACT_SAMPLE_PATH = `/contract/sign?t=${SAMPLE_TOKEN}`
export const JOB_CONTRACT_SAMPLE_DONE_PATH = `/contract/sign?t=${SAMPLE_TOKEN_DONE}`
/** The GC's submittal review room (v2.3511): open, and after the architect's review. */
export const SUBMITTAL_ROOM_SAMPLE_PATH = `/submittal?t=${SAMPLE_TOKEN}`
export const SUBMITTAL_ROOM_SAMPLE_DONE_PATH = `/submittal?t=${SAMPLE_TOKEN_DONE}`
/** The supply house's quote page (v2.3512): open, and with the house's own last prices on offer. */
export const RFQ_SAMPLE_PATH = `/q/${SAMPLE_TOKEN}`
export const RFQ_SAMPLE_DONE_PATH = `/q/${SAMPLE_TOKEN_DONE}`
/** The collections law firm's portal (v2.3512) — with one sample matter since v2.3639. */
export const LEGAL_PORTAL_SAMPLE_PATH = `/legal?t=${SAMPLE_TOKEN}`
/** The page the firm's confirm link lands on (v2.3521 — the app serves it; the function's HTML was relayed as text/plain). */
export const LEGAL_CONFIRMED_SAMPLE_PATH = `/legal/confirm?t=${SAMPLE_TOKEN}`

export function customerJourneys(): Journey[] {
  return [
    {
      id: 'homeowner',
      title: 'Homeowner',
      subtitle: 'Sam Sample · an estimate, then a job, then a bill',
      steps: [
        {
          id: 'first-look-text',
          label: 'Ask for photos, by text',
          sublabel: 'Messages → the thread’s reply box → /show, or Ask for photos over the box',
          when: 'The first call or text, before a truck rolls.',
          customerCan: 'Open the link, or reply to the text with photos. Either way they land on the same thread.',
          guide: 'ask-a-customer-to-show-you-the-problem',
          reflects: ['The sender’s first name', 'Our company name and the company number', 'A link made for this one person, good for 7 days'],
          render: { kind: 'text', text: 'text-first-look' },
        },
        {
          id: 'first-look-page',
          label: 'Show us the problem',
          sublabel: 'the link in the ask · no sign-in',
          when: 'Minutes after the ask.',
          customerCan: 'Take a photo or a video, or choose some from the phone, say where the problem is and what is going on, and press Send. With no signal the files wait on the phone and go when it is back.',
          guide: 'ask-a-customer-to-show-you-the-problem',
          reflects: ['Who asked, by first name', 'The company’s phone number', 'Nothing about the customer: no name, no address, no price'],
          render: { kind: 'page', path: SHOW_US_SAMPLE_PATH },
        },
        {
          id: 'first-look-thanks',
          label: 'Show us the problem: sent',
          sublabel: 'the same page after Send',
          when: 'The moment after Send.',
          customerCan: 'Read what happens next, add more photos or a video, or close the page.',
          guide: 'ask-a-customer-to-show-you-the-problem',
          reflects: ['The office hours on Settings → Phone and texts, which set when we say we look', 'Who asked, by first name', 'The company’s phone number'],
          render: { kind: 'page', path: SHOW_US_SAMPLE_DONE_PATH },
        },
        {
          id: 'estimate-email',
          label: 'Estimate email',
          sublabel: 'Estimates → Send to customer',
          when: 'Day 0',
          customerCan: 'Open the estimate from the link, read the scope and the total, and reply to you by email.',
          guide: 'see-the-email-a-customer-gets-with-an-estimate',
          reflects: ['Estimate email body template', 'Acceptance page logo', 'Acceptance page footer'],
          render: { kind: 'email', email: 'estimate' },
        },
        {
          id: 'estimate-page',
          label: 'Accept page',
          sublabel: 'the link in that email',
          when: 'Days 0–14',
          customerCan: 'Read every line, pick an option where you offered one, and sign on the page, or decline with a reason.',
          guide: 'send-an-estimate-and-turn-it-into-a-job',
          reflects: ['Estimate customer copy (accept section, labels, checkbox)', 'Estimate public terms', 'Acceptance page footer', 'Acceptance page logo'],
          render: { kind: 'page', path: ESTIMATE_SAMPLE_PATH },
        },
        {
          id: 'estimate-terms',
          label: 'Terms page',
          sublabel: 'the Terms link on the accept page',
          when: 'Days 0–14',
          customerCan: 'Read the standard terms the estimate is offered under, in full.',
          guide: 'send-an-estimate-and-turn-it-into-a-job',
          reflects: ['Estimate public terms'],
          render: { kind: 'page', path: ESTIMATE_TERMS_SAMPLE_PATH },
        },
        {
          id: 'estimate-thankyou',
          label: 'Thank-you',
          sublabel: 'same page, after signing',
          when: 'Right after',
          customerCan: 'See that the signature went through and what happens next.',
          guide: 'tell-if-a-customer-opened-an-estimate-and-record-a-no',
          reflects: ['Thank-you heading and body'],
          render: { kind: 'page', path: ESTIMATE_SAMPLE_DONE_PATH },
        },
        {
          id: 'estimate-text',
          label: 'Estimate text',
          sublabel: 'Estimates → Send to customer → Tell the customer (the office presses it with the email; nothing goes on its own)',
          when: 'Day 0, with the email, when the customer has a number on file.',
          customerCan: 'Open the same accept link from their phone, and text back to the same number.',
          guide: 'send-an-estimate-and-turn-it-into-a-job',
          reflects: ['The office’s Estimate line on the quick replies, or the app’s own words', 'The accept link the email carries', 'Our company name and the company number'],
          render: { kind: 'text', text: 'text-estimate' },
        },
        {
          id: 'booked-text',
          label: 'Booked text',
          sublabel: 'Schedule → Add job to schedule → Tell the customer (the office presses it; nothing goes on its own)',
          when: 'The day the first visit is booked. Every text to a number carries the opt-out line the first time.',
          customerCan: 'Read the day and the window, and text back to the same number.',
          guide: 'schedule-a-job-and-tell-the-customer',
          reflects: ['The office’s Booked line on the quick replies, or the app’s own words', 'Our company name and the company number'],
          render: { kind: 'text', text: 'text-booked' },
        },
        {
          id: 'painted-map-page',
          label: 'A painted map',
          sublabel: 'the link from Share on a painted map · no sign-in',
          when: 'Before a visit or a delivery, when the address is not enough.',
          customerCan: 'See the way in drawn on a map, read what each numbered place is, open Directions to the start, and show their own dot to follow the line. They give their name first, and the page says what is kept: the name, the phone or computer and the time. Pressing Show where I am tells them the company will see where they are. When their phone gives only a rough area, the page says so, says the company sees only that area, and shows the steps to turn on Precise Location.',
          guide: 'paint-a-map',
          reflects: ['Our company name', 'Nothing about the job: no customer, no price, and nobody’s name'],
          render: { kind: 'page', path: PAINTED_WAY_SAMPLE_PATH },
        },
        {
          id: 'job-contract-email',
          label: 'Agreement email',
          sublabel: 'Jobs → Contract sweep → Send',
          when: 'Before work starts',
          customerCan: 'Open the service agreement from the link in the email.',
          guide: 'get-a-job-contract-signed',
          reflects: ['Standard terms (the customer Contract Book document, or the built-in wording)', 'Sender name and email'],
          render: { kind: 'email', email: 'job-contract' },
        },
        {
          id: 'job-contract-paper-email',
          label: 'Agreement PDF',
          sublabel: 'Jobs → Contract sweep → Email the PDF to sign',
          when: 'Before work starts',
          customerCan: 'Print the attached agreement, sign and date it, and send it back — or sign on a screen from the link under it.',
          guide: 'get-a-job-contract-signed',
          reflects: ['Standard terms (the customer Contract Book document, or the built-in wording)', 'Sender name and email'],
          render: { kind: 'email', email: 'job-contract-paper' },
        },
        {
          id: 'job-contract-page',
          label: 'Agreement to sign',
          sublabel: 'the link in that email',
          when: 'Same day',
          customerCan: 'Read the scope, the amount and the payment line, open the full terms, and sign on the page.',
          guide: 'get-a-job-contract-signed',
          reflects: ['Standard terms', 'Payment line (50% down · on completion · progress)', 'Letterhead'],
          render: { kind: 'page', path: JOB_CONTRACT_SAMPLE_PATH },
        },
        {
          id: 'job-contract-reminder',
          label: 'Reminder',
          sublabel: 'sent by the app when an agreement sits unsigned a few days',
          when: 'Days later',
          customerCan: 'Be reminded that the agreement is still waiting, with the same link.',
          guide: 'get-a-job-contract-signed',
          reflects: ['Reminder cadence', 'Sender name and email'],
          render: { kind: 'email', email: 'job-contract-reminder' },
        },
        {
          id: 'job-contract-signed',
          label: 'Signed',
          sublabel: 'same page, after signing',
          when: 'After signing',
          customerCan: 'See the signed agreement on the page, any time, from the same link.',
          guide: 'get-a-job-contract-signed',
          reflects: ['Signed banner wording'],
          render: { kind: 'page', path: JOB_CONTRACT_SAMPLE_DONE_PATH },
        },
        {
          id: 'job-contract-signed-email',
          label: 'Signed copy',
          sublabel: 'sent by the app the moment they sign · Share on the signed agreement sends it again',
          when: 'Right after signing',
          customerCan: 'Keep the signed PDF from the email; the link in it stays live.',
          guide: 'get-a-job-contract-signed',
          reflects: ['Sender name and email'],
          render: { kind: 'email', email: 'job-contract-signed-copy' },
        },
        {
          id: 'bill-email',
          label: 'Bill email',
          sublabel: 'Send Email invoice on a Stripe bill',
          when: 'After the work',
          customerCan: 'See the amount and the due date, press Pay now to pay by card or bank on Stripe, keep the attached PDF, and scan the code or type the short address to open their statement.',
          guide: 'turn-a-bill-into-a-stripe-bill',
          reflects: ['Company name and phone', 'Sender name and email (replies go to whoever sent it)'],
          render: { kind: 'email', email: 'bill-email' },
        },
        {
          id: 'bill-by-email',
          label: 'Bill by email',
          sublabel: 'Bill Customer → the email channel, with the PDF',
          when: 'After the work',
          customerCan: 'Read the bill as a PDF and pay it the way the payment instructions say.',
          guide: 'choose-who-gets-the-bill',
          reflects: ['Invoice letterhead and footer', 'Payment instructions', 'Sender name and email'],
          render: { kind: 'paper', paper: 'bill-by-email' },
        },
        {
          id: 'pay-code',
          label: 'Pay code',
          sublabel: 'the QR code on a lien notice, or from View bill → /pay/…',
          when: 'After the work',
          customerCan: "Scan the code (or type the address) and land on a page that names the bill and what is still owed, then opens Stripe's payment page — with a Pay now button if the forward is blocked. A bill already paid says Paid.",
          guide: 'ready-to-bill-pipeline',
          reflects: ['Company name and phone (the page and its Call button)'],
          render: { kind: 'page', path: PAY_SAMPLE_PATH },
        },
        {
          id: 'rating-text',
          label: 'Review text',
          sublabel: 'Today’s sends the morning after the last bill is paid (the office presses it), or the Review asked step’s Remind now and the thread’s Nudge; the app sends it on its own only while the step is set to Sends',
          when: 'The morning after the job is paid, never while they wait on an answer from us.',
          customerCan: 'Open the review page from the link, and text back to the same number.',
          guide: 'ask-a-customer-for-a-review',
          reflects: ['The office’s Review asked line on the quick replies, or the app’s own words', 'The rating link, made for this job when the text goes', 'Our company name and the company number'],
          render: { kind: 'text', text: 'text-rating' },
        },
        {
          id: 'job-photo-link',
          label: 'A link to a few of the job’s photos',
          sublabel: 'Job photos → Share a link to 2 photos, sent by a text or an email',
          when: 'Each time someone on the job shares a link to photos',
          customerCan: 'Open the link with no sign-in, see those photos with their words, and save each one. A link we turned off says so.',
          guide: 'add-a-photo-to-a-job',
          reflects: ['The job’s name and each photo’s own words, never the address or who took it', 'Whether the link was turned off, or it ended after 30 days'],
          render: { kind: 'external', note: 'The link opens the shared photos themselves, so there is no sample to show. A link turned off reads “This link was turned off.”' },
        },
        {
          id: 'rating-ask',
          label: 'Review ask',
          sublabel: 'the {rate} link a quick reply carries, after the work',
          when: 'After the work',
          customerCan: 'Open the link, tap one to five stars to say how we did, and add words after. A later tap may change the answer.',
          guide: 'ask-a-customer-for-a-review',
          reflects: ['Their first name, the job’s name and their own answer', 'Company name and phone', 'Their portal address in the footer'],
          render: { kind: 'page', path: RATE_SAMPLE_PATH },
        },
        {
          id: 'rating-thanks',
          label: 'Review: five stars',
          sublabel: 'the same page after a five',
          when: 'The moment after a five.',
          customerCan: 'Press Post it on Google, with their words copied for the paste, when the company’s Google link is set.',
          guide: 'ask-a-customer-for-a-review',
          reflects: ['The Google review link (Settings → What customers see → Reviews)', 'Company name and phone'],
          render: { kind: 'page', path: RATE_SAMPLE_DONE_PATH },
        },
        {
          id: 'rating-better',
          label: 'Review: below five',
          sublabel: 'the same page after one to four stars',
          when: 'The moment after a score below five.',
          customerCan: 'Say what we could have done better. At three stars or fewer, read that the office will call. The same Google line shows under it.',
          guide: 'ask-a-customer-for-a-review',
          reflects: ['The Google review link (Settings → What customers see → Reviews)', 'Company name and phone'],
          render: { kind: 'page', path: RATE_SAMPLE_LOW_PATH },
        },
        {
          id: 'hazmat-notice',
          label: 'Hazmat notice',
          sublabel: 'the notice link on the invoice, and its companion email',
          when: 'With the bill',
          customerCan: 'Read why a biohazard remediation fee is on the bill, and what the fee covers.',
          guide: 'charge-a-hazmat-fee',
          reflects: ['Biohazard Remediation Fee Notice wording', 'Testimonials on the notice'],
          render: { kind: 'paper', paper: 'hazmat-notice' },
        },
        {
          id: 'customer-portal',
          label: 'Portal',
          sublabel: 'my.clickplumbing.com/sam-sample',
          when: 'Any time',
          customerCan: 'See their open bills and pay them, see signed agreements, request a visit, or ask for a bid.',
          guide: 'see-what-a-customer-sees-on-their-portal',
          reflects: ['Portal letterhead (portalCompany)', 'Request-a-visit and ask-us-to-bid forms', 'Agreements card'],
          render: { kind: 'page', path: CUSTOMER_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'demand-letter',
          label: 'Demand letter',
          sublabel: 'when it goes wrong · Legal desk → Email with the PDF',
          when: 'Past due',
          customerCan: 'Read the final demand, the statement of account and the invoice, and pay or respond by the deadline.',
          guide: 'send-a-final-demand-letter',
          reflects: ['Demand letter wording and the legal lines', 'Statement of account', 'Collections law firm named'],
          render: { kind: 'paper', paper: 'demand-letter' },
        },
        {
          id: 'lien-release',
          label: 'Lien release',
          sublabel: 'when it is over · Lien release → Send',
          when: 'After payment',
          customerCan: 'Receive the signed lien release once the account is settled.',
          guide: 'give-a-customer-a-lien-release',
          reflects: ['Lien release form (Contract Forms)'],
          render: { kind: 'paper', paper: 'lien-release' },
        },
      ],
    },
    {
      id: 'gc',
      title: 'General contractor',
      subtitle: 'Sample Contracting · a bid, then the room, then a change order',
      steps: [
        {
          id: 'bid-room-email',
          label: 'Bid room email',
          sublabel: 'Bids → Cover Letter → Publish & send',
          when: 'Day 0',
          customerCan: 'Open the bid room from the link and see every option\'s price.',
          guide: 'send-a-bid-for-signature',
          reflects: ['Bid cover letter terms default (the validity days)', 'Sender signature (your name, phone, email)'],
          render: { kind: 'email', email: 'bid-room' },
        },
        {
          id: 'bid-room',
          label: 'Bid room',
          sublabel: 'the link in that email',
          when: 'Until signed',
          customerCan: 'Read the proposal, compare options, download the letter, and sign or decline.',
          guide: 'send-a-bid-for-signature',
          reflects: ['Bid cover letter terms default', 'Bid cover letter exclusions default', 'Header brand'],
          render: { kind: 'page', path: BID_ROOM_SAMPLE_PATH },
        },
        {
          id: 'pricing-package-email',
          label: 'Pricing package email',
          sublabel: 'Bids → Pricing → Send package',
          when: 'Bid day, when asked for the breakdown',
          customerCan: 'Open the Job Plans link and read the four-column pricing breakdown.',
          guide: 'send-a-bid-pricing-package',
          reflects: ['Pricing package wording', 'Sender name and email'],
          render: { kind: 'email', email: 'pricing-package' },
        },
        {
          id: 'bid-room-revised-email',
          label: 'Revised send',
          sublabel: 'Publish update & notify',
          when: 'When plans change',
          customerCan: 'See what changed in the revision and open the same room.',
          guide: 'send-a-bid-for-signature',
          reflects: ['Revision note wording'],
          render: { kind: 'email', email: 'bid-room-revised' },
        },
        {
          id: 'bid-room-signed',
          label: 'Signed, with a change order',
          sublabel: 'same room, after signing',
          when: 'During the job',
          customerCan: 'See the signed proposal and any change order added since.',
          guide: 'send-a-bid-for-signature',
          reflects: ['Signed banner wording', 'Change-order card'],
          render: { kind: 'page', path: BID_ROOM_SAMPLE_DONE_PATH },
        },
        {
          id: 'submittal-room-email',
          label: 'Submittal link email',
          sublabel: 'Bids → Submittals → Share → Send the link, or the box on the Share window',
          when: 'After award, when a revision is shared',
          customerCan: 'Open their own link to the review room, and reply to the person who sent it.',
          guide: 'build-a-submittal-package',
          reflects: ['Company name and phone', 'Sender name and email'],
          render: { kind: 'email', email: 'submittal-room-link' },
        },
        {
          id: 'submittal-room',
          label: 'Submittal review room',
          sublabel: 'Bids → Submittals → Share — the one link the GC forwards to the architect',
          when: 'After award',
          customerCan: 'Read the product decisions in plain words, see which rows match the plans, and download the package.',
          guide: 'build-a-submittal-package',
          reflects: ['Product rows in the customer\'s words', 'The package PDF'],
          render: { kind: 'page', path: SUBMITTAL_ROOM_SAMPLE_PATH },
        },
        {
          id: 'submittal-decided',
          label: 'Their call back',
          sublabel: 'same room, after Send my review',
          when: 'Days later',
          customerCan: 'See the calls they made, who made them, and the summary they sent back.',
          guide: 'build-a-submittal-package',
          reflects: ['Decision labels and the summary'],
          render: { kind: 'page', path: SUBMITTAL_ROOM_SAMPLE_DONE_PATH },
        },
        {
          id: 'test-report-email',
          label: 'Test report email',
          sublabel: 'Stages → Test report → Send to the GC',
          when: 'Each test',
          customerCan: 'Read the test report and pay the bill from the link in the email.',
          guide: 'file-a-test-report',
          reflects: ['Test report paper (the sample card above opens it)', 'Stripe pay link in the body', 'Sender name and email'],
          render: { kind: 'email', email: 'test-report' },
        },
        {
          id: 'gc-portal',
          label: 'Portal as GC',
          sublabel: 'my.clickplumbing.com/sample-contracting',
          when: 'Any time',
          customerCan: 'See the properties they build for, each job\'s stage, their customers\' open bills, and pay what is theirs.',
          guide: 'see-what-a-customer-sees-on-their-portal',
          reflects: ['Portal letterhead (portalCompany)', 'AS GC tags and owner names', 'Agreements card'],
          render: { kind: 'page', path: GC_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'gc-secrecy-email',
          label: 'Secrecy on their jobs: the email',
          sublabel: 'Documents → Signatures → Document builder → Sub NDA → Send it to a GC (devs only for now)',
          when: 'When the office sends them the Sub NDA builder, and with each reminder or new revision',
          customerCan: 'Read our note and where the builder sits on their page, then open their page with one press.',
          guide: 'use-the-document-builder',
          reflects: ['The note the office typed on the send', 'The job it is about, or all their jobs', 'The customer’s portal link, which the first send makes'],
          render: { kind: 'email', email: 'gc-secrecy' },
        },
        {
          id: 'gc-site-proof-email',
          label: 'Secrecy on their site: who signed',
          sublabel: 'A development’s page or a job’s Documents tab → The proof → Make the packet → Send to the client…',
          when: 'When the office sends them the site’s proof packet',
          customerCan: 'Read which outside companies signed our secrecy agreement for their site, who signed and the day, and open each signed copy in the attached PDF.',
          guide: 'see-everything-on-a-development',
          reflects: ['The companies that signed a paper for the site, and the ones asked', 'The signed copies, without a signer’s network address', 'The person on file at the customer the office picked'],
          render: { kind: 'email', email: 'gc-site-proof' },
        },
        {
          id: 'gc-portal-secrecy',
          label: 'Secrecy on their jobs: on their portal',
          sublabel: 'Their portal, at the top or under the job it is about, once the office sends it',
          when: 'From the send until the office takes it off their page',
          customerCan: 'Open the Sub NDA builder, pick a level and read what it asks, page by page. They can look. Nothing is sent from it.',
          guide: 'use-the-document-builder',
          reflects: ['The Sub NDA as published: its levels, its topics and the words on each', 'Whether they opened it, and whether it changed since'],
          render: { kind: 'page', path: GC_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'gc-statement-email',
          label: 'Statement email',
          sublabel: 'GC Review → Certify, or the monthly round',
          when: 'Monthly',
          customerCan: 'Read the certified statement of what they owe across their jobs and pay from the link.',
          guide: 'run-your-gc-statement-round',
          reflects: ['Statement letterhead', 'Statement email wording', 'Sender name and email'],
          render: { kind: 'email', email: 'gc-statement' },
        },
        {
          id: 'plan-question-email',
          label: 'Question about the plans',
          sublabel: 'GC mode · GC projects → Questions → Send to the architect',
          when: 'While we bid a GC job',
          customerCan: 'Read the question a company asked about the plans and answer it by replying; the answer reaches every company quoting the trade and rides in the next set.',
          guide: 'ask-the-architect-about-the-plans',
          reflects: ['The project manager on the GC project (the Reply-To)', 'Sender name'],
          render: { kind: 'email', email: 'gc-plan-question' },
        },
        {
          id: 'submittal-email',
          label: 'Submittal for review',
          sublabel: 'GC mode · GC projects → Submittals → Send to the architect',
          when: 'While we build a GC job',
          customerCan: 'Open the file a trade sent from its Drive link and answer by replying: approved, approved as noted, or revise with what to change.',
          guide: 'send-a-trades-submittal-to-the-architect',
          reflects: ['The project manager on the GC project (the Reply-To)', 'Sender name'],
          render: { kind: 'email', email: 'gc-submittal' },
        },
        {
          id: 'rfi-email',
          label: 'RFI for an answer',
          sublabel: 'GC mode · GC projects → RFIs → Send to the architect',
          when: 'While we build a GC job',
          customerCan: 'Read a question a trade or our superintendent asked about the plans, with the work it holds and the day we need the answer, and answer by replying.',
          guide: 'ask-the-architect-a-question-while-we-build',
          reflects: ['The project manager on the GC project (the Reply-To)', 'Sender name'],
          render: { kind: 'email', email: 'gc-rfi' },
        },
        {
          id: 'gc-pay-app-email',
          label: 'GC mode: our pay application',
          sublabel: 'GC projects → Bill the customer → Send pay application, with the email tick on',
          when: 'Once a month, on bill day',
          customerCan: 'Read what the pay application asks and why, with its form attached. The bill to pay comes once the architect certifies it.',
          guide: 'bill-the-customer-on-a-gc-job',
          reflects: ['The pay application as it went', 'The project manager on the GC project (the Reply-To and the signer)'],
          render: { kind: 'email', email: 'gc-pay-app' },
        },
        {
          id: 'gc-certify-ask-email',
          label: 'GC mode: please certify',
          sublabel: 'The same Send, to the project\'s architect',
          when: 'With each pay application',
          customerCan: 'Read what we asked the customer for, check the form attached, and reply with the certificate.',
          guide: 'bill-the-customer-on-a-gc-job',
          reflects: ['The pay application as it went', 'The architect on the GC project'],
          render: { kind: 'email', email: 'gc-certify-ask' },
        },
        {
          id: 'gc-certify-reminder-email',
          label: 'GC mode: still waiting on your certificate',
          sublabel: 'Sent by the app 3 days after a pay application with no certificate, once the owner turns the office’s notices on',
          when: 'Once, 3 days after a pay application that still waits',
          customerCan: 'Read which pay application waits, when it went and for how much, and reply with the certificate or a question.',
          guide: 'bill-the-customer-on-a-gc-job',
          reflects: ['The pay application as it went', 'The project manager on the GC project (the Reply-To and the signer)'],
          render: { kind: 'email', email: 'gc-certify-reminder' },
        },
        {
          id: 'gc-certified-email',
          label: 'GC mode: the certified bill',
          sublabel: 'GC projects → Bill the customer → Record the certificate, with the email tick on',
          when: 'When the architect certifies a pay application',
          customerCan: 'Read what the architect certified and when we expect it, then reply with the day they will pay. Their portal link shows when they have one.',
          guide: 'bill-the-customer-on-a-gc-job',
          reflects: ['The certificate as recorded', 'The customer’s usual days to pay', 'The customer’s portal link, when one is on'],
          render: { kind: 'email', email: 'gc-certified' },
        },
        {
          id: 'gc-due-soon-email',
          label: 'GC mode: your bill is due in 3 days',
          sublabel: 'Sent by the app 3 days before a certified bill is due, once the owner turns the customer’s notice on',
          when: 'Once for each certified bill, from 3 days before its due day',
          customerCan: 'Read which bill is due and when, what the architect certified and what is still open, then pay it or reply. Their portal link shows when they have one.',
          guide: 'bill-the-customer-on-a-gc-job',
          reflects: ['The bill as certified, less what they paid', 'The due day Bill the customer shows', 'The customer’s portal link, when one is on'],
          render: { kind: 'email', email: 'gc-due-soon' },
        },
        {
          id: 'gc-change-order-email',
          label: 'GC mode: a change order to sign',
          sublabel: 'GC projects → Change orders → Send for signature, with the email tick on',
          when: 'When the job changes',
          customerCan: 'Read the change, what it adds to the price and to the job, and reply to sign it or ask.',
          guide: 'change-our-contract-with-the-customer',
          reflects: ['The change order as sent', 'The project manager on the GC project (the Reply-To and the signer)'],
          render: { kind: 'email', email: 'gc-change-order' },
        },
        {
          id: 'gc-reminder-email',
          label: 'GC mode: a reminder to pay',
          sublabel: 'GC projects → Bill the customer → Remind them to pay, on a late bill',
          when: 'Once a certified bill is past the day it was due',
          customerCan: 'Read what is still open and the day we ask them to pay by, then reply with the day they will pay. Their portal link shows when they have one.',
          guide: 'remind-a-customer-to-pay-a-gc-bill',
          reflects: ['The bill as certified, less what they paid', 'The pay-by day and the office’s own line', 'The customer’s portal link, when one is on'],
          render: { kind: 'email', email: 'gc-reminder' },
        },
        {
          id: 'gc-interest-bill-email',
          label: 'GC mode: our bill for the interest',
          sublabel: 'GC projects → Bill the customer → Bill the interest, with the email tick on',
          when: 'When interest has built up on late bills, on a job that charges it',
          customerCan: 'Read what the interest on their late bills comes to and the rate, then reply with the day they will pay. Their portal link shows when they have one.',
          guide: 'bill-the-customer-on-a-gc-job',
          reflects: ['The job’s rate and the contract’s days to pay', 'What built up and was not billed yet', 'The customer’s portal link, when one is on'],
          render: { kind: 'email', email: 'gc-interest-bill' },
        },
        {
          id: 'gc-contract-email',
          label: 'GC mode: our contract to sign',
          sublabel: 'GC projects → the customer’s window → Documents → Send to sign, with the email tick on',
          when: 'Once we win the job, and with each reminder or new price',
          customerCan: 'Read our price and the day to sign by, with the contract attached, then open their portal to read it and sign it.',
          guide: 'send-our-contract-to-a-gc-customer',
          reflects: ['Our contract as it went: its price and its file', 'The sign-by day and the office’s own line', 'The customer’s portal link, which the first send makes'],
          render: { kind: 'email', email: 'gc-contract' },
        },
        {
          id: 'gc-weekly-report-email',
          label: 'GC mode: the Friday report',
          sublabel: 'GC projects → Daily log → Weekly report, sent from Click Construction',
          when: 'On a Friday of a job we are building, once the office reads it and sends it',
          customerCan: 'Read where the job stands this week: the finish, the schedule, what got done, inspections, what we are watching and next week. Reply to the project manager with any question.',
          guide: 'send-the-customer-the-friday-report',
          reflects: ['The week’s daily logs, schedule, inspections and submittals', 'The sections and the line of their own the office chose', 'The architect copied, when the office ticks it'],
          render: { kind: 'email', email: 'gc-weekly' },
        },
        {
          id: 'gc-schedule-email',
          label: 'GC mode: their schedule on its own',
          sublabel: 'GC projects → the job’s Schedule → Send the customer their schedule',
          when: 'When the office sends it, most often when the customer asks where the job stands',
          customerCan: 'Read the finish against their contract, each stage, the dates to meet, what changed this week and what we need from them. Reply to the project manager with any question.',
          guide: 'send-the-customer-their-schedule',
          reflects: ['The schedule as it stands that day, kept as it went', 'Their signed change orders’ days and why a late finish is late, never a fee or a company', 'What we need from them, from their change orders and decisions'],
          render: { kind: 'email', email: 'gc-schedule' },
        },
        {
          id: 'gc-text',
          label: 'A text from the company number',
          sublabel: 'Messages → their thread → Text (devs only until the phone service is connected)',
          when: 'Any time the office texts them from their thread. The first text to a number carries the opt-out line.',
          customerCan: 'Read it and text back to the same number. STOP stops our texts, and HELP answers with how to reach us.',
          guide: 'know-what-a-text-from-the-company-number-says',
          reflects: ['Our company name and the company number', 'Who at the office sent it, never their own cell'],
          render: { kind: 'text', text: 'text-customer' },
        },
        {
          id: 'gc-portal-schedule',
          label: 'GC mode: their schedule in their portal',
          sublabel: 'Their portal, first under each GC job we are building',
          when: 'Every day of the build, once the job’s schedule is drawn',
          customerCan: 'See when we finish against their contract, each stage, the dates to meet, what changed this week and what we need from them. A GC or an owner’s rep can see every bar.',
          guide: 'send-the-customer-their-schedule',
          reflects: ['The job’s schedule as it stands today', 'Their signed change orders’ days and why a late finish is late, never a fee or a company', 'What we need from them, from their change orders and decisions'],
          render: { kind: 'page', path: OWNER_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'gc-portal-change-order',
          label: 'GC mode: sign a change order in their portal',
          sublabel: 'Their portal, under the GC job, while a change order waits on them',
          when: 'When we send a change order',
          customerCan: 'Sign or decline a change order we sent. A decline can say why in one line, or not at all.',
          guide: 'change-our-contract-with-the-customer',
          reflects: ['The change order as it went', 'The customer’s portal link'],
          render: { kind: 'page', path: OWNER_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'gc-portal-sign-contract',
          label: 'GC mode: sign our contract in their portal',
          sublabel: 'Their portal, under the GC job, once we send our contract from their window',
          when: 'Once we win the job',
          customerCan: 'Read our price, every term we bill by and the contract file, then sign it with their name typed or drawn. What they signed stays a press away.',
          guide: 'send-our-contract-to-a-gc-customer',
          reflects: ['Our contract as it went: its price and its file', 'Every term we bill by on the job', 'The customer’s portal link'],
          render: { kind: 'page', path: OWNER_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'gc-portal-pay-by-card',
          label: 'GC mode: pay a certified bill by card in their portal',
          sublabel: 'Their portal, beside a certified bill that is not on Stripe, once the owner turns the offer on',
          when: 'Once the architect certifies a bill',
          customerCan: 'Pay the bill by card instead of by check. The card adds a 3% fee, said before they go to the card page, and the bill then takes cards only.',
          guide: 'see-what-a-customer-sees-on-their-portal',
          reflects: ['The bill as certified, with nothing paid on it', 'The 3% card fee and what the card pays', 'The customer’s portal link'],
          render: { kind: 'page', path: OWNER_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'gc-portal-accept-work',
          label: 'GC mode: accept the work in their portal',
          sublabel: 'Their portal, under the GC job, once every line is billed',
          when: 'At the end of the job',
          customerCan: 'Accept the work after walking the job, with their name and a note. Our final pay application waits for it.',
          guide: 'close-out-a-gc-job-with-the-customer',
          reflects: ['Every line billed on the job', 'The customer’s portal link'],
          render: { kind: 'page', path: OWNER_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'gc-reply-email',
          label: 'Messages: an email from their thread',
          sublabel: 'GC projects → Messages → their thread → the reply box → Send email…',
          when: 'Each time the office writes to them from their thread',
          customerCan: 'Read our words as a plain email, about the job named in the subject, and answer the person who signed it.',
          guide: 'reply-to-a-person-from-their-thread',
          reflects: ['The words the office wrote, with a subject from the job and the first line after the greeting', 'The greeting the office kept on the first line', 'The sender’s name, title, cell and own two lines in the signature'],
          render: { kind: 'email', email: 'messages-reply' },
        },
      ],
    },
    {
      id: 'lien',
      title: 'Lien letters',
      subtitle: 'Sample Owner LLC and Sample Contracting · an unpaid month on a job under a builder, and every letter in the order it goes',
      stages: [...LIEN_STAGES],
      steps: [
        {
          id: 'lien-cover-letter',
          label: 'Cover letter with the notice',
          sublabel: 'the first page in the owner’s envelope · Lien desk → Send the run',
          when: 'Step 1 · each unpaid month',
          customerCan: 'Read in plain words that their builder has not paid us, that they did not hire us, and the three ways it ends.',
          guide: 'send-lien-notices-from-the-lien-desk',
          reflects: ['Counsel’s cover letter and what fills its blanks', 'Company name, phone and license on the letterhead'],
          render: { kind: 'paper', paper: 'lien-cover-letter' },
        },
        {
          id: 'owner-notice',
          label: 'Notice of claim (§ 53.056)',
          sublabel: 'certified mail to the owner and the builder · Lien desk → Send the run',
          when: 'Step 1 · by the 15th of the third month',
          customerCan: 'Read the notice that their contractor has not paid, the months it covers, and the invoice enclosed.',
          guide: 'send-lien-notices-from-the-lien-desk',
          reflects: ['Notice wording and the cover letter', 'The invoice enclosed'],
          render: { kind: 'paper', paper: 'owner-notice' },
        },
        {
          id: 'lien-courtesy-email-owner',
          label: 'Courtesy notice: the owner’s email',
          sublabel: 'a reminder, never certified mail · Lien desk → Send a courtesy notice',
          when: 'Step 2 · days 1 to 5 of the lien’s month',
          customerCan: 'Read that the notice still stands and the day the lien goes on, then hold the money back and call us.',
          guide: 'send-a-courtesy-notice-before-a-lien',
          reflects: ['The courtesy notice’s words', 'The office’s name and number under it'],
          render: { kind: 'email', email: 'lien-courtesy-owner' },
        },
        {
          id: 'lien-courtesy-text-owner',
          label: 'Courtesy notice: the owner’s text',
          sublabel: 'the same reminder, short · Lien desk → Send a courtesy notice',
          when: 'Step 2 · with the email',
          customerCan: 'Read the claim and the day the lien goes on in one text, and call the number in it.',
          guide: 'send-a-courtesy-notice-before-a-lien',
          reflects: ['The courtesy notice’s words', 'The opt-out line a first text carries'],
          render: { kind: 'text', text: 'text-lien-courtesy-owner' },
        },
        {
          id: 'lien-courtesy-email-gc',
          label: 'Courtesy notice: the builder’s email',
          sublabel: 'the builder’s copy names the pay page · Lien desk → Send a courtesy notice',
          when: 'Step 2 · days 1 to 5 of the lien’s month',
          customerCan: 'Read the claim, the day the lien goes on and the pay link, then pay or tell us what is wrong.',
          guide: 'send-a-courtesy-notice-before-a-lien',
          reflects: ['The courtesy notice’s words', 'The pay page’s address', 'The office’s name and number under it'],
          render: { kind: 'email', email: 'lien-courtesy-gc' },
        },
        {
          id: 'lien-courtesy-text-gc',
          label: 'Courtesy notice: the builder’s text',
          sublabel: 'the same reminder, short, with the pay link · Lien desk → Send a courtesy notice',
          when: 'Step 2 · with the email',
          customerCan: 'Read the claim and the day the lien goes on, and pay from the link.',
          guide: 'send-a-courtesy-notice-before-a-lien',
          reflects: ['The courtesy notice’s words', 'The pay page’s address'],
          render: { kind: 'text', text: 'text-lien-courtesy-gc' },
        },
        {
          id: 'lien-letter-paid-out',
          label: 'Attorney’s letter: the owner may have paid the builder in full',
          sublabel: 'a second letter to the owner, with the notice again · Lien desk → Send the attorney’s letter',
          when: 'Step 3 · day 10 to 14 after the packet',
          customerCan: 'Read that 10 percent had to be held back, the day the affidavit is filed, and three questions to answer by phone.',
          guide: 'send-lien-notices-from-the-lien-desk',
          reflects: ['Counsel’s second letter, the paid out one', 'Company name, phone and license on the letterhead'],
          render: { kind: 'paper', paper: 'lien-letter-paid-out' },
        },
        {
          id: 'lien-letter-quiet',
          label: 'Attorney’s letter: the builder is not answering',
          sublabel: 'the other second letter, with the notice again · Lien desk → Send the attorney’s letter',
          when: 'Step 3 · day 10 to 14 after the packet',
          customerCan: 'Read that their builder has gone quiet, what to hold back, and the three ways it ends.',
          guide: 'send-lien-notices-from-the-lien-desk',
          reflects: ['Counsel’s second letter, the one for a builder who is not answering', 'Company name, phone and license on the letterhead'],
          render: { kind: 'paper', paper: 'lien-letter-quiet' },
        },
        {
          id: 'lien-affidavit',
          label: 'Lien affidavit',
          sublabel: 'filed with the county clerk, then mailed to the owner and the builder within 5 days · Liens on job → Lien affidavit',
          when: 'Step 4 · by the 15th of the fourth month',
          customerCan: 'Read the sworn claim recorded on the property: the month, the amount and the notice that came first.',
          guide: 'file-a-lien-and-never-miss-its-deadlines',
          reflects: ['The affidavit’s sworn wording, which is counsel’s', 'Owner of record, county and legal description on the property record'],
          render: { kind: 'paper', paper: 'lien-affidavit' },
        },
        {
          id: 'lien-release-of-record',
          label: 'Release of record',
          sublabel: 'filed with the same clerk once the claim is paid · Liens on job → Release of record',
          when: 'Step 5 · after payment',
          customerCan: 'Hold the recorded paper that takes the lien off the property. A claim paid before an affidavit gets the lien release instead.',
          guide: 'file-a-lien-and-never-miss-its-deadlines',
          reflects: ['The release’s wording', 'The recording number typed when the affidavit was filed'],
          render: { kind: 'paper', paper: 'lien-release-of-record' },
        },
        {
          id: 'lien-demand-letter',
          label: 'Final demand letter',
          sublabel: 'optional, to whoever owes the bill · Liens on job → Demand letter',
          when: 'Beside the order · before an affidavit',
          customerCan: 'Read the final demand, the statement of account and the invoice, and pay or respond by the deadline.',
          guide: 'send-a-final-demand-letter',
          reflects: ['Demand letter wording and the legal lines', 'Statement of account'],
          render: { kind: 'paper', paper: 'demand-letter' },
        },
        {
          id: 'lien-retainage',
          label: 'Retainage notice (§ 53.057)',
          sublabel: 'for money the builder holds back · Lien desk → By paper → Retainage notices',
          when: 'Beside the order · 30 days after our contract ends',
          customerCan: 'Read that retainage is unpaid, and hold it back from the builder.',
          guide: 'send-lien-notices-from-the-lien-desk',
          reflects: ['Retainage notice wording', 'Company name, phone and license on the letterhead'],
          render: { kind: 'paper', paper: 'lien-retainage' },
        },
      ],
    },
    {
      id: 'sub',
      title: 'Subcontractor',
      subtitle: "Sam's Plumbing LLC · the portal is their whole experience",
      steps: [
        {
          id: 'sub-portal-text',
          label: 'Portal link, texted',
          sublabel: 'People → Subs → 🌐 → Copy link',
          when: 'Once',
          customerCan: 'Open their portal from the address you texted them.',
          guide: 'share-a-sub-their-portal',
          reflects: [],
          render: { kind: 'external', note: 'Staff copy the address and text it themselves — there is no app-built message. The help guide suggests wording.' },
        },
        {
          id: 'sub-portal',
          label: 'Sub portal',
          sublabel: 'my.clickplumbing.com/sams-plumbing',
          when: 'Weekly',
          customerCan: 'See their sheets, what they are owed and when it pays, open offers, and their paperwork.',
          guide: 'see-what-a-sub-sees-on-their-portal',
          reflects: ['Sub pay-run day and explainer (Settings)', 'Portal letterhead (portalCompany)', 'Paperwork states and the insurance-expiry nudge'],
          render: { kind: 'page', path: SUB_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'sub-papers-email',
          label: 'Sub papers, emailed',
          sublabel: 'Jobs → Subs → Pay or People → Subs → the papers window → Send',
          when: 'When the office sends a statement of account, a work statement or a payment record',
          customerCan: 'Read what was agreed, what was paid and what is still open, and keep the PDFs.',
          guide: 'make-a-statement-of-account-for-a-sub',
          reflects: ['Company name and address on the letterhead (the bill’s issuer block in Settings)', 'The six sentences that wait on counsel'],
          render: { kind: 'paper', paper: 'sub-statement-of-account' },
        },
        {
          id: 'gc-trade-portal',
          label: 'GC mode: a trade partner\'s portal',
          sublabel: 'GC projects → a company’s name → Their portal → Copy link (devs only for now)',
          when: 'From the first ask to quote',
          customerCan: 'See every ask to quote with its plans and scope lines, then send a quote, give a quote day, pass, ask about the plans and pick who gets our emails.',
          guide: 'share-a-trade-partner-its-portal',
          reflects: ['The company\'s asks, plans and questions on GC projects', 'Who gets our emails at the company'],
          render: { kind: 'page', path: TRADE_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'insurance-sheet-link',
          label: 'GC mode: a job\'s insurance requirements, by link',
          sublabel: 'Documents → Signatures → Document builder → Insurance requirements for subs → This sheet\'s link (devs only for now)',
          when: 'Before a trade starts on a job we run as the GC',
          customerCan: 'Read what the certificate of insurance must show on this job, and print the one page. A sub sends the link on to their insurance agent, who needs no login.',
          guide: 'use-the-document-builder',
          reflects: ['The job\'s published sheet: who must be named, the place, and each coverage with its amount', 'Whether the link was switched off or replaced by a new one'],
          render: { kind: 'page', path: BUILDER_LINK_SAMPLE_PATH },
        },
        {
          id: 'gc-trade-email',
          label: 'GC mode: an email to a trade partner',
          sublabel: 'GC projects → Ask for quotes, a new set, an answer (devs only for now)',
          when: 'Each time we ask, remind, send plans or answer, and at its closeout',
          customerCan: 'Read what we want and open its portal from the button. Every email carries the same link.',
          guide: 'email-a-trade-partner-from-gc-mode',
          reflects: ['The kind of email and who at the company gets it', 'The project manager on the GC project (the Reply-To and the signer)'],
          render: { kind: 'email', email: 'gc-trade-email' },
        },
        {
          id: 'gc-file-link',
          label: 'GC mode: a file sent as our own link',
          sublabel: 'Messages → a person’s thread → a file on an email or a text, sent as our link',
          when: 'Each time a file goes on a message as our link',
          customerCan: 'Open the file from the link. A plan opens in Drive’s own viewer and anything else in the browser. A link we turned off says so.',
          guide: 'find-every-message-with-a-person-in-one-place',
          reflects: ['The file and which half of the job’s Drive folder it is in', 'Whether the office cut the link off, or it ended after 30 days'],
          render: { kind: 'external', note: 'The link opens the file itself, so there is no page of ours to show. A link turned off reads “This link was turned off.”' },
        },
        {
          id: 'sub-reply-email',
          label: 'Messages: an email from their thread',
          sublabel: 'GC projects → Messages → their thread → the reply box → Send email…',
          when: 'Each time the office writes to them from their thread',
          customerCan: 'Read our words as a plain email, about the job named in the subject, and answer the person who signed it.',
          guide: 'reply-to-a-person-from-their-thread',
          reflects: ['The words the office wrote, with a subject from the job and the first line after the greeting', 'The greeting the office kept on the first line', 'The sender’s name, title, cell and own two lines in the signature'],
          render: { kind: 'email', email: 'messages-reply' },
        },
        {
          id: 'sub-text',
          label: 'GC mode: a text to a trade partner',
          sublabel: 'Messages → their thread → Text (devs only until the phone service is connected)',
          when: 'Any time the office texts them from their thread. The first text to a number carries the opt-out line.',
          customerCan: 'Read it and text back to the same number. Their reply lands in the thread, whoever at the office answers.',
          guide: 'know-what-a-text-from-the-company-number-says',
          reflects: ['Our company name and the company number', 'Who at the office sent it, never their own cell'],
          render: { kind: 'text', text: 'text-trade' },
        },
        {
          id: 'sub-contract-email',
          label: 'Contract email',
          sublabel: 'People → Contracts → Send for signature',
          when: 'On hire',
          customerCan: 'Open the contract from the link in the email.',
          guide: 'send-one-contract-to-one-person',
          reflects: ['Your opening message and subject (typed per send)', 'Sender name and email (the Reply-To)', 'The sub\'s portal address, when they have one'],
          render: { kind: 'email', email: 'contract' },
        },
        {
          id: 'sub-contract',
          label: 'Contract to sign',
          sublabel: 'the link in that email, or Paperwork → Sign',
          when: 'On hire',
          customerCan: 'Read the agreement and sign it on the page.',
          guide: 'send-one-contract-to-one-person',
          reflects: ['Signing page chrome and the agree checkbox wording'],
          render: { kind: 'page', path: CONTRACT_SAMPLE_PATH },
        },
        {
          id: 'sub-contract-signed',
          label: 'Signed',
          sublabel: 'same page, after signing',
          when: 'Right after',
          customerCan: 'See that it is signed and sign in to their portal.',
          guide: 'send-one-contract-to-one-person',
          reflects: ['Contract thank-you and the sign-in prompt'],
          render: { kind: 'page', path: CONTRACT_SAMPLE_DONE_PATH },
        },
      ],
    },
    {
      id: 'house',
      title: 'Supply house',
      subtitle: 'Sample Supply Co. · a quote request answered at the counter, and a job account',
      steps: [
        {
          id: 'quote-email',
          label: 'Quote request email',
          sublabel: 'Bids → Price requests → Ask houses, or the link pasted by hand',
          when: 'Bid week',
          customerCan: 'Open the quote page from the link.',
          guide: 'send-a-supply-house-a-quote-link',
          reflects: ['RFQ email wording', 'Sender name and email'],
          render: { kind: 'email', email: 'rfq-request' },
        },
        {
          id: 'quote-page',
          label: 'Quote page',
          sublabel: 'the link in that email — names and counts, never prices',
          when: 'Same day',
          customerCan: 'Price each line on their phone, one at a time, and send the quote back.',
          guide: 'send-a-supply-house-a-quote-link',
          reflects: ['Scope lines', 'Needed-by date'],
          render: { kind: 'page', path: RFQ_SAMPLE_PATH },
        },
        {
          id: 'quote-submitted',
          label: 'Submitted',
          sublabel: 'same page, after Send quote',
          when: 'After sending',
          customerCan: 'See that the quote went through.',
          guide: 'send-a-supply-house-a-quote-link',
          reflects: ['Thank-you wording'],
          render: { kind: 'page', path: RFQ_SAMPLE_DONE_PATH },
        },
        {
          id: 'job-account-email',
          label: 'Job account email',
          sublabel: 'Jobs → Add job account',
          when: 'When a job opens an account',
          customerCan: 'Read which job is opening an account, who to bill, and the company particulars.',
          guide: 'add-a-job-account-at-a-supply-house',
          reflects: ['Job account email wording', 'Company particulars'],
          render: { kind: 'email', email: 'job-account' },
        },
        {
          id: 'job-account-move-email',
          label: 'Move request email',
          sublabel: 'Materials → Supply Houses → the move modal, or Work the list',
          when: 'While a charge is still current and belongs on a job account',
          customerCan: 'Read which charges to move onto which job accounts, with the refs, and reply straight to the office.',
          guide: 'mark-an-invoice-on-a-job-account',
          reflects: ['Company particulars'],
          render: { kind: 'email', email: 'job-account-move' },
        },
      ],
    },
    {
      id: 'firm',
      title: 'Collections law firm',
      subtitle: 'Sample & Partner, PLLC · every attorney-ready matter, and the emails that say something moved',
      steps: [
        {
          id: 'firm-welcome-email',
          label: 'Welcome email',
          sublabel: 'Legal desk → Portal link → Send the firm their link',
          when: 'Once, on setup, and after a Rotate',
          customerCan: 'Learn who we are and what the portal is, open their link, and add the people who should hear from us.',
          guide: 'share-your-attorney-their-portal',
          reflects: ['Welcome email wording', 'Portal link', 'The sender’s name and phone'],
          render: { kind: 'email', email: 'legal-welcome' },
        },
        {
          id: 'firm-confirm-email',
          label: 'Confirm email',
          sublabel: 'sent when the firm adds a person on its portal — nothing else goes out until they confirm',
          when: 'Once, on setup',
          customerCan: 'Confirm their email address so matters can reach them.',
          guide: 'manage-who-at-the-law-firm-gets-emails',
          reflects: ['Firm email wording', 'Portal link'],
          render: { kind: 'email', email: 'legal-confirm' },
        },
        {
          id: 'firm-confirmed-page',
          label: 'Confirmed page',
          sublabel: 'the page behind the Yes, email me button',
          when: 'Once',
          customerCan: 'See that the address is confirmed, or paused after unsubscribe.',
          guide: 'manage-who-at-the-law-firm-gets-emails',
          reflects: ['Confirmed / unsubscribed page wording'],
          render: { kind: 'page', path: LEGAL_CONFIRMED_SAMPLE_PATH },
        },
        {
          id: 'firm-portal',
          label: 'Firm portal',
          sublabel: 'the one link the office shares with the firm — every matter as one packet',
          when: 'Any time',
          customerCan: 'Read every attorney-ready matter as one packet, record fees and steps, and ask the office a question.',
          guide: 'share-your-attorney-their-portal',
          reflects: ['Company particulars for filing', 'Held entries never leave'],
          render: { kind: 'page', path: LEGAL_PORTAL_SAMPLE_PATH },
        },
        {
          id: 'firm-now-email',
          label: 'Now email',
          sublabel: 'one per event, for people on "now"',
          when: 'As things move',
          customerCan: 'Learn that something moved on a matter and open the portal.',
          guide: 'manage-who-at-the-law-firm-gets-emails',
          reflects: ['Event wording'],
          render: { kind: 'email', email: 'legal-now' },
        },
        {
          id: 'firm-digest-email',
          label: 'Digest email',
          sublabel: 'one a day, for people on "digest"',
          when: 'Chosen weekdays',
          customerCan: 'Read the day\'s digest of every open matter and what changed.',
          guide: 'manage-who-at-the-law-firm-gets-emails',
          reflects: ['Digest wording', 'Digest weekdays and time'],
          render: { kind: 'email', email: 'legal-digest' },
        },
      ],
    },
  ]
}

/** The first step a viewer should land on: the first renderable one. */
export function firstRenderableStep(journeys: Journey[]): { journeyId: JourneyId; stepId: string } | null {
  for (const j of journeys) {
    for (const s of j.steps) {
      if (s.render.kind === 'page' || s.render.kind === 'email' || s.render.kind === 'paper') return { journeyId: j.id, stepId: s.id }
    }
  }
  return null
}

export function findStep(journeys: Journey[], journeyId: JourneyId, stepId: string): JourneyStep | null {
  return journeys.find((j) => j.id === journeyId)?.steps.find((s) => s.id === stepId) ?? null
}
