/**
 * Documents → **Find by address…** (punch list #456, step 8): what one pick of an address gathers. A job happens at
 * an address, so the address is the surest way back to its papers. The pick is an address the company has on file.
 * Its scope is every spelling that is the same place, with the jobs and bids there (`addresses/byAddress.ts`), and
 * each list is asked for its rows by those, never cut by a list's newest rows.
 *
 * This file says what is at the address and how a line reads: the jobs, the bids and the estimates, then the signed
 * and waiting papers, the supply invoices, the photos and the painted maps. An estimate is at the address when it
 * names it, or is for a job or a bid there. A paper is there when it names the address or its development, or is one
 * of its jobs' own papers. A supply invoice, a photo and a painted map are there through a job or a bid.
 *
 * A line that waits on the reader says so (`waits`), and the screen draws it in amber.
 *
 * Pure: no React, no supabase. The reads are `addressGatherIo.ts`.
 */
import { pluralNoun } from '../batchWords'
import { normalizeAddressKey } from '../developments/notInIt'
import type { AddressScope } from '../addresses/byAddress'
import { val } from '../valuesInPlace'
import { agreementDoor, agreementStateChip, agreementTag, emailDidNotGoOnRow, type AgreementRow, type AgreementState, type AgreementsReader } from './agreementsLedger'

/** A job, a bid and an estimate as the gather reads them. */
export type GatherJob = { id: string; hcp_number: string | null; click_number: string | null; job_name: string | null; job_address: string | null; status: string | null; updated_at: string | null }
export type GatherBid = { id: string; bid_number: string | number | null; project_name: string | null; address: string | null; outcome: string | null; bid_date_sent: string | null; updated_at: string | null }
export type GatherEstimate = { id: string; estimate_number: string | number | null; title: string | null; status: string | null; for_address: string | null; job_ledger_id: string | null; bid_id: string | null; total_cents: number | null; updated_at: string | null }

/** A supply invoice with the name of its house. `amount` is dollars, `invoice_date` a calendar day. */
export type GatherSupplyInvoice = { id: string; invoice_number: string | null; invoice_date: string | null; amount: number | null; is_paid: boolean | null; link: string | null; purchase_order_number: string | null; house: string | null }
/** One uploaded photo, as far as the gather reads it: what it is on and when it was taken. */
export type GatherPhoto = { job_id: string | null; bid_id: string | null; taken_at: string | null }
export type GatherMap = { id: string; name: string | null; created_at: string | null; job_id: string | null; development_id: string | null }

export type GatherKind = 'job' | 'bid' | 'estimate' | 'agreement' | 'supply-invoice' | 'photo' | 'painted-map'

/** What a press on a line's name opens: a page of the app, a link outside it, a painted map, or nothing. */
export type GatherDoor = { kind: 'page'; to: string } | { kind: 'link'; href: string } | { kind: 'map'; mapId: string } | { kind: 'none' }

/** One gathered line: what it is, the page it opens, and the facts its row draws. */
export type GatherLine = {
  id: string
  kind: GatherKind
  /** `J1340 · ZZ Test barn`, `B214 · ZZ Test addition`, `Estimate 88 · ZZ Test repipe`. */
  title: string
  /** What a press on the title opens. */
  door: GatherDoor
  /** A few quiet words after the name: who a paper is with, how many photos. '' for none. */
  note: string
  /** What the reader owes this line, said in amber. '' when it waits on nobody here. */
  waits: string
  /** The address as this row writes it, when that is not how the heading writes it. '' when it is the same. */
  writtenAs: string
  /** What the row's chip is worked out from. */
  state:
    | { kind: 'job'; status: string | null }
    | { kind: 'bid'; outcome: string | null; dateSent: string | null }
    | { kind: 'estimate'; status: string | null }
    | { kind: 'agreement'; words: string; tone: AgreementState }
    | { kind: 'invoice'; paid: boolean }
    | { kind: 'none' }
  /** The estimate's total, in cents. Null on a job and a bid, and on an estimate with none. */
  totalCents: number | null
  /** When the row last changed, as the database wrote it. */
  at: string | null
  /** The line's day when it is kept as a calendar day and not a moment, as a supply invoice's date is. */
  ymd?: string | null
}

export type GatherSection = { kind: GatherKind; title: string; lines: GatherLine[]; /** `3 agreements`, `12 photos`: what the heading counts. */ count: string }

