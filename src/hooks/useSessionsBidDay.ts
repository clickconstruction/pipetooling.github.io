import { useEffect, useMemo, useState } from 'react'
import { bidBoardJobLinkLabel } from '../lib/bids/bidBoardJobLinks'
import { loadJobsOpenedFromBids } from '../lib/bids/bidJobsOpenedIo'
import { bidDayJobWords, bidDaySeenFromDb, bidDayTypedNote, buildSessionBidLabels, type BidDayKeptRow, type SessionBidLabels } from '../lib/clock/bidDayLabels'
import { buildBidDayStrip, type BidDayStrip } from '../lib/clock/bidDayStrip'
import { fetchBidLabelNames, fetchKeptBidDays, type BidDayBidNameRow, type BidDayKeptDbRow } from '../lib/clock/bidDayLabelsIo'
import { fetchBidSends, type BidSendRow } from '../lib/clock/bidDaySendsIo'
import { bidDayStops } from '../lib/clock/bidDaySpread'
import { formatBidLedgerNumberLabel, formatBidLedgerShortLine, resolveBidLedgerPrefix, type LedgerPrefixMap } from '../lib/ledgerDisplayPrefixes'
import { fetchOverheadOfficeJobLedgerIdFromAppSettings } from '../lib/overheadOfficeJobSettings'
import type { ClockSessionRow } from '../types/clockSessions'

/** What a session draws in place of its raw note, on a day that has kept bids. */
export type SessionBidDay = {
  /** Null when the day's bids all fell on its other sessions. */
  labels: SessionBidLabels | null
  /** The note without the lines the clock-out list wrote into it before punch list #469. */
  typedNote: string
  /** 'Bids · 9' where the session sits on the office job: the day reads as its bids. Null keeps the job's own words. */
  jobWords: string | null
}

/** What the hook reads of a session. A `ClockSessionRow` fits, and so does a day editor's session with its person. */
export type BidDaySession = Pick<
  ClockSessionRow,
  'id' | 'user_id' | 'work_date' | 'clocked_in_at' | 'clocked_out_at' | 'rejected_at' | 'revoked_at' | 'notes' | 'bid_id' | 'job_ledger_id'
>

type Loaded = {
  key: string
  rows: BidDayKeptDbRow[]
  names: BidDayBidNameRow[]
  jobs: Map<string, string>
  officeJobId: string | null
  /** The send rows of the bids sent on a day on screen, which give that day's send a time (punch list #475). */
  sends: BidSendRow[]
}

const dayKey = (userId: string, workDate: string) => `${userId}|${workDate}`

/** What the read answers: a session's labels, and a day's strip for the week grid of People → Hours. */
export type SessionsBidDays = {
  ofSession: (sessionId: string) => SessionBidDay | undefined
  /** The strip of a person's day (punch list #488). Undefined for a day that kept no list, or drew no label. */
  ofDay: (userId: string, workDate: string) => BidDayStrip | undefined
}

/** The labels alone, for a screen that draws sessions and no grid. One read, the one `useSessionsBidDays` makes. */
export function useSessionsBidDay(sessions: readonly BidDaySession[], prefixMap: LedgerPrefixMap): (sessionId: string) => SessionBidDay | undefined {
  return useSessionsBidDays(sessions, prefixMap).ofSession
}

/**
 * The bids of a day as labels, for the sessions on screen (punch list #469). Hand it every session the page shows,
 * all sections together: a person's whole day is needed to say which bid fell in which session. It makes one read of
 * the kept rows for those people and days, then one for the bids' names when any row came back, with the office
 * job's id so a session on it can say Bids in the job's place. A read that fails answers nothing, and every row draws
 * its note as it always has. The same rows answer a day's strip, for a day that drew a label on one of its sessions:
 * so a cell of the week grid and the day's sessions never disagree on whether the day has bids.
 */
