import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import type { PermitRow } from '../_shared/permitFeed.ts'
import { feedPasses, feedsToPull, heldPassStarts, issuedReadingRecord, passDayColumns, passStarts, permitCity, PERMIT_CITY_NAMES, type FeedPass, type FeedReader, type KeptIssuedReading, type NewestHeldDays } from '../_shared/permitCities.ts'
import { todayYmdInAppTz } from '../_shared/appTimeZone.ts'
import { builderKeyOf } from '../_shared/permitLookup.ts'
import { fillPoints, idBatches, idOfAny, parcelIdsToAsk, withoutPointColumns, type ParcelPoint, type ParcelPointSource } from '../_shared/permitParcelPoints.ts'
import { SCOREBOARD_ISSUER_KEY, SCOREBOARD_OUR_NAMES_KEY, ourKeysFromSettings, scoreboardMonthRow, scoreboardMonthSince } from '../_shared/scoreboardMonth.ts'

/**
 * Research (punch list #292, v2.6782): pull a city's permits into `permits`. Each city's feeds
 * are readers in `_shared/permitCities.ts` (San Antonio's two CKAN datastores, Austin's Socrata
 * dataset, a map layer each for New Braunfels, San Marcos and Seguin): the kept building kinds and the plumbing permits since ten days before the newest row
 * held (75 days back on a feed's first run), paged oldest first, upserted on (city, source,
 * number, type) so a re-read changes nothing. Each feed's run lands in `permit_pulls`, error and
 * all. Runs nightly from pg_cron (migration 20261109070000, 11:30 UTC) over every city, and on
 * demand from Pull now for the city on screen, as a signed-in researcher.
 *
 * A feed of applications that says when each permit was issued (`issuedPageUrl`, San Antonio's) is
 * read a second time in the same run, by that issued day (`feedPasses`, punch list #405). An
 * application is filed on one day and takes its permit's day weeks later, long after the first
 * reading stopped going back to its filing day: read once, it said it still waited for ever, and
 * Market's clock lost it. The second reading starts thirty days before the newest issued day held
 * on that feed's rows, and its day is `issuedSince` in the feed's answer. Every reading's start is
 * worked out before the feed's first row is written (`passStarts`, v2.8328): the first reading
 * writes fresh issued days, and a start counted back from those skipped the permits dated before it.
 * The second reading also keeps its own start on `permit_pulls` (`issued_since`, `issued_whole`,
 * v2.8402): while the newest kept one did not read to its end, the next starts no later than it
 * (`heldPassStarts`), so a month of failed second readings cannot walk past what was issued meanwhile.
 *
 * Auth: `X-Cron-Secret` = CRON_SECRET, or a bearer JWT whose user passes
 * `user_can_research_permits()`. Body: `{ city?: string, since?: 'YYYY-MM-DD', until?: 'YYYY-MM-DD', dry_run?: boolean }`.
 * With no city every city is pulled in the list's order; a feed the time budget cuts short says so
 * and the next run carries on.
 *
 * With `city`, `since` and `until` together the run is a read back as history (punch list #307):
 * only the days from `since` up to, not including, `until`; every row lands flagged `backfilled`,
 * so it counts for a builder and a bid's site and never sits on the skim; and a row already held
 * is left exactly as it is. It needs migration *_permit_history and refuses to run without it,
 * and it runs only for a city whose feeds can be read up to a day (`pageUrlBefore`).
 *
 * A feed with `fillPoints` (Austin, punch list #310) has its rows that came without a point asked
 * of the parcel layer their id belongs to (Travis County's, or Williamson's for the part of
 * Austin over the county line), a page at a time, before the upsert: the
 * upsert writes the point on every read, so a point filled anywhere else is wiped the next night.
 * A layer that does not answer never stops the pull: its rows land without their point columns,
 * so a point filled earlier stands, and the feed's `points` in the answer says why.
 *
 * The Scoreboard's row of the month (punch list #466 step 4, v2.9434): after the feeds are read and the
 * keys are set, a run that is no dry run and no read back counts our place among the plumbers of every
 * city, by every plumbing permit over twelve months, and writes it on `scoreboard_months` under the month
 * the day is in (`_shared/scoreboardMonth.ts`, over `scoreboard_permits`, the page's own read). The row is
 * written over each morning, so a finished month keeps its last morning's count. A count that fails, or
 * that counts no permit at all, writes nothing and never fails the pull: `scoreboard` in the answer says why.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const PAGE = 2000
const MAX_PAGES_PER_FEED = 12
const UPSERT_BATCH = 500
const BUDGET_MS = 110_000
// The builder-key pass over rows already held: this many rows a round, this many rounds a run.
const KEY_BATCH = 500
const KEY_ROUNDS = 12
// One request to a parcel layer; past this it counts as no answer.
const POINT_TIMEOUT_MS = 20_000

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

/** A feed's points from the parcel layer: ids answered, rows that took a point, rows left as held because the layer did not answer. */
type PointOutcome = { asked: number; filled: number; held: number; error: string | null }
/** `issuedSince` is the day the second reading, by issued day, started from, on a feed that has one. */
type FeedOutcome = { source: string; since: string; issuedSince?: string; seen: number; kept: number; pages: number; error: string | null; points?: PointOutcome }

