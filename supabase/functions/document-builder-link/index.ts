import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  DOCUMENT_BUILDER_LINK_OPENS_SHOWN as OPENS_SHOWN,
  DOCUMENT_BUILDER_LINK_WORDS as WORDS,
  documentBuilderLinkCodeFrom,
  documentBuilderLinkDevice,
  documentBuilderLinkEndedWhy,
  documentBuilderLinkOpen,
  documentBuilderLinkOpenRow,
  type DocumentBuilderLinkAnswer,
  type DocumentBuilderLinkOpen,
  type DocumentBuilderLinkState,
} from '../_shared/documentBuilderLink.ts'
import { clientIpFromEdgeRequest } from '../_shared/clientIpFromEdgeRequest.ts'
import {
  DOCUMENT_BUILDER_LINK_OPENS_READ as OPENS_READ,
  DOCUMENT_BUILDER_LINK_TRIES_KEPT as TRIES_KEPT,
  documentBuilderLinkTryRow,
  documentBuilderLinkVisitRow,
  documentBuilderLinkVisits,
  groupDocumentBuilderLinkVisitors,
  type DocumentBuilderLinkAlso,
  type DocumentBuilderLinkOpenRead,
  type DocumentBuilderLinkTries,
  type DocumentBuilderLinkVisits,
} from '../_shared/documentBuilderLinkVisitors.ts'
import {
  DOCUMENT_BUILDER_LINK_COLUMNS as LINK_COLUMNS,
  documentBuilderLinkCodeOfRow as codeOfRow,
  documentBuilderSha256 as sha256,
  mintDocumentBuilderLink,
  type DocumentBuilderLinkRow as LinkRow,
} from '../_shared/documentBuilderLinkCode.ts'
import { documentBuilderCaller } from '../_shared/documentBuilderCaller.ts'
import { publicViewDecision } from '../_shared/publicViewCounting.ts'

/**
 * document-builder-link (punch list #404, steps 4 and 8): the Document builder's link. A link is a second way in to a
 * published sheet, or to a published builder, for someone with no page of their own: a sub's insurance agent, say. It
 * opens with no login. `verify_jwt = false`: the page it answers has no session, and the dev's own actions check the
 * caller here.
 *
 * Only the SHA-256 of a link's code is kept (`document_builder_links.code_hash`). The row also keeps a random nonce.
 * The code is made again from the row and a secret this side holds (`_shared/documentBuilderLinkCode.ts`), so the
 * function can hand the same link to a dev who opens the tab on another day, and the database alone cannot.
 *
 *   POST { action: 'open', code, device?, visitor? } → { kind: 'sheet', revision, sheet, job } | { kind: 'builder', revision, builder, contents }
 *       No login. What the link opens, as published: never a draft. A wrong code, a link switched off and a link a
 *       new one replaced all answer the same 404 { error: 'gone', words }. A link to something with nothing
 *       published answers 404 { error: 'nothing', words }. An open by someone outside is counted on the link; a
 *       signed-in teammate's and a preview are not. `visitor` is the mark the page keeps in the browser: kept with
 *       the open of someone outside, so the same visitor reads as one (punch list #416, part 4). A try by someone
 *       outside at a link that is off answers the same 404 and is kept as a try (part 5).
 *   POST { action: 'desk.state', builderKey, sheetId? } → { link: { on: true, code, madeAt, opened, lastOpenedAt } | { on: false } }
 *       Each also carries `opens`, `opensTotal` and, since part 4, `visits`: the opens grouped into visitors, with
 *       the tries at a closed link of the same sheet or builder. A database that does not have the two columns of
 *       20261129054500 yet answers with no `visits`, and the opens as before.
 *   POST { action: 'desk.mint', builderKey, sheetId? }  → { link: { on: true, ... } }   A new link. The old one stops.
 *   POST { action: 'desk.end', builderKey, sheetId? }   → { link: { on: false } }       The link is switched off.
 *       The desk actions are a dev's alone, signed in: 403 for anyone else, for an archived account, for a training
 *       account and for a twin. A link is made only for something that is published: 409 { error } otherwise.
 *
 * Rate limit: 60 calls a minute per client address and 600 across the isolate, in memory, best effort. Nothing is
 * mailed or texted from here.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const PER_IP_PER_MINUTE = 60
const TOTAL_PER_MINUTE = 600
const WINDOW_MS = 60_000
const hits = new Map<string, number[]>()

function rateLimited(ip: string, now: number): boolean {
  let total = 0
  for (const [k, arr] of hits) {
    const kept = arr.filter((t) => now - t < WINDOW_MS)
    if (kept.length === 0) hits.delete(k)
    else {
      hits.set(k, kept)
      total += kept.length
    }
  }
  const mine = hits.get(ip) ?? []
  if (mine.length >= PER_IP_PER_MINUTE || total >= TOTAL_PER_MINUTE) return true
  mine.push(now)
  hits.set(ip, mine)
  return false
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
}

// deno-lint-ignore no-explicit-any
type Admin = any

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const KEY_RE = /^[a-z][a-z0-9-]{0,39}$/

function sheetOf(body: Record<string, unknown>): { builderKey: string; sheetId: string | null } | null {
  const builderKey = typeof body.builderKey === 'string' ? body.builderKey : ''
  if (!KEY_RE.test(builderKey)) return null
  if (body.sheetId == null) return { builderKey, sheetId: null }
  return typeof body.sheetId === 'string' && UUID_RE.test(body.sheetId) ? { builderKey, sheetId: body.sheetId.toLowerCase() } : null
}

/** The newest link of a sheet or a builder: the one that is on, or the last one that ended. */
async function newestLink(admin: Admin, target: { builderKey: string; sheetId: string | null }): Promise<LinkRow | null> {
  let q = admin.from('document_builder_links').select(LINK_COLUMNS).eq('builder_key', target.builderKey)
  q = target.sheetId ? q.eq('sheet_id', target.sheetId) : q.is('sheet_id', null)
  const { data, error } = await q.order('made_at', { ascending: false }).limit(5)
  if (error) throw new Error(`the link: ${error.message}`)
  const rows = (data ?? []) as LinkRow[]
  return rows.find((r) => r.ended_at == null) ?? rows[0] ?? null
}

