/**
 * The Console, the chain (punch list #463, step 2): the company's work from Prospects to Paid as one list.
 * Eight bands, forty-eight steps in the order the work moves, and for each step two sides: what waits on a
 * robot and what waits on a person. A side names its words, its unit, the page its press opens and the reader
 * its count comes from. The owner's answer to call 1 of the card is this file: *yes, the forty-eight steps
 * are the chain*. No React, no Supabase.
 *
 * A door is an address the app serves today, and where a kernel already names it the address is read from
 * that kernel: the Overview's doors, the Sales desk's, the Lien desk's. `consoleChain.routes.test.ts` holds
 * every door to the router and to the Bids page's tabs. The Bridge's Build, Bill and Collect desks have no
 * address of their own (they open from a press on the Bridge), so their steps open the Bridge's *Flow* door.
 *
 * A robot is anything that works with no person pressing: the digital twins, and the computer's timed work,
 * the readers and the mailers. A person is the office, the leader and the field.
 *
 * A reader is a name, not a function. The page (step 3) gives each name its read, so this file stays pure and
 * the list of what is counted is plain. `reader: null` on a line means the app keeps no count of it yet. The
 * side then says so, and step 7 of the card gives each such line its count.
 */
import { DOOR_PARAM, bridgeDeskHref } from '../bridge/doors'
import { BID_BOARD_PATH, ESTIMATES_PATH } from '../bridge/sales/salesDesk'
import type { StageId } from '../bridge/stageFlow'
import { BRIDGE_PATH } from '../devBridgeLanding'
import { agreementsPickHref, type AgreementsPick } from '../documents/agreementsLedger'
import { lienDeskHref } from '../lien/lienDeskRoute'
import { OVERVIEW_DOORS } from '../prospects/funnelOverview'
import { STEP_HOMES } from '../prospects/funnelPlace'

export type ConsoleBandKey = 'prospects' | 'market' | 'sales' | 'hires' | 'subs' | 'build' | 'bill' | 'collect'
export type ConsoleSideKey = 'robots' | 'people'

/** What a robot is doing, where its reader knows. */
export type RobotState = 'on_time' | 'running' | 'in_line' | 'stopped' | 'waiting_on_person'
export const ROBOT_STATE_WORDS: Record<RobotState, string> = { on_time: 'On time', running: 'Running', in_line: 'In line', stopped: 'Stopped', waiting_on_person: 'Waiting on a person' }

/** The one press on a person's side: the page where the work is done. */
export type ConsoleDoor = { label: string; to: string }

/** One side of one step. `R` is the names a reader may have. */
export type ConsoleSide<R extends string = string> =
  /** Nobody on this side does the step. */
  | { kind: 'none' }
  /** A robot that works with no line: it answers when asked, or runs on a clock. Its reader gives its state. */
  | { kind: 'note'; words: string; reader: R | null }
  /** Work that is a fact and not a line: the crews out today. */
  | { kind: 'fact'; words: string }
  /** A line: so many of a thing wait. One of it, and many of it. */
  | { kind: 'line'; unit: readonly [string, string]; reader: R | null; door: ConsoleDoor | null }

export type ConsoleStep<R extends string = string> = {
  /** `band.step`, never shown. */
  key: string
  name: string
  robots: ConsoleSide<R>
  people: ConsoleSide<R>
}

export type ConsoleBand<R extends string = string> = {
  key: ConsoleBandKey
  name: string
  /** `before` stands in front of the Bridge's first step. `bridge` is one of its five. `side` is a side road that joins at Build. */
  kind: 'before' | 'bridge' | 'side'
  /** The Bridge's step this band is, so the band says the Bridge's own dollars and which one is narrowest. */
  stage: StageId | null
  steps: ReadonlyArray<ConsoleStep<R>>
}

