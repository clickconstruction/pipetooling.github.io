import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { calendarYmdInAppTzFromIso, todayYmdInAppTz } from '../_shared/appTimeZone.ts'
import { PERMIT_CITY_NAMES } from '../_shared/permitCities.ts'
import { parcelLookupKey, type ParcelFacts } from '../_shared/permitLookup.ts'
import { askCountyForLot, lotAskOf } from '../_shared/permitParcelAsk.ts'
import { APP_SETTINGS_KEY_MAP_DEFAULT_VIEW_V1, APP_SETTINGS_KEY_OFFICE_ADDRESS_V1 } from '../_shared/gcKernels/lib/appSettingsKeys.ts'
import { plainSentence } from '../_shared/gcKernels/lib/valuesInPlace.ts'
import { parsePaySpeedsRpc, type PaySpeedData } from '../_shared/gcKernels/lib/jobs/billedExpectedPay.ts'
import type { AnswerBook, CustomerName } from '../_shared/gcKernels/lib/research/builderAnswers.ts'
import { foldLookups, type BuilderLookup, type LookupCheckRow, type LookupRow } from '../_shared/gcKernels/lib/research/builderLookups.ts'
import { ourBidsSince } from '../_shared/gcKernels/lib/research/ourBids.ts'
import { lossesByKey, type LossTally, type LostBid, type LostVersion } from '../_shared/gcKernels/lib/research/ourLosses.ts'
import { payBook, payRead } from '../_shared/gcKernels/lib/research/howTheyPay.ts'
import type { NameAnswerRow } from '../_shared/gcKernels/lib/research/nameAnswers.ts'
import { LOTS_BUDGET_MS, lotsTally, lotsToAsk, type KeptLot, type LotTarget, type LotsTally } from '../_shared/gcKernels/lib/research/lotsAhead.ts'
import type { BuilderRow } from '../_shared/gcKernels/lib/research/permitBuilders.ts'
import { DEFAULT_VALUE_FLOOR, contactKeys, ymdPlusDays, type ContactHistory, type ResearchPermitRow } from '../_shared/gcKernels/lib/research/permitResearch.ts'
import { sheetFromChanges, type SheetChangeRow } from '../_shared/gcKernels/lib/research/permitSheet.ts'
import { noteDeck, noteTargets, officePointOf, researchNote, runSummary, type NoteDeck, type NoteRow, type NoteTarget, type RunRow } from '../_shared/gcKernels/lib/research/researchNote.ts'

/**
 * Permits, the research note (punch list #464, step 4): each morning after the pull, read every permit
 * that waits on the skim into the skim's own three bands, and write a note for each one in *We want it*,
 * then for each one in *Acceptable* while the run's time lasts. *Likely not a fit* is never read. A note
 * says what the app already holds about the name on the permit, each fact with its source, and what it
 * could not find (`_shared/gcKernels/lib/research/researchNote.ts`, the kernel the browser draws it with).
 *
 * It asks one thing outside the building, before it writes: the county's public record of the lots
 * nobody has opened, *We want it* first, each lot once, so many a run (`lotsAhead.ts`), with the question
 * the card's press asks (`_shared/permitParcelAsk.ts`) and kept where the press keeps it, in
 * `permit_lookups`. No outside service is paid, no model reads anything, and nothing is sent to anyone.
 * A county that does not answer never stops the notes. Why a bid was lost is read as its bucket alone, never the note's
 * free words, which are written for the office. How a name pays is the Collect desk's own pace for the customers it
 * is, or was tied to on Builders. A run is about fifty reads, a row in `permit_lookups` for each lot it
 * asked, and two writes: one row a permit in `permit_research_notes`, replaced each run, and one row in
 * `permit_research_runs`, error and all, with the lots it asked, found and left waiting.
 *
 * Runs from pg_cron at 11:45 UTC (migration *_permit_research_notes), a quarter hour after `permit-pull`.
 * To switch the timer off: `SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'permit-research';`.
 *
 * Auth: `X-Cron-Secret` = CRON_SECRET, or a bearer JWT whose user passes `user_can_research_permits()`.
 * Body: `{ dry_run?: boolean }`. A dry run writes nothing, asks the county nothing, and answers the counts,
 * how many lots a run would ask, and three notes in plain words.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const PAGE = 1000
const KEY_CHUNK = 60
const WRITE_BATCH = 200
/** The second band is started only while this much of the run is left. */
const BUDGET_MS = 100_000
const SECOND_BAND_BY_MS = 60_000
/** One question to a county waits this long at most, and never past the end of the lots' share of the run. */
const COUNTY_ANSWER_MS = 8_000
/** How far back a name's permits are read, the window its profile uses (`BUILDER_PERMIT_DAYS`). */
const BUILDER_PERMIT_DAYS = 365

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