/**
 * Who opened a link: its newest opens and how many there are in all. An account is named. Someone with no account is
 * kept by where the open came from, the browser and the device. A read that fails says nothing, never a wrong list.
 */
async function opensOf(admin: Admin, linkId: string): Promise<{ opens: DocumentBuilderLinkOpen[]; opensTotal: number }> {
  const { data, error, count } = await admin
    .from('document_builder_link_opens')
    .select('opened_at, viewer, user_id, client_ip, user_agent, device', { count: 'exact' })
    .eq('link_id', linkId)
    .order('opened_at', { ascending: false })
    .limit(OPENS_SHOWN)
  if (error) {
    console.error('document-builder-link opens', error.message)
    return { opens: [], opensTotal: 0 }
  }
  const rows = (data ?? []) as Array<{ opened_at: string; viewer: string; user_id: string | null; client_ip: string | null; user_agent: string | null; device: unknown }>
  const ids = [...new Set(rows.map((r) => r.user_id).filter((id): id is string => id != null))]
  const names = new Map<string, string>()
  if (ids.length > 0) {
    const { data: users } = await admin.from('users').select('id, name').in('id', ids)
    for (const u of (users ?? []) as Array<{ id: string; name: string | null }>) names.set(u.id, (u.name ?? '').trim())
  }
  const opens = rows.map((r): DocumentBuilderLinkOpen => ({
    at: r.opened_at,
    viewer: r.viewer === 'staff' || r.viewer === 'preview' ? r.viewer : 'outside',
    name: r.user_id ? names.get(r.user_id) || null : null,
    ip: r.client_ip,
    agent: r.user_agent,
    device: documentBuilderLinkDevice(r.device),
  }))
  return { opens, opensTotal: typeof count === 'number' ? count : opens.length }
}

