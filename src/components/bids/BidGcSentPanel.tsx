import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import { bidUpdateRefused } from '../../lib/bids/updateGuard'
import { APP_CALENDAR_TZ, todayYmdInAppTz } from '../../utils/dateUtils'
import { firstSentOn, latestSendByVersion, type VersionSendRow } from '../../lib/bids/versionSends'
import { sentDateAfterLedgerWrite } from '../../lib/bids/bidSentDate'
import { recordBidSentLane } from '../../lib/bids/bidSentTelemetry'
import { groupVersionsByGc, type GcPacket, type GcVersionLike } from '../../lib/bids/gcPackets'
import { lastContactByGc, type ContactEntryLike } from '../../lib/bids/bidContacts'
import { setGcPacketOutcome, setGcPacketLossCategory, type PacketOutcome } from '../../lib/bids/gcPacketOutcome'
import { wonCascadeConfirmMessage, wonCascadeNeedsConfirm, wonCascadePlan } from '../../lib/bids/wonCascade'
import { undoneToast } from './BidBoardGcRows'
import { useAuth } from '../../hooks/useAuth'
import { BidLossCategoryChips } from './BidLossCategoryChips'
import { LOSS_UNCATEGORIZED_NUDGE, bidLossCategoryLabel, type BidLossCategoryKey } from '../../lib/bidLossCategories'
import { Money } from '../Money'
import { ChangeableValue, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

/**
 * Edit Bid → per-GC sent panel (v2.2407, Option A): on a bid with versions, "sent" lives with
 * each GC's packet — one row per GC with Mark sent / Date… / Un-send — and the bid-level
 * `bids.bid_date_sent` is a derived roll-up (FIRST send; the sync trigger enforces it
 * server-side, this panel writes the same value client-side for the pre-push window).
 * Nothing hand-types the bid-level date on version bids any more.
 */

type PanelProps = {
  bidId: string
  /** The bid's own GC display name ('' → "To Plans"). */
  ownGcName: string
  /** The bid's own GC customer id — entries stamped with it fold into the own row (Phase 1). */
  ownGcCustomerId?: string | null
  /** The bid's current outcome ('' form value → null) — the roll-up guard needs it (Phase 2). */
  bidOutcome?: string | null
  /** The packet write rolled the bid-level outcome — sync the form's Win/Loss segment (Phase 2). Null = an undo put it back to Not set (Tier-2 #21). */
  onOutcomeRollupChanged?: (next: 'won' | 'lost' | 'started_or_complete' | null) => void
  /** bids.bid_date_sent as loaded — the pre-per-GC fallback for packets with no send rows. */
  currentBidDateSent: string | null
  /** Keeps the parent form's date state in sync so Save never clobbers the derived roll-up. */
  onRollupDateChanged: (d: string | null) => void
}

const chipStyle = (sent: boolean): React.CSSProperties => ({
  fontSize: '0.7rem',
  fontWeight: 700,
  borderRadius: 999,
  padding: '0.1rem 0.55rem',
  whiteSpace: 'nowrap',
  background: sent ? 'var(--bg-green-tint)' : 'var(--bg-muted)',
  color: sent ? 'var(--text-green-700)' : 'var(--text-muted)',
})

const rowBtnStyle: React.CSSProperties = {
  font: 'inherit',
  fontSize: '0.75rem',
  fontWeight: 600,
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--text-700)',
  padding: '0.16rem 0.55rem',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
}