type Answer = { data: unknown; error: { message: string } | null }

/** Every row of a read, a page at a time. Each read ends on a total order, so the pages do not shuffle. */
async function everyRow<T>(page: (from: number, to: number) => PromiseLike<Answer>, doing: string): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw new Error(`Could not ${doing}: ${error.message}`)
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

function chunks<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

/** The permits that wait on a skim in one city: the browser's own read (`loadWaitingPermits`). */
function waitingPermits(admin: SupabaseClient, city: string): Promise<ResearchPermitRow[]> {
  return everyRow<ResearchPermitRow>(
    (from, to) =>
      admin
        .rpc('research_permits_v4', { p_city: city, p_since: '2000-01-01', p_residential: false })
        .is('verdict', null)
        .is('plumber', null)
        .is('plumber_permit_on', null)
        .or(`declared_value.is.null,declared_value.gte.${DEFAULT_VALUE_FLOOR}`)
        .range(from, to),
    'read the permits that wait',
  )
}

async function contactHistory(admin: SupabaseClient, keys: readonly string[]): Promise<Map<string, ContactHistory>> {
  const out = new Map<string, ContactHistory>()
  if (keys.length === 0) return out
  const { data, error } = await admin.rpc('research_contact_history', { p_keys: [...new Set(keys)] })
  if (error) throw new Error(`Could not read our history with the names: ${error.message}`)
  for (const row of (data ?? []) as ContactHistory[]) out.set(row.key, row)
  return out
}

/** Every city's deck as the skim deals it (`loadSkimDecks`). */
async function skimDecks(admin: SupabaseClient, todayYmd: string): Promise<NoteDeck[]> {
  const { data: settings, error } = await admin.from('app_settings').select('key, value_text').in('key', [APP_SETTINGS_KEY_OFFICE_ADDRESS_V1, APP_SETTINGS_KEY_MAP_DEFAULT_VIEW_V1])
  if (error) throw new Error(`Could not read where the office is: ${error.message}`)
  const text = (key: string): string | null => ((settings ?? []) as Array<{ key: string; value_text: string | null }>).find((s) => s.key === key)?.value_text ?? null
  const office = officePointOf(text(APP_SETTINGS_KEY_OFFICE_ADDRESS_V1), text(APP_SETTINGS_KEY_MAP_DEFAULT_VIEW_V1))
  const decks: NoteDeck[] = []
  for (const city of PERMIT_CITY_NAMES) {
    const rows = await waitingPermits(admin, city)
    if (rows.length === 0) continue
    const keys = [...new Set(rows.flatMap((r) => contactKeys(r.contact)))].sort()
    const history = await contactHistory(admin, keys)
    decks.push(noteDeck(city, rows, history, office, todayYmd, DEFAULT_VALUE_FLOOR))
  }
  return decks
}

type Facts = {
  builders: Map<string, BuilderRow>
  losses: Map<string, LossTally>
  pay: PayGround
  permits: Map<string, Array<Pick<ResearchPermitRow, 'plumber' | 'plumber_permit_on'>>>
  lookups: Map<string, BuilderLookup>
  parcels: Map<string, ParcelFacts>
  /** The lots the county was asked for and does not hold. */
  noParcel: Set<string>
}

type LostBidRow = { id: string; project_name: string | null; created_at: string | null; customer_id: string | null; loss_category: string | null; gc: { name: string | null } | null }