export const FIND_BY_ADDRESS_WORDS = {
  find: 'Find by address…',
  /** Under the press's name where the press is an icon (v2.9296): what tells it from **Find by site…** beside it. */
  hint: 'Everything filed at one address.',
  title: 'Find by address',
  lead: 'Pick an address. Everything filed at that place is listed under it.',
  every: 'Every address',
  everyHint: 'The lists as they were.',
  clear: 'Every address',
  reading: 'Reading what is filed at this address…',
  failed: 'Couldn’t read what is filed at this address',
  /** A paper that was made and never sent, for a reader who can send it. */
  waitsNotSent: 'Waits on you. It was never sent.',
  /** A paper whose email did not go, for a reader who can send it again. */
  waitsEmail: 'Waits on you. Its email did not go.',
} as const

const SECTION_TITLE: Record<GatherKind, string> = { job: 'Jobs', bid: 'Bids', estimate: 'Estimates', agreement: 'Agreements', 'supply-invoice': 'Supply invoices', photo: 'Photos', 'painted-map': 'Painted maps' }
const SECTION_NOUN: Record<GatherKind, string> = { job: 'job', bid: 'bid', estimate: 'estimate', agreement: 'agreement', 'supply-invoice': 'supply invoice', photo: 'photo', 'painted-map': 'painted map' }
const ORDER: readonly GatherKind[] = ['job', 'bid', 'estimate', 'agreement', 'supply-invoice', 'photo', 'painted-map']

/** The most photo rows one gather reads. Past it the heading says *or more*. */
export const GATHER_PHOTOS_MAX = 1000

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
const oneSpace = (s: string | null | undefined): string => (s ?? '').trim().replace(/\s+/g, ' ')

/** True when an estimate is at the address: it names one of the place's spellings, or is for a job or a bid there. */
export function estimateIsAtAddress(estimate: Pick<GatherEstimate, 'for_address' | 'job_ledger_id' | 'bid_id'>, scope: Pick<AddressScope, 'keys' | 'jobIds' | 'bidIds'>): boolean {
  if (estimate.job_ledger_id && scope.jobIds.includes(estimate.job_ledger_id)) return true
  if (estimate.bid_id && scope.bidIds.includes(estimate.bid_id)) return true
  const key = normalizeAddressKey(estimate.for_address)
  return key !== '' && scope.keys.includes(key)
}

/** The address a row writes, when it is not the heading's own spelling. A row with no address of its own says nothing. */
function writtenAs(address: string | null | undefined, heading: string): string {
  const mine = oneSpace(address)
  return mine && mine !== oneSpace(heading) ? mine : ''
}

const newestFirst = (a: GatherLine, b: GatherLine): number => (b.at ?? '').localeCompare(a.at ?? '') || a.title.localeCompare(b.title, 'en', { numeric: true })

function jobLine(job: GatherJob, heading: string): GatherLine {
  const number = text(job.hcp_number) || text(job.click_number)
  const name = text(job.job_name) || '—'
  return { id: job.id, kind: 'job', title: number ? `J${number} · ${name}` : name, door: { kind: 'page', to: `/jobs?edit=${job.id}` }, note: '', waits: '', writtenAs: writtenAs(job.job_address, heading), state: { kind: 'job', status: job.status }, totalCents: null, at: job.updated_at }
}

function bidLine(bid: GatherBid, heading: string): GatherLine {
  const number = text(bid.bid_number)
  const name = text(bid.project_name) || 'Untitled'
  return { id: bid.id, kind: 'bid', title: number ? `B${number} · ${name}` : name, door: { kind: 'page', to: `/bids?bidId=${bid.id}` }, note: '', waits: '', writtenAs: writtenAs(bid.address, heading), state: { kind: 'bid', outcome: bid.outcome, dateSent: bid.bid_date_sent }, totalCents: null, at: bid.updated_at }
}

function estimateLine(estimate: GatherEstimate, heading: string): GatherLine {
  const number = text(estimate.estimate_number)
  const name = text(estimate.title) || 'Untitled'
  return {
    id: estimate.id,
    kind: 'estimate',
    title: number ? `Estimate ${number} · ${name}` : name,
    door: { kind: 'page', to: number ? `/estimates/${number}` : '/estimates' },
    note: '',
    waits: '',
    writtenAs: writtenAs(estimate.for_address, heading),
    state: { kind: 'estimate', status: estimate.status },
    totalCents: typeof estimate.total_cents === 'number' ? estimate.total_cents : null,
    at: estimate.updated_at,
  }
}

