/**
 * Deliveries by day (punch list #502, PR 2): the one place Materials → Deliveries reads and writes the database.
 *
 * The read is light and across jobs, under the reader's own row security: a role that cannot open a GC project's
 * schedule or a bid's order log reads none of its loads. It reads the delivery waits not yet in, or in today, with
 * the bars they hold and their names. It reads the procurement log's ordered lines not yet delivered, or delivered
 * today, with the job made from each bid and that job's stage windows. Then it reads the rep of each load whose
 * supply house it can name. The rows become loads in `deliveryLoads.ts`. Last it reads what the phone's press kept
 * for those loads' jobs (`delivery_arrivals`, PR 3b), which `withArrivals` lays onto them: the hour a load came, and
 * who said some is missing. A reader the table does not answer reads none, and the list is as it was. Nothing here
 * changes inventory. The tab also reads the linked order names and receipt markers. The Dashboard skips them.
 *
 * The write is Set the day: a wait's expected day (`waitStepOf`, the Schedule window's own step) or the expected
 * day of an order's lines, which is the column Submittals → Procure writes.
 *
 * Every read that can pass 1,000 rows is paged, and every list of ids goes in chunks.
 */
import { supabase } from '../supabase'
import { fetchAllRows, fetchAllRowsChunkedIn } from '../supabasePaging'
import { withSupabaseRetry, type SupabaseClientResult } from '../../utils/errorHandling'
import { waitStepOf } from '../gc/schedule/writes'
import { stageDatesFromJob, type StageDates } from '../submittals/procurementLog'
import { loadDayWrite, type DeliveryLoad } from './deliveriesByDay'
import { withOrderLabels, withInventoryNotes, type OrderReceipt } from './deliveryOrderLabel'
import { withArrivals, type ArrivalRowLite } from './deliveryArrival'
import { barsToName, orderLineFacts, orderLoads, repLookups, waitLoads, withReps, type BarLite, type HouseAccountLite, type HouseContactLite, type HouseLite, type OrderBidLite, type OrderJobLite, type OrderLineLite, type SubmittalItemLite, type SubmittalPartLite, type SubmittalRevLite, type WaitLite } from './deliveryLoads'

export type DeliveryLoadsIo = {
  /** Every load the reader can see that is not in, or that came today. */
  read: (today: string, showOrders?: boolean) => Promise<DeliveryLoad[]>
  /** Set the day a load is due. It throws with the reason when nothing was changed. */
  setDay: (load: DeliveryLoad, day: string) => Promise<void>
}

/** What a write says when its row is gone, or is not this person's to change. */
export const DELIVERY_WAIT_GONE = 'That delivery is not on its schedule any more, or it is not yours to change. Read the list again.'
export const DELIVERY_LINES_GONE = 'A line of that order is not on the order log any more, or it is not yours to change. Read the list again.'
export const DELIVERY_NO_WRITE = 'That load has no day to set here.'

type Page<T> = PromiseLike<SupabaseClientResult<T[]>>

/** One read, every page of it, each page inside the retry. `build` must order its rows. */
function paged<T>(label: string, build: (from: number, to: number) => Page<T>): Promise<T[]> {
  return fetchAllRows<T>(async (from, to) => ({ data: await withSupabaseRetry(() => build(from, to), label), error: null }), label)
}

/** One read over a list of ids, in chunks, each chunk paged and inside the retry. Nothing is read for no ids. */
function pagedIn<T>(label: string, ids: ReadonlyArray<string>, build: (chunk: string[], from: number, to: number) => Page<T>): Promise<T[]> {
  return fetchAllRowsChunkedIn<T, string>([...new Set(ids)], async (chunk, from, to) => ({ data: await withSupabaseRetry(() => build(chunk, from, to), label), error: null }), label, { parallel: 3 })
}

const ids = (values: ReadonlyArray<string | null | undefined>): string[] => [...new Set(values.filter((v): v is string => !!v))]

