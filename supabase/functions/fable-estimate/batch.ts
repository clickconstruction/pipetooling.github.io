import { type Book, Hold, model, price, request } from './estimate.ts'

const endpoint = 'https://api.anthropic.com/v1/messages/batches'
function headers(key: string) {
  return { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', 'x-api-key': key }
}
export function receipt(body: string, id: string, book: Book, pages: number) {
  let item
  try {
    item = JSON.parse(body.trim())
  } catch {
    throw new Hold('invalid')
  }
  if (item?.custom_id !== id) throw new Hold('invalid')
  // Store only an allowlisted category. Never expose a raw provider error or parse a truncated answer.
  if (item.result?.type === 'expired') throw new Hold('expired')
  if (item.result?.type === 'canceled') throw new Hold('cancelled')
  if (item.result?.type === 'errored') {
    const code = item.result.error?.error?.type
    if (code === 'invalid_request_error') throw new Hold('request')
    if (code === 'rate_limit_error') throw new Hold('limit')
    if (code === 'authentication_error' || code === 'permission_error') throw new Hold('access')
    throw new Hold('provider')
  }
  const msg = item.result?.message
  if (item.result?.type !== 'succeeded' || msg?.model !== model) throw new Hold('incomplete')
  if (msg.stop_reason === 'max_tokens') throw new Hold('output_limit')
  if (msg.stop_reason === 'refusal') throw new Hold('declined')
  if (msg.stop_reason !== 'end_turn' || !Array.isArray(msg.content)) throw new Hold('incomplete')
  const result = msg.content.find((x: { type: string }) => x.type === 'text')
  if (!result?.text) throw new Hold('invalid')
  try {
    return price(JSON.parse(result.text), book, pages, true)
  } catch (e) {
    if (e instanceof Hold) throw e
    throw new Hold('invalid')
  }
}
export async function submit(key: string, id: string, pdf: Uint8Array, book: Book, pages: number) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: headers(key),
    redirect: 'error',
    signal: AbortSignal.timeout(50000),
    body: batchBody(id, pdf, book, pages),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok)
    throw new Hold(
      res.status === 429
        ? 'limit'
        : /credit balance|billing/i.test(data?.error?.message ?? '')
          ? 'billing'
          : [401, 403, 404].includes(res.status)
            ? 'access'
            : res.status === 400
              ? 'request'
              : 'provider',
    )
  if (!/^msgbatch_[A-Za-z0-9_-]{1,180}$/.test(data?.id ?? '')) throw new Hold('provider')
  return data.id as string
}
export type Pending = { id: string; owner: string; pages: number; handle: string; book: Book }
export async function collect(key: string, job: Pending) {
  if (!/^msgbatch_[A-Za-z0-9_-]{1,180}$/.test(job.handle)) throw new Hold('invalid')
  // Never follow a returned URL with the company key. Transient reads only repeat the poll.
  const url = endpoint + '/' + job.handle
  const read = async (path: string) => {
    const res = await fetch(url + path, {
      headers: headers(key),
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    if (!res.ok) throw new Error('poll')
    return res
  }
  const batch = await (await read('')).json()
  if (batch.id !== job.handle) throw new Hold('invalid')
  if (batch.processing_status !== 'ended') return null
  const data = await (await read('/results')).text()
  return receipt(data, job.id, job.book, job.pages)
}

/** Encode in multiples of three bytes. Keep only the binary PDF and one
 * UTF-8 request buffer in memory, even at the twelve MiB limit. */
export function batchBody(id: string, pdf: Uint8Array, book: Book, pages: number) {
  const enc = new TextEncoder()
  const tag = '__plan_bytes_6d821d8e__'
  const frame = JSON.stringify({ requests: [{ custom_id: id, params: request(tag, book, pages) }] })
  const offset = frame.indexOf(tag)
  if (offset < 0 || frame.lastIndexOf(tag) !== offset) throw new Hold('invalid')
  const prefix = enc.encode(frame.slice(0, offset)),
    suffix = enc.encode(frame.slice(offset + tag.length))
  const out = new Uint8Array(prefix.length + 4 * Math.ceil(pdf.length / 3) + suffix.length)
  out.set(prefix)
  let at = prefix.length
  const block = 3 * 4096
  for (let start = 0; start < pdf.length; start += block) {
    const ascii = btoa(String.fromCharCode(...pdf.subarray(start, start + block)))
    const { written } = enc.encodeInto(ascii, out.subarray(at))
    if (written !== ascii.length) throw new Hold('invalid')
    at += written
  }
  out.set(suffix, at)
  return out
}
export type Probe = { id: string; from: string; until: string; known: string[] | null }
export async function absent(key: string, p: Probe) {
  const since = Date.parse(p.from),
    until = Date.parse(p.until)
  if (
    !Array.isArray(p.known) ||
    !p.known.length ||
    !Number.isFinite(since) ||
    !Number.isFinite(until) ||
    until <= since ||
    until > Date.now()
  )
    return false
  const res = await fetch(endpoint + '?limit=100', {
    headers: headers(key),
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
  })
  if (!res.ok) return false
  const list = await res.json()
  // Require a complete listing and a positive account match. Never access other batches' contents.
  if (list.has_more !== false || !Array.isArray(list.data)) return false
  const ids = new Set(p.known)
  for (const entry of list.data) {
    const at = Date.parse(entry?.created_at)
    if (!Number.isFinite(at) || !entry?.id) return false
    if (at >= since && at <= until && !ids.has(entry.id)) return false
  }
  return p.known.every((id) => list.data.some((entry: { id: string }) => entry.id === id))
}