/** Where a paper's press goes from the gather: the job for a job's own paper, People → Contracts for a person's, GC mode for a GC project's. */
function agreementGatherDoor(row: AgreementRow): GatherDoor {
  const door = agreementDoor(row)
  if (door.kind === 'contract' || door.kind === 'work-order') return { kind: 'page', to: `/jobs?edit=${door.jobId}` }
  if (door.kind === 'person-signed') return { kind: 'page', to: `/people?tab=contracts&doc=${encodeURIComponent(door.documentId)}` }
  if (door.kind === 'people-contracts' || door.kind === 'gc') return { kind: 'page', to: door.to }
  return { kind: 'none' }
}

/**
 * A paper's line. The office is told when the paper waits on them: it was made and never sent, or its email did not
 * go. An estimator reads the list and sends nothing, so their line has no press and waits on nobody here.
 */
function agreementLine(row: AgreementRow, heading: string, todayYmd: string, reader: AgreementsReader): GatherLine {
  const chip = agreementStateChip(row, todayYmd)
  const office = reader === 'office'
  const waits = !office ? '' : emailDidNotGoOnRow(row) ? FIND_BY_ADDRESS_WORDS.waitsEmail : chip.tone === 'not_sent' ? FIND_BY_ADDRESS_WORDS.waitsNotSent : ''
  return {
    id: row.id,
    kind: 'agreement',
    title: text(row.paper_name) || 'Agreement',
    door: office ? agreementGatherDoor(row) : { kind: 'none' },
    note: [agreementTag(row).words, text(row.with_name)].filter(Boolean).join(' · '),
    waits,
    writtenAs: writtenAs(row.site_address ?? row.job_address, heading),
    state: { kind: 'agreement', words: chip.words, tone: chip.tone },
    totalCents: null,
    at: row.at ?? null,
  }
}

function supplyInvoiceLine(invoice: GatherSupplyInvoice): GatherLine {
  const number = text(invoice.invoice_number)
  const house = text(invoice.house) || 'Supply house'
  const link = text(invoice.link)
  const order = text(invoice.purchase_order_number)
  return {
    id: invoice.id,
    kind: 'supply-invoice',
    title: number ? `${house} · Invoice ${number}` : house,
    door: link ? { kind: 'link', href: link } : { kind: 'none' },
    note: order ? `Purchase order ${order}` : '',
    waits: '',
    writtenAs: '',
    state: { kind: 'invoice', paid: invoice.is_paid === true },
    totalCents: typeof invoice.amount === 'number' && Number.isFinite(invoice.amount) ? Math.round(invoice.amount * 100) : null,
    at: null,
    ymd: text(invoice.invoice_date) || null,
  }
}

/** The photos as one line a job or a bid: its name, how many photos it has, and when the newest was taken. */
function photoLines(photos: ReadonlyArray<GatherPhoto>, things: ReadonlyArray<GatherLine>): GatherLine[] {
  const counts = new Map<string, { count: number; newest: string | null }>()
  for (const p of photos) {
    const key = p.job_id ? `job:${p.job_id}` : p.bid_id ? `bid:${p.bid_id}` : ''
    if (!key) continue
    const have = counts.get(key) ?? { count: 0, newest: null }
    have.count += 1
    if (p.taken_at && (!have.newest || p.taken_at > have.newest)) have.newest = p.taken_at
    counts.set(key, have)
  }
  const out: GatherLine[] = []
  for (const thing of things) {
    const found = counts.get(`${thing.kind}:${thing.id}`)
    if (!found) continue
    out.push({ id: `${thing.kind}:${thing.id}`, kind: 'photo', title: thing.title, door: thing.door, note: `${found.count} ${pluralNoun('photo', found.count)}`, waits: '', writtenAs: '', state: { kind: 'none' }, totalCents: null, at: found.newest })
  }
  return out
}

function mapLine(map: GatherMap, scope: AddressScope): GatherLine {
  const forDevelopment = !map.job_id && scope.development && map.development_id === scope.development.id
  return { id: map.id, kind: 'painted-map', title: text(map.name) || 'Painted map', door: { kind: 'map', mapId: map.id }, note: forDevelopment ? `For the development ${scope.development?.name ?? ''}`.trim() : '', waits: '', writtenAs: '', state: { kind: 'none' }, totalCents: null, at: map.created_at }
}

