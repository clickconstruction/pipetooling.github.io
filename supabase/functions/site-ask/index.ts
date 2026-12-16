import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { estimateLinkSource, sha256Hex } from '../_shared/estimateLinkMisses.ts'
import { SITE_ASK_FAILED, SITE_ASK_WORDS } from '../_shared/siteAskGuard.ts'
import { SITE_ASK_MAX_BODY, answerSiteAsk, siteAskBody, type SiteAskIo } from '../_shared/siteAskDoor.ts'

/**
 * site-ask (punch list #499, PR 1): a visitor's ask from the company's public site. No sign-in and no code
 * (`verify_jwt = false`): the door is open, so its guard is everything.
 *
 *   POST { name, email?, phone?, company?, role?, city?, project_type?, stage?, message, website? }
 *        as JSON, or as a plain form post (application/x-www-form-urlencoded)
 *     → 200 { ok: true, thanks }            the ask is kept, or the hidden box `website` was filled and nothing was
 *     → 422 { ok: false, code, error }      a person's mistake, in words for the page: noName, noReach (neither a
 *                                           phone nor an email), badEmail, badPhone, noWords
 *     → 429 { ok: false, code: 'limited', error }   5 an hour or 20 a day from one address, 60 a day through the door
 *     → 413, 405, 500                       a body past 20,000 characters, a method that is not POST, a failure
 *
 * A kept ask is one call to `site_ask_land` (migration 20261210224500), all of it or none: a row on Prospects owned by
 * the owner's account, read by role on the server, marked *Asked on the site*; its contact, through
 * `contact_for_prospect`; one inbound line on the `portal` channel of its Messages thread, which the New list reads as
 * *Who has it?*; and a row of `site_asks`, which the limit counts. Nothing in the post chooses an owner, a channel, a
 * role or an id: the kernel reads the nine boxes it knows and drops the rest.
 *
 * Every refusal happens before any row is written (`_shared/siteAskDoor.ts`): the hidden box and the shape touch
 * nothing, the limit is a count, and the write counts again under its own lock.
 *
 * The address the limit counts is the first hop of `x-forwarded-for`, kept only as its SHA-256. The site's page posts
 * here straight from the visitor's browser, so that address is the visitor's.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
}

// A burst from one address, before anything is counted in the database: 30 posts a minute, in memory, best effort.
const PER_ADDRESS_PER_MINUTE = 30
const WINDOW_MS = 60_000
const hits = new Map<string, number[]>()

function burst(address: string, now: number): boolean {
  for (const [k, arr] of hits) {
    const kept = arr.filter((t) => now - t < WINDOW_MS)
    if (kept.length === 0) hits.delete(k)
    else hits.set(k, kept)
  }
  const mine = hits.get(address) ?? []
  if (mine.length >= PER_ADDRESS_PER_MINUTE) return true
  mine.push(now)
  hits.set(address, mine)
  return false
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  if (req.method !== 'POST') return json({ ok: false, code: 'method', error: SITE_ASK_FAILED }, 405)
  try {
    const address = estimateLinkSource(req.headers)
    if (burst(address, Date.now())) {
      console.log(JSON.stringify({ event: 'site_ask', outcome: 'burst' }))
      return json({ ok: false, code: 'limited', error: SITE_ASK_WORDS.limited }, 429)
    }
    // A body that says it is far too long is refused unread; four bytes is the most one character weighs.
    const declared = Number(req.headers.get('content-length') ?? '0')
    if (declared > SITE_ASK_MAX_BODY * 4) return json({ ok: false, code: 'tooLong', error: SITE_ASK_FAILED }, 413)
    const raw = await req.text()
    if (raw.length > SITE_ASK_MAX_BODY) return json({ ok: false, code: 'tooLong', error: SITE_ASK_FAILED }, 413)

    const io: SiteAskIo = {
      // Made only when a post passed the hidden box and the shape, so a refusal opens no connection at all.
      async counts(addressHash) {
        const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
        const now = Date.now()
        const dayAgo = new Date(now - 86_400_000).toISOString()
        const hourAgo = new Date(now - 3_600_000).toISOString()
        // Its own door's rows alone: a vendor's applications are counted apart (punch list #499, PR 2).
        const count = () => admin.from('site_asks').select('id', { count: 'exact', head: true }).eq('door', 'ask')
        const [hour, day, door] = await Promise.all([
          count().eq('address_hash', addressHash).gte('asked_at', hourAgo),
          count().eq('address_hash', addressHash).gte('asked_at', dayAgo),
          count().gte('asked_at', dayAgo),
        ])
        const failed = hour.error ?? day.error ?? door.error
        if (failed) {
          console.error('site-ask: the count did not read', JSON.stringify(failed))
          throw new Error('count')
        }
        return { lastHour: hour.count ?? 0, lastDay: day.count ?? 0, doorLastDay: door.count ?? 0 }
      },
      async land(l) {
        const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
        const { data, error } = await admin.rpc('site_ask_land', {
          p_address_hash: l.addressHash,
          p_per_hour: l.perHour,
          p_per_day: l.perDay,
          p_door_per_day: l.doorPerDay,
          p_name: l.name,
          p_email: l.email ?? '',
          p_phone: l.phone ?? '',
          p_city: l.city,
          p_source: l.source,
          p_notes: l.notes,
          p_line: l.line,
        })
        if (error) {
          console.error('site-ask: the ask did not land', JSON.stringify(error))
          throw new Error('land')
        }
        return { limited: (data as { limited?: boolean } | null)?.limited === true }
      },
    }

    const answer = await answerSiteAsk(siteAskBody(req.headers.get('content-type'), raw), await sha256Hex(address), io)
    console.log(JSON.stringify({ event: 'site_ask', outcome: answer.outcome }))
    return json(answer.body, answer.status)
  } catch (e) {
    console.error('site-ask failed', e)
    return json({ ok: false, code: 'failed', error: SITE_ASK_FAILED }, 500)
  }
})