/** The points of a list of parcels, posted as a form. Throws when the layer refused, sent a page that is not JSON, or took too long. */
async function askPoints(source: ParcelPointSource, ids: readonly string[]): Promise<Map<string, ParcelPoint>> {
  const res = await fetch(source.queryUrl, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: source.query(ids).toString(),
    signal: AbortSignal.timeout(POINT_TIMEOUT_MS),
  })
  const body = await res.json().catch(() => null)
  if (body == null) throw new Error(`the parcel layer answered ${res.status} with no rows`)
  return source.pointsOf(body)
}

/** The newest day one feed's rows hold in a day column, null when they hold none. Read before the feed's first page is written (`passStarts`). */
async function newestHeldDay(admin: SupabaseClient, source: string, column: FeedPass['dayColumn']): Promise<string | null> {
  const { data } = await admin.from('permits').select(column).eq('source', source).not(column, 'is', null).order(column, { ascending: false }).limit(1).maybeSingle()
  return (data as Record<string, string | null> | null)?.[column] ?? null
}

/**
 * The newest kept word on a feed's second reading (`permit_pulls.issued_since`, `issued_whole`, v2.8402).
 * Deployed ahead of migration *_permit_pulls_issued_reading there is no column: nothing is kept yet.
 */
async function keptIssuedReading(admin: SupabaseClient, source: string): Promise<KeptIssuedReading | null> {
  const { data, error } = await admin.from('permit_pulls').select('issued_since, issued_whole').eq('source', source).not('issued_whole', 'is', null).order('ran_at', { ascending: false }).limit(1).maybeSingle()
  if (error || !data) return null
  const row = data as { issued_since: string | null; issued_whole: boolean | null }
  return { issuedSince: row.issued_since, issuedWhole: row.issued_whole }
}

