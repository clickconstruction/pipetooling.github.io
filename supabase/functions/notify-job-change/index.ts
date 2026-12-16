// notify-job-change (punch list #494, PR 3): a press of our own that changes a job tells the job's people.
//
// The client calls it after the press is kept, with the kind of change and the record's id: `{ kind, id }`. The
// function reads the record with the service role and writes the words itself (`_shared/jobChangeDoor.ts` over
// `_shared/jobChangeNotify.ts`), so a caller can never push a crew words of their own. It refuses a caller whose role
// does not make that kind of change, and a record that is not in the state the press leaves it in.
//
// Kinds: `change_order_signed`, a signed change order the office just put on a job (**Put on job**);
// `gc_change_order_signed`, the owner's change order the GC desk just recorded as signed; `rfi_answered`, an RFI the
// GC desk just recorded the answer to. The two GC kinds tell the people on the project's Pipeline job. Each job is
// told once of a change: a job already told of it is told nothing again.
//
// One kind tells the office and not the crew: `delivery_short`, a load a person on site just said came short (punch
// list #502, `_shared/deliveryShortTell.ts`). Only the person who pressed may ask, and the office is told once.
//
// The push goes through each person's Push me hours (`_shared/pushHoursSend.ts`), a person who set none reads as
// 6 AM to 8 PM, and everyone the change is for keeps a row of `job_change_receipts`. Answers counts, never a name.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { doorAskOf, doorRoleMay, tellOfChange } from '../_shared/jobChangeDoor.ts'
import { DELIVERY_SHORT_KIND, deliveryShortIdOf, tellOfDeliveryShort } from '../_shared/deliveryShortTell.ts'
import { webPushSender } from '../_shared/webPushSend.ts'
import { refuseArchivedCaller } from '../_shared/refuseArchivedCaller.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  try {
    const authHeader = req.headers.get('Authorization')
    const token = authHeader?.replace(/^Bearer\s+/i, '')
    if (!authHeader || !token) return json({ error: 'Unauthorized' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!serviceRoleKey) return json({ error: 'SUPABASE_SERVICE_ROLE_KEY not configured' }, 500)

    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } })
    const { data: { user }, error: authError } = await userClient.auth.getUser(token)
    if (authError || !user) return json({ error: 'Unauthorized' }, 401)

    const body = await req.json().catch(() => ({}))
    // A load that came short tells the office, not the job's crew, so it has a path of its own beside the door.
    const shortId = (body as { kind?: unknown } | null)?.kind === DELIVERY_SHORT_KIND ? deliveryShortIdOf(body) : null
    if ((body as { kind?: unknown } | null)?.kind === DELIVERY_SHORT_KIND && !shortId) return json({ error: 'id is required' }, 400)
    const ask = shortId ? null : doorAskOf(body)
    if (ask && 'error' in ask) return json({ error: ask.error }, ask.status)

    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
    const archivedRefusal = await refuseArchivedCaller(admin, user?.id, corsHeaders)
    if (archivedRefusal) return archivedRefusal

    if (shortId) {
      // No role makes this ask: it belongs to the person who pressed, and the row says who that was.
      const told = await tellOfDeliveryShort(admin, shortId, user.id, webPushSender(admin, 'notify-job-change'))
      if ('error' in told) return json({ error: told.error }, told.status)
      return json(told)
    }
    if (!ask || 'error' in ask) return json({ error: 'kind is required' }, 400)

    const { data: caller } = await admin.from('users').select('role').eq('id', user.id).maybeSingle()
    if (!doorRoleMay(caller?.role, ask.kind)) return json({ error: 'Your role does not make this change' }, 403)

    const answer = await tellOfChange(admin, ask, user.id, webPushSender(admin, 'notify-job-change'))
    if ('error' in answer) return json({ error: answer.error }, answer.status)
    return json(answer)
  } catch (error) {
    console.error('Error in notify-job-change:', error)
    return json({ error: (error as Error)?.message || 'Internal server error' }, 500)
  }
})