/** What a gather hands in beyond the first three lists. Each is left out by a caller that did not read it. */
export type GatherPapers = {
  /** The papers at the address, and who reads them. Left out for a role the Agreements pill is closed to: no section, and no word of one. */
  agreements?: { rows: ReadonlyArray<AgreementRow>; reader: AgreementsReader; todayYmd: string } | null
  invoices?: ReadonlyArray<GatherSupplyInvoice>
  photos?: ReadonlyArray<GatherPhoto>
  maps?: ReadonlyArray<GatherMap>
}

/**
 * What is at the address, as sections in a fixed order: jobs, bids, estimates, agreements, supply invoices, photos,
 * painted maps. Each is newest first. A kind with nothing there has no section. A job, a bid or an estimate the scope
 * does not hold is left out, so a read that answered more than it was asked draws only what is at the address.
 */
export function gatherSections(input: { scope: AddressScope; jobs: ReadonlyArray<GatherJob>; bids: ReadonlyArray<GatherBid>; estimates: ReadonlyArray<GatherEstimate> } & GatherPapers): GatherSection[] {
  const { scope } = input
  const jobs = input.jobs.filter((j) => scope.jobIds.includes(j.id)).map((j) => jobLine(j, scope.address))
  const bids = input.bids.filter((b) => scope.bidIds.includes(b.id)).map((b) => bidLine(b, scope.address))
  const papers = input.agreements
  const photos = input.photos ?? []
  const lines: Record<GatherKind, GatherLine[]> = {
    job: jobs,
    bid: bids,
    estimate: input.estimates.filter((e) => estimateIsAtAddress(e, scope)).map((e) => estimateLine(e, scope.address)),
    agreement: papers ? papers.rows.map((row) => agreementLine(row, scope.address, papers.todayYmd, papers.reader)) : [],
    'supply-invoice': (input.invoices ?? []).map(supplyInvoiceLine),
    photo: photoLines(photos, [...jobs, ...bids]),
    'painted-map': (input.maps ?? []).map((m) => mapLine(m, scope)),
  }
  const dayOf = (l: GatherLine): string => l.ymd ?? l.at ?? ''
  const newest = (a: GatherLine, b: GatherLine): number => dayOf(b).localeCompare(dayOf(a)) || newestFirst(a, b)
  return ORDER.filter((kind) => lines[kind].length > 0).map((kind) => {
    const sorted = [...lines[kind]].sort(newest)
    // Photos count the photos, not the jobs they are on, and say when the read was cut.
    const n = kind === 'photo' ? photos.length : sorted.length
    const count = `${n} ${pluralNoun(SECTION_NOUN[kind], n)}${kind === 'photo' && photos.length >= GATHER_PHOTOS_MAX ? ' or more' : ''}`
    return { kind, title: SECTION_TITLE[kind], lines: sorted, count }
  })
}

/** `Filed at 118 Old Quarry Trl, Sampleton, TX.`, then its development and how many ways it is written on file. */
export function gatherSentence(scope: Pick<AddressScope, 'address' | 'spellings' | 'development'>): string {
  const parts = [`Filed at ${val('address', oneSpace(scope.address))}.`]
  if (scope.development) parts.push(`It is in the development ${val('development', scope.development.name)}.`)
  if (scope.spellings.length > 1) parts.push(`It is written ${val('count', `${scope.spellings.length} ways`)} on file.`)
  return parts.join(' ')
}

/** A section's heading count: `2 jobs`, `12 photos`. */
export function gatherSectionCount(section: Pick<GatherSection, 'count'>): string {
  return section.count
}

/** How many lines of the gather wait on the reader, for the line under the heading. */
export function gatherWaitingCount(sections: ReadonlyArray<GatherSection>): number {
  return sections.reduce((n, s) => n + s.lines.filter((l) => l.waits !== '').length, 0)
}

/** `2 papers here wait on you.`, its count marked as a value. '' when none does. */
export function gatherWaitingSentence(sections: ReadonlyArray<GatherSection>): string {
  const n = gatherWaitingCount(sections)
  return n === 0 ? '' : `${val('count', `${n} ${pluralNoun('paper', n)}`)} here ${n === 1 ? 'waits' : 'wait'} on you.`
}

/** The words of an estimate's state, as the Estimates list says them. */
export function estimateStateWords(status: string | null | undefined): string {
  switch (status) {
    case 'draft':
      return 'Unsent'
    case 'sent':
      return 'Sent'
    case 'declined':
      return 'Declined'
    case 'customer_accepted':
      return 'Accepted'
    default:
      return text(status).replace(/_/g, ' ')
  }
}
