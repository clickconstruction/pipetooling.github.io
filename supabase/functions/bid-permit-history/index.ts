import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'private, no-store',
  'Content-Type': 'application/json',
}

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { headers, status })

// Only reviewed project references live in private configuration. No historical price or outcome
// is stored here. Both the permission check and every bid read run as the caller.
serve(async req => {
  if (req.method === 'OPTIONS') return reply(200)
  if (req.method !== 'POST') return reply(405)
  const authorization = req.headers.get('authorization')
  if (!authorization?.match(/^Bearer \S+$/i)) return reply(401)
  try {
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: allowed, error } = await client.rpc('user_can_research_permits')
    if (error || allowed !== true) return reply(403)
    const rows: { id: string; category: string; work: string; source: string; declared: number; number: string }[] =
      JSON.parse(Deno.env.get('PLUMBING_BENCHMARK_V1') ?? 'null')
    if (!Array.isArray(rows) || !rows.length || rows.length > 300) return reply(503)
    const readable = new Set<string>()
    for (let i = 0; i < rows.length; i += 35) {
      const ids = rows.slice(i, i + 35).map(row => row.id)
      const { data, error: failed } = await client.from('bids').select('id').in('id', ids).is('adopted_into_bid_id', null)
      if (failed || !data) return reply(503)
      for (const bid of data) readable.add(bid.id)
    }
    return reply(200, rows.filter(row => readable.has(row.id)).map(({ id, category, work, source, declared, number }) =>
      ({ id, category, work, source, declared, number })))
  } catch {
    return reply(503)
  }
})
