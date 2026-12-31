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
  const msg = item.result?.message
  if (
    item.result?.type !== 'succeeded' ||
    msg?.model !== model ||
    msg.stop_reason !== 'end_turn' ||
    !Array.isArray(msg.content)
  )
    throw new Hold('incomplete')
  const result = msg.content.find((x: { type: string }) => x.type === 'text')
  if (!result?.text) throw new Hold('invalid')
  try {
    return price(JSON.parse(result.text), book, pages)
  } catch (e) {
    if (e instanceof Hold) throw e
    throw new Hold('invalid')
  }
}
export async function submit(key: string, id: string, pdf: string, book: Book, pages: number) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: headers(key),
    redirect: 'error',
    signal: AbortSignal.timeout(50000),
    body: JSON.stringify({ requests: [{ custom_id: id, params: request(pdf, book, pages) }] }),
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
