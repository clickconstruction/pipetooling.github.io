import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { DatabaseError, withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import { APP_CALENDAR_TZ, todayYmdInAppTz } from '../../utils/dateUtils'
import { latestSendByVersion, type VersionSendRow } from '../../lib/bids/versionSends'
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
 * each GC's packet — one row per GC with Mark sent / Date… / Un-send — and
 * the server derives `bids.bid_date_sent` from packet dates and the independent
 * bid-wide date. This panel verifies the result without rewriting the parent.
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
  onParentRead?: (d: string | null) => void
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

type PacketSend = VersionSendRow & { id: string }
type SendKey = Pick<PacketSend, 'id' | 'bid_version_id' | 'sent_on'>

// A capped read can hide the oldest send. Ask for the count on the same request.
async function readSends(bidId: string) {
  const result = await supabase.from('bid_version_sends')
    .select('id, bid_version_id, sent_on, value, is_alternate, created_at', { count: 'exact' }).eq('bid_id', bidId)
  const rows = result.data
  if (!Array.isArray(rows) || result.count !== rows.length || rows.some((r) => !r?.id || !r.bid_version_id || !r.sent_on) ||
    new Set(rows.map((r) => r.id)).size !== rows.length) return { ...result, data: null }
  return result
}

// Exact counts can still describe different snapshots of the two tables.
function allVersionsPresent(rows: SendKey[], versions: { id: string }[]) {
  const ids = new Set(versions.map((v) => v.id))
  return rows.every((row) => ids.has(row.bid_version_id))
}

// Versions can be sent repeatedly, even on the same day. Check each record exactly
// once, independent of response order. Extra rows can mean a concurrent change.
function sameSends(expected: SendKey[], actual: SendKey[] | null) {
  if (!Array.isArray(actual) || actual.length !== expected.length || actual.some((r) => !r?.id)) return false
  const byId = new Map(actual.map((r) => [r.id, r]))
  return expected.every((r) => {
    const row = byId.get(r.id)
    return row?.bid_version_id === r.bid_version_id && row.sent_on === r.sent_on && byId.delete(r.id)
  })
}

type ParentDate = { id: string; bid_date_sent: string | null; bid_original_sent_on: string | null }

async function readParent(bidId: string) {
  // This column ships with the migration. A pre-migration server must fail closed.
  const result = await supabase.from('bids').select('id, bid_date_sent, bid_original_sent_on').eq('id', bidId)
  const parent = result.data?.[0] as unknown as ParentDate | undefined
  if (result.error || result.data?.length !== 1 || parent?.id !== bidId ||
      parent.bid_original_sent_on === undefined || parent.bid_date_sent === undefined) return null
  return parent
}

async function readVersions(bidId: string) {
  const result = await supabase.from('bid_versions')
    .select('id, name, customer_id, sort_order, created_at, starred_price_book_version_id, outcome, outcome_at, loss_category, outcome_note', { count: 'exact' })
    .eq('bid_id', bidId).order('sort_order')
  const rows = result.data
  if (result.error || !rows?.length || rows.length !== result.count ||
      rows.some((v) => !v?.id || v.customer_id === undefined) || new Set(rows.map((v) => v.id)).size !== rows.length) return null
  return rows
}

// The board outlives Edit Bid. Keep only the IDs needing a verified refresh
// in this tab, so closing the window cannot discard an uncertain write.
const pendingPacketReads = new Set<string>()

export function BidGcSentPanel({ bidId, ownGcName, ownGcCustomerId, bidOutcome, onOutcomeRollupChanged, currentBidDateSent, onRollupDateChanged, onParentRead }: PanelProps) {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const { user: authUser, role: authRole } = useAuth()
  const recoveryKey = `${authUser?.id}:${bidId}`
  const [versions, setVersions] = useState<GcVersionLike[]>([])
  const [sends, setSends] = useState<PacketSend[]>([])
  const [contactEntries, setContactEntries] = useState<ContactEntryLike[]>([])
  const [gcNames, setGcNames] = useState<Record<string, string>>({})
  const [recipients, setRecipients] = useState<Array<{ customerId: string; name: string }>>([])
  const active = useRef(false)
  const [original, setOriginal] = useState<string | null>(null)
  const alertRef = useRef<HTMLDivElement>(null)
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
    const [vs, sRes, parent, rRes, cRes] = await Promise.all([
      readVersions(bidId),
      readSends(bidId),
      readParent(bidId),
      supabase.from('bid_gc_recipients').select('customer_id, customers(name)').eq('bid_id', bidId),
      supabase.from('bids_submission_entries').select('gc_customer_id, contact_method, occurred_at').eq('bid_id', bidId),
    ])
    if (!active.current) return
    const rows = sRes.data
    if (!vs || sRes.error || !rows || !allVersionsPresent(rows, vs) || !parent || rRes.error || !rRes.data) {
      throw new Error('Could not read the sent dates.')
    }
    if ((rows.length > 0 && sentDateAfterLedgerWrite(rows, parent.bid_original_sent_on) !== parent.bid_date_sent) ||
        (rows.length === 0 && parent.bid_original_sent_on && parent.bid_original_sent_on !== parent.bid_date_sent)) {
      setSendError('The bid date and packet history disagree. Ask for a review before changing sent dates.')
      setLoaded(true)
      return
    }
    setVersions(vs)
    setOriginal(parent.bid_original_sent_on)
    setLiveBidDateSent(parent.bid_date_sent)
    setSends(rows)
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
    if (!active.current) return
    // Consume only after a complete read, whether by Check or by reopening.
    // A packet can change while the first sent date and board IDs stay the same.
    const recovered = pendingPacketReads.delete(recoveryKey) || !!sendError
    if (parent.bid_date_sent !== currentBidDateSent || recovered) onParentRead?.(parent.bid_date_sent)
    if (recovered) window.dispatchEvent(new Event('bid-version-sends-changed'))
    else window.dispatchEvent(new CustomEvent('bid-packet-dates-verified', { detail: { bidId, userId: authUser?.id } }))
    setSendError(null)
    setLoaded(true)
  }

  async function refresh() {
    setLoaded(false)
    setDateEditKey(null)
    try {
      await loadAll()
    } catch {
      setSendError('Could not read the sent dates. Check them again before making a change.')
      setLoaded(true)
    }
  }
  useEffect(() => {
    active.current = true
    void refresh()
    return () => { active.current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bidId])

  // Saving disables the shared editor, which can leave focus on the page. On rejection
  // wait for the field to be enabled again so Escape stays inside Edit Bid.
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!panel.current) return
    const observer = new MutationObserver((changes) => {
      for (const { target } of changes) {
        if (!(target instanceof HTMLInputElement) || target.type !== 'date' || target.disabled || !target.matches('[aria-invalid="true"]')) continue
        if (document.activeElement === document.body || target.closest('[data-value="field"]')?.contains(document.activeElement)) {
          target.focus()
        }
      }
    })
    observer.observe(panel.current, { subtree: true, attributeFilter: ['disabled', 'aria-invalid'] })
    return () => observer.disconnect()
  }, [loaded, sendError])

  // The Date… button is replaced while editing. Return to its replacement in the
  // same row (the newly saved date on success, Date… again on dismissal).
  const focusRow = useRef<HTMLElement | null>(null)
  function closeDateEditor() {
    focusRow.current = panel.current?.querySelector('input[type="date"]')?.closest<HTMLElement>('[data-gc-row]') ?? null
    setDateEditKey(null)
  }
  useEffect(() => {
    if (busyKey !== null || dateEditKey !== null) return
    focusRow.current?.querySelector<HTMLButtonElement>('button[data-value="changeable"], button[data-date-trigger]')?.focus()
    focusRow.current = null
  }, [busyKey, dateEditKey])

  // A disabled Save or Keep can leave Escape targeting the page instead of the editor.
  useEffect(() => {
    if (busyKey === null || !panel.current?.querySelector('input[type="date"]')) return
    function holdEscape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (e.target instanceof Element && e.target !== document.body &&
        e.target.closest('[role="dialog"]') !== panel.current?.closest('[role="dialog"]')) return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', holdEscape, true)
    return () => window.removeEventListener('keydown', holdEscape, true)
  }, [busyKey])

  useEffect(() => {
    if (loaded && sendError) alertRef.current?.focus()
  }, [loaded, sendError])

  if (!loaded) return <div role="status">Checking sent dates…</div>
  if (sendError) return (
    <div role="alert" tabIndex={-1} ref={alertRef}>
      {sendError}{' '}
      <button type="button" style={rowBtnStyle} onClick={() => void refresh()}>Check sent dates</button>
    </div>
  )

  const latestSends = latestSendByVersion(sends)
  const packets = groupVersionsByGc(versions, {
    bidGcName: ownGcName || 'To Plans',
    gcNames,
    latestSends,
    bidDateSent: liveBidDateSent,
    originalSentOn: original,
    recipients,
  })
  const realPackets = packets.filter((p) => !p.sharedLetter)
  const legacyDate = original ?? (sends.length === 0 ? liveBidDateSent : null)
  const sentCount = realPackets.filter((p) => p.sentOn != null && !p.bidDateOnly).length
  const derivedFirst = liveBidDateSent
  // Phase 1: per-GC latest CONTACT (method entries only; null/own-id entries fold into '').
  const contactByGc = lastContactByGc(contactEntries, ownGcCustomerId ?? null)

  // Opening one field discards any other packet's draft without remounting the focused field.
  function selectDate(key: string) {
    setDateKeys((keys) => Object.fromEntries(realPackets.map((p) => [p.key, (keys[p.key] ?? 0) + (p.key === key ? 0 : 1)])))
    setDateEditKey(null)
  }

  function requireFreshRead() {
    pendingPacketReads.add(recoveryKey)
    const message = 'The send history may have changed. Check the saved dates before trying again. Your other edits stay here.'
    setSendError(message)
    return new Error(message)
  }

  // Only a definite refusal leaves a draft safe to submit again. A lost response
  // could mean the write succeeded, even if nothing came back to this window.
  function writeFailure(error: unknown) {
    if (error instanceof DatabaseError && error.kind === 'server') {
      // SQL data, constraint, permission and explicit raise errors reject the statement.
      if (/^(22|23|42|P0001)/.test(error.code ?? '') || error.status === 401 || error.status === 403) return error
    }
    return requireFreshRead()
  }

  // The server locks the bid and verifies the complete packet and history under
  // the caller's permissions. A lost response must never replay an insert.
  async function changePacket(p: GcPacket, action: 'insert' | 'edit' | 'delete', day: string | null) {
    const before = sends.map((s) => [s.id, s.bid_version_id, s.sent_on]).sort()
    return withSupabaseRetry<SendKey[]>(
      async () => supabase.rpc('change_gc_packet_sent_on' as never, {
        p_bid: bidId, p_gc: p.gcId, p_versions: p.versions.map((v) => v.id), p_before: before,
        p_first: liveBidDateSent, p_original: original, p_action: action, p_previous: p.sentOn, p_day: day,
      } as never),
      'change this sent date', { maxRetries: 0 },
    ).catch((error: unknown) => { throw writeFailure(error) })
  }

  async function syncRollupAfterWrite(expected: SendKey[]) {
    try {
      const [result, parent, vs] = await Promise.all([readSends(bidId), readParent(bidId), readVersions(bidId)])
      if (!active.current) throw new Error('Bid closed')
      const rows = result.data
      if (result.error || !rows || !sameSends(expected, rows) || !vs || !allVersionsPresent(rows, vs) || vs.length !== versions.length ||
          !vs.every((v) => versions.some((old) => old.id === v.id && old.customer_id === v.customer_id))) {
        throw new Error('Unconfirmed packet')
      }
      const first = sentDateAfterLedgerWrite(rows, legacyDate)
      if (!parent || parent.bid_date_sent !== first || parent.bid_original_sent_on !== legacyDate) {
        throw new Error('Unconfirmed first date')
      }
      setSends(rows)
      setOriginal(parent.bid_original_sent_on)
      setLiveBidDateSent(first)
      onRollupDateChanged(first)
      window.dispatchEvent(new Event('bid-version-sends-changed'))
    } catch {
      throw requireFreshRead()
    }
  }

  async function recordGcSent(p: GcPacket, dateStr: string) {
    const inserted = await changePacket(p, 'insert', dateStr)
    const pending = new Set(p.versions.map((v) => v.id))
    if (!Array.isArray(inserted) || inserted.some((r) => !r?.id || r.sent_on !== dateStr || !pending.delete(r.bid_version_id)) || pending.size) {
      throw requireFreshRead()
    }
    await syncRollupAfterWrite([...sends, ...inserted])
    recordBidSentLane(authUser?.id, authRole, 'ledger')
    showToast(`${p.name} marked sent ${dateStr}.`, 'success')
  }

  async function markGcSent(p: GcPacket, dateStr: string) {
    if (p.bidDateOnly || p.sharedLetter || p.sentOn) return
    setBusyKey(p.key)
    try {
      await recordGcSent(p, dateStr)
      if (dateEditKey === p.key) closeDateEditor()
    } catch (e) {
      if (dateEditKey === p.key) panel.current?.querySelector<HTMLInputElement>('input[type="date"]')?.focus()
      showToast(formatErrorMessage(e), 'error')
    } finally {
      setBusyKey(null)
    }
  }

  async function editGcDate(p: GcPacket, dateStr: string) {
    setBusyKey(p.key)
    try {
      // Move only versions sharing this packet's latest recorded send.
      const previous = p.sentOn
      if (!previous || p.bidDateOnly || p.sharedLetter) throw requireFreshRead()
      const ids = p.versions.filter((v) => latestSends[v.id]?.sentOn === previous).map((v) => v.id)
      if (ids.length === 0) throw requireFreshRead()
      const targets = sends.filter((r) => ids.includes(r.bid_version_id) && r.sent_on === previous)
      const targetIds = new Set(targets.map((r) => r.id))
      const move = (r: PacketSend) => targetIds.has(r.id) ? { ...r, sent_on: dateStr } : r
      const changed = await changePacket(p, 'edit', dateStr)
      if (!sameSends(targets.map(move), changed)) throw requireFreshRead()
      await syncRollupAfterWrite(sends.map(move))
      showToast(`${p.name}'s send moved to ${dateStr}.`, 'success')
    } finally {
      setBusyKey(null)
    }
  }

  async function unsendGc(p: GcPacket) {
    if (p.bidDateOnly || p.sharedLetter) return
    const others = realPackets.filter((x) => x.key !== p.key && x.sentOn != null).length
    const ok = await confirmDialog({
      message:
        `Remove every send record for ${p.name}? Their packet goes back to "not sent"` +
        (legacyDate ? '. The original bid date stays on file.' : others === 0 ? ' — and with no other GC sent, the bid returns to Unsent/Working.' : '.'),
      confirmLabel: 'Un-send',
      danger: true,
    })
    if (!ok) return
    setBusyKey(p.key)
    try {
      const ids = p.versions.map((v) => v.id)
      const targets = sends.filter((r) => ids.includes(r.bid_version_id))
      const removed = await changePacket(p, 'delete', null)
      if (!sameSends(targets, removed)) throw requireFreshRead()
      await syncRollupAfterWrite(sends.filter((r) => !ids.includes(r.bid_version_id)))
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
      await refresh()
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
    <div ref={panel}>
      <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>
        Sent <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.8125rem' }}>— per GC</span>
      </label>
      <div style={{ border: '1px solid var(--border-strong)', borderRadius: 6, padding: '0.45rem 0.6rem', background: 'var(--bg-subtle)', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
        {legacyDate ? (
          <>
            <b>First sent <WorkedOutValue>{derivedFirst}</WorkedOutValue></b>
            {derivedFirst !== legacyDate && <> · original bid date <WorkedOutValue>{legacyDate}</WorkedOutValue></>}.
            {' '}The original date has no separate GC record. Only recorded packet dates can be changed.
          </>
        ) : sentCount > 0 ? (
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
          const editing = !p.bidDateOnly && dateEditKey === p.key
          return (
            <div key={p.key || 'own'} data-gc-row="" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', padding: '0.45rem 0.6rem', borderBottom: i < packets.length - 1 ? '1px solid var(--border)' : 'none', fontSize: '0.85rem' }}>
              <b style={{ overflowWrap: 'anywhere' }}>{p.name}</b>
              {p.sentOn && !p.sharedLetter && !p.bidDateOnly ? (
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
                <span style={chipStyle(!!p.sentOn)}>
                  {p.bidDateOnly ? <>bid date <WorkedOutValue>{p.bidDateOnly}</WorkedOutValue></>
                    : p.sentOn ? <>{legacyDate && p.sharedLetter ? 'bid date' : 'sent'} <WorkedOutValue>{p.sentOn}</WorkedOutValue></> : 'not sent'}
                </span>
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
                <span
                  style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Escape') return
                    e.preventDefault()
                    e.stopPropagation()
                    if (!busy) closeDateEditor()
                  }}
                >
                  <input autoFocus type="date" readOnly={busy} value={dateDraft} onChange={(e) => setDateDraft(e.target.value)} style={{ font: 'inherit', fontSize: '0.8rem', padding: '0.12rem 0.3rem', border: '1px solid var(--border-strong)', borderRadius: 5 }} aria-label={`Sent date for ${p.name}`} />
                  <button type="button" disabled={busy || !dateDraft} onClick={() => void markGcSent(p, dateDraft)} style={{ ...rowBtnStyle, background: '#2563eb', border: 'none', color: '#fff', fontWeight: 700 }}>
                    {busy ? 'Saving…' : 'Save'}
                  </button>
                  <button type="button" disabled={busy} onClick={closeDateEditor} style={rowBtnStyle}>Cancel</button>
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
                  {!p.bidDateOnly && p.sentOn == null ? (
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
                  {!p.bidDateOnly && p.sentOn == null && (
                    <button
                      type="button"
                      disabled={busyKey != null}
                      onClick={() => {
                        selectDate(p.key)
                        setDateEditKey(p.key)
                        setDateDraft(todayYmdInAppTz())
                      }}
                      data-date-trigger=""
                      title="Set the date this GC's letter actually went out (sent or phoned in)"
                      style={rowBtnStyle}
                    >
                      ✎ Date…
                    </button>
                  )}
                  {!p.bidDateOnly && p.sentOn != null ? (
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
