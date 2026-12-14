/**
 * Deliveries by day (punch list #502, PR 2): the rows the app already keeps, turned into the loads the list draws
 * (`deliveriesByDay.ts`). Nothing new is kept. Two sources, and the rep beside them:
 *
 *   * **A delivery wait on a GC project's schedule** (`waitLoads`). The bars it holds are named as the Schedule
 *     window names them: a bar's own label, else its trade and its line. The job is the project's billing job.
 *   * **An ordered line of a job's procurement log** (`orderLoads`, Submittals → Procure). A load groups one bid's
 *     supplier reference and due day. Each unnumbered line stands alone, even when the same order is picked.
 *   * **The rep** (`withReps`): the supply house whose name the load carries, then that job's account rep, else the
 *     house's default contact. A load whose house is not found, or whose rep has no phone, carries no rep.
 *
 * Pure: the rows are handed in by `deliveryLoadsIo.ts`, which reads them light and across jobs. The heavy readers
 * (`loadSchedule`, `buildProcurementLog`) read one job at a time and are not used here.
 */
import type { Tables } from '../../types/database'
import type { ScheduleWait } from '../gc/schedule/types'
import { waitKind } from '../gc/schedule/waits'
import { asPartStage, isCarrier } from '../submittals/itemParts'
import { PROCUREMENT_STAGE_LABELS, type ProcurementStage, type StageDates } from '../submittals/procurementLog'
import { arrivalOnDay, loadFromWaitRow, type DeliveryLoad, type LoadRep } from './deliveriesByDay'
import { onSiteJobNumber } from './onSiteJobWords'

// ---------- Source 1: the delivery waits of every GC project the reader can see ----------

export type WaitLite = Pick<Tables<'gc_schedule_waits'>, 'id' | 'project_id' | 'kind' | 'title' | 'who' | 'package_id' | 'asked_on' | 'expected_on' | 'shipped_on' | 'done_on'>
export type WaitHoldLite = Pick<Tables<'gc_schedule_wait_holds'>, 'wait_id' | 'activity_id'>
export type BarLite = Pick<Tables<'gc_schedule_activities'>, 'id' | 'start' | 'label' | 'kind' | 'package_id'>
export type GcProjectLite = Pick<Tables<'gc_projects'>, 'project_id' | 'billing_job_id' | 'closed_on' | 'lost_on'>
export type ProjectNameLite = Pick<Tables<'projects'>, 'id' | 'name'>

/** What a bar with no label of its own is named from: each trade package's trade, and each line's label by the bar's id. */
export type BarNames = { trades: ReadonlyMap<string, string>; lines: ReadonlyMap<string, string> }

/** A bar the read could not name cheaply. */
export const WORK_ON_THE_SCHEDULE = 'work on the schedule'

/**
 * A bar's name, as `moveActivityName` words it: an inspection or an added bar by its own label, a trade's bar as
 * "Roofing · TPO membrane". A trade's bar keeps the id of the scope item or the schedule of values line it is drawn
 * from, which is how its label is found.
 */
export function barName(bar: BarLite, names: BarNames): string {
  const own = (bar.label ?? '').trim()
  if (own) return own
  const trade = bar.package_id ? (names.trades.get(bar.package_id) ?? '').trim() : ''
  const line = (names.lines.get(bar.id) ?? '').trim()
  return trade && line ? `${trade} · ${line}` : WORK_ON_THE_SCHEDULE
}

/** The bars that need a name looked up: a trade's bars, which carry no label of their own. */
export function barsToName(bars: ReadonlyArray<BarLite>): BarLite[] {
  return bars.filter((b) => !(b.label ?? '').trim())
}

export interface WaitLoadRows {
  waits: ReadonlyArray<WaitLite>
  holds: ReadonlyArray<WaitHoldLite>
  bars: ReadonlyArray<BarLite>
  gcProjects: ReadonlyArray<GcProjectLite>
  projects: ReadonlyArray<ProjectNameLite>
  names: BarNames
}

/**
 * Every delivery wait as a load. An empty who reads as the kind's own, as the Schedule window reads it (`waitsOf`).
 * A wait of a project that closed or was lost is left out: no truck is coming to it, and it would sit under Needs
 * a call for good. A held bar the read did not find holds nothing.
 */