/** Every count the Console reads, by name. The page gives each one its read. */
export const CONSOLE_READERS = [
  // Prospects, through the Overview's own readers.
  'permit_pulls',
  'permits_waiting',
  'permits_investigating',
  'deck_to_call',
  // Market.
  'plan_questions',
  'price_sheets',
  'price_requests',
  'robot_bids_in_line',
  'robot_bids_to_audit',
  // Sales.
  'gcs_to_call',
  'bids_past_their_pace',
  'estimates_unanswered',
  'papers_unsigned',
  'job_accounts_missing',
  // Hires and Subs, through the Overview's own readers.
  'hiring_screen',
  'hiring_contact',
  'subs_to_rank',
  'subs_never_called',
  // Build.
  'crew_requests',
  'jobs_stalled',
  'jobs_waiting',
  'submittal_tasks',
  'submittals_unanswered',
  'jobs_no_percent',
  'hours_to_approve',
  // Bill.
  'jobs_no_price',
  'jobs_ready_to_bill',
  'jobs_missed_billing',
  'gc_reviews_waiting',
  'bills_hand_marked',
  'supply_bills_to_read',
  'supply_bills_held',
  // Collect.
  'statements_in_line',
  'payers_to_statement',
  'payers_to_call',
  'promises_broken',
  'notices_in_the_mail',
  'lien_notices',
  'liens_to_file',
  'bank_reads',
  'payments_with_no_job',
  'returned_check_looks',
  'returned_checks',
  'lien_releases_owed',
] as const
export type ConsoleReader = (typeof CONSOLE_READERS)[number]

type Side = ConsoleSide<ConsoleReader>
const NONE: Side = { kind: 'none' }
const line = (one: string, many: string, reader: ConsoleReader | null, door: ConsoleDoor | null = null): Side => ({ kind: 'line', unit: [one, many], reader, door })
const note = (words: string, reader: ConsoleReader | null = null): Side => ({ kind: 'note', words, reader })
const door = (label: string, to: string): ConsoleDoor => ({ label, to })

/** A step's desk on the Bridge, which has an address of its own since v2.9280 (`bridgeDeskHref`). */
const BUILD_DESK = door('Open the Build desk', bridgeDeskHref('build'))
const BILL_DESK = door('Open the Bill desk', bridgeDeskHref('bill'))
const COLLECT_DESK = door('Open the Collect desk', bridgeDeskHref('collect'))
const BID_BOARD = door('Open the Bid board', BID_BOARD_PATH)
/** The two chips *Sign the paper* counts by and opens on: **Job contracts**, **Waiting on a signature** (finding 886). */
export const PAPERS_WAITING_PICK: AgreementsPick = { kind: 'jobs', state: 'waiting' }
const PAPERS_WAITING_HREF = agreementsPickHref(PAPERS_WAITING_PICK)
const ESTIMATES = door('Open Estimates', ESTIMATES_PATH)
const RECEIVABLE = door('Open Accounts receivable', '/accounts-receivable')

