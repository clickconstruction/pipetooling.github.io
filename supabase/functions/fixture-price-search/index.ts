import { refuseArchivedCaller } from '../_shared/refuseArchivedCaller.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { lookup, validModel, manual } from './supplier.ts'

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers })
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers })
  if (req.method !== 'POST') return reply(405, { error: 'POST only' })
  try {
    const { product, version, listing } = await req.json()
    const Authorization = req.headers.get('Authorization')
    if (!Authorization || typeof product !== 'string') return reply(400, { error: 'Choose a product.' })
    const url = Deno.env.get('SUPABASE_URL')!
    const db = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization } } })
    const {
      data: { user },
    } = await db.auth.getUser()
    if (!user) return reply(401, { error: 'Sign in.' })
    const writer = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const blocked = await refuseArchivedCaller(writer, user.id, headers)
    if (blocked) return blocked
    const { data: s } = await db
      .from('bid_specified_products')
      .select('id,bid_id,manufacturer,model,confirmed_at,updated_at')
      .eq('id', product)
      .single()
    if (!s?.confirmed_at || !s.manufacturer || !s.model || !validModel(s.model))
      return reply(400, { error: 'Confirm make and model first.' })
    const { data: b } = await db
      .from('bids')
      .select('id,selected_bid_version_id')
      .eq('id', s.bid_id)
      .eq('estimator_id', user.id)
      .eq('materials_model', 'rough')
      .is('twin_source_bid_id', null)
      .is('bid_date_sent', null)
      .is('outcome', null)
      .is('adopted_into_bid_id', null)
      .is('working_board_archived_at', null)
      .single()
    const { data: actor } = await db
      .from('users')
      .select('role,read_only,archived_at,is_digital_twin')
      .eq('id', user.id)
      .single()
    if (
      !b ||
      b.selected_bid_version_id !== version ||
      !actor ||
      actor.read_only ||
      actor.archived_at ||
      actor.is_digital_twin ||
      !['dev', 'assistant', 'controller', 'master_technician', 'estimator'].includes(actor.role)
    )
      return reply(403, { error: 'Assigned estimator only.' })
    if (version) {
      const { data: v } = await db
        .from('bid_versions')
        .select('owner_user_id')
        .eq('id', version)
        .eq('bid_id', b.id)
        .is('locked_at', null)
        .is('outcome', null)
        .eq('is_alternate', false)
        .single()
      if (!v || (v.owner_user_id && v.owner_user_id !== user.id))
        return reply(403, { error: 'Choose an editable version.' })
    }
    const provided = listing === undefined ? null : manual(listing, s.manufacturer, s.model)
    if (listing !== undefined && !provided)
      return reply(400, { error: 'Check the public product URL and unit price.' })
    const { data: recent, error: readError } = await db
      .from('fixture_price_offers')
      .select('id')
      .eq('product_id', s.id)
      .eq('product_stamp', s.updated_at)
      .filter('version_id', version ? 'eq' : 'is', version ?? 'null')
      .neq('evidence', 'Estimator entry')
      .gt('checked', new Date(Date.now() - 120000).toISOString())
      .limit(1)
    if (readError) return reply(503, { error: 'Offer storage unavailable.' })
    if (!provided && recent?.length) return reply(200, { cached: true, failed: [] })
    const { offers, failed } = provided ? { offers: [provided], failed: [] } : await lookup(s.manufacturer, s.model)
    if (offers.length) {
      // Staging only. Manual evidence is labeled separately. Never fetch a submitted URL.

      const checked = new Date().toISOString()
      const { error } = await writer.from('fixture_price_offers').insert(
        offers.map((o) => ({
          ...o,
          checked,
          bid_id: b.id,
          version_id: version,
          product_id: s.id,
          product_stamp: s.updated_at,
        })),
      )
      if (error) return reply(503, { error: 'Could not save the comparison.' })
    }
    return reply(200, { count: offers.length, failed })
  } catch {
    return reply(503, { error: 'Unable to check suppliers.' })
  }
})