export function useSessionsBidDays(sessions: readonly BidDaySession[], prefixMap: LedgerPrefixMap): SessionsBidDays {
  const span = useMemo(() => {
    const users = [...new Set(sessions.map((s) => s.user_id).filter(Boolean))].sort()
    const days = sessions.map((s) => s.work_date).filter(Boolean).sort()
    const from = days[0] ?? ''
    const to = days[days.length - 1] ?? ''
    return { users, from, to, key: users.length && from ? `${from}|${to}|${users.join(',')}` : '' }
  }, [sessions])

  const [loaded, setLoaded] = useState<Loaded | null>(null)
  useEffect(() => {
    if (!span.key) return
    let stale = false
    void (async () => {
      try {
        const rows = await fetchKeptBidDays(span.users, span.from, span.to)
        if (stale) return
        if (rows.length === 0) {
          setLoaded({ key: span.key, rows, names: [], jobs: new Map(), officeJobId: null, sends: [] })
          return
        }
        const bidIds = [...new Set(rows.map((r) => r.bid_id))]
        const [names, opened, officeJobId] = await Promise.all([
          fetchBidLabelNames(bidIds),
          loadJobsOpenedFromBids(bidIds).catch(() => []),
          // Not read: a session on a job keeps its job's words.
          fetchOverheadOfficeJobLedgerIdFromAppSettings().catch(() => null),
        ])
        if (stale) return
        // Only a bid sent on a day it was kept needs its send's time. Not read: such a bid stops at its last touch.
        const keptDays = new Map<string, Set<string>>()
        for (const r of rows) keptDays.set(r.bid_id, (keptDays.get(r.bid_id) ?? new Set<string>()).add(r.work_date))
        const sentThatDay = names.filter((b) => b.bid_date_sent && keptDays.get(b.id)?.has(b.bid_date_sent.slice(0, 10))).map((b) => b.id)
        const sends = sentThatDay.length ? await fetchBidSends(sentThatDay).catch(() => []) : []
        if (stale) return
        const jobs = new Map<string, string>()
        // Newest first: a bid that opened two jobs shows the newest.
        for (const j of opened) if (!jobs.has(j.bidId)) jobs.set(j.bidId, bidBoardJobLinkLabel(j.hcpNumber))
        setLoaded({ key: span.key, rows, names, jobs, officeJobId, sends })
      } catch {
        /* no labels: each row draws its note as it always has */
      }
    })()
    return () => {
      stale = true
    }
  }, [span])

  const read = useMemo(() => {
    const out = new Map<string, SessionBidDay>()
    const strips = new Map<string, BidDayStrip>()
    if (!loaded || loaded.key !== span.key || loaded.rows.length === 0) return { bySession: out, byDay: strips }
    const nameRow = new Map(loaded.names.map((b) => [b.id, b]))
    const nameOf = (bidId: string) => {
      const b = nameRow.get(bidId)
      if (!b) return { number: 'A bid', name: 'you cannot open', jobLabel: loaded.jobs.get(bidId) ?? null }
      return {
        number: formatBidLedgerNumberLabel(resolveBidLedgerPrefix(b.service_type_id, prefixMap), b.bid_number),
        name: (b.project_name ?? '').trim() || '—',
        jobLabel: loaded.jobs.get(bidId) ?? null,
      }
    }
    const rowsByDay = new Map<string, BidDayKeptRow[]>()
    for (const r of loaded.rows) {
      const key = dayKey(r.user_id, r.work_date)
      const list = rowsByDay.get(key) ?? []
      list.push({
        bidId: r.bid_id,
        state: r.state === 'off' ? 'off' : 'kept',
        source: r.source === 'person' ? 'person' : 'app',
        seenSeconds: r.seen_seconds,
        tabs: r.tabs ?? [],
        changes: r.changes ?? 0,
        // Null on a row kept before the stretches were saved: it draws its label and no block on a bar.
        seen: bidDaySeenFromDb(r.seen),
      })
      rowsByDay.set(key, list)
    }
    const sessionsByDay = new Map<string, BidDaySession[]>()
    for (const s of sessions) {
      const key = dayKey(s.user_id, s.work_date)
      if (!rowsByDay.has(key)) continue
      const list = sessionsByDay.get(key) ?? []
      list.push(s)
      sessionsByDay.set(key, list)
    }
    const nowMs = Date.now()
    const sends = loaded.sends.map((s) => ({ bidId: s.bid_id, sentOn: s.sent_on, createdAt: s.created_at }))
    for (const [key, daySessions] of sessionsByDay) {
      const rows = rowsByDay.get(key) ?? []
      const workDate = daySessions[0]?.work_date ?? ''
      const labels = buildSessionBidLabels({
        rows,
        // A rejected or a revoked session is not part of the day the list was kept for.
        sessions: daySessions
          .filter((s) => !s.rejected_at && !s.revoked_at)
          .map((s) => ({
            id: s.id,
            inMs: Date.parse(s.clocked_in_at),
            outMs: s.clocked_out_at ? Date.parse(s.clocked_out_at) : null,
            // The whole session is spread over its bids where it sits on the office job or on no job (punch list
            // #475). One clocked onto a bid or onto a job in the field keeps its hours where they are.
            spreads: !s.bid_id && (!s.job_ledger_id || s.job_ledger_id === loaded.officeJobId),
          })),
        nowMs,
        nameOf,
        stops: bidDayStops({ workDate, bids: rows.map((r) => ({ id: r.bidId, sentOn: nameRow.get(r.bidId)?.bid_date_sent })), sends }),
      })
      const strip = labels.size > 0 ? buildBidDayStrip(rows) : null
      if (strip) strips.set(key, strip)
      const listNames = rows.map((r) => {
        const b = nameRow.get(r.bidId)
        return b ? formatBidLedgerShortLine(prefixMap, b.service_type_id, b.bid_number, b.project_name) : ''
      })
      for (const s of daySessions) {
        const mine = labels.get(s.id) ?? null
        out.set(s.id, {
          labels: mine,
          typedNote: bidDayTypedNote(s.notes, listNames),
          jobWords: bidDayJobWords({ bids: mine?.labels.length ?? 0, onBid: !!s.bid_id, jobId: s.job_ledger_id, officeJobId: loaded.officeJobId }),
        })
      }
    }
    return { bySession: out, byDay: strips }
  }, [loaded, span.key, sessions, prefixMap])

  return useMemo(
    () => ({
      ofSession: (sessionId: string) => read.bySession.get(sessionId),
      ofDay: (userId: string, workDate: string) => read.byDay.get(dayKey(userId, workDate)),
    }),
    [read],
  )
}