export function waitLoads(rows: WaitLoadRows): DeliveryLoad[] {
  const bars = new Map(rows.bars.map((b) => [b.id, b]))
  const gc = new Map(rows.gcProjects.map((p) => [p.project_id, p]))
  const projectNames = new Map(rows.projects.map((p) => [p.id, p.name]))
  return rows.waits.flatMap((w) => {
    if (w.kind !== 'delivery') return []
    const project = gc.get(w.project_id)
    if (project && (project.closed_on || project.lost_on)) return []
    const held = rows.holds
      .filter((h) => h.wait_id === w.id)
      .flatMap((h) => {
        const bar = bars.get(h.activity_id)
        return bar ? [{ lineId: bar.id, name: barName(bar, rows.names), start: bar.start }] : []
      })
      .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name))
    const wait: ScheduleWait = {
      id: w.id,
      kind: 'delivery',
      title: w.title,
      packageId: w.package_id,
      who: w.who.trim() || waitKind('delivery').who,
      lineIds: held.map((h) => h.lineId),
      askedOn: w.asked_on,
      expectedOn: w.expected_on,
      shippedOn: w.shipped_on,
      doneOn: w.done_on,
    }
    const load = loadFromWaitRow({ wait, holds: held }, { id: w.project_id, name: (projectNames.get(w.project_id) ?? '').trim(), billingJobId: project?.billing_job_id ?? null })
    return load ? [load] : []
  })
}

// ---------- Source 2: the ordered lines of the procurement log ----------

export type OrderLineLite = Pick<Tables<'bid_procurement_items'>, 'id' | 'bid_id' | 'label' | 'tag' | 'part_key' | 'po_ref' | 'stage' | 'ordered_on' | 'expected_on' | 'delivered_on' | 'sort_order' | 'created_at'> & { purchase_order_id?: string | null }
export type OrderJobLite = Pick<Tables<'jobs_ledger'>, 'id' | 'bid_id' | 'hcp_number' | 'click_number' | 'job_name' | 'created_at'>
export type SubmittalRevLite = Pick<Tables<'bid_submittals'>, 'id' | 'bid_id' | 'rev_number'>
export type SubmittalItemLite = Pick<
  Tables<'bid_submittal_items'>,
  'id' | 'submittal_id' | 'tag' | 'supply_house_id' | 'submitted_manufacturer' | 'submitted_model' | 'submitted_label' | 'specified_manufacturer' | 'specified_model' | 'specified_description'
>
export type SubmittalPartLite = Pick<Tables<'bid_submittal_item_parts'>, 'id' | 'bid_id' | 'item_id' | 'procure_key' | 'label' | 'supply_house_id' | 'stage'>
export type HouseLite = Pick<Tables<'supply_houses'>, 'id' | 'name'>

/** What the submittal says a line of the log is: its product, the house it is bought from, and a part's stage. */
export type OrderLineFact = { name: string; house: string; stage: ProcurementStage | null }

const text = (v: string | null | undefined): string => (v ?? '').trim()

function stageOf(v: string | null | undefined): ProcurementStage | null {
  return asPartStage(v)
}

/** A submittal row's product, as the log names it: what was submitted, else what was specified. */
function productOf(i: SubmittalItemLite): string {
  return [i.submitted_manufacturer, i.submitted_model].map(text).filter(Boolean).join(' ') || text(i.submitted_label) || [i.specified_manufacturer, i.specified_model].map(text).filter(Boolean).join(' ') || text(i.specified_description)
}

/**
 * Each line's product, house and stage from the bid's submittals. A line the log added by hand has its own label
 * and is not here. A tag's line reads the newest revision that carries the tag, so a row that stands approved on an
 * earlier revision is still named. A part's line reads the part with its key, the one on the newest revision.
 *
 * A tag's own stage comes from the takeoff's split, a read per bid, and is not read here: such a line holds no work
 * on this list. A part keeps its stage, and a carrier with none is needed at Rough In, as the log has it.
 */