/** What else each mark opened: another job's sheet, or a builder, by a link other than this one. Empty when a read fails. */
async function alsoOpened(admin: Admin, linkId: string, marks: ReadonlyArray<string>): Promise<Map<string, DocumentBuilderLinkAlso[]>> {
  const out = new Map<string, DocumentBuilderLinkAlso[]>()
  if (marks.length === 0) return out
  const { data: openRows, error } = await admin.from('document_builder_link_opens').select('visitor, link_id').in('visitor', marks.slice(0, 100)).eq('tried_closed', false).neq('link_id', linkId).limit(500)
  if (error) return out
  const elsewhere = ((openRows ?? []) as Array<{ visitor: string | null; link_id: string }>).filter((r) => r.visitor != null && r.link_id !== linkId)
  const linkIds = [...new Set(elsewhere.map((r) => r.link_id))]
  if (linkIds.length === 0) return out
  const { data: linkRows } = await admin.from('document_builder_links').select('id, builder_key, sheet_id').in('id', linkIds)
  const links = (linkRows ?? []) as Array<{ id: string; builder_key: string; sheet_id: string | null }>
  const sheetIds = [...new Set(links.map((l) => l.sheet_id).filter((id): id is string => id != null))]
  const jobOfSheet = new Map<string, string>()
  if (sheetIds.length > 0) {
    const { data: sheetRows } = await admin.from('document_builder_sheets').select('id, project_id').in('id', sheetIds)
    const sheets = (sheetRows ?? []) as Array<{ id: string; project_id: string }>
    const { data: projectRows } = sheets.length > 0 ? await admin.from('projects').select('id, name').in('id', sheets.map((s) => s.project_id)) : { data: [] }
    const names = new Map(((projectRows ?? []) as Array<{ id: string; name: string | null }>).map((p) => [p.id, (p.name ?? '').trim()]))
    for (const sheet of sheets) jobOfSheet.set(sheet.id, names.get(sheet.project_id) ?? '')
  }
  for (const row of elsewhere) {
    const link = links.find((l) => l.id === row.link_id)
    if (!link) continue
    const also: DocumentBuilderLinkAlso | null = link.sheet_id ? (jobOfSheet.get(link.sheet_id) ? { kind: 'sheet', job: jobOfSheet.get(link.sheet_id) as string } : null) : { kind: 'builder', builder: link.builder_key }
    if (!also) continue
    const list = out.get(row.visitor as string) ?? []
    if (!list.some((a) => JSON.stringify(a) === JSON.stringify(also))) list.push(also)
    out.set(row.visitor as string, list)
  }
  return out
}

/** Tries by someone outside at a closed link of the same sheet or builder. Null when there are none, or a read fails. */
async function triesOf(admin: Admin, row: LinkRow): Promise<DocumentBuilderLinkTries | null> {
  let q = admin.from('document_builder_links').select('id').eq('builder_key', row.builder_key)
  q = row.sheet_id ? q.eq('sheet_id', row.sheet_id) : q.is('sheet_id', null)
  const { data: linkRows, error: linkError } = await q.limit(200)
  if (linkError) return null
  const ids = ((linkRows ?? []) as Array<{ id: string }>).map((l) => l.id)
  if (ids.length === 0) return null
  const { data, error } = await admin.from('document_builder_link_opens').select('opened_at').in('link_id', ids).eq('tried_closed', true).order('opened_at', { ascending: false }).limit(TRIES_KEPT)
  if (error) return null
  const rows = ((data ?? []) as Array<{ opened_at: string }>).filter((r) => typeof r.opened_at === 'string')
  const newest = [...rows].sort((a, b) => b.opened_at.localeCompare(a.opened_at))[0]
  return newest ? { count: rows.length, lastAt: newest.opened_at } : null
}

/**
 * Who opened a link, grouped into visitors (punch list #416, part 4), with the newest opens beside them as before.
 * Null when the read fails, as on a database that does not have the mark's column yet: the caller then reads the
 * opens the old way, and the card lists each open.
 */
async function visitsOf(admin: Admin, row: LinkRow): Promise<{ opens: DocumentBuilderLinkOpen[]; opensTotal: number; visits: DocumentBuilderLinkVisits } | null> {
  const { data, error, count } = await admin
    .from('document_builder_link_opens')
    .select('opened_at, viewer, user_id, client_ip, user_agent, device, visitor', { count: 'exact' })
    .eq('link_id', row.id)
    .eq('tried_closed', false)
    .order('opened_at', { ascending: false })
    .limit(OPENS_READ)
  if (error) return null
  const rows = (data ?? []) as Array<{ opened_at: string; viewer: string; user_id: string | null; client_ip: string | null; user_agent: string | null; device: unknown; visitor: string | null }>
  const ids = [...new Set(rows.map((r) => r.user_id).filter((id): id is string => id != null))]
  const names = new Map<string, string>()
  if (ids.length > 0) {
    const { data: users } = await admin.from('users').select('id, name').in('id', ids)
    for (const u of (users ?? []) as Array<{ id: string; name: string | null }>) names.set(u.id, (u.name ?? '').trim())
  }
  const read = rows.map((r): DocumentBuilderLinkOpenRead => ({
    at: r.opened_at,
    viewer: r.viewer === 'staff' || r.viewer === 'preview' ? r.viewer : 'outside',
    userId: r.user_id,
    name: r.user_id ? names.get(r.user_id) || null : null,
    ip: r.client_ip,
    agent: r.user_agent,
    device: documentBuilderLinkDevice(r.device),
    visitor: r.visitor,
  }))
  const grouped = groupDocumentBuilderLinkVisitors(read)
  const also = await alsoOpened(admin, row.id, [...new Set(grouped.flatMap((v) => v.marks))])
  for (const visitor of grouped) {
    for (const mark of visitor.marks) for (const one of also.get(mark) ?? []) if (!visitor.also.some((a) => JSON.stringify(a) === JSON.stringify(one))) visitor.also.push(one)
  }
  const opensTotal = typeof count === 'number' ? count : read.length
  const opens = read.slice(0, OPENS_SHOWN).map((r): DocumentBuilderLinkOpen => ({ at: r.at, viewer: r.viewer, name: r.name, ip: r.ip, agent: r.agent, device: r.device }))
  return { opens, opensTotal, visits: documentBuilderLinkVisits(grouped, read.length, opensTotal, await triesOf(admin, row)) }
}

