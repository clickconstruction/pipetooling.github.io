// Invoked by pg_cron only. No caller can supply a mailbox, job, lease or cursor.
import { googleServiceToken } from '../_shared/googleToken.ts'
import { mailDomain, GMAIL_READONLY_SCOPE } from '../_shared/devMcpMailSearch.ts'
import { mailPorts, scanPage, type Watch } from '../_shared/legalMailWatch.ts'

const env = (k: string) => Deno.env.get(k) ?? ''
const rpc = async (p_action: string, p_input: unknown) => {
  const key = env('SUPABASE_SERVICE_ROLE_KEY')
  const response = await fetch(env('SUPABASE_URL') + '/rest/v1/rpc/legal_mail_worker', {
    method: 'POST',
    redirect: 'error',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_action, p_input }),
  })
  if (!response.ok) throw new Error('Worker unavailable')
  return await response.json()
}
async function processOne() {
  const w = (await rpc('lease', {})) as Watch & { id?: string; lease?: string }
  if (!w.id || !w.lease) return false
  const claim = { id: w.id, lease: w.lease }
  try {
    const account = w.source.slice(6)
    const domain = mailDomain(env('GMAIL_IMPERSONATE_USER'))
    if (!domain || !/^[^@\s]+@[^@\s]+$/.test(account) || !account.endsWith('@' + domain))
      throw new Error('Mailbox unavailable')
    const token = await googleServiceToken(env('GOOGLE_SERVICE_ACCOUNT_JSON'), [GMAIL_READONLY_SCOPE], account)
    const batch = await scanPage(
      w,
      mailPorts(token, w, async (refs) => {
        const { known } = await rpc('known', { ...claim, refs, linked: !!w.linked && !w.requested })
        if (!Array.isArray(known)) throw new Error('Access changed')
        return known
      }),
    )
    await rpc('finish', { ...claim, ...batch })
  } catch {
    await rpc('fail', claim)
    console.warn('Mailbox batch held for retry.')
  }
  return true
}
Deno.serve(async (request) => {
  const secret = env('CRON_SECRET')
  if (request.method !== 'POST' || !secret || request.headers.get('X-Cron-Secret') !== secret)
    return new Response(null, { status: 403 })
  const end = Date.now() + 30000
  try {
    for (let i = 0; i < 6 && Date.now() < end; i++) if (!(await processOne())) break
    return new Response(null, { status: 204 })
  } catch {
    return new Response(null, { status: 503 })
  }
})