/**
 * Every name's lost bids of the last two years, with the bucket each was lost under (`ourLosses.ts`).
 * Three reads for the whole run: the lost bids, their customers' names, and the lost versions that
 * carry a bucket, for a bid lost GC by GC. The read starts a day early, since the kernel cuts by the
 * company calendar's day.
 */
async function lostBids(admin: SupabaseClient, todayYmd: string): Promise<Map<string, LossTally>> {
  const since = ymdPlusDays(ourBidsSince(todayYmd), -1)
  const rows = await everyRow<LostBidRow>(
    (from, to) => admin.from('bids').select('id, project_name, created_at, customer_id, loss_category, gc:bids_gc_builders(name)').eq('outcome', 'lost').or(`created_at.is.null,created_at.gte.${since}`).order('id', { ascending: true }).range(from, to),
    'read the bids we lost',
  )
  if (rows.length === 0) return new Map()

  const names = new Map<string, string>()
  const customerIds = [...new Set(rows.map((r) => r.customer_id).filter((id): id is string => id != null))].sort()
  for (const part of chunks(customerIds, KEY_CHUNK)) {
    const { data, error } = await admin.from('customers').select('id, name').in('id', part)
    if (error) throw new Error(`Could not read who the lost bids were for: ${error.message}`)
    for (const c of (data ?? []) as Array<{ id: string; name: string | null }>) if (c.name) names.set(c.id, c.name)
  }

  const versions = await everyRow<{ bid_id: string; customer_id: string | null; loss_category: string | null }>(
    (from, to) => admin.from('bid_versions').select('bid_id, customer_id, loss_category').eq('outcome', 'lost').not('loss_category', 'is', null).order('id', { ascending: true }).range(from, to),
    'read why each GC was lost',
  )

  const bids: LostBid[] = rows.map((r) => ({
    id: r.id,
    projectName: r.project_name,
    bidOn: r.created_at ? calendarYmdInAppTzFromIso(r.created_at) || null : null,
    customerId: r.customer_id,
    customerName: r.customer_id ? (names.get(r.customer_id) ?? null) : null,
    gcName: r.gc?.name ?? null,
    lossCategory: r.loss_category,
  }))
  const lostVersions: LostVersion[] = versions.map((v) => ({ bidId: v.bid_id, customerId: v.customer_id, lossCategory: v.loss_category }))
  return lossesByKey(bids, lostVersions, todayYmd)
}

/** What *How they pay* is read from: every customer by name with the ties on names, and the Collect desk's pace. */
type PayGround = { book: AnswerBook; paySpeeds: PaySpeedData }

/**
 * The ground for how a name pays (`howTheyPay.ts`), read once for both bands: our customers by name,
 * the answers that tie a name to a customer, and the pace of every billed customer. The pace read
 * answers NULL to a caller it does not know, and that is a failure here, never an empty pace.
 */
async function payGround(admin: SupabaseClient): Promise<PayGround> {
  const customers = await everyRow<{ id: string; name: string | null }>((from, to) => admin.from('customers').select('id, name').order('id', { ascending: true }).range(from, to), 'read the customers')
  const answers = await everyRow<NameAnswerRow>(
    (from, to) => admin.from('builder_customer_answers').select('id, builder_key, customer_id, answer, scope, permit_id, name, answered_by, answered_at').order('answered_at', { ascending: true }).order('id', { ascending: true }).range(from, to),
    'read the answers on names',
  )
  const named: CustomerName[] = customers.filter((c): c is { id: string; name: string } => (c.name ?? '').trim() !== '')
  const { data, error } = await admin.rpc('get_billed_customer_pay_speeds')
  if (error) throw new Error(`Could not read how our payers pay: ${error.message}`)
  const paySpeeds = parsePaySpeedsRpc(data)
  if (!paySpeeds) throw new Error('Could not read how our payers pay: the read answered nothing to this caller.')
  return { book: payBook(answers, named), paySpeeds }
}

const parcelKeyOf = (t: NoteTarget): string | null => parcelLookupKey(t.card.row.city, t.card.row.address)