/** A link as the tab shows it: on with its address, or off with when and why it ended, each with who opened it. */
async function stateOf(admin: Admin, row: LinkRow | null): Promise<DocumentBuilderLinkState> {
  if (!row) return { on: false }
  const history = (await visitsOf(admin, row)) ?? (await opensOf(admin, row.id))
  if (row.ended_at != null) return { on: false, endedAt: row.ended_at, endedWhy: documentBuilderLinkEndedWhy(row.ended_why), ...history }
  return { on: true, code: await codeOfRow(row), madeAt: row.made_at, opened: row.open_count, lastOpenedAt: row.last_opened_at, ...history }
}

/** What a link opens, as published, or null when nothing is published. Never a draft. */
async function answerOf(admin: Admin, link: { builder_key: string; sheet_id: string | null }): Promise<DocumentBuilderLinkAnswer | null> {
  if (link.sheet_id) {
    const { data, error } = await admin.from('document_builder_sheets').select('revision, published_sheet, project_id').eq('id', link.sheet_id).maybeSingle()
    if (error) throw new Error(`the sheet: ${error.message}`)
    const sheet = data as { revision: number; published_sheet: unknown; project_id: string } | null
    if (!sheet || sheet.revision < 1 || !sheet.published_sheet) return null
    const { data: project } = await admin.from('projects').select('name').eq('id', sheet.project_id).maybeSingle()
    return { kind: 'sheet', revision: sheet.revision, sheet: sheet.published_sheet, job: String((project as { name: string | null } | null)?.name ?? '') }
  }
  const { data, error } = await admin.from('document_builders').select('key, revision, published').eq('key', link.builder_key).maybeSingle()
  if (error) throw new Error(`the builder: ${error.message}`)
  const builder = data as { key: string; revision: number; published: unknown } | null
  if (!builder || builder.revision < 1 || !builder.published) return null
  return { kind: 'builder', revision: builder.revision, builder: builder.key, contents: builder.published }
}

/**
 * A try at a link that is off (punch list #416, part 5): kept, so the office knows someone still holds an old link.
 * Only someone outside is kept, never a teammate's look or a preview. It opens nothing and moves no count, and no
 * failure here changes the answer. A link stops keeping tries once it holds many.
 */
async function keepTry(req: Request, admin: Admin, link: LinkRow, body: Record<string, unknown>): Promise<void> {
  try {
    const view = await publicViewDecision(req, admin, Deno.env.get('SUPABASE_ANON_KEY'))
    if (view.viewer !== 'outside' || view.staffUserId) return
    const { data: tries, error: triesError } = await admin.from('document_builder_link_opens').select('id').eq('link_id', link.id).eq('tried_closed', true).limit(TRIES_KEPT)
    if (triesError || ((tries ?? []) as unknown[]).length >= TRIES_KEPT) return
    const { error } = await admin
      .from('document_builder_link_opens')
      .insert(documentBuilderLinkTryRow({ linkId: link.id, viewer: 'outside', userId: null, ip: clientIpFromEdgeRequest(req), agent: req.headers.get('user-agent'), device: body.device, visitor: body.visitor }))
    if (error) console.error('document-builder-link try row', error.message)
    else console.log(JSON.stringify({ event: 'document_builder_link_try', link: link.id }))
  } catch (e) {
    console.error('document-builder-link try', e)
  }
}

