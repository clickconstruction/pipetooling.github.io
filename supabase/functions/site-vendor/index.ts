import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { estimateLinkSource, sha256Hex } from '../_shared/estimateLinkMisses.ts'
import { sendEmailViaResend } from '../_shared/resendSendEmail.ts'
import { EMAIL_FROM } from '../_shared/emailFrom.ts'
import { mailboxWithName } from '../_shared/mailboxWithName.ts'
import { buildGcTradeEmail, GC_TRADE_EMAIL_FROM_NAME, tradePortalLinkUrl } from '../_shared/gcTradeEmail.ts'
import { TRADE_TEMPLATES } from '../_shared/gcKernels/lib/gc/plans.ts'
import { SITE_ASK_MAX_BODY, siteAskBody } from '../_shared/siteAskDoor.ts'
import { SITE_VENDOR_FAILED, SITE_VENDOR_LINES, SITE_VENDOR_SIGNER, SITE_VENDOR_SUBJECT, SITE_VENDOR_WORDS } from '../_shared/siteVendorGuard.ts'
import { answerSiteVendor, type SiteVendorIo, type SiteVendorLanded } from '../_shared/siteVendorDoor.ts'

/**
 * site-vendor (punch list #499, PR 2): a vendor applies from the company's public site. No sign-in and no code
 * (`verify_jwt = false`): the door is open, so its guard is everything.
 *
 *   POST { company, trade, name, email, phone?, website? }
 *        as JSON, or as a plain form post (application/x-www-form-urlencoded)
 *     → 200 { ok: true, thanks }            the application is kept and its mail went; or the company was on record
 *                                           already; or the hidden box `website` was filled and nothing was written.
 *                                           The same words each time, and never the link.
 *     → 422 { ok: false, code, error }      a person's mistake, in words for the page: noCompany, noTrade, noName,
 *                                           noEmail, badEmail, badPhone, noLinks (a web address inside a name)
 *     → 429 { ok: false, code: 'limited', error }   5 an hour or 20 a day from one address, 60 a day through the door,
 *                                           counted apart from a visitor's asks
 *     → 413, 405, 500                       a body past 20,000 characters, a method that is not POST, a failure or a
 *                                           mail that did not go (a second try mails the link)
 *
 * A kept application is one call to `site_vendor_land` (migration 20261213020500), all of it or none: one company on
 * Trade partners, not vetted yet, with its contact and the moment it applied; that company's portal link; and a row of
 * `site_asks` the limit counts. A company already on record by the same email or phone gets no second company: the
 * address on record is mailed its link again, three times a day at most, and never when the office turned the link
 * off. Nothing in the post chooses a vetting, a link or an id.
 *
 * The mail goes to the address the database hands back and to no other, so a stranger who types a company's phone
 * with their own address is mailed nothing. Its words are fixed (`_shared/siteVendorGuard.ts`): the greeting reads
 * the name on record, and the portal's button carries the link. It is logged as `site_vendor_link`, and its copy is
 * kept as a trade email is, with the link cut to `/t/…`. No line is written on the portal's messages.
 *
 * The address the limit counts is the first hop of `x-forwarded-for`, kept only as its SHA-256. The site's page posts
 * here straight from the vendor's browser, so that address is the vendor's.
 *
 * Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, EMAIL_FROM, APP_ORIGIN.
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

/** The app's own trade words (pick 499-Q): what a vendor typed is kept in the app's spelling when it is one of them. */
const TRADE_WORDS = TRADE_TEMPLATES.map((t) => t.trade)

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  if (req.method !== 'POST') return json({ ok: false, code: 'method', error: SITE_VENDOR_FAILED }, 405)
  try {
    const address = estimateLinkSource(req.headers)
    if (burst(address, Date.now())) {
      console.log(JSON.stringify({ event: 'site_vendor', outcome: 'burst' }))
      return json({ ok: false, code: 'limited', error: SITE_VENDOR_WORDS.limited }, 429)
    }
    // A body that says it is far too long is refused unread; four bytes is the most one character weighs.
    const declared = Number(req.headers.get('content-length') ?? '0')
    if (declared > SITE_ASK_MAX_BODY * 4) return json({ ok: false, code: 'tooLong', error: SITE_VENDOR_FAILED }, 413)
    const raw = await req.text()
    if (raw.length > SITE_ASK_MAX_BODY) return json({ ok: false, code: 'tooLong', error: SITE_VENDOR_FAILED }, 413)

    // Made only when a post passed the hidden box and the shape, so a refusal opens no connection at all.
    const admin = () => createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')

    const io: SiteVendorIo = {
      async counts(addressHash) {
        const db = admin()
        const now = Date.now()
        const dayAgo = new Date(now - 86_400_000).toISOString()
        const hourAgo = new Date(now - 3_600_000).toISOString()
        const count = () => db.from('site_asks').select('id', { count: 'exact', head: true }).eq('door', 'vendor')
        const [hour, day, door] = await Promise.all([
          count().eq('address_hash', addressHash).gte('asked_at', hourAgo),
          count().eq('address_hash', addressHash).gte('asked_at', dayAgo),
          count().gte('asked_at', dayAgo),
        ])
        const failed = hour.error ?? day.error ?? door.error
        if (failed) {
          console.error('site-vendor: the count did not read', JSON.stringify(failed))
          throw new Error('count')
        }
        return { lastHour: hour.count ?? 0, lastDay: day.count ?? 0, doorLastDay: door.count ?? 0 }
      },
      async land(l): Promise<SiteVendorLanded> {
        const { data, error } = await admin().rpc('site_vendor_land', {
          p_address_hash: l.addressHash,
          p_per_hour: l.perHour,
          p_per_day: l.perDay,
          p_door_per_day: l.doorPerDay,
          p_again_per_day: l.againPerDay,
          p_company: l.company,
          p_trade: l.trade,
          p_name: l.name,
          p_email: l.email,
          p_phone: l.phone ?? '',
        })
        if (error) {
          console.error('site-vendor: the application did not land', JSON.stringify(error))
          throw new Error('land')
        }
        const d = (data ?? {}) as Record<string, unknown>
        const to = text(d.send_to).trim()
        const token = text(d.token).trim()
        return {
          limited: d.limited === true,
          existing: d.existing === true,
          mail: to && token ? { to, token, companyId: text(d.company_id), company: text(d.company_name), contactName: text(d.contact_name) } : null,
        }
      },
      async send(mail) {
        const resendApiKey = Deno.env.get('RESEND_API_KEY')
        if (!resendApiKey) {
          console.error('site-vendor: RESEND_API_KEY is not set')
          return false
        }
        const origin = (Deno.env.get('APP_ORIGIN') ?? 'https://clicktooling.com').replace(/\/$/, '')
        const email = buildGcTradeEmail({
          lang: 'en',
          recipients: mail.contactName.trim() ? [mail.contactName] : [],
          company: mail.company,
          subject: SITE_VENDOR_SUBJECT,
          lines: [...SITE_VENDOR_LINES],
          linkUrl: tradePortalLinkUrl(origin, mail.token),
          signer: SITE_VENDOR_SIGNER,
          gc: GC_TRADE_EMAIL_FROM_NAME,
        })
        const sent = await sendEmailViaResend(mail.to, email.subject, email.text, email.html, resendApiKey, {
          from: mailboxWithName(GC_TRADE_EMAIL_FROM_NAME, EMAIL_FROM),
          emailType: 'site_vendor_link',
          // Mail that leaves the company keeps a copy (docs/SENT_COPIES.md). The kind is the trade email's, so the kept page
          // shows `/t/…` and never the link.
          file: { kind: 'gc_trade_email', title: email.subject, recipientName: mail.company, source: { table: 'gc_companies', id: mail.companyId } },
        })
        // The reason, never the address or the link.
        if (!sent.success) console.error('site-vendor: the mail did not go', sent.error ?? 'the mail service said no')
        return sent.success
      },
    }

    const answer = await answerSiteVendor(siteAskBody(req.headers.get('content-type'), raw), await sha256Hex(address), io, TRADE_WORDS)
    console.log(JSON.stringify({ event: 'site_vendor', outcome: answer.outcome }))
    return json(answer.body, answer.status)
  } catch (e) {
    console.error('site-vendor failed', e)
    return json({ ok: false, code: 'failed', error: SITE_VENDOR_FAILED }, 500)
  }
})
