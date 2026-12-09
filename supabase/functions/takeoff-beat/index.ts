import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { bridgeSecretMatches, readTakeoffBeat, takeoffBeatAnswer } from '../_shared/takeoffBeat.ts'

// The takeoff tool's beat (punch list #475, the owner's ask of 2026-12-09, pick 6). The takeoff tool's own server
// calls this once a minute while a person is at work in one of its projects, with the bridge secret both projects
// hold. The time then counts as seen time on the bid that holds the project's link, in the same five-minute buckets
// the Bids page fills. No browser calls it: the secret never reaches one. The rules are in _shared/takeoffBeat.ts
// and in the database function bump_takeoff_tool_activity, which only the service role may call.

const headers = { 'Content-Type': 'application/json' }
const json = (body: unknown, status: number): Response => new Response(JSON.stringify(body), { status, headers })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  try {
    if (!(await bridgeSecretMatches(req.headers.get('X-Bridge-Secret'), Deno.env.get('CT_MANAGE_USER_SECRET')))) {
      return json({ error: 'Forbidden' }, 403)
    }
    const read = readTakeoffBeat(await req.json().catch(() => null))
    if (!read.ok) return json({ error: read.error }, 400)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data, error } = await admin.rpc('bump_takeoff_tool_activity', {
      p_ct_user: read.beat.ctUserId,
      p_tokens: read.beat.tokens,
      p_seconds: read.beat.seconds,
    })
    if (error) {
      console.error(`takeoff-beat: the bump failed: ${error.message}`)
      return json({ error: 'The beat could not be counted.' }, 500)
    }
    return json(takeoffBeatAnswer(data), 200)
  } catch (e) {
    console.error(`takeoff-beat: ${String(e)}`)
    return json({ error: 'The beat could not be counted.' }, 500)
  }
})
