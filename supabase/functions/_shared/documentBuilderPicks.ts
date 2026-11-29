/**
 * A GC sends their picks from a walked builder (punch list #404, step 10): the write behind the last press on their
 * own page, as the service role, for `submit-portal-request`. The picks are the levels they chose, page by page.
 *
 * The picks set nothing. No paper, no job and no send changes. A row lands in `document_builder_picks`, and the
 * office reads it in the Document builder tab.
 *
 * Every rule is here, where it runs under tests: the page is a contractor's, the send is that page's own customer's
 * and still on their page, the builder is published and lets picks be sent, the picks were made on the revision that
 * is live, the box on the first page was ticked, each topic sits on a stop the builder has, and six an hour from one
 * send. The table holds the shape only.
 *
 * The first half is pure: no Deno, no database.
 */
import { calendarYmdInAppTzFromIso } from './appTimeZone.ts'

export const BUILDER_PICKS_PER_HOUR = 6
/** A walked builder has seven topics today. This is room, and a stop on a body sent by hand. */
export const BUILDER_PICKS_MAX_TOPICS = 60

export const BUILDER_PICKS_WORDS = {
  notThisPage: 'This page cannot send picks. Ask our office for your contractor page.',
  bad: 'Those picks could not be read. Reload the page and try again.',
  gone: 'That builder is no longer on your page.',
  lookOnly: 'This builder is to look at. Nothing is sent from it.',
  changed: 'This builder changed since you opened it. Reload the page to see the new one.',
  tick: 'Tick the box on the first page first.',
  off: 'Pick a level first. A paper that is off has no picks to send.',
  tooMany: 'That is many sends in one hour. Try again later, or call our office.',
  failed: 'We could not send that just now. Try again in a moment.',
} as const

export type BuilderPicks = { off: boolean; basis: string; topics: Record<string, string> }

export type BuilderPicksAsk = { sendId: string; revision: number; settings: unknown; noticeReadAt: string | null }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** What the page sent, read. Null when it is not a send of picks at all. */
export function builderPicksAsk(body: unknown): BuilderPicksAsk | null {
  if (!isObject(body)) return null
  const sendId = typeof body.sendId === 'string' && UUID.test(body.sendId) ? body.sendId.toLowerCase() : null
  const revision = typeof body.revision === 'number' && Number.isInteger(body.revision) && body.revision >= 1 ? body.revision : null
  if (!sendId || revision === null || !isObject(body.settings)) return null
  const at = typeof body.noticeReadAt === 'string' ? Date.parse(body.noticeReadAt) : NaN
  return { sendId, revision, settings: body.settings, noticeReadAt: Number.isFinite(at) ? new Date(at).toISOString() : null }
}

/**
 * The picks held to the builder as published: a basis the builder has, and every one of its topics on one of its
 * stops. A topic in every paper has no Off. A topic the builder does not have is dropped, and the answer keeps the
 * builder's own order. The words of a refusal are for the person at the page.
 */
export function cleanBuilderPicks(published: unknown, settings: unknown): { ok: true; picks: BuilderPicks } | { ok: false; error: string } {
  const bad = { ok: false as const, error: BUILDER_PICKS_WORDS.bad }
  if (!isObject(published) || !isObject(settings)) return bad
  const levels = Array.isArray(published.levels) ? published.levels.map((l) => (isObject(l) && typeof l.id === 'string' ? l.id : '')).filter((id) => id !== '') : []
  const topics = Array.isArray(published.topics) ? published.topics.filter(isObject).filter((t) => typeof t.key === 'string' && t.key !== '') : []
  if (levels.length === 0 || topics.length === 0 || topics.length > BUILDER_PICKS_MAX_TOPICS) return bad
  if (settings.off === true) return { ok: false, error: BUILDER_PICKS_WORDS.off }
  if (settings.off !== false || typeof settings.basis !== 'string' || !levels.includes(settings.basis) || !isObject(settings.topics)) return bad
  const out: Record<string, string> = {}
  for (const topic of topics) {
    const key = topic.key as string
    const stop = settings.topics[key]
    if (typeof stop !== 'string') return bad
    if (stop === 'off' ? topic.inEveryPaper === true : !levels.includes(stop)) return bad
    out[key] = stop
  }
  return { ok: true, picks: { off: false, basis: settings.basis, topics: out } }
}

/** How many of these sends fall inside the hour before `nowMs`. */
export function picksInLastHour(sentAts: ReadonlyArray<string | null | undefined>, nowMs: number): number {
  return sentAts.filter((at) => {
    const t = at ? Date.parse(at) : NaN
    return Number.isFinite(t) && t > nowMs - 3600_000
  }).length
}