async function readPage(feed: FeedReader, pass: FeedPass, since: string, size: number, offset: number, until: string | null): Promise<Record<string, unknown>[]> {
  const url = until && feed.pageUrlBefore ? feed.pageUrlBefore(since, until, size, offset) : pass.pageUrl(since, size, offset)
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  const body = await res.json().catch(() => null)
  // A door that refuses a read says why in its body; its words beat the bare status.
  if (!res.ok && body == null) throw new Error(`the feed answered ${res.status}`)
  return feed.recordsOf(body)
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const cronSecret = Deno.env.get('CRON_SECRET')

  let body: { city?: unknown; since?: unknown; until?: unknown; dry_run?: unknown } = {}
  try {
    body = (await req.json()) ?? {}
  } catch {
    body = {}
  }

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

  const askedCity = typeof body.city === 'string' && body.city.trim() ? body.city.trim() : null
  if (askedCity && !permitCity(askedCity)) return jsonResponse({ error: `No feed is set up for ${askedCity}. The cities are ${PERMIT_CITY_NAMES.join(', ')}.` }, 400)

  const admin = createClient(supabaseUrl, serviceKey)
  const dryRun = body.dry_run === true
  const sinceOverride = typeof body.since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.since) ? body.since : null
  // A read back as history: one city, a window with both ends, each row flagged, nothing already held touched.
  const until = typeof body.until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.until) ? body.until : null
  const history = until != null
  if (history) {
    if (!sinceOverride || sinceOverride >= until) return jsonResponse({ error: 'A read back needs since before until.' }, 400)
    if (!askedCity) return jsonResponse({ error: 'A read back needs its city.' }, 400)
    if (feedsToPull(askedCity).some((f) => !f.pageUrlBefore)) return jsonResponse({ error: `No read back is set up for ${askedCity} yet.` }, 400)
  }
  const today = todayYmdInAppTz()
  const started = Date.now()
  const outcomes: FeedOutcome[] = []

  for (const feed of feedsToPull(askedCity)) {
    const outcome: FeedOutcome = { source: feed.source, since: '', seen: 0, kept: 0, pages: 0, error: null }
    outcomes.push(outcome)
    // The second reading's start and whether it read to its end, kept on the run's row (v2.8402).
    let issued: { passes: FeedPass[]; starts: string[] } | null = null
    let issuedWhole = false
    try {
      // The parcel layers that refused a read in this run: one refusal ends the asking of that layer, so a layer that is down does not spend the time budget.
      const refused = new Set<ParcelPointSource>()
      const passes = feedPasses(feed, history)
      // Every reading's start is worked out here, before a row is written: the first reading upserts
      // the issued days the second counts back from (punch list #405, v2.8328).
      const newestHeld: NewestHeldDays = {}
      if (!sinceOverride) {
        for (const col of passDayColumns(passes)) newestHeld[col] = await newestHeldDay(admin, feed.source, col)
      }
      // The second reading's own kept start holds it back while the last one did not finish (v2.8402).
      const kept = sinceOverride || !passes.some((p) => p.issuedAgain) ? null : await keptIssuedReading(admin, feed.source)
      const starts = heldPassStarts(passes, passStarts(passes, newestHeld, today, sinceOverride), kept, sinceOverride)
      issued = { passes, starts }
      for (const [i, pass] of passes.entries()) {
        // A reading cut short by the time budget ends the feed: the next run carries on.
        if (outcome.error) break
        const since = starts[i]!
        if (pass.issuedAgain) outcome.issuedSince = since
        else outcome.since = since
        let offset = 0
        // A door that hands over fewer rows a page than the pull asks for sets the page.
        const size = Math.min(PAGE, feed.pageSize ?? PAGE)
        for (let page = 0; page < MAX_PAGES_PER_FEED; page++) {
          if (Date.now() - started > BUDGET_MS) {
            outcome.error = 'stopped on the time budget; the next run carries on'
            break
          }
          const records = await readPage(feed, pass, since, size, offset, until)
          outcome.pages++
          outcome.seen += records.length
          const rows: PermitRow[] = []
          for (const r of records) {
            const row = feed.rowOf(r)
            if (row) rows.push(row)
          }
          // One row per key inside the page too: the door can hand the same permit and type twice.
          const byKey = new Map<string, PermitRow>()
          for (const row of rows) {
            const key = `${row.permit_number}\u0000${row.permit_type}`
            const held = byKey.get(key)
            // A door that writes a permit once per person on it says which row to keep; otherwise the later one.
            byKey.set(key, held && feed.prefer ? feed.prefer(held, row) : row)
          }
          const unique = [...byKey.values()]
          // The page's rows as they are written: whole, or without the point columns where the point is not known.
          let writes: Array<Record<string, unknown>[]> = [unique]
          const pointSources = feed.fillPoints ?? []
          if (pointSources.length > 0) {
            const points: PointOutcome = outcome.points ?? { asked: 0, filled: 0, held: 0, error: null }
            outcome.points = points
            const found = new Map<string, ParcelPoint>()
            const unanswered = new Set<string>()
            for (const source of pointSources) {
              for (const batch of idBatches(source, parcelIdsToAsk(source, unique))) {
                if (!refused.has(source)) {
                  try {
                    for (const [id, point] of await askPoints(source, batch)) found.set(id, point)
                    points.asked += batch.length
                    continue
                  } catch (e) {
                    refused.add(source)
                    points.error = points.error ?? (e instanceof Error ? e.message : String(e))
                  }
                }
                for (const id of batch) unanswered.add(id)
              }
            }
            const filled = fillPoints({ idOf: idOfAny(pointSources) }, unique, found, unanswered)
            points.filled += filled.filled
            points.held += filled.unknown.length
            writes = [filled.settled, filled.unknown.map(withoutPointColumns)]
          }
          if (!dryRun) {
            // Each list goes up by itself: one request writes one set of columns.
            const parts = writes.flatMap((list) => Array.from({ length: Math.ceil(list.length / UPSERT_BATCH) }, (_, i) => list.slice(i * UPSERT_BATCH, (i + 1) * UPSERT_BATCH)))
            for (const part of parts) {
              const slice = part.map((row) => ({ ...row, pulled_at: new Date().toISOString(), ...(history ? { backfilled: true } : {}) }))
              // History never rewrites a row already held: it would flip a permit on the skim to backfilled.
              let { error } = await admin.from('permits').upsert(slice, { onConflict: 'city,source,permit_number,permit_type', ignoreDuplicates: history })
              // A read back without its column would land old permits on the skim: it stops instead.
              if (error && history && /backfilled/.test(error.message)) throw new Error('the database change for history is not in yet; nothing was read back')
              // Deployed ahead of migration *_permit_skim, the column is not there yet: the rows still land, without their key.
              if (error && /builder_key/.test(error.message)) {
                const bare = slice.map(({ builder_key: _dropped, ...rest }: Record<string, unknown>) => rest)
                ;({ error } = await admin.from('permits').upsert(bare, { onConflict: 'city,source,permit_number,permit_type', ignoreDuplicates: false }))
              }
              // Deployed ahead of migration *_permit_contact_phone, the same: the rows land without their phone.
              if (error && /contact_phone/.test(error.message)) {
                const bare = slice.map(({ contact_phone: _dropped, ...rest }: Record<string, unknown>) => rest)
                ;({ error } = await admin.from('permits').upsert(bare, { onConflict: 'city,source,permit_number,permit_type', ignoreDuplicates: history }))
              }
              if (error) throw new Error(`the upsert failed: ${error.message}`)
            }
          }
          outcome.kept += unique.length
          if (records.length < size) break
          offset += size
        }
        // Read to its end: no error and no time budget stopped it. The page cap ends a reading as it always did.
        if (pass.issuedAgain && !outcome.error) issuedWhole = true
      }
    } catch (e) {
      outcome.error = e instanceof Error ? e.message : String(e)
    }
    if (!dryRun) {
      const run = {
        source: feed.source,
        city: feed.city,
        since: outcome.since || null,
        rows_seen: outcome.seen,
        rows_kept: outcome.kept,
        error: outcome.error,
      }
      const kept = issued ? issuedReadingRecord(issued.passes, issued.starts, issuedWhole, sinceOverride) : { issued_since: null, issued_whole: null }
      const { error: runError } = await admin.from('permit_pulls').insert({ ...run, ...kept })
      // Deployed ahead of migration *_permit_pulls_issued_reading, the row still lands, without issued_since and issued_whole.
      if (runError && /issued_(since|whole)/.test(runError.message)) await admin.from('permit_pulls').insert(run)
    }
    console.log(JSON.stringify({ fn: 'permit-pull', ...outcome }))
  }

  // The builder's key on the rows the table already held (punch list #302, and since #307 the plumbing
  // permits too): a contact and no key yet, read by id so a row whose name keys to nothing is passed once, not forever.
  const keys = { looked: 0, set: 0, error: null as string | null }
  if (!dryRun) {
    try {
      let after = '00000000-0000-0000-0000-000000000000'
      for (let round = 0; round < KEY_ROUNDS && Date.now() - started < BUDGET_MS; round++) {
        const { data, error } = await admin.from('permits').select('id, contact').is('builder_key', null).not('contact', 'is', null).gt('id', after).order('id').limit(KEY_BATCH)
        if (error) throw new Error(error.message)
        const batch = (data ?? []) as Array<{ id: string; contact: string | null }>
        if (batch.length === 0) break
        after = batch[batch.length - 1]!.id
        keys.looked += batch.length
        const pairs = batch.map((r) => ({ id: r.id, key: builderKeyOf(r.contact) })).filter((p) => p.key)
        if (pairs.length > 0) {
          const { data: n, error: setError } = await admin.rpc('permit_set_builder_keys', { p_pairs: pairs })
          if (setError) throw new Error(setError.message)
          keys.set += typeof n === 'number' ? n : 0
        }
        if (batch.length < KEY_BATCH) break
      }
    } catch (e) {
      // Before the migration is pushed there is no column to fill; the pull itself stands.
      keys.error = e instanceof Error ? e.message : String(e)
    }
    console.log(JSON.stringify({ fn: 'permit-pull', builder_keys: keys }))
  }

  // The Scoreboard's row of the month (punch list #466, step 4): our place by every plumbing permit over twelve
  // months, all cities, whatever city this run pulled. Counted from the page's own read, after the keys above are
  // set, since the read tells a building's applicant from a plumber by them.
  const scoreboard = { kept: false, month: null as string | null, place: null as number | null, plumbers: 0, total: 0, error: null as string | null }
  if (!dryRun && !history) {
    try {
      const { data: settings, error: settingsError } = await admin.from('app_settings').select('key, value_text').in('key', [SCOREBOARD_OUR_NAMES_KEY, SCOREBOARD_ISSUER_KEY])
      if (settingsError) throw new Error(settingsError.message)
      const byKey = new Map(((settings ?? []) as Array<{ key: string; value_text: string | null }>).map((r) => [r.key, r.value_text]))
      const ourKeys = ourKeysFromSettings(byKey.get(SCOREBOARD_OUR_NAMES_KEY), byKey.get(SCOREBOARD_ISSUER_KEY))
      const { data: doc, error: readError } = await admin.rpc('scoreboard_permits', { p_cities: [...PERMIT_CITY_NAMES], p_since: scoreboardMonthSince(today) })
      if (readError) throw new Error(readError.message)
      const row = scoreboardMonthRow(doc, ourKeys, today)
      scoreboard.month = row.month
      scoreboard.place = row.place
      scoreboard.plumbers = row.plumbers
      scoreboard.total = row.total
      // A count of nothing is a read that went wrong, not a morning with no plumbers: the row held stands.
      if (row.total === 0) throw new Error('no plumbing permit was counted, so the row was left as it was')
      const { error: writeError } = await admin.from('scoreboard_months').upsert({ ...row, written_at: new Date().toISOString() }, { onConflict: 'month' })
      if (writeError) throw new Error(writeError.message)
      scoreboard.kept = true
    } catch (e) {
      // Before the migration is pushed there is no table to write; the pull itself stands.
      scoreboard.error = e instanceof Error ? e.message : String(e)
    }
    console.log(JSON.stringify({ fn: 'permit-pull', scoreboard }))
  }

  const failed = outcomes.filter((o) => o.error)
  return jsonResponse({ ok: failed.length === 0, dryRun, history, city: askedCity, feeds: outcomes, builderKeys: keys, scoreboard, ms: Date.now() - started })
})