/** What the app holds about the names and the lots behind a list of permits. */
async function factsFor(admin: SupabaseClient, targets: readonly NoteTarget[], builders: Map<string, BuilderRow>, losses: Map<string, LossTally>, pay: PayGround, todayYmd: string): Promise<Facts> {
  const keys = [...new Set(targets.map((t) => t.card.row.builder_key ?? '').filter((k) => k !== ''))].sort()
  const since = ymdPlusDays(todayYmd, -BUILDER_PERMIT_DAYS)

  // Each name's permits of the last year, as its profile reads them (`loadBuilderStanding`).
  const permits: Facts['permits'] = new Map()
  for (const city of PERMIT_CITY_NAMES) {
    for (const part of chunks(keys, KEY_CHUNK)) {
      const rows = await everyRow<Pick<ResearchPermitRow, 'builder_key' | 'plumber' | 'plumber_permit_on'>>(
        (from, to) => admin.rpc('research_permits_v4', { p_city: city, p_since: since, p_residential: false }).select('builder_key, plumber, plumber_permit_on').in('builder_key', part).range(from, to),
        "read the builders' jobs",
      )
      for (const r of rows) {
        if (!r.builder_key) continue
        const list = permits.get(r.builder_key) ?? []
        permits.set(r.builder_key, list)
        list.push({ plumber: r.plumber, plumber_permit_on: r.plumber_permit_on })
      }
    }
  }

  // What was looked up about each name, and what a person said of it.
  const lookupRows: LookupRow[] = []
  for (const part of chunks(keys, KEY_CHUNK)) {
    lookupRows.push(...(await everyRow<LookupRow>((from, to) => admin.from('builder_lookups').select('*').in('builder_key', part).order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, to), 'read what was looked up')))
  }
  const checks: LookupCheckRow[] = []
  for (const part of chunks(lookupRows.map((r) => r.id), KEY_CHUNK)) {
    checks.push(...(await everyRow<LookupCheckRow>((from, to) => admin.from('builder_lookup_checks').select('*').in('lookup_id', part).order('said_at', { ascending: true }).order('id', { ascending: true }).range(from, to), 'read what was checked')))
  }

  // The county's record of each lot, where a person's press or this run's asking has kept it, and the lots the county does not hold.
  const parcels: Facts['parcels'] = new Map()
  const noParcel: Facts['noParcel'] = new Set()
  const parcelKeys = [...new Set(targets.map(parcelKeyOf).filter((k): k is string => k != null))].sort()
  for (const part of chunks(parcelKeys, KEY_CHUNK)) {
    const { data, error } = await admin.from('permit_lookups').select('lookup_key, found, facts, error').eq('kind', 'parcel').in('lookup_key', part)
    if (error) throw new Error(`Could not read the lots: ${error.message}`)
    for (const row of (data ?? []) as Array<{ lookup_key: string; found: boolean | null; facts: ParcelFacts | null; error: string | null }>) {
      if (row.found === true && row.facts) parcels.set(row.lookup_key, row.facts)
      else if (row.found === false && !row.error) noParcel.add(row.lookup_key)
    }
  }

  return { builders, losses, pay, permits, lookups: foldLookups(lookupRows, checks), parcels, noParcel }
}

function noteRows(targets: readonly NoteTarget[], facts: Facts, todayYmd: string, readAt: string): NoteRow[] {
  return targets.map((t) => {
    const key = t.card.row.builder_key ?? null
    const parcelKey = parcelKeyOf(t)
    const note = researchNote({
      card: t.card,
      todayYmd,
      history: t.ctx.history,
      losses: facts.losses,
      pay: payRead(key ? [key] : contactKeys(t.card.row.contact), facts.pay.book, facts.pay.paySpeeds),
      builder: key ? (facts.builders.get(key) ?? null) : null,
      permits: key ? (facts.permits.get(key) ?? []) : [],
      lookup: key ? (facts.lookups.get(key) ?? null) : null,
      parcel: parcelKey ? (facts.parcels.get(parcelKey) ?? null) : null,
      noParcel: parcelKey != null && facts.noParcel.has(parcelKey),
    })
    return { permit_id: t.card.row.id, builder_key: key, band: t.band, facts: note.facts, could_not_find: note.couldNotFind, line: note.line, read_at: readAt }
  })
}