export function BidGcSentPanel({ bidId, ownGcName, ownGcCustomerId, bidOutcome, onOutcomeRollupChanged, currentBidDateSent, onRollupDateChanged }: PanelProps) {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const { user: authUser, role: authRole } = useAuth()
  const [versions, setVersions] = useState<GcVersionLike[]>([])
  const [sends, setSends] = useState<VersionSendRow[]>([])
  const [contactEntries, setContactEntries] = useState<ContactEntryLike[]>([])
  const [gcNames, setGcNames] = useState<Record<string, string>>({})
  const [recipients, setRecipients] = useState<Array<{ customerId: string; name: string }>>([])
  const [sendError, setSendError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  // The LIVE roll-up date (the prop is the modal-open snapshot): after an un-send the
  // pre-per-GC fallback must not resurrect the deleted send from the stale prop.
  const [liveBidDateSent, setLiveBidDateSent] = useState<string | null>(currentBidDateSent)
  // Only unsent packets need a separate Date… press. Existing dates own their draft in ChangeableValue.
  const [dateKeys, setDateKeys] = useState<Record<string, number>>({})
  const [dateEditKey, setDateEditKey] = useState<string | null>(null)
  const [dateDraft, setDateDraft] = useState('')
  /** Which packet's inline Lost… editor is open (Phase 2), and its drafts. */
  const [lostEditKey, setLostEditKey] = useState<string | null>(null)
  const [lostCategory, setLostCategory] = useState<BidLossCategoryKey | null>(null)
  const [lostNote, setLostNote] = useState('')

  async function loadAll() {
    const [vRes, sRes, rRes, cRes] = await Promise.all([
      supabase.from('bid_versions').select('id, name, customer_id, sort_order, created_at, starred_price_book_version_id, outcome, outcome_at, loss_category, outcome_note').eq('bid_id', bidId).order('sort_order'),
      supabase.from('bid_version_sends').select('bid_version_id, sent_on, value, is_alternate, created_at').eq('bid_id', bidId),
      supabase.from('bid_gc_recipients').select('customer_id, customers(name)').eq('bid_id', bidId),
      supabase.from('bids_submission_entries').select('gc_customer_id, contact_method, occurred_at').eq('bid_id', bidId),
    ])
    const vs = (vRes.data ?? []) as GcVersionLike[]
    setVersions(vs)
    setSendError(sRes.error || !sRes.data ? 'Could not read the sent dates. Reopen this bid to try again.' : null)
    setSends((sRes.data ?? []) as VersionSendRow[])
    setContactEntries((cRes.data ?? []) as ContactEntryLike[])
    type RecRow = { customer_id: string; customers: { name: string | null } | { name: string | null }[] | null }
    setRecipients(
      ((rRes.data ?? []) as RecRow[]).map((r) => ({ customerId: r.customer_id, name: (Array.isArray(r.customers) ? r.customers[0]?.name : r.customers?.name) ?? '—' })),
    )
    const ids = [...new Set(vs.map((v) => v.customer_id).filter((x): x is string => !!x))]
    if (ids.length > 0) {
      const { data } = await supabase.from('customers').select('id, name').in('id', ids)
      const names: Record<string, string> = {}
      for (const c of data ?? []) names[c.id] = c.name ?? '—'
      setGcNames(names)
    }
    setLoaded(true)
  }
  useEffect(() => {
    setLoaded(false)
    setDateEditKey(null)
    setLiveBidDateSent(currentBidDateSent)
    void loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bidId])

  if (!loaded || versions.length === 0) return null
  if (sendError) return <div role="alert">{sendError}</div>

  const latestSends = latestSendByVersion(sends)
  const packets = groupVersionsByGc(versions, {
    bidGcName: ownGcName || 'To Plans',
    gcNames,
    latestSends,
    bidDateSent: liveBidDateSent,
    recipients,
  })
  const realPackets = packets.filter((p) => !p.sharedLetter)
  const sentCount = realPackets.filter((p) => p.sentOn != null).length
  const derivedFirst = firstSentOn(sends) ?? (sends.length === 0 ? liveBidDateSent : null)
  // Phase 1: per-GC latest CONTACT (method entries only; null/own-id entries fold into '').
  const contactByGc = lastContactByGc(contactEntries, ownGcCustomerId ?? null)

  // Opening one field discards any other packet's draft without remounting the focused field.
  function selectDate(key: string) {
    setDateKeys((keys) => Object.fromEntries(realPackets.map((p) => [p.key, (keys[p.key] ?? 0) + (p.key === key ? 0 : 1)])))
    setDateEditKey(null)
  }

  // A failed or incomplete refresh is not an empty ledger. Publish only a confirmed first date.
  async function syncRollupAfterWrite(ids: string[], sentOn: string | null) {
    try {
      const rows = await withSupabaseRetry(
        async () => supabase.from('bid_version_sends').select('bid_version_id, sent_on, value, is_alternate, created_at').eq('bid_id', bidId),
        'refresh per-GC sends',
      )
      if (!rows) throw new Error('Missing sends')
      const confirmed = sentOn === null
        ? !rows.some((r) => ids.includes(r.bid_version_id))
        : ids.every((id) => rows.some((r) => r.bid_version_id === id && r.sent_on === sentOn))
      const remaining = sentOn === null ? sends.filter((r) => !ids.includes(r.bid_version_id)) : sends
      if (!confirmed || rows.length < remaining.length) throw new Error('Incomplete sends')
      const first = sentDateAfterLedgerWrite(rows)
      const rollupRows = await withSupabaseRetry(
        async () => supabase.from('bids').update({ bid_date_sent: first }).eq('id', bidId).select('id, bid_date_sent'),
        'per-GC sent roll-up',
      )
      if (bidUpdateRefused(rollupRows) || rollupRows?.[0]?.bid_date_sent !== first) throw new Error('Unconfirmed first date')
      setSends(rows)
      setLiveBidDateSent(first)
      onRollupDateChanged(first)
      window.dispatchEvent(new Event('bid-version-sends-changed'))
    } catch {
      throw new Error('The send record may have changed. Reopen the bid to check the first sent date.')
    }
  }

  async function recordGcSent(p: GcPacket, dateStr: string) {
    const userId = (await supabase.auth.getUser()).data.user?.id ?? null
    // History permits multiple sends. Never replay an insert after an ambiguous result.
    try {
      await withSupabaseRetry(
        async () => supabase.from('bid_version_sends').insert(
          p.versions.map((v) => ({ bid_id: bidId, bid_version_id: v.id, sent_on: dateStr, value: null, is_alternate: false, created_by: userId })),
        ),
        'per-GC mark sent',
        { maxRetries: 0 },
      )
      await syncRollupAfterWrite(p.versions.map((v) => v.id), dateStr)
    } catch {
      const message = `Could not confirm the send to ${p.name}. Reopen the bid to check the sent dates before trying again.`
      setSendError(message)
      throw new Error(message)
    }
    recordBidSentLane(authUser?.id, authRole, 'ledger')
    showToast(`${p.name} marked sent ${dateStr}.`, 'success')
  }

  async function markGcSent(p: GcPacket, dateStr: string) {
    setBusyKey(p.key)
    try {
      await recordGcSent(p, dateStr)
      setDateEditKey(null)
    } catch (e) {
      showToast(formatErrorMessage(e), 'error')
    } finally {
      setBusyKey(null)
    }
  }

  async function editGcDate(p: GcPacket, dateStr: string) {
    setBusyKey(p.key)
    try {
      // Move only versions sharing this packet's latest send. A legacy date has no ledger row yet.
      const previous = p.sentOn
      if (!previous) return
      const ids = p.versions.filter((v) => latestSends[v.id]?.sentOn === previous).map((v) => v.id)
      if (ids.length === 0) return await recordGcSent(p, dateStr)
      const changed = await withSupabaseRetry(
        async () => supabase.from('bid_version_sends').update({ sent_on: dateStr })
          .eq('bid_id', bidId).in('bid_version_id', ids).eq('sent_on', previous).select('bid_version_id, sent_on'),
        'per-GC send date edit',
      )
      if (!ids.every((id) => changed?.some((r) => r.bid_version_id === id && r.sent_on === dateStr))) {
        throw new Error('Could not confirm the date change. Reopen the bid to check this packet.')
      }
      await syncRollupAfterWrite(ids, dateStr)
      showToast(`${p.name}'s send moved to ${dateStr}.`, 'success')
    } finally {
      setBusyKey(null)
    }
  }

  async function unsendGc(p: GcPacket) {
    const others = realPackets.filter((x) => x.key !== p.key && x.sentOn != null).length
    const ok = await confirmDialog({
      message:
        `Remove every send record for ${p.name}? Their packet goes back to "not sent"` +
        (others === 0 ? ' — and with no other GC sent, the bid returns to Unsent/Working.' : '.'),
      confirmLabel: 'Un-send',
      danger: true,
    })
    if (!ok) return
    setBusyKey(p.key)
    try {
      const ids = p.versions.map((v) => v.id)
      try {
        await withSupabaseRetry(
          async () => supabase.from('bid_version_sends').delete().eq('bid_id', bidId).in('bid_version_id', ids),
          'per-GC un-send',
        )
      } catch (e) {
        showToast('Could not un-send: ' + (formatErrorMessage(e)), 'error')
        return
      }
      await syncRollupAfterWrite(ids, null)
      showToast(`${p.name} un-sent.`, 'success')
    } catch (e) {
      showToast(formatErrorMessage(e), 'error')
    } finally {
      setBusyKey(null)
    }
  }

  /** Phase 2: mark a packet won / lost / back-to-waiting — the same write the board's GC pills
      use (a win auto-losses the other sent, unanswered packets; the bid-level outcome rolls up). */
  async function setPacketOutcome(p: GcPacket, next: 'won' | 'lost' | null, category?: BidLossCategoryKey | null, note?: string) {
    const ids = p.versions.map((v) => v.id)
    const prev: PacketOutcome = p.outcome === 'won' || p.outcome === 'lost' ? p.outcome : null
    const packetsAfter = packets.map((x) => ({
      key: x.key,
      name: x.name,
      outcome: x.key === p.key ? next : x.outcome,
      sentOn: x.sentOn,
      versionIds: x.versions.map((v) => v.id),
      sharedLetter: x.sharedLetter,
    }))
    // Tier-2 #21: the cascade (other GCs Lost, bid Won — even over a hand-set Lost) is said BEFORE the write.
    if (next === 'won') {
      const plan = wonCascadePlan({ outcome: bidOutcome || null }, packetsAfter, p.key)
      if (wonCascadeNeedsConfirm(plan) && !(await confirmDialog({ message: wonCascadeConfirmMessage(plan, { gcName: p.name }), confirmLabel: 'Mark won' }))) return
    }
    setBusyKey(p.key)
    try {
      const res = await setGcPacketOutcome({ bidId, bidOutcome: bidOutcome || null, versionIds: ids, outcome: next, packetsAfter, previousOutcome: prev, actor: { userId: authUser?.id, role: authRole, path: 'edit-bid' } })
      if (res.error) {
        showToast('Could not record the outcome: ' + res.error, 'error')
        return
      }
      if (next === 'lost' && category) {
        const cat = await setGcPacketLossCategory({ versionIds: ids, category, note: note?.trim() || null })
        if (cat.error) showToast('Outcome saved, but the reason did not: ' + cat.error, 'error')
      }
      if (res.bidOutcomeSet && onOutcomeRollupChanged) onOutcomeRollupChanged(res.bidOutcomeSet)
      // "↩ waiting" on the winner un-rolled the bid too — the form's Win/Loss segment follows.
      if (res.undone && res.undone.bidOutcomeRestoredTo !== undefined && onOutcomeRollupChanged) {
        const back = res.undone.bidOutcomeRestoredTo
        onOutcomeRollupChanged(back === 'won' || back === 'lost' || back === 'started_or_complete' ? back : null)
      }
      window.dispatchEvent(new Event('bid-gc-outcome-changed'))
      await loadAll()
      showToast(
        res.undone
          ? undoneToast(p.name, res.undone)
          : next === 'won'
            ? `${p.name} marked won${res.autoLost.length > 0 ? ` — ${res.autoLost.join(', ')} marked lost (their GC lost the project)` : ''}.`
            : next === 'lost'
              ? `${p.name} marked lost.`
              : `${p.name} back to waiting.`,
        'success',
      )
    } finally {
      setBusyKey(null)
      setLostEditKey(null)
      setLostCategory(null)
      setLostNote('')
    }
  }

  return (
    <div>
      <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>
        Sent <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.8125rem' }}>— per GC</span>
      </label>
      <div style={{ border: '1px solid var(--border-strong)', borderRadius: 6, padding: '0.45rem 0.6rem', background: 'var(--bg-subtle)', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
        {sentCount > 0 ? (
          <>
            <b>{sentCount} of {realPackets.length} GC{realPackets.length === 1 ? '' : 's'} sent</b>
            {derivedFirst ? <> · first <WorkedOutValue>{derivedFirst}</WorkedOutValue></> : null}
            <span style={{ color: 'var(--text-muted)' }}> — rolled up from the rows below</span>
          </>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>Not sent to any GC yet.</span>
        )}
      </div>
      <div style={{ border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
        {packets.map((p, i) => {
          const busy = busyKey != null
          const editing = dateEditKey === p.key
          return (
            <div key={p.key || 'own'} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', padding: '0.45rem 0.6rem', borderBottom: i < packets.length - 1 ? '1px solid var(--border)' : 'none', fontSize: '0.85rem' }}>
              <b style={{ overflowWrap: 'anywhere' }}>{p.name}</b>
              {p.sentOn && !p.sharedLetter ? (
                <span
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 }}
                  onClickCapture={(e) => {
                    if (e.target instanceof Element && e.target.closest('[data-value="changeable"]')) selectDate(p.key)
                  }}
                >
                  <span style={chipStyle(true)}>sent</span>
                  <ChangeableValue
                    key={`${bidId}:${dateKeys[p.key] ?? 0}`}
                    type="date"
                    label={`Sent date for ${p.name}`}
                    text={p.sentOn}
                    value={p.sentOn}
                    off={(busy && busyKey !== p.key) || lostEditKey === p.key ? true : undefined}
                    onKeep={(date) => editGcDate(p, date)}
                  />
                </span>
              ) : (
                <span style={chipStyle(p.sentOn != null)}>{p.sentOn ? <>sent <WorkedOutValue>{p.sentOn}</WorkedOutValue></> : 'not sent'}</span>
              )}
              {p.sentValue != null ? <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}><Money amount={p.sentValue} /></span> : null}
              {(() => {
                const lc = contactByGc[p.key === '' ? '' : (p.gcId ?? '')]
                if (!lc) return null
                const d = new Date(lc)
                const label = isNaN(d.getTime())
                  ? lc.slice(0, 10)
                  : new Intl.DateTimeFormat('en-CA', { timeZone: APP_CALENDAR_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
                return (
                  <span title={`Last contact with ${p.name}`} style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                    contact {label}
                  </span>
                )
              })()}
              {/* Phase 2: the packet's answer — same states as the board's GC pills. */}
              {!p.sharedLetter && (p.outcome === 'won' || p.outcome === 'lost') ? (
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    borderRadius: 999,
                    padding: '0.1rem 0.55rem',
                    whiteSpace: 'nowrap',
                    background: p.outcome === 'won' ? 'var(--bg-green-tint)' : 'var(--bg-red-tint)',
                    color: p.outcome === 'won' ? 'var(--text-green-700)' : 'var(--text-red-700)',
                  }}
                >
                  {p.outcome === 'won'
                    ? 'won'
                    : `lost${(() => { const c = p.versions.find((v) => v.loss_category)?.loss_category; const l = c ? bidLossCategoryLabel(c) : null; return l ? ` — ${l}` : '' })()}`}
                </span>
              ) : null}
              {p.sharedLetter ? (
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>same letter as {ownGcName || 'the GC'} — tracked with the bid</span>
              ) : editing ? (
                <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <input type="date" value={dateDraft} onChange={(e) => setDateDraft(e.target.value)} style={{ font: 'inherit', fontSize: '0.8rem', padding: '0.12rem 0.3rem', border: '1px solid var(--border-strong)', borderRadius: 5 }} aria-label={`Sent date for ${p.name}`} />
                  <button type="button" disabled={busy || !dateDraft} onClick={() => void markGcSent(p, dateDraft)} style={{ ...rowBtnStyle, background: '#2563eb', border: 'none', color: '#fff', fontWeight: 700 }}>
                    {busy ? 'Saving…' : 'Save'}
                  </button>
                  <button type="button" onClick={() => setDateEditKey(null)} style={rowBtnStyle}>Cancel</button>
                </span>
              ) : lostEditKey === p.key ? (
                <span style={{ flexBasis: '100%', display: 'flex', flexDirection: 'column', gap: '0.4rem', paddingTop: '0.2rem' }}>
                  <BidLossCategoryChips value={lostCategory} onSelect={(key) => setLostCategory((prev) => (prev === key ? null : key))} />
                  {lostCategory == null ? (
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-amber-700)' }}>{LOSS_UNCATEGORIZED_NUDGE}</span>
                  ) : null}
                  <span style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                    <input
                      type="text"
                      value={lostNote}
                      onChange={(e) => setLostNote(e.target.value)}
                      placeholder="What they said (optional)"
                      aria-label={`Loss note for ${p.name}`}
                      style={{ flex: 1, font: 'inherit', fontSize: '0.8rem', padding: '0.25rem 0.4rem', border: '1px solid var(--border-strong)', borderRadius: 5 }}
                    />
                    <button type="button" disabled={busy} onClick={() => void setPacketOutcome(p, 'lost', lostCategory, lostNote)} style={{ ...rowBtnStyle, background: '#b91c1c', border: 'none', color: '#fff', fontWeight: 700 }}>
                      {busy ? 'Saving…' : 'Mark lost'}
                    </button>
                    <button type="button" onClick={() => { setLostEditKey(null); setLostCategory(null); setLostNote('') }} style={rowBtnStyle}>Cancel</button>
                  </span>
                </span>
              ) : (
                <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {p.sentOn == null ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void markGcSent(p, todayYmdInAppTz())}
                      title={`Record that ${p.name}'s letter went out today`}
                      style={{ ...rowBtnStyle, background: '#2563eb', border: 'none', color: '#fff', fontWeight: 700 }}
                    >
                      {busyKey === p.key ? 'Marking…' : 'Mark sent'}
                    </button>
                  ) : null}
                  {/* Phase 2: this GC's answer, right where its send lives. */}
                  {p.outcome !== 'won' && p.outcome !== 'lost' ? (
                    <>
                      <button type="button" disabled={busy} onClick={() => void setPacketOutcome(p, 'won')} title={`${p.name} gave you the job`} style={{ ...rowBtnStyle, color: 'var(--text-green-700)' }}>
                        Won
                      </button>
                      <button type="button" disabled={busy} onClick={() => { setLostEditKey(p.key); setLostCategory(null); setLostNote('') }} title={`${p.name}'s answer was no — pick why`} style={{ ...rowBtnStyle, color: 'var(--text-red-700)' }}>
                        Lost…
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => void setPacketOutcome(p, null)} title={p.outcome === 'won' ? "Undo the win — this GC back to waiting, the GCs it marked lost back to waiting, the bid back to what it was" : "Clear this GC's answer — back to waiting"} style={rowBtnStyle}>
                      ↩ waiting
                    </button>
                  )}
                  {p.sentOn == null && (
                    <button
                      type="button"
                      disabled={busyKey != null}
                      onClick={() => {
                        selectDate(p.key)
                        setDateEditKey(p.key)
                        setDateDraft(todayYmdInAppTz())
                      }}
                      title="Set the date this GC's letter actually went out (sent or phoned in)"
                      style={rowBtnStyle}
                    >
                      ✎ Date…
                    </button>
                  )}
                  {p.sentOn != null ? (
                    <button type="button" disabled={busy} onClick={() => void unsendGc(p)} style={{ ...rowBtnStyle, color: 'var(--text-red-700)' }}>
                      Un-send…
                    </button>
                  ) : null}
                </span>
              )}
            </div>
          )
        })}
      </div>
      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem', lineHeight: 1.45 }}>
        These are the same per-GC send records the Cover Letter's Mark-sent writes. The bid's board date rolls up automatically (first send) — nothing types it by hand on a bid with versions.
      </div>
    </div>
  )
}
