/**
 * The text door's read (v2.5706, punch list #139 PR 14): the open thread's outbound texts that carry an estimate's
 * link, their tokens hashed as the edge minted them (`acceptLinkTie.ts`), and the estimates those hashes name. The
 * emailed link's hash is on the estimate (`estimates.public_token_hash`); the text's short link
 * `https://my.clickplumbing.com/e/<code>` is a share link, whose hash is in `estimate_share_links.token_hash`
 * (v2.9733, punch list #512: a text sent since v2.6678 drew no door). Both are reads the office already has: the
 * share links table grants SELECT over an estimate the reader can read. The pure tie is `estimateDoor.ts`
 * `textDoorsFrom`, and `liveShareLinksForDoor` drops a share link that has run out.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { checkSupabaseError } from '../../utils/errorHandling'
import { isChangeOrderDocKind } from '../estimateChangeOrder'
import { linkTokensIn, sha256Hex } from '../estimates/acceptLinkTie'
import { liveShareLinksForDoor, textDoorsFrom, type EstimateDoor, type EstimateForDoor, type ShareLinkForDoor } from './estimateDoor'

/** Either link shape in a body: the emailed link's path, or the short link's `/e/`. The tie reads the tokens exactly. */
export const TEXT_DOOR_BODY_FILTER = 'body.ilike.%/estimate/accept%,body.ilike.%/e/%'

type EstimateRow = { estimate_number: number | null; public_token_hash: string | null; doc_kind: string | null }
type ShareRow = { token_hash: string | null; expires_at: string | null; estimates: { estimate_number: number | null; doc_kind: string | null } | null }

export async function loadTextDoors(contactId: string, client: unknown = supabase, nowMs: number = Date.now()): Promise<Map<string, EstimateDoor>> {
  const db = client as SupabaseClient
  const texts = await db.from('messages').select('id, body').eq('contact_id', contactId).eq('channel', 'text').eq('direction', 'out').or(TEXT_DOOR_BODY_FILTER).order('at', { ascending: false }).limit(100)
  checkSupabaseError(texts, 'read the texts with a link')
  const rows = (texts.data ?? []) as Array<{ id: string; body: string }>
  if (rows.length === 0) return new Map()
  const hashed = await Promise.all(
    rows.map(async (r) => ({ id: r.id, hashes: (await Promise.all(linkTokensIn(r.body).map((t) => sha256Hex(t)))).filter((h): h is string => h !== null) })),
  )
  const hashes = [...new Set(hashed.flatMap((t) => t.hashes))]
  if (hashes.length === 0) return new Map()
  const [ests, shares] = await Promise.all([
    db.from('estimates').select('estimate_number, public_token_hash, doc_kind').in('public_token_hash', hashes),
    db.from('estimate_share_links').select('token_hash, expires_at, estimates!estimate_share_links_estimate_id_fkey(estimate_number, doc_kind)').in('token_hash', hashes),
  ])
  checkSupabaseError(ests, 'read the estimates the links name')
  checkSupabaseError(shares, 'read texted links')
  const estimates: EstimateForDoor[] = ((ests.data ?? []) as EstimateRow[])
    .filter((e): e is { estimate_number: number; public_token_hash: string; doc_kind: string | null } => e.estimate_number != null && !!e.public_token_hash)
    .map((e) => ({ number: e.estimate_number, tokenHash: e.public_token_hash, changeOrder: isChangeOrderDocKind(e.doc_kind) }))
  const shareLinks: ShareLinkForDoor[] = ((shares.data ?? []) as unknown as ShareRow[]).flatMap((s) =>
    s.token_hash && s.expires_at && s.estimates?.estimate_number != null
      ? [{ number: s.estimates.estimate_number, tokenHash: s.token_hash, changeOrder: isChangeOrderDocKind(s.estimates.doc_kind), expiresAt: s.expires_at }]
      : [],
  )
  return textDoorsFrom(hashed, [...estimates, ...liveShareLinksForDoor(shareLinks, nowMs)])
}