export function orderLineFacts(lines: ReadonlyArray<OrderLineLite>, rows: { revisions: ReadonlyArray<SubmittalRevLite>; items: ReadonlyArray<SubmittalItemLite>; parts: ReadonlyArray<SubmittalPartLite>; houses: ReadonlyArray<HouseLite> }): Map<string, OrderLineFact> {
  const houseName = new Map(rows.houses.map((h) => [h.id, text(h.name)]))
  const revision = new Map(rows.revisions.map((r) => [r.id, r]))
  const itemRev = (itemId: string): number => revision.get(rows.items.find((i) => i.id === itemId)?.submittal_id ?? '')?.rev_number ?? -1
  const facts = new Map<string, OrderLineFact>()
  for (const line of lines) {
    const key = text(line.part_key)
    const tag = text(line.tag)
    if (key) {
      const part = rows.parts.filter((p) => p.bid_id === line.bid_id && p.procure_key === key).sort((a, b) => itemRev(b.item_id) - itemRev(a.item_id) || a.id.localeCompare(b.id))[0]
      if (part) facts.set(line.id, { name: text(part.label), house: part.supply_house_id ? (houseName.get(part.supply_house_id) ?? '') : '', stage: stageOf(part.stage) ?? (isCarrier(part.label) ? 'rough_in' : null) })
    } else if (tag) {
      const item = rows.items
        .filter((i) => text(i.tag) === tag && revision.get(i.submittal_id)?.bid_id === line.bid_id)
        .sort((a, b) => (revision.get(b.submittal_id)?.rev_number ?? -1) - (revision.get(a.submittal_id)?.rev_number ?? -1) || a.id.localeCompare(b.id))[0]
      if (item) facts.set(line.id, { name: productOf(item), house: item.supply_house_id ? (houseName.get(item.supply_house_id) ?? '') : '', stage: null })
    }
  }
  return facts
}

/** The job made from each bid, the newest where a bid has more than one, as `loadStageDatesForBid` picks it. */
export function newestJobByBid(jobs: ReadonlyArray<OrderJobLite>): Map<string, OrderJobLite> {
  const out = new Map<string, OrderJobLite>()
  for (const j of jobs) {
    if (!j.bid_id) continue
    const cur = out.get(j.bid_id)
    if (!cur || (j.created_at ?? '') > (cur.created_at ?? '') || ((j.created_at ?? '') === (cur.created_at ?? '') && j.id > cur.id)) out.set(j.bid_id, j)
  }
  return out
}

/** A job as the Materials screens name it: its number, a dot, its name. */
export function orderJobWords(job: Pick<OrderJobLite, 'hcp_number' | 'click_number' | 'job_name'>): string {
  return [onSiteJobNumber(job), text(job.job_name)].filter(Boolean).join(' · ')
}

/** A bid as the reader of its order log sees it: its number and its project's name. */
export type OrderBidLite = Pick<Tables<'bids'>, 'id' | 'bid_number' | 'project_name'>

/**
 * A bid in place of a job (finding 1085): an estimator reads a bid's order log and may not read the job made from
 * it, so a load with no job row says its bid, *Bid 398 · Cedar Hollow Lofts*, and never nothing.
 */
export function orderBidWords(bid: Pick<OrderBidLite, 'bid_number' | 'project_name'>): string {
  const number = text(bid.bid_number == null ? '' : String(bid.bid_number))
  return [number ? `Bid ${number}` : '', text(bid.project_name)].filter(Boolean).join(' · ')
}

/** A line's name on the list: the words typed on the log, else its product, else its tag. */
function lineName(line: OrderLineLite, fact: OrderLineFact | undefined): string {
  return text(line.label) || fact?.name || text(line.tag) || 'A line on the order log'
}

export interface OrderLoadFacts {
  /** The jobs made from the lines' bids. */
  jobs: ReadonlyArray<OrderJobLite>
  /** The bids of the lines with no job row in the reader's reach, to name a load by. */
  bids?: ReadonlyArray<OrderBidLite>
  /** Each job's stage dates (`stageDatesFromJob`), by job id. */
  stageDates: ReadonlyMap<string, StageDates>
  /** `orderLineFacts`. */
  lines: ReadonlyMap<string, OrderLineFact>
}

/**
 * The ordered lines as loads: one for a bid's purchase order and the day it is expected, and one for each line
 * with no purchase order number. A line counts once it is ordered, until the day after it is delivered. The lines of
 * an order that came stand apart from the ones still out, so a short order reads as one load in and one not.
 *
 * A load holds the stage its lines are for, starting the day the job's stage window opens. Its house is named
 * only when every line that names one names the same.
 */
