import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { PDFDocument } from 'https://esm.sh/pdf-lib@1.17.1'
import { encode as base64 } from 'https://deno.land/std@0.168.0/encoding/base64.ts'
import { REAL_ACCOUNT } from '../_shared/realAccount.ts'
import { refuseArchivedCaller } from '../_shared/refuseArchivedCaller.ts'
import { loadModelKey, type ModelKeyDb } from '../_shared/modelKey.ts'
import { type Book, Hold, model, price, request } from './estimate.ts'
declare const EdgeRuntime: { waitUntil: (p: Promise<unknown>) => void }
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
function reply(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { ...cors, 'Cache-Control': 'no-store' } })
}
async function takeoff(key: string, bytes: Uint8Array, book: Book) {
  let pages = 0
  try {
    pages = (await PDFDocument.load(bytes, { updateMetadata: false })).getPageCount()
  } catch {
    throw new Hold('plans')
  }
  if (pages < 1 || pages > 16) throw new Hold('plans')
  if (!book?.entries?.length || book.entries.length > 3500 || book.miles == null) throw new Hold('unpriced')
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', 'x-api-key': key },
    body: JSON.stringify(request(base64(bytes), book, pages)),
    signal: AbortSignal.timeout(112000),
    redirect: 'error',
  })
  if (!res.ok) {
    const reason = await res.json().catch(() => null)
    // Never echo plan content, raw provider errors or authentication details.
    throw new Hold(
      res.status === 429
        ? 'limit'
        : /credit balance|billing/i.test(reason?.error?.message ?? '')
          ? 'billing'
          : [401, 403, 404].includes(res.status)
            ? 'access'
            : res.status === 400
              ? 'request'
              : 'provider',
    )
  }
  const msg = await res.json()
  if (msg.model !== model || msg.stop_reason !== 'end_turn') throw new Hold('incomplete')
  const result = msg.content.find((x: { type: string }) => x.type === 'text')
  if (!result?.text) throw new Hold('invalid')
  return price(JSON.parse(result.text), book, pages)
}
async function diagnostic(key: string) {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([612, 792])
  page.drawText('ZZ Test - Clinic P101 - plumbing, base schedule', { x: 30, y: 710, size: 17 })
  page.drawText('Provide 3 wall hung lavatories and 2 floor drains, all new.', { x: 30, y: 665, size: 14 })
  page.drawText('Alternate A only: 4 more floor drains. No other work or travel.', { x: 30, y: 635, size: 14 })
  const entries = ['Wall hung lavatory', 'Floor drain', 'Travel & Rentals (per mile from office)'].map((name, i) => ({
    name,
    rate: [450, 425, 1][i],
    id: String(i),
    version: 'demo',
    labor: 2,
  }))
  const result = await takeoff(key, await pdf.save(), { miles: 0, entries })
  return { state: 'tested', model, total: result.total, items: result.items.map((x) => [x.entry, x.qty, x.page]) }
}
async function plans(url: string, bid: string, authorization: string) {
  const res = await fetch(url + '/functions/v1/plan-fetch?bid=' + encodeURIComponent(bid), {
    headers: { authorization },
    redirect: 'error',
    signal: AbortSignal.timeout(25000),
  })
  const max = 12 * 1024 * 1024
  if (
    !res.ok ||
    !res.body ||
    res.headers.has('x-plan-note') ||
    Number(res.headers.get('x-plan-parts') ?? 1) !== 1 ||
    Number(res.headers.get('content-length') ?? 0) > max
  ) {
    await res.body?.cancel()
    throw new Hold('plans')
  }
  const reader = res.body.getReader(),
    buffer = new Uint8Array(max)
  let size = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    if (size + value.byteLength > max) {
      await reader.cancel()
      throw new Hold('plans')
    }
    buffer.set(value, size)
    size += value.byteLength
  }
  const bytes = buffer.subarray(0, size)
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Hold('plans')
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  return { bytes, digest }
}
const reason = (e: unknown) => (e instanceof Hold ? e.message : e instanceof DOMException ? 'timeout' : 'interrupted')
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'Use POST' }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL')!,
      authorization = req.headers.get('Authorization') ?? ''
    if (!authorization.startsWith('Bearer ')) return reply({ error: 'Sign in' }, 401)
    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authorization } },
    })
    const {
      data: { user },
      error,
    } = await client.auth.getUser(authorization.slice(7))
    if (error || !user) return reply({ error: 'Sign in' }, 401)
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const archived = await refuseArchivedCaller(admin, user.id, cors)
    if (archived) return archived
    const { data: who } = await admin
      .from('users')
      .select('role,read_only')
      .match(REAL_ACCOUNT)
      .eq('id', user.id)
      .maybeSingle()
    if (
      !who ||
      who.read_only ||
      !['master_technician', 'dev', 'estimator', 'assistant', 'controller'].includes(who.role)
    )
      return reply({ error: 'Estimating staff only' }, 403)
    const body = await req.json()
    const test = body?.action === 'test' && who.role === 'dev'
    if (
      !test &&
      (!['both', 'add', 'retry'].includes(body?.action) ||
        typeof body.bid !== 'string' ||
        !/^[a-f0-9-]{36}$/i.test(body.bid))
    )
      return reply({ error: 'Invalid request' }, 400)
    const { key } = await loadModelKey(admin as unknown as ModelKeyDb, (k) => Deno.env.get(k), 'anthropic')
    if (!key) return reply({ state: 'held', reason: 'access' })
    if (test) return reply(await diagnostic(key))
    // The user RPC enforces current assignment, visibility, event and request limits.
    const { data: job, error: err } = await client.rpc('fable_bid', {
      p_bid: body.bid,
      p_action: body.action,
      p_event: body.event ?? null,
      p_job: body.job ?? null,
    })
    if (err || !job) return reply({ state: 'held', reason: 'eligibility' })
    if (job.state !== 'claimed') return reply({ state: 'refresh' })
    const work = async () => {
      const args = { p_id: job.id, p_owner: user.id }
      try {
        const { bytes, digest } = await plans(url, job.bid, authorization)
        const { data: book, error: problem } = await admin.rpc('fable_packet', { ...args, p_digest: digest })
        if (problem || !book) throw new Hold('changed')
        const result = await takeoff(key, bytes, book)
        const { error: failed } = await admin.rpc('fable_complete', { ...args, p_result: result, p_problem: null })
        if (failed) throw new Hold('interrupted')
      } catch (e) {
        await admin.rpc('fable_complete', { ...args, p_result: null, p_problem: reason(e) })
      }
    }
    EdgeRuntime.waitUntil(work())
    return reply({ state: 'running' })
  } catch (e) {
    return reply({ state: 'held', reason: reason(e) })
  }
})
