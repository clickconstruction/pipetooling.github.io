/**
 * GC packets for a set of bids (Bids by GC, v2.2162): versions grouped by GC with send state and
 * per-GC outcome — what the Bid Board's per-GC rows and Followup read. One query per table for all
 * bids; recomputes when sends / versions change (window events from the picker + Cover Letter).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from './useAuth'
import { SUPABASE_PAGE_SIZE } from '../lib/supabasePaging'
import { supabase } from '../lib/supabase'
import { groupVersionsByGc, type GcPacket, type GcVersionLike } from '../lib/bids/gcPackets'
import { latestSendByVersion, type VersionSendRow } from '../lib/bids/versionSends'
import { countGcNotes } from '../lib/bids/bidGcNotes'
import { summarizeBidRooms, type BidRoomStateSummary, type RoomDocumentLike, type RoomEventLike, type RoomRevisionLike, type RoomRowLike } from '../lib/bids/bidRoomState'

type BidLite = { id: string; bid_original_sent_on?: string | null; bid_date_sent: string | null; customers?: { name?: string | null } | null; bids_gc_builders?: { name?: string | null } | null }

type BoardVersion = GcVersionLike & { bid_id: string }
type History = {
  request: { scope: object }
  versions: BoardVersion[]
  sends: VersionSendRow[]
  failed: boolean
}

// Use the count on the same query. Only a full page with more rows needs
// another request. A missing or short response cannot establish an empty ledger.
async function readHistoryRows<T extends { id: string }>(
  query: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>,
): Promise<T[] | null> {
  try {
    const rows: T[] = []
    let total: number | undefined
    do {
      const { data, error, count } = await query(rows.length)
      if (error || !Array.isArray(data) || count == null || (total !== undefined && total !== count)) return null
      total = count
      rows.push(...data)
      if (rows.length < total && data.length !== SUPABASE_PAGE_SIZE) return null
    } while (rows.length < total)
    return rows.length === total && rows.every((r) => r?.id) && new Set(rows.map((r) => r.id)).size === total ? rows : null
  } catch {
    return null
  }
}

export function useBidGcPackets(bids: ReadonlyArray<BidLite>, recipientsByBid?: Record<string, ReadonlyArray<{ customerId: string; name: string }>>) {
  const { user, role } = useAuth()
  const [history, setHistory] = useState<History | null>(null)
  const [gcNames, setGcNames] = useState<Record<string, string>>({})
  /** Per-GC note counts (v2.2217): `${bidId}:${gcCustomerId}` → n (scoped bids_submission_entries). */
  const [noteCounts, setNoteCounts] = useState<Record<string, number>>({})
  /** Bid Room read-backs (v2.2471): bidId → gcKey ('' = own GC) → room summary. */
  const [roomStatesByBid, setRoomStatesByBid] = useState<Record<string, Record<string, BidRoomStateSummary>>>({})
  const [tick, setTick] = useState(0)
  const ids = useMemo(() => bids.map((b) => b.id), [bids])
  const idsKey = ids.join('|')
  // A new scope cannot borrow an older user's packet labels, even for the same IDs.
  const scope = useMemo(() => ({ userId: user?.id, role, idsKey }), [user?.id, role, idsKey])
  const request = useMemo(() => ({ scope, tick }), [scope, tick])
  const current = history?.request.scope === scope ? history : null
  const historyStatus: GcPacket['historyStatus'] = !ids.length || !user?.id ? undefined : current?.request !== request
    ? 'checking' : current.failed ? 'unavailable' : undefined
  useEffect(() => {
    setGcNames({})
    setRoomStatesByBid({})
    setNoteCounts({})
  }, [scope])
  useEffect(() => {
    if (!scope.userId || !ids.length) { setHistory(null); return }
    let cancelled = false
    void (async () => {
      const [vs, sends, nRes] = await Promise.all([
        readHistoryRows<BoardVersion>((offset) => {
          const query = supabase.from('bid_versions').select('id, bid_id, name, customer_id, sort_order, created_at, starred_price_book_version_id, outcome, outcome_at, loss_category, outcome_note', { count: 'exact' }).in('bid_id', ids).order('id')
          return offset ? query.range(offset, offset + SUPABASE_PAGE_SIZE - 1) : query
        }),
        readHistoryRows<VersionSendRow & { id: string }>((offset) => {
          const query = supabase.from('bid_version_sends').select('id, bid_version_id, sent_on, value, is_alternate, created_at', { count: 'exact' }).in('bid_id', ids).order('id')
          return offset ? query.range(offset, offset + SUPABASE_PAGE_SIZE - 1) : query
        }),
        Promise.resolve(supabase.from('bids_submission_entries').select('bid_id, gc_customer_id').in('bid_id', ids).not('gc_customer_id', 'is', null)).catch(() => ({ data: null })),
      ])
      if (cancelled) return
      setNoteCounts(countGcNotes(((nRes.data ?? []) as Array<{ bid_id: string; gc_customer_id: string | null }>)))
      const bidIds = new Set(ids)
      const valid = vs?.every((v) => bidIds.has(v.bid_id) && v.customer_id !== undefined) ? vs : null
      const members = new Set(valid?.map((v) => v.id))
      if (valid && sends && sends.every((s) => s.sent_on && members.has(s.bid_version_id))) {
        setHistory({ request, versions: valid, sends, failed: false })
      } else {
        setHistory((previous) => {
          const held = previous?.request.scope === scope ? previous : null
          const versions = valid ?? held?.versions ?? []
          // A reassignment must never carry another contractor's earlier date.
          const byId = new Map(versions.map((v) => [v.id, v]))
          const sameMembers = held && held.versions.length === versions.length && held.versions.every((v) => {
            const next = byId.get(v.id)
            return next?.bid_id === v.bid_id && next.customer_id === v.customer_id
          })
          return { request, versions, sends: sameMembers ? held.sends : [], failed: true }
        })
      }
      // Bid Rooms (v2.2471): one batched pull; events/revisions only for the rooms found.
      const { data: roomRows } = await supabase.from('bid_proposal_rooms').select('id, bid_id, customer_id, closed_at').in('bid_id', ids)
      const rooms = (roomRows ?? []) as RoomRowLike[]
      if (!cancelled) {
        if (rooms.length === 0) setRoomStatesByBid({})
        else {
          const roomIds = rooms.map((r) => r.id)
          const [revRes, evRes, docRes] = await Promise.all([
            supabase.from('bid_proposal_room_revisions').select('room_id, rev_number').in('room_id', roomIds),
            supabase.from('bid_proposal_room_events').select('room_id, event_type, occurred_at, metadata').in('room_id', roomIds),
            supabase.from('estimates').select('bid_room_id, status').in('bid_room_id', roomIds),
          ])
          if (!cancelled) {
            setRoomStatesByBid(
              summarizeBidRooms(
                rooms,
                (revRes.data ?? []) as RoomRevisionLike[],
                (evRes.data ?? []) as RoomEventLike[],
                (docRes.data ?? []) as RoomDocumentLike[],
              ),
            )
          }
        }
      }
      const cids = [...new Set((valid ?? []).map((v) => v.customer_id).filter((c): c is string => !!c))]
      if (cids.length > 0) {
        const { data } = await supabase.from('customers').select('id, name').in('id', cids)
        if (!cancelled && data) setGcNames(Object.fromEntries(data.map((c) => [c.id, c.name ?? '—'])))
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request])
  useEffect(() => {
    if (historyStatus !== 'unavailable') return
    function onPanelRead(event: Event) {
      const { bidId, userId } = (event as CustomEvent).detail
      if (userId === scope.userId && ids.includes(bidId)) setTick((t) => t + 1)
    }
    window.addEventListener('bid-packet-dates-verified', onPanelRead)
    return () => window.removeEventListener('bid-packet-dates-verified', onPanelRead)
  }, [historyStatus, ids, scope])
  useEffect(() => {
    const bump = () => setTick((t) => t + 1)
    window.addEventListener('bid-version-sends-changed', bump)
    window.addEventListener('bid-version-picker-reload', bump)
    window.addEventListener('bid-gc-outcome-changed', bump)
    window.addEventListener('bid-gc-notes-changed', bump)
    window.addEventListener('bid-room-changed', bump)
    return () => {
      window.removeEventListener('bid-room-changed', bump)
      window.removeEventListener('bid-version-sends-changed', bump)
      window.removeEventListener('bid-version-picker-reload', bump)
      window.removeEventListener('bid-gc-outcome-changed', bump)
      window.removeEventListener('bid-gc-notes-changed', bump)
    }
  }, [])
  const reload = useCallback(() => setTick((t) => t + 1), [])
  const packetsByBid = useMemo<Record<string, GcPacket[]>>(() => {
    if (!current) return {}
    const latest = latestSendByVersion(current.sends)
    const out: Record<string, GcPacket[]> = {}
    const byBid = new Map<string, Array<GcVersionLike & { bid_id: string }>>()
    for (const v of current.versions) byBid.set(v.bid_id, [...(byBid.get(v.bid_id) ?? []), v])
    for (const b of bids) {
      const vs = byBid.get(b.id) ?? []
      const recipients = recipientsByBid?.[b.id]
      if (vs.length === 0 && !(recipients && recipients.length > 0)) continue
      const packets = groupVersionsByGc(vs, { bidGcName: b.customers?.name ?? b.bids_gc_builders?.name ?? null, gcNames, latestSends: latest, bidDateSent: historyStatus ? null : b.bid_date_sent, originalSentOn: historyStatus ? null : b.bid_original_sent_on ?? null, recipients })
      // Last known dates are display hints only. Never treat them as current
      // for counts, outcomes or shared-letter and bid-only fallback dates.
      out[b.id] = historyStatus ? packets.map((p) => ({
        ...p, historyStatus, lastVerifiedSentOn: p.sentOn, sentOn: null, sentValue: null,
      })) : packets
    }
    return out
  }, [current, historyStatus, gcNames, bids, recipientsByBid])
  return { packetsByBid, noteCounts, roomStatesByBid, reload, historyStatus }
}