async function open(req: Request, admin: Admin, body: Record<string, unknown>): Promise<Response> {
  const gone = () => json({ error: 'gone', words: WORDS.gone }, 404)
  const code = documentBuilderLinkCodeFrom(body.code)
  if (!code) return gone()
  const { data, error } = await admin.from('document_builder_links').select(LINK_COLUMNS).eq('code_hash', await sha256(code)).maybeSingle()
  if (error) throw new Error(`the link: ${error.message}`)
  const link = data as LinkRow | null
  if (!link) return gone()
  if (!documentBuilderLinkOpen(link)) {
    await keepTry(req, admin, link, body)
    return gone()
  }
  const answer = await answerOf(admin, link)
  if (!answer) return json({ error: 'nothing', words: WORDS.nothing }, 404)

  // An open by someone outside is counted. A signed-in teammate's look and a preview are not.
  const view = await publicViewDecision(req, admin, Deno.env.get('SUPABASE_ANON_KEY'))
  if (view.count) {
    const nowIso = new Date().toISOString()
    const { error: stampError } = await admin
      .from('document_builder_links')
      .update({ opened_at: link.opened_at ?? nowIso, last_opened_at: nowIso, open_count: link.open_count + 1 })
      .eq('id', link.id)
    if (stampError) console.error('document-builder-link open stamp', stampError.message)
  }
  // Every open is kept, with who it was: an account by its id, someone with no account by what the open carried,
  // the browser's mark among it. A database that does not have the mark's column yet keeps the open without it.
  const kept = { linkId: link.id, viewer: view.viewer, userId: view.staffUserId, revision: answer.revision, ip: clientIpFromEdgeRequest(req), agent: req.headers.get('user-agent'), device: body.device }
  const { error: markedError } = await admin.from('document_builder_link_opens').insert(documentBuilderLinkVisitRow({ ...kept, visitor: body.visitor }))
  if (markedError) {
    const { error: openError } = await admin.from('document_builder_link_opens').insert(documentBuilderLinkOpenRow(kept))
    if (openError) console.error('document-builder-link open row', openError.message)
  }
  console.log(JSON.stringify({ event: 'document_builder_link_open', link: link.id, kind: answer.kind, revision: answer.revision, viewer: view.viewer }))
  return json(answer)
}

async function desk(req: Request, admin: Admin, supabaseUrl: string, body: Record<string, unknown>): Promise<Response> {
  const target = sheetOf(body)
  if (!target) return json({ error: WORDS.failed }, 400)
  const caller = await documentBuilderCaller(req, admin, supabaseUrl, corsHeaders, (why) => json({ error: why === 'training' ? WORDS.training : WORDS.notYours }, 403))
  if (caller instanceof Response) return caller
  const nowIso = new Date().toISOString()

  if (body.action === 'desk.state') return json({ link: await stateOf(admin, await newestLink(admin, target)) })

  if (body.action === 'desk.end') {
    let q = admin.from('document_builder_links').update({ ended_at: nowIso, ended_by: caller.userId, ended_why: 'off' }).eq('builder_key', target.builderKey).is('ended_at', null)
    q = target.sheetId ? q.eq('sheet_id', target.sheetId) : q.is('sheet_id', null)
    const { error } = await q
    if (error) throw new Error(`ending the link: ${error.message}`)
    console.log(JSON.stringify({ event: 'document_builder_link_end', builder: target.builderKey, sheet: target.sheetId }))
    return json({ link: await stateOf(admin, await newestLink(admin, target)) })
  }

  // desk.mint. A link opens only what is published, so one is made only once there is something to open.
  const answer = await answerOf(admin, { builder_key: target.builderKey, sheet_id: target.sheetId })
  if (!answer) return json({ error: WORDS.notPublished }, 409)
  // A new link stops the old one.
  const made = await mintDocumentBuilderLink(admin, target, caller.userId)
  console.log(JSON.stringify({ event: 'document_builder_link_mint', link: made.row.id, builder: target.builderKey, sheet: target.sheetId }))
  return json({ link: await stateOf(admin, made.row) })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || req.headers.get('cf-connecting-ip') || 'unknown'
    if (rateLimited(ip, Date.now())) return json({ error: 'Too many requests. Try again in a minute.' }, 429)
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const admin: Admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const parsed: unknown = await req.json().catch(() => null)
    if (!parsed || typeof parsed !== 'object') return json({ error: WORDS.failed }, 400)
    const body = parsed as Record<string, unknown>
    if (body.action === 'open') return await open(req, admin, body)
    if (body.action === 'desk.state' || body.action === 'desk.mint' || body.action === 'desk.end') return await desk(req, admin, supabaseUrl, body)
    return json({ error: WORDS.failed }, 400)
  } catch (e) {
    console.error('document-builder-link failed', e)
    return json({ error: WORDS.failed }, 500)
  }
})