// ---------------------------------------------------------------------------------------------------------------
// The write.
// ---------------------------------------------------------------------------------------------------------------

// deno-lint-ignore no-explicit-any
type Admin = any

export interface PortalLinkForPicks {
  id: string
  customer_id: string
  audience: string
}

type Reply = { status: number; json: Record<string, unknown> }
/**
 * A refusal the page can word itself carries a `code`. A public page shows no server sentence it does not know
 * (`src/lib/portal/portalFailure.ts`), so the four a GC can act on are keyed, and the page holds the same words.
 */
export type BuilderPicksCode = 'gone' | 'lookOnly' | 'changed' | 'tooMany'
const refuse = (status: number, error: string, code?: BuilderPicksCode): Reply => ({ status, json: code ? { error, code } : { error } })

/** One send of picks. A refusal is said in words the page shows as they are. */
export async function gcBuilderPicks(admin: Admin, link: PortalLinkForPicks, body: unknown, nowMs: number = Date.now()): Promise<Reply> {
  if (link.audience !== 'gc' && link.audience !== 'all') return refuse(403, BUILDER_PICKS_WORDS.notThisPage)
  const ask = builderPicksAsk(body)
  if (!ask) return refuse(400, BUILDER_PICKS_WORDS.bad)

  // The send is this page's own customer's, a builder's and not a job's sheet, and still on their page.
  const { data: sendRow, error: sendError } = await admin.from('document_builder_sends').select('id, builder_key, customer_id, sheet_id, taken_off_at').eq('id', ask.sendId).maybeSingle()
  if (sendError) {
    console.error('submit-portal-request builder_picks: the send was not read', sendError.message)
    return refuse(500, BUILDER_PICKS_WORDS.failed)
  }
  const send = sendRow as { id: string; builder_key: string; customer_id: string | null; sheet_id: string | null; taken_off_at: string | null } | null
  if (!send || send.customer_id !== link.customer_id || send.sheet_id || send.taken_off_at) return refuse(404, BUILDER_PICKS_WORDS.gone, 'gone')

  const { data: builderRow, error: builderError } = await admin.from('document_builders').select('key, revision, published, gc_picks').eq('key', send.builder_key).maybeSingle()
  if (builderError) {
    // A database before the migration's push has no `gc_picks`, and answers here.
    console.error('submit-portal-request builder_picks: the builder was not read', builderError.message)
    return refuse(500, BUILDER_PICKS_WORDS.failed)
  }
  const builder = builderRow as { key: string; revision: number; published: unknown; gc_picks: boolean | null } | null
  if (!builder || builder.revision < 1 || !builder.published) return refuse(404, BUILDER_PICKS_WORDS.gone, 'gone')
  if (builder.gc_picks !== true) return refuse(403, BUILDER_PICKS_WORDS.lookOnly, 'lookOnly')
  if (ask.revision !== builder.revision) return refuse(409, BUILDER_PICKS_WORDS.changed, 'changed')
  if (!ask.noticeReadAt) return refuse(400, BUILDER_PICKS_WORDS.tick)
  const clean = cleanBuilderPicks(builder.published, ask.settings)
  if (!clean.ok) return refuse(400, clean.error)

  const { data: recentRows, error: recentError } = await admin.from('document_builder_picks').select('sent_at').eq('send_id', send.id).order('sent_at', { ascending: false }).limit(BUILDER_PICKS_PER_HOUR * 4)
  if (recentError) {
    console.error('submit-portal-request builder_picks: the earlier picks were not read', recentError.message)
    return refuse(500, BUILDER_PICKS_WORDS.failed)
  }
  const recent = ((recentRows ?? []) as Array<{ sent_at: string | null }>).map((r) => r.sent_at)
  if (picksInLastHour(recent, nowMs) >= BUILDER_PICKS_PER_HOUR) return refuse(429, BUILDER_PICKS_WORDS.tooMany, 'tooMany')

  const sentAt = new Date(nowMs).toISOString()
  const { error: insertError } = await admin.from('document_builder_picks').insert({ send_id: send.id, revision: builder.revision, settings: clean.picks, notice_read_at: ask.noticeReadAt, sent_at: sentAt }).select('id').single()
  if (insertError) {
    console.error('submit-portal-request builder_picks: the picks were not written', insertError.message)
    return refuse(500, BUILDER_PICKS_WORDS.failed)
  }
  console.log(JSON.stringify({ event: 'portal_builder_picks', customer_id: link.customer_id, send_id: send.id, revision: builder.revision }))
  return { status: 200, json: { ok: true, sentAt, sentOn: calendarYmdInAppTzFromIso(sentAt) } }
}