export function orderLoads(lines: ReadonlyArray<OrderLineLite>, facts: OrderLoadFacts, today: string): DeliveryLoad[] {
  const jobs = newestJobByBid(facts.jobs)
  const bids = new Map((facts.bids ?? []).map((b) => [b.id, b]))
  const groups = new Map<string, OrderLineLite[]>()
  const live = lines
    .filter((l) => l.ordered_on && (!l.delivered_on || l.delivered_on === today))
    .sort((a, b) => a.bid_id.localeCompare(b.bid_id) || a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
  for (const l of live) {
    const po = text(l.po_ref)
    const key = po ? `po:${l.bid_id}|${po.toLowerCase()}|${l.expected_on ?? ''}|${l.delivered_on ?? ''}` : `line:${l.id}`
    groups.set(key, [...(groups.get(key) ?? []), l])
  }
  return [...groups.values()].map((group): DeliveryLoad => {
    const first = group[0] as OrderLineLite
    const job = jobs.get(first.bid_id)
    const more = group.length - 1
    const houses = [...new Set(group.map((l) => facts.lines.get(l.id)?.house ?? '').filter(Boolean))]
    const dates = job ? facts.stageDates.get(job.id) : undefined
    const stages = [...new Set(group.flatMap((l) => stageOf(l.stage) ?? facts.lines.get(l.id)?.stage ?? []))]
    return {
      id: `order:${first.id}`,
      source: 'order',
      title: `${lineName(first, facts.lines.get(first.id))}${more > 0 ? ` and ${more} more` : ''}`,
      job: job ? orderJobWords(job) : orderBidWords(bids.get(first.bid_id) ?? { bid_number: null, project_name: null }),
      jobId: job?.id ?? null,
      projectId: null,
      lineIds: group.map((l) => l.id),
      from: houses.length === 1 ? (houses[0] as string) : '',
      orderedOn: group.reduce<string | null>((m, l) => (l.ordered_on && (m === null || l.ordered_on < m) ? l.ordered_on : m), null),
      expectedOn: first.expected_on,
      shippedOn: null,
      arrival: first.delivered_on ? arrivalOnDay(first.delivered_on) : null,
      holds: stages.flatMap((s) => (dates?.[s] ? [{ name: PROCUREMENT_STAGE_LABELS[s], start: dates[s] as string }] : [])).sort((a, b) => a.start.localeCompare(b.start)),
      rep: null,
    }
  })
}

// ---------- The rep ----------

export type HouseAccountLite = Pick<Tables<'job_supply_house_accounts'>, 'job_id' | 'supply_house_id' | 'rep_contact_id'>
export type HouseContactLite = Pick<Tables<'supply_house_contacts'>, 'id' | 'supply_house_id' | 'name' | 'phone' | 'is_default' | 'archived_at'>

/**
 * The supply house a load's typed name is: the same name, whatever the capitals. Null when no house has it, and
 * null when two do, since the list never shows a rep the name does not single out.
 */
export function houseOfName(houses: ReadonlyArray<HouseLite>, name: string): HouseLite | null {
  const wanted = name.trim().toLowerCase()
  if (!wanted) return null
  const found = houses.filter((h) => text(h.name).toLowerCase() === wanted)
  return found.length === 1 ? (found[0] as HouseLite) : null
}

/** What the rep's reads must cover: the houses the loads name, and the jobs those loads are for. */
export function repLookups(loads: ReadonlyArray<DeliveryLoad>, houses: ReadonlyArray<HouseLite>): { houseIds: string[]; jobIds: string[] } {
  const houseIds = new Set<string>()
  const jobIds = new Set<string>()
  for (const l of loads) {
    const house = houseOfName(houses, l.from)
    if (!house) continue
    houseIds.add(house.id)
    if (l.jobId) jobIds.add(l.jobId)
  }
  return { houseIds: [...houseIds].sort(), jobIds: [...jobIds].sort() }
}

function repOf(contact: HouseContactLite | undefined, houseId: string): LoadRep | null {
  if (!contact || contact.archived_at || contact.supply_house_id !== houseId) return null
  const phone = text(contact.phone)
  return phone ? { name: text(contact.name), phone } : null
}

/**
 * Each load with its rep: the job's account rep at that house, else the house's default contact. A contact with no
 * phone, an archived one, or one of another house is no rep.
 */
export function withReps(loads: ReadonlyArray<DeliveryLoad>, rows: { houses: ReadonlyArray<HouseLite>; accounts: ReadonlyArray<HouseAccountLite>; contacts: ReadonlyArray<HouseContactLite> }): DeliveryLoad[] {
  const contact = new Map(rows.contacts.map((c) => [c.id, c]))
  return loads.map((load) => {
    const house = houseOfName(rows.houses, load.from)
    if (!house) return { ...load, rep: null }
    const account = load.jobId ? rows.accounts.find((a) => a.job_id === load.jobId && a.supply_house_id === house.id && a.rep_contact_id) : undefined
    const usual = rows.contacts
      .filter((c) => c.supply_house_id === house.id && c.is_default && !c.archived_at && text(c.phone))
      .sort((a, b) => a.id.localeCompare(b.id))[0]
    return { ...load, rep: repOf(account?.rep_contact_id ? contact.get(account.rep_contact_id) : undefined, house.id) ?? repOf(usual, house.id) }
  })
}