/**
 * The lots read ahead (`lotsAhead.ts`): ask the county for the lots nobody has opened, first band
 * first, and keep each answer where the card's press keeps it. A dry run only counts. It never
 * throws: what goes wrong here is logged and the notes are written from what is already kept.
 */
async function readLotsAhead(admin: SupabaseClient, targets: readonly NoteTarget[], dryRun: boolean): Promise<LotsTally> {
  const none: LotsTally = { asked: 0, found: 0, waiting: 0 }
  try {
    const list: LotTarget[] = targets.map((t) => ({ permitId: t.card.row.id, key: parcelKeyOf(t) }))
    const keys = [...new Set(list.map((t) => t.key).filter((k): k is string => k != null))].sort()
    const kept = new Map<string, KeptLot>()
    for (const part of chunks(keys, KEY_CHUNK)) {
      const { data, error } = await admin.from('permit_lookups').select('lookup_key, found, error, looked_up_at').eq('kind', 'parcel').in('lookup_key', part)
      if (error) throw new Error(`Could not read which lots are opened: ${error.message}`)
      for (const row of (data ?? []) as Array<{ lookup_key: string; found: boolean | null; error: string | null; looked_up_at: string }>) kept.set(row.lookup_key, { found: row.found === true, error: row.error, lookedUpAt: row.looked_up_at })
    }
    const plan = lotsToAsk(list, kept, Date.now())
    if (dryRun || plan.ask.length === 0) return lotsTally(plan, [])

    const rows = new Map(targets.map((t) => [t.card.row.id, t.card.row]))
    const deadline = Date.now() + LOTS_BUDGET_MS
    // A county that hangs is a failure, asked again tomorrow: no question outlives the lots' share of the run.
    const fetcher = (url: string, init: { headers: Record<string, string> }): Promise<Response> => fetch(url, { ...init, signal: AbortSignal.timeout(Math.max(1_000, Math.min(COUNTY_ANSWER_MS, deadline - Date.now()))) })
    const answers: Array<{ found: boolean; error: string | null }> = []
    for (const lot of plan.ask) {
      if (Date.now() >= deadline) break
      const row = rows.get(lot.permitId)
      if (!row || lot.key == null) continue
      const answer = await askCountyForLot(await lotAskOf(admin, { id: row.id, city: row.city, address: row.address, lat: row.lat, lng: row.lng }, lot.key, 'permit-research'), fetcher)
      // Kept as the press keeps it, with nobody named as the one who looked: a robot asked.
      const { error } = await admin.from('permit_lookups').upsert({ kind: 'parcel', lookup_key: lot.key, query: answer.query, found: answer.found, facts: answer.facts, error: answer.error, looked_up_at: new Date().toISOString(), looked_up_by: null }, { onConflict: 'kind,lookup_key' })
      if (error) {
        console.warn(JSON.stringify({ fn: 'permit-research', lot: error.message }))
        answers.push({ found: false, error: `not kept: ${error.message}` })
      } else answers.push({ found: answer.found, error: answer.error })
    }
    return lotsTally(plan, answers)
  } catch (e) {
    console.warn(JSON.stringify({ fn: 'permit-research', lots: e instanceof Error ? e.message : String(e) }))
    return none
  }
}