/** The delivery waits not in, or in today, as loads. */
async function readWaitLoads(today: string): Promise<DeliveryLoad[]> {
  const waits = await paged<WaitLite>('read the delivery waits', (from, to) =>
    supabase
      .from('gc_schedule_waits')
      .select('id, project_id, kind, title, who, package_id, asked_on, expected_on, shipped_on, done_on')
      .eq('kind', 'delivery')
      .or(`done_on.is.null,done_on.eq.${today}`)
      .order('id')
      .range(from, to),
  )
  if (waits.length === 0) return []
  const projectIds = ids(waits.map((w) => w.project_id))
  const [holds, gcProjects, projects] = await Promise.all([
    pagedIn('read what the deliveries hold', waits.map((w) => w.id), (chunk, from, to) => supabase.from('gc_schedule_wait_holds').select('wait_id, activity_id').in('wait_id', chunk).order('wait_id').order('activity_id').range(from, to)),
    pagedIn('read the GC projects', projectIds, (chunk, from, to) => supabase.from('gc_projects').select('project_id, billing_job_id, closed_on, lost_on').in('project_id', chunk).order('project_id').range(from, to)),
    pagedIn('read the projects’ names', projectIds, (chunk, from, to) => supabase.from('projects').select('id, name').in('id', chunk).order('id').range(from, to)),
  ])
  const bars = await pagedIn<BarLite>('read the held work', holds.map((h) => h.activity_id), (chunk, from, to) => supabase.from('gc_schedule_activities').select('id, start, label, kind, package_id').in('id', chunk).order('id').range(from, to))
  // A trade's bar has no label of its own: its id is the scope item's, or the schedule of values line's.
  const unnamed = barsToName(bars)
  const lineIds = unnamed.map((b) => b.id)
  const [packages, scope, sow] = await Promise.all([
    pagedIn('read the trades', ids(unnamed.map((b) => b.package_id)), (chunk, from, to) => supabase.from('gc_trade_packages').select('id, trade').in('id', chunk).order('id').range(from, to)),
    pagedIn('read the scope lines', lineIds, (chunk, from, to) => supabase.from('gc_scope_items').select('id, label').in('id', chunk).order('id').range(from, to)),
    pagedIn('read the schedule of values lines', lineIds, (chunk, from, to) => supabase.from('gc_sow_lines').select('id, label').in('id', chunk).order('id').range(from, to)),
  ])
  return waitLoads({
    waits,
    holds,
    bars,
    gcProjects,
    projects,
    names: { trades: new Map(packages.map((p) => [p.id, p.trade])), lines: new Map([...scope, ...sow].map((l) => [l.id, l.label])) },
  })
}

/** The procurement log's ordered lines not delivered, or delivered today, as loads. */
async function readOrderLoads(today: string, housesRead: Promise<HouseLite[]>, showOrders: boolean): Promise<DeliveryLoad[]> {
  const lines = await paged<OrderLineLite>('read the ordered lines', (from, to) =>
    supabase
      .from('bid_procurement_items')
      .select('id, bid_id, label, tag, part_key, po_ref, purchase_order_id, stage, ordered_on, expected_on, delivered_on, sort_order, created_at')
      .not('ordered_on', 'is', null)
      .or(`delivered_on.is.null,delivered_on.eq.${today}`)
      .order('id')
      .range(from, to),
  )
  if (lines.length === 0) return []
  const bidIds = ids(lines.map((l) => l.bid_id))
  const names = showOrders ? readOrderNames(lines) : null
  // A line typed by hand names itself. A tag's or a part's line is named, and its house found, from the bid's submittals.
  const named = lines.filter((l) => !l.label.trim() && (l.tag?.trim() || l.part_key?.trim()))
  const [jobs, revisions, parts] = await Promise.all([
    pagedIn<OrderJobLite>('read the jobs of the orders', bidIds, (chunk, from, to) => supabase.from('jobs_ledger').select('id, bid_id, hcp_number, click_number, job_name, created_at').in('bid_id', chunk).order('id').range(from, to)),
    pagedIn<SubmittalRevLite>('read the submittals', ids(named.map((l) => l.bid_id)), (chunk, from, to) => supabase.from('bid_submittals').select('id, bid_id, rev_number').in('bid_id', chunk).order('id').range(from, to)),
    pagedIn<SubmittalPartLite>('read the ordered parts', ids(named.map((l) => l.part_key?.trim())), (chunk, from, to) => supabase.from('bid_submittal_item_parts').select('id, bid_id, item_id, procure_key, label, supply_house_id, stage').in('procure_key', chunk).order('id').range(from, to)),
  ])
  const jobIds = jobs.map((j) => j.id)
  // A reader who may not open a bid's job still reads the bid: its number and name stand in for the job's (finding 1085).
  const withJob = new Set(jobs.map((j) => j.bid_id))
  const bidsRead = pagedIn<OrderBidLite>('read the bids of the orders', bidIds.filter((id) => !withJob.has(id)), (chunk, from, to) => supabase.from('bids').select('id, bid_number, project_name').in('id', chunk).order('id').range(from, to))
  const [fixtures, windows, items] = await Promise.all([
    pagedIn('read the jobs’ stages', jobIds, (chunk, from, to) => supabase.from('jobs_ledger_fixtures').select('id, job_id, name, stage_kind').in('job_id', chunk).order('id').range(from, to)),
    pagedIn('read the stage windows', jobIds, (chunk, from, to) => supabase.from('job_stage_windows').select('id, job_id, fixture_id, window_start').in('job_id', chunk).order('id').range(from, to)),
    pagedIn<SubmittalItemLite>('read the submittal rows', revisions.map((r) => r.id), (chunk, from, to) =>
      supabase
        .from('bid_submittal_items')
        .select('id, submittal_id, tag, supply_house_id, submitted_manufacturer, submitted_model, submitted_label, specified_manufacturer, specified_model, specified_description')
        .in('submittal_id', chunk)
        .order('id')
        .range(from, to),
    ),
  ])
  const stageDates = new Map<string, StageDates>(jobIds.map((jobId) => [jobId, stageDatesFromJob(fixtures.filter((f) => f.job_id === jobId), windows.filter((w) => w.job_id === jobId))]))
  const loads = orderLoads(lines, { jobs, bids: await bidsRead, stageDates, lines: orderLineFacts(named, { revisions, items, parts, houses: await housesRead }) }, today)
  return names ? withOrderLabels(loads, lines, await names) : loads
}