/** The chain, top to bottom. Hires and Subs stand between Sales and Build, right above the step they feed. */
export const CONSOLE_CHAIN: ReadonlyArray<ConsoleBand<ConsoleReader>> = [
  {
    key: 'prospects',
    name: 'Prospects',
    kind: 'before',
    stage: null,
    steps: [
      { key: 'prospects.identify', name: 'Identify', robots: note('Reads five cities’ permits each morning.', 'permit_pulls'), people: line('permit to skim', 'permits to skim', 'permits_waiting', door('Skim permits', OVERVIEW_DOORS.skim)) },
      { key: 'prospects.decide', name: 'Decide', robots: note('Looks up the lot and its owner when a permit is opened. Nothing waits.'), people: line('permit being looked at', 'permits being looked at', 'permits_investigating', door('Open Investigating', STEP_HOMES.jobs.decide)) },
      { key: 'prospects.contact', name: 'Contact', robots: NONE, people: line('builder to call', 'builders to call', 'deck_to_call', door('Call the deck', OVERVIEW_DOORS.deck)) },
      { key: 'prospects.ours', name: 'Ours', robots: NONE, people: line('builder to make a customer', 'builders to make customers', null, door('Open Convert', OVERVIEW_DOORS.convert)) },
    ],
  },
  {
    key: 'market',
    name: 'Market',
    kind: 'bridge',
    stage: 'market',
    steps: [
      { key: 'market.ask', name: 'The ask arrives', robots: note('Reads each mail as it comes in and marks an invitation to bid.'), people: line('invitation to answer', 'invitations to answer', null, door('Open Messages', '/messages')) },
      { key: 'market.start', name: 'Start the bid', robots: NONE, people: line('new bid nobody has started', 'new bids nobody has started', null, door('Open the Working board', '/bids?tab=working')) },
      { key: 'market.plans', name: 'Plans', robots: line('plan question to answer', 'plan questions to answer', 'plan_questions'), people: line('bid with no plans filed', 'bids with no plans filed', null, door('Open the Working board', '/bids?tab=working')) },
      { key: 'market.count', name: 'Count, take off and labor', robots: note('A robot does these inside its own bid, two steps down.'), people: line('bid being worked', 'bids being worked', null, door('Open Counts', '/bids?tab=counts')) },
      { key: 'market.price', name: 'Price', robots: line('price sheet to build', 'price sheets to build', 'price_sheets'), people: line('price request to chase', 'price requests to chase', 'price_requests', door('Open Pricing', '/bids?tab=pricing')) },
      { key: 'market.robot_bid', name: 'The robot’s own bid', robots: line('bid in line for a blind bid', 'bids in line for a blind bid', 'robot_bids_in_line'), people: line('robot bid to audit', 'robot bids to audit', 'robot_bids_to_audit', door('Open Audits', '/bids?tab=audits')) },
      { key: 'market.estimate', name: 'Estimate for a customer', robots: NONE, people: line('estimate asked for and not sent', 'estimates asked for and not sent', null, ESTIMATES) },
    ],
  },
  {
    key: 'sales',
    name: 'Sales',
    kind: 'bridge',
    stage: 'sales',
    steps: [
      { key: 'sales.send', name: 'Send the bid', robots: NONE, people: line('bid ready to send', 'bids ready to send', null, BID_BOARD) },
      { key: 'sales.chase', name: 'Chase the answer', robots: line('reminder in line', 'reminders in line', null), people: line('GC to call', 'GCs to call', 'gcs_to_call', door('Open the call queue', '/bids?tab=call-queue')) },
      { key: 'sales.record', name: 'Record the answer', robots: NONE, people: line('bid past its answer day', 'bids past their answer day', 'bids_past_their_pace', door('Open Waiting to hear', '/bids?tab=waiting-to-hear')) },
      { key: 'sales.estimate', name: 'Estimate: wait for the yes', robots: NONE, people: line('estimate sent with no answer', 'estimates sent with no answer', 'estimates_unanswered', ESTIMATES) },
      { key: 'sales.sign', name: 'Sign the paper', robots: line('signing reminder in line', 'signing reminders in line', null), people: line('paper waiting on a signature', 'papers waiting on a signature', 'papers_unsigned', door('Open Agreements', PAPERS_WAITING_HREF)) },
      { key: 'sales.job', name: 'Make it a job', robots: NONE, people: line('won bid with no job yet', 'won bids with no job yet', null, BID_BOARD) },
      { key: 'sales.account', name: 'Open the supply-house account', robots: NONE, people: line('won job with no account', 'won jobs with no account', 'job_accounts_missing', door('Open Job accounts', '/bids?tab=job-accounts')) },
    ],
  },
  {
    key: 'hires',
    name: 'Hires',
    kind: 'side',
    stage: null,
    steps: [
      { key: 'hires.identify', name: 'Identify', robots: note('Reads the State’s roll of licensed plumbers each Monday.'), people: line('plumber new on the roll', 'plumbers new on the roll', null, door('Open the State roll', OVERVIEW_DOORS.roll)) },
      { key: 'hires.decide', name: 'Decide', robots: NONE, people: line('candidate on Screen', 'candidates on Screen', 'hiring_screen', door('Open Screen', OVERVIEW_DOORS.screen)) },
      { key: 'hires.contact', name: 'Contact', robots: NONE, people: line('candidate in Interview or on a Try-out', 'candidates in Interview or on a Try-out', 'hiring_contact', door('Open Interview', OVERVIEW_DOORS.interview)) },
      { key: 'hires.ours', name: 'Ours', robots: NONE, people: line('hire to put on the roster', 'hires to put on the roster', null, door('Open Hire', OVERVIEW_DOORS.hire)) },
    ],
  },
  {
    key: 'subs',
    name: 'Subs',
    kind: 'side',
    stage: null,
    steps: [
      { key: 'subs.identify', name: 'Identify', robots: NONE, people: line('trade with no company listed', 'trades with no company listed', null, door('Open the list by trade', OVERVIEW_DOORS.subsList)) },
      { key: 'subs.decide', name: 'Decide', robots: NONE, people: line('company to rank', 'companies to rank', 'subs_to_rank', door('Open the Board', OVERVIEW_DOORS.subsBoard)) },
      { key: 'subs.contact', name: 'Contact', robots: NONE, people: line('company never called', 'companies never called', 'subs_never_called', door('Call the deck', OVERVIEW_DOORS.subsDeck)) },
      { key: 'subs.ours', name: 'Ours', robots: NONE, people: line('company to add to the bench', 'companies to add to the bench', null, door('Open Trade partners', OVERVIEW_DOORS.bench)) },
    ],
  },
  {
    key: 'build',
    name: 'Build',
    kind: 'bridge',
    stage: 'build',
    steps: [
      { key: 'build.crew', name: 'Put a crew on it', robots: NONE, people: line('request for a crew', 'requests for a crew', 'crew_requests', door('Open crew requests', '/dispatch-mode/inbox')) },
      { key: 'build.stalled', name: 'Crew it, or say why it waits', robots: NONE, people: line('job with nobody on it', 'jobs with nobody on them', 'jobs_stalled', BUILD_DESK) },
      { key: 'build.waits', name: 'Clear what it waits on', robots: NONE, people: line('job waiting with a reason', 'jobs waiting with a reason', 'jobs_waiting', BUILD_DESK) },
      { key: 'build.submittals', name: 'Submittals', robots: line('submittal task in line', 'submittal tasks in line', 'submittal_tasks'), people: line('answer to chase', 'answers to chase', 'submittals_unanswered', door('Open Submittals', '/bids?tab=submittals')) },
      { key: 'build.work', name: 'Do the work', robots: NONE, people: { kind: 'fact', words: 'The crews out today. Nothing waits here.' } },
      { key: 'build.photos', name: 'File the day’s photos', robots: line('photo to file', 'photos to file', null), people: line('photo that would not file', 'photos that would not file', null, door('Open Jobs', '/jobs?tab=stages')) },
      { key: 'build.percent', name: 'Say how far along', robots: NONE, people: line('job with no percent', 'jobs with no percent', 'jobs_no_percent', door('Set the percents', `${BRIDGE_PATH}?${DOOR_PARAM}=soft`)) },
      { key: 'build.hours', name: 'Approve the hours', robots: NONE, people: line('time card to approve', 'time cards to approve', 'hours_to_approve', door('Open Hours', '/people?tab=hours&approvals=1')) },
    ],
  },
  {
    key: 'bill',
    name: 'Bill',
    kind: 'bridge',
    stage: 'bill',
    steps: [
      { key: 'bill.price', name: 'Price the work', robots: NONE, people: line('job with hours and no price', 'jobs with hours and no price', 'jobs_no_price', BILL_DESK) },
      { key: 'bill.ready', name: 'Bill the day it finishes', robots: NONE, people: line('job ready to bill', 'jobs ready to bill', 'jobs_ready_to_bill', door('Open Ready to bill', '/jobs?tab=stages&stagesSection=readyToBill')) },
      { key: 'bill.missed', name: 'Bill what was missed', robots: NONE, people: line('job with work not billed', 'jobs with work not billed', 'jobs_missed_billing', BILL_DESK) },
      { key: 'bill.gc_review', name: 'GC review', robots: note('A GC’s statement is held until its bills are checked this week.'), people: line('GC waiting on this week’s review', 'GCs waiting on this week’s review', 'gc_reviews_waiting', door('Open GC Review', '/jobs?tab=stages&gcReview=1')) },
      { key: 'bill.send', name: 'Send the bill', robots: NONE, people: line('bill marked billed with no send on file', 'bills marked billed with no send on file', 'bills_hand_marked', BILL_DESK) },
      { key: 'bill.supply', name: 'Supply-house bills', robots: line('bill to read', 'bills to read', 'supply_bills_to_read'), people: line('bill held for a person', 'bills held for a person', 'supply_bills_held', door('Open Supply houses', '/materials?tab=supply-houses')) },
    ],
  },
  {
    key: 'collect',
    name: 'Collect',
    kind: 'bridge',
    stage: 'collect',
    steps: [
      { key: 'collect.statement', name: 'Send the statement', robots: line('statement in line', 'statements in line', 'statements_in_line'), people: line('payer whose next move is a statement', 'payers whose next move is a statement', 'payers_to_statement', COLLECT_DESK) },
      { key: 'collect.call', name: 'Make the call', robots: NONE, people: line('payer to call', 'payers to call', 'payers_to_call', COLLECT_DESK) },
      { key: 'collect.promise', name: 'Hold them to their word', robots: NONE, people: line('broken promise', 'broken promises', 'promises_broken', COLLECT_DESK) },
      { key: 'collect.notice', name: 'Lien notice', robots: line('notice in the mail', 'notices in the mail', 'notices_in_the_mail'), people: line('notice on the Lien desk', 'notices on the Lien desk', 'lien_notices', door('Open the notices', lienDeskHref({ kind: 'notice' }))) },
      { key: 'collect.lien', name: 'File the lien', robots: NONE, people: line('lien to file', 'liens to file', 'liens_to_file', door('Open the affidavits', lienDeskHref({ kind: 'affidavit' }))) },
      { key: 'collect.bank', name: 'Match the bank', robots: note('Reads the bank and matches each deposit to its bill.', 'bank_reads'), people: line('payment with no job', 'payments with no job', 'payments_with_no_job', RECEIVABLE) },
      { key: 'collect.returned', name: 'A check comes back', robots: note('Asks the bank each hour for a returned check.', 'returned_check_looks'), people: line('returned check to answer', 'returned checks to answer', 'returned_checks', RECEIVABLE) },
      { key: 'collect.release', name: 'Release the lien', robots: NONE, people: line('release owed', 'releases owed', 'lien_releases_owed', door('Open Payoffs', '/lien-desk?payoffs=1')) },
    ],
  },
]

/** The line under the second side road. */
export const SIDE_ROADS_JOIN = 'Hires and Subs join the chain here'
/** The chain's last word. */
export const CHAIN_END = 'Paid'

/** Every step of the chain in order, with its band. */
export function consoleSteps(chain: ReadonlyArray<ConsoleBand> = CONSOLE_CHAIN): Array<{ band: ConsoleBand; step: ConsoleStep }> {
  return chain.flatMap((band) => band.steps.map((step) => ({ band, step })))
}

/** The names of the readers a chain's sides use, each once. */
export function readersUsed(chain: ReadonlyArray<ConsoleBand> = CONSOLE_CHAIN): string[] {
  const out = new Set<string>()
  for (const { step } of consoleSteps(chain)) {
    for (const s of [step.robots, step.people]) if ((s.kind === 'line' || s.kind === 'note') && s.reader != null) out.add(s.reader)
  }
  return [...out]
}

/** The band that is the Bridge's step, so the Console lights the band the Bridge calls the narrowest. */
export function bandOfStage(stage: StageId, chain: ReadonlyArray<ConsoleBand> = CONSOLE_CHAIN): ConsoleBand | null {
  return chain.find((b) => b.stage === stage) ?? null
}