async function writeNotes(admin: SupabaseClient, rows: readonly NoteRow[]): Promise<void> {
  for (const batch of chunks(rows, WRITE_BATCH)) {
    const { error } = await admin.from('permit_research_notes').upsert(batch, { onConflict: 'permit_id' })
    if (error) throw new Error(`Could not keep the notes: ${error.message}`)
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const cronSecret = Deno.env.get('CRON_SECRET')
  if (!supabaseUrl || !serviceKey) return jsonResponse({ error: 'The function is missing its keys.' }, 500)

  const given = req.headers.get('x-cron-secret')
  let allowed = Boolean(cronSecret && given === cronSecret)
  if (!allowed) {
    const auth = req.headers.get('authorization') ?? ''
    if (auth.toLowerCase().startsWith('bearer ') && anonKey) {
      const asUser = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: auth } } })
      const { data: ok } = await asUser.rpc('user_can_research_permits')
      allowed = ok === true
    }
  }
  if (!allowed) return jsonResponse({ error: 'Unauthorized' }, 401)

  const body = (await req.json().catch(() => ({}))) as { dry_run?: unknown }
  const dryRun = body?.dry_run === true
  const admin = createClient(supabaseUrl, serviceKey)
  const started = Date.now()
  const readAt = new Date(started).toISOString()
  const todayYmd = todayYmdInAppTz()
  const run: RunRow = { ran_at: readAt, want: 0, want_read: 0, acceptable: 0, acceptable_read: 0, not_fit: 0, ms: 0, error: null, lots_asked: 0, lots_found: 0, lots_waiting: 0 }
  let lots: LotsTally = { asked: 0, found: 0, waiting: 0 }
  const sample: Array<{ permit: string; band: string; line: string; facts: string[]; couldNotFind: string[] }> = []

  try {
    // The sheet as the office has changed it, then every city's deck read against it.
    const changes = await everyRow<SheetChangeRow>(
      (from, to) => admin.from('permit_sheet_changes').select('id, key, value, previous, undoes, changed_by, changed_at').order('changed_at', { ascending: false }).order('id', { ascending: false }).range(from, to),
      'read the sheet of what we want',
    )
    const targets = noteTargets(await skimDecks(admin, todayYmd), sheetFromChanges(changes))
    run.want = targets.want.length
    run.acceptable = targets.acceptable.length
    run.not_fit = targets.notFit

    // The lots nobody has opened, asked at the county before anything is written, so this morning's note says the lot.
    lots = await readLotsAhead(admin, [...targets.want, ...targets.acceptable], dryRun)
    run.lots_asked = lots.asked
    run.lots_found = lots.found
    run.lots_waiting = lots.waiting
    // The notes' own clock starts here: the time spent at the county is not taken from the second band.
    const notesStarted = Date.now()

    // Every name's row on Builders over every city, read once for both bands.
    const builderRows = await everyRow<BuilderRow>((from, to) => admin.rpc('research_builders_v2', { p_cities: [...PERMIT_CITY_NAMES] }).range(from, to), 'read the builders')
    const builders = new Map(builderRows.map((b) => [b.key, b]))

    // Why each name's lost bids were lost, read once for both bands.
    const losses = await lostBids(admin, todayYmd)

    // How our payers pay, and which customers a name is tied to, read once for both bands.
    const pay = await payGround(admin)

    // The first band whole, then the second while the run's time lasts.
    for (const band of ['want', 'acceptable'] as const) {
      const list = targets[band]
      if (list.length === 0) continue
      if (band === 'acceptable' && Date.now() - notesStarted > SECOND_BAND_BY_MS) break
      if (Date.now() - notesStarted > BUDGET_MS) break
      const rows = noteRows(list, await factsFor(admin, list, builders, losses, pay, todayYmd), todayYmd, readAt)
      if (!dryRun) await writeNotes(admin, rows)
      if (band === 'want') run.want_read = rows.length
      else run.acceptable_read = rows.length
      for (const row of rows.slice(0, Math.max(0, 3 - sample.length))) {
        sample.push({ permit: row.permit_id, band: row.band, line: row.line, facts: row.facts.map((f) => `${f.key}: ${plainSentence(f.words)} (${f.source})`), couldNotFind: row.could_not_find })
      }
    }
  } catch (e) {
    run.error = e instanceof Error ? e.message : String(e)
  }

  run.ms = Date.now() - started
  if (!dryRun) {
    const { error } = await admin.from('permit_research_runs').insert(run)
    if (error && !run.error) run.error = `Could not keep the run: ${error.message}`
  }
  const lotsSaid = dryRun ? `${lots.waiting} lots would wait at the county, none asked on a dry run.` : `${lots.asked} lots asked at the county, ${lots.found} found, ${lots.waiting} wait.`
  console.log(`[permit-research] ${run.error ? `failed: ${run.error}` : `${runSummary(run)} ${lotsSaid}`} ${run.ms} ms${dryRun ? ' (dry run)' : ''}`)
  return jsonResponse({ ok: run.error == null, dryRun, ...run, summary: run.error ? null : `${runSummary(run)} ${lotsSaid}`, ...(dryRun ? { sample } : {}) }, run.error ? 500 : 200)
})