/** Only linked IDs, under the viewer's own policies. A failed lookup must not hide a delivery. */
async function readOrderNames(lines: OrderLineLite[]) {
  try {
    const rows = await pagedIn<{ id: string; name: string | null }>('read the linked purchase orders', ids(lines.map(l => l.purchase_order_id)),
      (chunk, from, to) => supabase.from('purchase_orders').select('id, name').in('id', chunk).order('id').range(from, to))
    return new Map(rows.map(r => [r.id, r.name?.trim() ?? '']))
  } catch {
    return null
  }
}

/** Each load with the rep the supply houses keep for it: two reads, and none when no load names a house on file. */
async function readReps(loads: ReadonlyArray<DeliveryLoad>, houses: ReadonlyArray<HouseLite>): Promise<DeliveryLoad[]> {
  const { houseIds, jobIds } = repLookups(loads, houses)
  if (houseIds.length === 0) return withReps(loads, { houses, accounts: [], contacts: [] })
  const [accounts, contacts] = await Promise.all([
    pagedIn<HouseAccountLite>('read the jobs’ accounts', jobIds, (chunk, from, to) => supabase.from('job_supply_house_accounts').select('id, job_id, supply_house_id, rep_contact_id').in('job_id', chunk).not('rep_contact_id', 'is', null).order('id').range(from, to)),
    pagedIn<HouseContactLite>('read the reps', houseIds, (chunk, from, to) => supabase.from('supply_house_contacts').select('id, supply_house_id, name, phone, is_default, archived_at').in('supply_house_id', chunk).is('archived_at', null).order('id').range(from, to)),
  ])
  return withReps(loads, { houses, accounts, contacts })
}

/** What the phone's press kept on the loads' jobs: one read, and none when no load has a job on the ledger. */
async function readArrivals(loads: ReadonlyArray<DeliveryLoad>, showOrders: boolean): Promise<OrderReceipt[]> {
  if (!showOrders) return pagedIn<ArrivalRowLite>('read the arrivals', ids(loads.map((l) => l.jobId)), (chunk, from, to) =>
    supabase.from('delivery_arrivals').select('id, source, wait_id, line_ids, arrived_at, arrived_on, answer, missing, by_name').in('job_id', chunk).order('id').range(from, to),
  )
  return pagedIn<OrderReceipt>('read the arrivals', ids(loads.map((l) => l.jobId)), (chunk, from, to) =>
    supabase.from('delivery_arrivals').select('id, source, job_id, wait_id, line_ids, arrived_at, arrived_on, answer, missing, by_name, landed_at, landed_order_id, pending_inventory').in('job_id', chunk).order('id').range(from, to),
  )
}

const isDay = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v)

export const supabaseDeliveryLoadsIo: DeliveryLoadsIo = {
  read: async (today, showOrders = true) => {
    // The day goes into a filter's text, so it is checked to be a day first.
    if (!isDay(today)) throw new Error('The list needs today’s date to read the deliveries.')
    const housesRead = paged<HouseLite>('read the supply houses', (from, to) => supabase.from('supply_houses').select('id, name').order('id').range(from, to))
    const [houses, fromWaits, fromOrders] = await Promise.all([housesRead, readWaitLoads(today), readOrderLoads(today, housesRead, showOrders)])
    const loads = await readReps([...fromWaits, ...fromOrders], houses)
    const arrivals = await readArrivals(loads, showOrders)
    const received = withArrivals(loads, arrivals)
    return showOrders ? withInventoryNotes(received, arrivals) : received
  },
  setDay: async (load, day) => {
    const write = loadDayWrite(load, day)
    if (!write) throw new Error(DELIVERY_NO_WRITE)
    if (write.kind === 'wait') {
      const changed = await withSupabaseRetry(() => supabase.from('gc_schedule_waits').update(waitStepOf('expected', write.on)).eq('project_id', write.projectId).eq('id', write.waitId).select('id'), 'keep the day')
      if ((changed ?? []).length === 0) throw new Error(DELIVERY_WAIT_GONE)
      return
    }
    const changed = await withSupabaseRetry(() => supabase.from('bid_procurement_items').update({ expected_on: write.on }).in('id', write.lineIds).select('id'), 'keep the day')
    if ((changed ?? []).length < write.lineIds.length) throw new Error(DELIVERY_LINES_GONE)
  },
}
