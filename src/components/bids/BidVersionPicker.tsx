import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import { useAuth } from '../../hooks/useAuth'
import { useUserDisplayNames } from '../../hooks/useUserDisplayNames'
import { formatErrorMessage } from '../../utils/errorHandling'
import { lockBadgeWords, lockTitleWords, LOCK_PRESS_TITLE, mayLock, mayUnlock, UNLOCK_PRESS_TITLE } from '../../lib/bids/versionLock'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import type { BidVersion } from '../../lib/bids/bidPricingEngineTypes'
import { formatSendBadge, latestSendByVersion, type VersionSendRow } from '../../lib/bids/versionSends'
import { defaultCopySourceId, groupVersionsByGc } from '../../lib/bids/gcPackets'
import { fetchBidRoomStates } from '../../lib/bids/fetchBidRoomStates'
import { roomGcKey, type BidRoomStateSummary } from '../../lib/bids/bidRoomState'
import { BidRoomStateChip } from './BidRoomStateChip'
import { SearchableSelect } from '../SearchableSelect'
import { starredPricingIdForVersion, type BundlePricing } from '../../lib/bids/coverLetterVersionBundle'
import { letterPriceCountByVersion } from '../../lib/bids/versionStar'
import './BidVersionPicker.css'

type BidVersionPickerProps = {
  bidId: string
  bidVersions: BidVersion[]
  selectedBidVersionId: string | null
  /** Active pricing facet id — the "copy current pricing" source. */
  currentPricingId: string | null
  /** Fallback pricing source (a template) when the bid has no current pricing yet. */
  fallbackPricingSourceId: string | null
  /** Activate a Version (hook switchActiveVersion). */
  onSwitch: (versionId: string) => void
  /** Reload the versions list after create/rename/delete. */
  reloadVersions: () => Promise<void>
  /** "Send… →" jump to the Cover Letter tab, where versions bundle into the submission (v2.2110). */
  onGoToCoverLetter?: () => void
  /** Scenario names by id (bid pricings + templates), so the split modal can say which name the clone keeps (v2.2123). */
  pricingSourceNames?: Record<string, string>
  /** The bid's own GC / builder name — the group a version with no override belongs to (G2, v2.2161). */
  bidGcName?: string | null
  /** bids.bid_date_sent — shown on every GC group when the bid has no per-version sends yet (pre-v2.2124 bids). */
  bidDateSent?: string | null
  /** Per-bid pricing resolve (v2.2367): 'skeleton' shimmers placeholder chips while versions
      load, 'error' says the load failed — both instead of asserting "one packet" too early. */
  resolvePanel?: 'skeleton' | 'error' | 'content'
  /** Package map (v2.2374): renders the Versions button (v2.4692, was 🗺 Map) at the strip's end when provided. */
  onOpenMap?: () => void
}

/** Past this many versions a GC's packet wraps inside its own border on a wide screen too, since one row of them would not fit. */
const MANY_VERSIONS = 5

const chipBase: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.25rem',
  borderRadius: 4,
  cursor: 'pointer',
}

/**
 * Bid-level Version picker shown across Takeoff / Pricing / Cover Letter. A Version is a named
 * variant (its own takeoff + optional pricing). The first "+ New version" splits the bid: it
 * names the current setup AND the new variant (so nothing stays unnamed).
 */
export function BidVersionPicker({
  bidId,
  bidVersions,
  selectedBidVersionId,
  currentPricingId,
  fallbackPricingSourceId,
  onSwitch,
  reloadVersions,
  // v2.2203: Send… → removed from the strip; prop kept so call sites don't churn.
  onGoToCoverLetter: _onGoToCoverLetter,
  pricingSourceNames,
  bidGcName,
  bidDateSent,
  resolvePanel = 'content',
  onOpenMap,
}: BidVersionPickerProps) {
  const { showToast } = useToastContext()
  // The lock (v2.6234): the owner, a dev or a master presses it; the database holds the rule for every write.
  const { user: authUser, role: authRole } = useAuth()
  const lockNames = useUserDisplayNames(bidVersions.map((v) => v.locked_by))
  const [lockBusy, setLockBusy] = useState<string | null>(null)
  const toggleLock = async (v: BidVersion) => {
    if (!authUser) return
    setLockBusy(v.id)
    try {
      const locking = !v.locked_by
      const { error } = await supabase.from('bid_versions').update({ locked_by: locking ? authUser.id : null, locked_at: locking ? new Date().toISOString() : null }).eq('id', v.id)
      if (error) throw error
      showToast(locking ? `Locked ${v.name}: only you edit it now.` : `Unlocked ${v.name}.`, 'success')
      await reloadVersions()
    } catch (e) {
      showToast(formatErrorMessage(e, 'The lock did not change.'), 'error')
    } finally {
      setLockBusy(null)
    }
  }
  const confirmDialog = useConfirmDialog()
  const isUnsplit = bidVersions.length === 0

  const [modalOpen, setModalOpen] = useState(false)
  const [currentName, setCurrentName] = useState('') // first-split only: name for the existing setup
  const [newName, setNewName] = useState('')
  // v2.2365: "Start from" — any version on the bid, so a version copies between GC packets on purpose.
  const [newFromVersionId, setNewFromVersionId] = useState<string | null>(null)
  const [newNameTouched, setNewNameTouched] = useState(false)
  const [clonePricing, setClonePricing] = useState(true)
  const [busy, setBusy] = useState(false)

  const [renaming, setRenaming] = useState<BidVersion | null>(null)
  // G2 (v2.2161): "+ Another GC…" — GC-first packet creation; "+ version" inside a GC group.
  const [addGc, setAddGc] = useState<{ gcId: string; fromVersionId: string; name: string } | null>(null)
  const [newForGcId, setNewForGcId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  // Per-version GC override (v2.1159). '' = use the bid-level GC.
  const [renameGcCustomerId, setRenameGcCustomerId] = useState('')
  const [gcCustomers, setGcCustomers] = useState<Array<{ id: string; name: string }> | null>(null)
  const [gcNamesById, setGcNamesById] = useState<Record<string, string>>({})
  // The bid's prices: each version's ★ is read from them the letter's way (a saved ★ that belongs to
  // another version stands its first price in, v2.4377), and "gets N prices" counts the letter's sections.
  const [pricings, setPricings] = useState<BundlePricing[]>([])
  const [reloadTick, setReloadTick] = useState(0)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const { data } = await supabase.from('price_book_versions').select('id, name, bid_version_id, include_in_submission, sort_order, created_at').eq('bid_id', bidId)
      if (cancelled || !data) return
      setPricings(data)
    })()
    return () => { cancelled = true }
  }, [bidId, bidVersions, reloadTick])
  // v2.2203: "gets N prices" per GC group — the ★ plus offered alternates of each version, as the letter draws them.
  const pricesOnLetter = letterPriceCountByVersion(bidVersions, pricings)
  const starOf = (v: BidVersion) => starredPricingIdForVersion(v, pricings)

  // "Also sent to" GCs (bid_gc_recipients) — those without a version show as shared-letter groups (v2.2163).
  const [recipients, setRecipients] = useState<Array<{ customerId: string; name: string }>>([])
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const { data } = await supabase.from('bid_gc_recipients').select('customer_id, customers(name)').eq('bid_id', bidId)
      if (cancelled) return
      type RecRow = { customer_id: string; customers: { name: string | null } | { name: string | null }[] | null }
      setRecipients(((data ?? []) as RecRow[]).map((r) => ({ customerId: r.customer_id, name: (Array.isArray(r.customers) ? r.customers[0]?.name : r.customers?.name) ?? '—' })))
    })()
    return () => { cancelled = true }
  }, [bidId, bidVersions])

  // Chip tags need names for overridden versions without loading every customer.
  useEffect(() => {
    const missing = [...new Set(bidVersions.map((v) => v.customer_id).filter((id): id is string => !!id))].filter(
      (id) => gcNamesById[id] === undefined,
    )
    if (missing.length === 0) return
    let cancelled = false
    void (async () => {
      const { data } = await supabase.from('customers').select('id, name').in('id', missing)
      if (cancelled || !data) return
      setGcNamesById((prev) => {
        const next = { ...prev }
        for (const c of data) next[c.id] = c.name ?? '—'
        return next
      })
    })()
    return () => { cancelled = true }
  }, [bidVersions, gcNamesById])

  // Full pick-list only once the edit dialog opens.
  useEffect(() => {
    if ((!renaming && !addGc) || gcCustomers !== null) return
    let cancelled = false
    void (async () => {
      const { data } = await supabase.from('customers').select('id, name').order('name')
      if (!cancelled) setGcCustomers((data ?? []).map((c) => ({ id: c.id, name: c.name ?? '—' })))
    })()
    return () => { cancelled = true }
  }, [renaming, addGc, gcCustomers])

  // Per-version sends (v2.2124) → "sent 7/7 · $X" on each chip.
  const [sends, setSends] = useState<VersionSendRow[]>([])
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const { data, error } = await supabase.from('bid_version_sends').select('bid_version_id, sent_on, value, is_alternate, created_at').eq('bid_id', bidId)
      if (!cancelled) setSends(error ? [] : ((data ?? []) as VersionSendRow[]))
    }
    void load()
    const onChanged = () => { void load() }
    window.addEventListener('bid-version-sends-changed', onChanged)
    return () => { cancelled = true; window.removeEventListener('bid-version-sends-changed', onChanged) }
  }, [bidId])
  const latestSends = latestSendByVersion(sends)

  function openNewVersion(forGcId: string | null = null) {
    setCurrentName(isUnsplit ? (bidGcName ?? 'To Plans') : '')
    setNewName(isUnsplit ? 'Value Engineered' : '')
    setNewNameTouched(false)
    setNewFromVersionId(isUnsplit ? null : defaultCopySourceId(bidVersions, forGcId, selectedBidVersionId))
    setClonePricing(true)
    setNewForGcId(forGcId)
    setModalOpen(true)
  }
  /** v2.2216: the × on a shared-letter chip — removes the "Also sent to" record (same as Edit Bid's ×). */
  async function removeSharedLetterGc(gcId: string | null, name: string) {
    if (!gcId) return
    if (!(await confirmDialog({ message: `Remove ${name} from this bid's "Also sent to" list? Their sends and answers aren't affected — this only removes the record that they got the letter.`, confirmLabel: 'Remove', danger: true }))) return
    const { error } = await supabase.from('bid_gc_recipients').delete().eq('bid_id', bidId).eq('customer_id', gcId)
    if (error) { showToast('Could not remove: ' + error.message, 'error'); return }
    await reloadVersions()
    window.dispatchEvent(new Event('bid-gc-outcome-changed'))
  }

  /** Record a GC a version points at as a bid recipient (best-effort, as the rename dialog does). */
  async function stampVersionGc(versionId: string, gcId: string) {
    await supabase.from('bid_versions').update({ customer_id: gcId }).eq('id', versionId)
    try {
      const { data: bidRow } = await supabase.from('bids').select('customer_id').eq('id', bidId).single()
      if ((bidRow?.customer_id ?? null) !== gcId) {
        await (supabase as never as { from: (t: string) => { upsert: (v: object, o: object) => Promise<{ error: { message: string } | null }> } })
          .from('bid_gc_recipients')
          .upsert({ bid_id: bidId, customer_id: gcId, source: 'version' }, { onConflict: 'bid_id,customer_id', ignoreDuplicates: true })
      }
    } catch { /* recipients table is best-effort */ }
  }
  /** G2: "+ Another GC…" — a packet for that GC, starting as a copy of a chosen version (or the unsplit bid). */
  async function submitAddGc() {
    if (!addGc || !addGc.gcId) return
    const gcName = gcCustomers?.find((c) => c.id === addGc.gcId)?.name ?? 'GC'
    const name = addGc.name.trim() || gcName
    setBusy(true)
    try {
      let newId: string | null = null
      if (isUnsplit) {
        const { data, error } = await supabase.rpc('split_bid_into_versions', {
          p_bid_id: bidId,
          p_current_name: bidGcName ?? 'To Plans',
          p_new_name: name,
          // v2.2395: a new packet always copies its source's prices — ALL scenarios
          // (the RPC clones every one; the source id below only steers the ★).
          p_clone_pricing: true,
          p_pricing_source_version_id: (pricingSource ?? null) as string,
        })
        if (error) { showToast(`Failed: ${error.message}`, 'error'); return }
        newId = data as string
      } else {
        const src = bidVersions.find((v) => v.id === addGc.fromVersionId) ?? bidVersions[0]
        if (!src) return
        const srcPricing = starOf(src) ?? (src.id === selectedBidVersionId ? pricingSource : null)
        const { data, error } = await supabase.rpc('create_bid_version', {
          p_bid_id: bidId,
          p_name: name,
          p_source_bid_version_id: src.id,
          p_clone_pricing: true,
          p_pricing_source_version_id: (srcPricing ?? null) as string,
        })
        if (error) { showToast(`Failed: ${error.message}`, 'error'); return }
        newId = data as string
      }
      if (newId) await stampVersionGc(newId, addGc.gcId)
      await reloadVersions()
      // v2.2405 (Wendi's BP384): adding a GC no longer silently switches you onto the NEW
      // packet — she kept pricing after an Add GC believing she was still on her primary,
      // and every price landed on the other GC. Stay where you are; their chip is one click.
      if (isUnsplit && newId) {
        // First split only: the current setup just became the BASE version — select it
        // (that IS where the user was standing; there was no version to stay on before).
        const { data: vs } = await supabase
          .from('bid_versions')
          .select('id')
          .eq('bid_id', bidId)
          .neq('id', newId)
          .order('sort_order', { ascending: true })
          .limit(1)
        const baseId = (vs?.[0] as { id: string } | undefined)?.id
        if (baseId) onSwitch(baseId)
      }
      setAddGc(null)
      const cur = bidVersions.find((v) => v.id === selectedBidVersionId)
      const stayName = (cur?.customer_id ? gcNamesById[cur.customer_id] : null) ?? bidGcName ?? 'your current'
      showToast(`${gcName} added — their packet starts as a copy. You're still on ${stayName}'s packet; click ${gcName}'s chip to price theirs.`, 'success')
    } finally {
      setBusy(false)
    }
  }

  // The Workbench's "Try a variant…" door (v2.2104) opens this picker's
  // new-version modal from below via a window event — no prop drilling
  // through Bids.tsx.
  useEffect(() => {
    const open = () => openNewVersion(null)
    // 'bid-version-picker-open-add-gc' (v2.2163): the Workbench door's "Another GC" opens the
    // GC-first modal. A CustomEvent detail.gcId prefills the GC — the Cover Letter's addressed
    // note dispatches it so "track separately" lands with that builder picked (to-do #133).
    const openAddGc = (e: Event) => setAddGc({ gcId: (e as CustomEvent<{ gcId?: string | null }>).detail?.gcId ?? '', fromVersionId: selectedBidVersionId ?? bidVersions[0]?.id ?? '', name: '' })
    // 'bid-version-picker-reload' (v2.2133): "Adopt an existing bid" created versions outside this component.
    const reload = () => { setReloadTick((t) => t + 1); void reloadVersions() }
    window.addEventListener('bid-version-picker-open-new', open)
    window.addEventListener('bid-version-picker-open-add-gc', openAddGc)
    window.addEventListener('bid-version-picker-reload', reload)
    return () => {
      window.removeEventListener('bid-version-picker-open-new', open)
      window.removeEventListener('bid-version-picker-open-add-gc', openAddGc)
      window.removeEventListener('bid-version-picker-reload', reload)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUnsplit, selectedBidVersionId, bidVersions])

  const pricingSource = currentPricingId ?? fallbackPricingSourceId ?? null
  // v2.2365: the "Another version" modal's chosen source and the ★ its prices would clone from
  // (same derivation as ＋ Add GC: the source's ★, or the active facet when the source is selected).
  const newFromVersion = isUnsplit ? null : (bidVersions.find((v) => v.id === newFromVersionId) ?? bidVersions.find((v) => v.id === selectedBidVersionId) ?? bidVersions[0] ?? null)
  const newFromPricing = isUnsplit ? pricingSource : newFromVersion ? (starOf(newFromVersion) ?? (newFromVersion.id === selectedBidVersionId ? pricingSource : null)) : null
  const newFromPricingName = pricingSourceNames?.[newFromPricing ?? ''] ?? null

  async function submitNewVersion() {
    const variantName = newName.trim()
    if (!variantName) return
    if (!isUnsplit && !selectedBidVersionId) return // defensive: a split bid always has an active version
    // v2.2395: the RPC clones EVERY price scenario the source version owns; the ★/hint
    // only steers which clone gets the star. No more silent skip when the source has no ★.
    const willClonePricing = clonePricing
    setBusy(true)
    try {
      let newId: string | null = null
      if (isUnsplit) {
        // Atomic: materialize the current setup as a named version AND create the variant in one tx.
        const { data, error } = await supabase.rpc('split_bid_into_versions', {
          p_bid_id: bidId,
          p_current_name: currentName.trim() || 'Version 1',
          p_new_name: variantName,
          p_clone_pricing: willClonePricing,
          // nullable uuid in SQL; generated type marks it required.
          p_pricing_source_version_id: (willClonePricing ? pricingSource : null) as string,
        })
        if (error) {
          showToast(`Failed to split into versions: ${error.message}`, 'error')
          await reloadVersions()
          setBusy(false)
          return
        }
        newId = data as string
      } else {
        if (!newFromVersion) return
        const { data, error } = await supabase.rpc('create_bid_version', {
          p_bid_id: bidId,
          p_name: variantName,
          p_source_bid_version_id: newFromVersion.id,
          p_clone_pricing: willClonePricing,
          p_pricing_source_version_id: (willClonePricing ? newFromPricing : null) as string,
        })
        if (error) {
          showToast(`Failed to create version: ${error.message}`, 'error')
          setBusy(false)
          return
        }
        newId = data as string
      }
      if (newId && newForGcId) await stampVersionGc(newId, newForGcId)
      await reloadVersions()
      if (newId) onSwitch(newId)
      setModalOpen(false)
      setNewForGcId(null)
      showToast(`Created version "${variantName}".`, 'success')
    } finally {
      setBusy(false)
    }
  }

  async function submitRename() {
    if (!renaming) return
    const name = renameValue.trim()
    if (!name) return
    setBusy(true)
    try {
      // Update the Version and mirror onto its pricing facet so the submission bundle label matches.
      const [{ error: vErr }, { error: pErr }] = await Promise.all([
        supabase.from('bid_versions').update({ name, customer_id: renameGcCustomerId || null }).eq('id', renaming.id),
        supabase.from('price_book_versions').update({ name }).eq('bid_version_id', renaming.id),
      ])
      if (vErr || pErr) {
        showToast(`Failed to rename: ${(vErr ?? pErr)?.message}`, 'error')
        setBusy(false)
        return
      }
      // Best-effort: a version pointed at a GC records that GC as a bid
      // recipient (bid_gc_recipients, source 'version') so the followup
      // surfaces can queue a call to every GC the bid actually went to.
      if (renameGcCustomerId) {
        try {
          const { data: bidRow } = await supabase.from('bids').select('customer_id').eq('id', bidId).single()
          if ((bidRow?.customer_id ?? null) !== renameGcCustomerId) {
            await (supabase as never as {
              from: (t: string) => { upsert: (v: object, o: object) => Promise<{ error: { message: string } | null }> }
            })
              .from('bid_gc_recipients')
              .upsert(
                { bid_id: bidId, customer_id: renameGcCustomerId, source: 'version' },
                { onConflict: 'bid_id,customer_id', ignoreDuplicates: true },
              )
          }
        } catch {
          // Table may not be deployed yet — the migration's backfill covers these rows.
        }
      }
      await reloadVersions()
      setRenaming(null)
    } finally {
      setBusy(false)
    }
  }

  async function deleteVersion(v: BidVersion) {
    if (bidVersions.length <= 1) {
      showToast('Can’t delete the only version. Add another first.', 'info')
      return
    }
    if (
      !(await confirmDialog({
        message: `Delete version "${v.name}"? Its takeoff and pricing are removed. This can’t be undone.`,
        confirmLabel: 'Delete',
        danger: true,
      }))
    )
      return
    setBusy(true)
    try {
      const { error } = await supabase.from('bid_versions').delete().eq('id', v.id)
      if (error) {
        showToast(`Failed to delete: ${error.message}`, 'error')
        setBusy(false)
        return
      }
      // v2.2216: ＋ Add GC also recorded the GC on "Also sent to" (source 'version'). If this was
      // the GC's last version, that auto-record is now an orphan ghost chip — clean it up.
      // Hand-added rows (source 'manual') are a deliberate record and stay.
      if (v.customer_id && !bidVersions.some((x) => x.id !== v.id && (x.customer_id ?? null) === v.customer_id)) {
        await supabase.from('bid_gc_recipients').delete().eq('bid_id', bidId).eq('customer_id', v.customer_id).eq('source', 'version')
      }
      await reloadVersions()
      if (selectedBidVersionId === v.id) {
        const next = bidVersions.find((x) => x.id !== v.id)
        if (next) onSwitch(next.id)
      }
      setRenaming(null)
    } finally {
      setBusy(false)
    }
  }

  // G2: group versions by the GC they go to (no override = the bid's GC) — shared kernel (v2.2162).
  const groups = groupVersionsByGc(bidVersions, { bidGcName: bidGcName ?? null, gcNames: gcNamesById, latestSends, bidDateSent: bidDateSent ?? null, recipients })
  // Bid Room read-backs (v2.2471): per-GC chip on the Send-to strip.
  const [roomStates, setRoomStates] = useState<Record<string, BidRoomStateSummary>>({})
  useEffect(() => {
    let cancelled = false
    const load = () => {
      void fetchBidRoomStates(bidId).then((m) => {
        if (!cancelled) setRoomStates(m)
      })
    }
    load()
    window.addEventListener('bid-room-changed', load)
    return () => {
      cancelled = true
      window.removeEventListener('bid-room-changed', load)
    }
  }, [bidId])
  if (!groups.some((g) => g.key === '') && (isUnsplit || groups.length === 0)) groups.unshift({ key: '', gcId: null, name: bidGcName ?? 'the GC', versions: [], sentOn: null, sentValue: null, outcome: null })
  const fmtSent = (ymd: string) => { const [, m, d] = ymd.split('-'); return m && d ? `${Number(m)}/${Number(d)}` : ymd }
  const starNameOf = (v: BidVersion) => {
    const id = starOf(v)
    return id ? pricingSourceNames?.[id] ?? pricings.find((p) => p.id === id)?.name ?? null : null
  }

  if (resolvePanel !== 'content') {
    // Loading (or failed) resolve: never claim "one packet" from a not-yet-loaded list.
    const ghost = (w1: number, w2: number) => (
      <span key={w1} aria-hidden style={{ display: 'inline-flex', alignItems: 'center', padding: '0.25rem 0.4rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)' }}>
        <span className="bvp-ghost" style={{ padding: '0 0.3rem' }}>
          <span className="bid-resolve-shimmer" style={{ display: 'block', width: w1, height: 11, borderRadius: 4 }} />
          <span className="bid-resolve-shimmer" style={{ display: 'block', width: w2, height: 8, borderRadius: 4 }} />
        </span>
      </span>
    )
    return (
      <div style={{ marginBottom: '0.6rem' }} data-tour="send-to">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-700)' }} title="One packet per GC — versions draft this bid for different GCs">Send to</span>
          {resolvePanel === 'skeleton' ? (
            <span role="status" aria-label="Loading this bid's packets" style={{ display: 'inline-flex', gap: '0.5rem' }}>
              {ghost(150, 86)}
              {ghost(118, 70)}
            </span>
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', padding: '0.25rem 0.7rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)' }}>
              <span className="bvp-facts">
                <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-red-700)' }}>Couldn't load this bid's packets</span>
                <span style={{ fontSize: '0.625rem', color: 'var(--text-muted)' }}>your versions are safe — nothing was deleted</span>
              </span>
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ marginBottom: '0.6rem' }} data-tour="send-to">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
        <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-700)' }} title="One packet per GC — versions draft this bid for different GCs">Send to</span>
        {groups.map((g) => {
          if (g.sharedLetter) {
            // Same letter as the bid's GC (from "Also sent to"); one click gives it a packet of its own.
            return (
              <div key={g.key} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.25rem 0.4rem', border: '1px dashed var(--border-strong)', borderRadius: 8, background: 'var(--bg-subtle)' }} title="On the bid's “Also sent to” list — got the same letter as the bid's GC">
                <span className="bvp-facts" style={{ padding: '0 0.3rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-700)' }}>{g.name}</span>
                  <span style={{ fontSize: '0.625rem', color: 'var(--text-muted)' }}>same letter{g.sentOn ? ` · sent ${fmtSent(g.sentOn)}` : ''}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAddGc({ gcId: g.gcId ?? '', fromVersionId: selectedBidVersionId ?? bidVersions[0]?.id ?? '', name: '' })}
                  title={`Give ${g.name} its own packet — its own prices, send date and answer`}
                  style={{ padding: '0.2rem 0.45rem', background: 'none', border: '1px dashed var(--border-strong)', borderRadius: 4, cursor: 'pointer', fontSize: '0.7rem', color: 'var(--text-muted)' }}
                >
                  track separately
                </button>
                <button
                  type="button"
                  onClick={() => void removeSharedLetterGc(g.gcId, g.name)}
                  title={`Remove ${g.name} from this bid's "Also sent to" list`}
                  aria-label={`Remove ${g.name} from Also sent to`}
                  style={{ padding: '0 0.25rem', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1 }}
                >
                  ×
                </button>
              </div>
            )
          }
          const groupActive = !isUnsplit && g.versions.some((v) => v.id === selectedBidVersionId)
          const sentOn = g.sentOn
          const first = g.versions[0]
          return (
            <div
              key={g.key || 'bid-default'}
              // A packet with many versions keeps wrapping inside its border at every width; the rest hold one row on a wide screen (BidVersionPicker.css).
              className={g.versions.length > MANY_VERSIONS ? 'bvp-group bvp-group--many' : 'bvp-group'}
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.25rem 0.4rem', border: groupActive || isUnsplit ? '1px solid #3b82f6' : '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', boxShadow: groupActive ? 'inset 0 0 0 1px #3b82f6' : 'none' }}
            >
              <button
                type="button"
                onClick={() => { if (first && first.id !== selectedBidVersionId) onSwitch(first.id) }}
                title={isUnsplit ? 'This bid goes to this GC' : `Work on ${g.name}'s packet`}
                className="bvp-facts"
                style={{ background: 'none', border: 'none', cursor: first ? 'pointer' : 'default', padding: '0 0.3rem', textAlign: 'left', color: 'var(--text-strong)' }}
              >
                <span style={{ fontWeight: 700, fontSize: '0.82rem' }}>{g.name}</span>
                {/* v2.9861: no "N versions" here, since the versions sit right beside the name. */}
                <span style={{ fontSize: '0.625rem', color: sentOn ? 'var(--text-green-600)' : 'var(--text-muted)' }}>
                  {sentOn ? `sent ${fmtSent(sentOn)}` : 'not sent'}{isUnsplit ? ' · one packet' : ''}
                  {(() => {
                    // v2.2203: how many prices this GC receives (★ + offered alternates across their versions).
                    const n = g.versions.reduce((sum, v) => sum + (pricesOnLetter[v.id] ?? 0), 0)
                    return g.versions.length > 0 && n > 0 ? (
                      <span title="Prices on this GC's letter — the ★ base plus offered alternates" style={{ marginLeft: '0.35rem', fontSize: '0.6rem', fontWeight: 700, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', borderRadius: 999, padding: '0.06rem 0.4rem', whiteSpace: 'nowrap' }}>
                        gets {n} price{n === 1 ? '' : 's'}
                      </span>
                    ) : null
                  })()}
                </span>
                {roomStates[roomGcKey(g.gcId)] ? (
                  <span className="bvp-room">
                    <BidRoomStateChip state={roomStates[roomGcKey(g.gcId)]} compact />
                  </span>
                ) : null}
              </button>
              {g.versions.map((v) => {
                const active = selectedBidVersionId === v.id
                return (
                  <span key={v.id} className="bvp-chip" style={{ ...chipBase, background: active ? 'var(--bg-blue-200)' : 'var(--bg-muted)', border: active ? '1px solid #3b82f6' : '1px solid var(--border-strong)' }}>
                    <button type="button" className="bvp-facts" onClick={() => onSwitch(v.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: active ? 600 : 400, padding: 0, textAlign: 'left' }}>
                      <span className="bvp-name" title={v.name}>{v.name}</span>
                      <span style={{ fontSize: '0.625rem', color: v.include_in_submission ? 'var(--text-green-600)' : 'var(--text-muted)', fontWeight: 600 }}>
                        {v.include_in_submission ? `in letter ✓ · ${v.is_alternate ? 'alternate' : 'base'}` : 'not in letter'}
                      </span>
                      {(() => { const b = formatSendBadge(latestSends[v.id]); return b ? <span style={{ fontSize: '0.625rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{b}</span> : null })()}
                      {/* The lock (v2.6234): who holds it, and whom to ask; the database refuses the others' writes. */}
                      {v.locked_by ? (
                        <span data-testid="bid-version-lock-badge" title={lockTitleWords(v, authUser?.id, (id) => lockNames[id])} style={{ fontSize: '0.625rem', color: 'var(--text-amber-800)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          🔒 {lockBadgeWords(v, authUser?.id, (id) => lockNames[id])}
                        </span>
                      ) : null}
                    </button>
                    <button type="button" onClick={() => { setRenaming(v); setRenameValue(v.name); setRenameGcCustomerId(v.customer_id ?? '') }} style={{ padding: '0.15rem', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.875rem' }} title="Rename / delete version">✎</button>
                    {mayLock(v, authUser?.id, authRole) ? (
                      <button type="button" onClick={() => void toggleLock(v)} disabled={lockBusy === v.id} style={{ padding: '0.15rem', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.8rem' }} title={LOCK_PRESS_TITLE} aria-label={`Lock ${v.name}`} data-testid="bid-version-lock">
                        🔓
                      </button>
                    ) : mayUnlock(v, authUser?.id, authRole) ? (
                      <button type="button" onClick={() => void toggleLock(v)} disabled={lockBusy === v.id} style={{ padding: '0.15rem', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.8rem' }} title={UNLOCK_PRESS_TITLE} aria-label={`Unlock ${v.name}`} data-testid="bid-version-unlock">
                        🔒
                      </button>
                    ) : null}
                  </span>
                )
              })}
              <button
                type="button"
                onClick={() => openNewVersion(g.gcId)}
                title={`Another version for ${g.name} — its own takeoff and prices, starting from any version on the bid (copy another GC's version in here, or make a VE). For another price only, use the Pricing page.`}
                style={{ padding: '0.2rem 0.45rem', background: 'none', border: '1px dashed var(--border-strong)', borderRadius: 4, cursor: 'pointer', fontSize: '0.7rem', color: 'var(--text-muted)' }}
              >
                + version
              </button>
            </div>
          )
        })}
        <button
          type="button"
          onClick={() => setAddGc({ gcId: '', fromVersionId: selectedBidVersionId ?? bidVersions[0]?.id ?? '', name: '' })}
          style={{ padding: '0.3rem 0.6rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: '0.8125rem', lineHeight: 1.25, textAlign: 'center', whiteSpace: 'nowrap' }}
          title="Send this bid to another GC — a packet that starts as a copy"
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <span aria-hidden style={{ fontSize: '1rem', lineHeight: 1 }}>＋</span>
            <span style={{ lineHeight: 1.25 }}>Add GC</span>
          </span>
        </button>
        {onOpenMap ? (
          <button
            type="button"
            onClick={onOpenMap}
            title="Versions — every GC, version, and price on this bid, with values, in one tree"
            style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.28rem 0.75rem', background: 'var(--surface)', color: 'var(--text-blue-500)', border: '1px solid #3b82f6', borderRadius: 999, cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap' }}
          >
            Versions
          </button>
        ) : null}
      </div>

      {modalOpen && (
        <Overlay onClose={() => !busy && setModalOpen(false)}>
          <h3 style={{ margin: '0 0 1rem' }}>{isUnsplit ? 'Split into two versions' : newForGcId ? `Another version for ${gcNamesById[newForGcId] ?? 'this GC'}` : 'Another version'}</h3>
          {!isUnsplit ? <p style={{ margin: '-0.6rem 0 0.8rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>Its own takeoff and prices. Start from any version on this bid — pick one from another GC to copy it into this packet.</p> : null}
          {!isUnsplit && (
            <label style={{ display: 'block', marginBottom: '0.75rem' }}>
              <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500, fontSize: '0.875rem' }}>Start from</span>
              <select
                value={newFromVersion?.id ?? ''}
                onChange={(e) => {
                  const src = bidVersions.find((v) => v.id === e.target.value)
                  setNewFromVersionId(e.target.value)
                  // Copying another GC's version over: pre-fill its name until the user types one.
                  if (!newNameTouched && src) setNewName((src.customer_id ?? null) !== (newForGcId ?? null) ? src.name : '')
                }}
                style={inputStyle}
              >
                {bidVersions.map((v) => <option key={v.id} value={v.id}>{(v.customer_id ? gcNamesById[v.customer_id] ?? '…' : bidGcName ?? 'bid GC')} · {v.name}{starNameOf(v) ? ` · ★ ${starNameOf(v)}` : ' · no prices'}</option>)}
              </select>
              {/* #137 PR 3: the sub-line follows the checkbox below — unchecked, prices do NOT come along. */}
              <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                {clonePricing ? 'copies its counts, takeoff and prices' : 'copies its counts and takeoff — the new version starts unpriced; the Pricing tab will offer your books'}
              </span>
            </label>
          )}
          {isUnsplit && (
            <p style={{ margin: '0 0 0.75rem', color: 'var(--text-600)', fontSize: '0.875rem' }}>
              Name what you have now, then the new one. Each becomes its own bid — its own counts, takeoff and prices from here — sendable separately or bundled in one cover letter.
            </p>
          )}
          {isUnsplit && (
            <label style={{ display: 'block', marginBottom: '0.75rem' }}>
              <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500, fontSize: '0.875rem' }}>Name this bid</span>
              <input value={currentName} onChange={(e) => setCurrentName(e.target.value)} placeholder="e.g. To Plans"
                style={inputStyle} />
            </label>
          )}
          <label style={{ display: 'block', marginBottom: '0.75rem' }}>
            <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500, fontSize: '0.875rem' }}>{isUnsplit ? 'Name the new bid' : 'Name'}</span>
            <input value={newName} onChange={(e) => { setNewName(e.target.value); setNewNameTouched(true) }} placeholder="e.g. Value Engineered" autoFocus
              style={inputStyle} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: isUnsplit ? '0.25rem' : '1rem', fontSize: '0.875rem' }}>
            <input type="checkbox" checked={clonePricing} onChange={(e) => setClonePricing(e.target.checked)} />
            <span>Copy all {isUnsplit ? 'this bid’s' : 'the source’s'} prices{newFromPricingName ? <> — every price option comes along; ★ stays on <strong>{newFromPricingName}</strong></> : ' — every price option comes along'}</span>
          </label>
          {/* #137 follow-up: the unsplit window's sub-line follows the checkbox too (v2.5690 gave the
              split path's "Start from" line the same honesty) — unchecked, the new bid starts unpriced. */}
          {isUnsplit && (
            <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0 0 1rem 1.45rem' }}>
              {clonePricing
                ? 'both bids come out priced — the new one gets its own copy of every price option'
                : `${currentName.trim() || 'the current setup'} keeps the prices — the new bid starts unpriced; the Pricing tab will offer your books`}
            </span>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" onClick={() => setModalOpen(false)} disabled={busy} style={btnGhost}>Cancel</button>
            <button type="button" onClick={submitNewVersion} disabled={busy || !newName.trim()} style={btnPrimary}>
              {busy ? 'Working…' : isUnsplit ? 'Split' : 'Create'}
            </button>
          </div>
        </Overlay>
      )}

      {addGc && (
        <Overlay onClose={() => !busy && setAddGc(null)}>
          <h3 style={{ margin: '0 0 0.5rem' }}>Send this bid to another GC</h3>
          <p style={{ margin: '0 0 0.75rem', color: 'var(--text-600)', fontSize: '0.875rem' }}>
            Makes a packet for that GC — a version named after them, pointed at them, starting as a copy. Their letter, sends and outcome are tracked on their own.
          </p>
          <label style={{ display: 'block', marginBottom: '0.75rem' }}>
            <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500, fontSize: '0.875rem' }}>GC / builder</span>
            {/* v2.2399 (Wendi): the customer list is long — type-to-search instead of a scroll hunt. */}
            <SearchableSelect
              value={addGc.gcId}
              onChange={(v) => setAddGc((st) => st && { ...st, gcId: v })}
              options={(gcCustomers ?? []).map((c) => ({ value: c.id, label: c.name }))}
              placeholder={gcCustomers ? 'Pick a GC…' : 'Loading…'}
              searchable
              fillViewportHeight
              listAriaLabel="GC / builder"
            />
          </label>
          {!isUnsplit ? (
            <label style={{ display: 'block', marginBottom: '0.75rem' }}>
              <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500, fontSize: '0.875rem' }}>Start from</span>
              <select value={addGc.fromVersionId} onChange={(e) => setAddGc((st) => st && { ...st, fromVersionId: e.target.value })} style={inputStyle}>
                {bidVersions.map((v) => <option key={v.id} value={v.id}>{(v.customer_id ? gcNamesById[v.customer_id] ?? '…' : bidGcName ?? 'bid GC')} · {v.name}{starNameOf(v) ? ` · ★ ${starNameOf(v)}` : ' · no prices'}</option>)}
              </select>
              <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>copies its counts, takeoff and prices</span>
            </label>
          ) : (
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>This bid isn't split yet — its current setup becomes <strong>{bidGcName ?? 'To Plans'}</strong>'s packet and the new GC starts as a copy of it.</p>
          )}
          <label style={{ display: 'block', marginBottom: '1rem' }}>
            <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500, fontSize: '0.875rem' }}>Name (optional)</span>
            <input value={addGc.name} onChange={(e) => setAddGc((st) => st && { ...st, name: e.target.value })} placeholder={gcCustomers?.find((c) => c.id === addGc.gcId)?.name ?? 'defaults to the GC name'} style={inputStyle} />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" onClick={() => setAddGc(null)} disabled={busy} style={btnGhost}>Cancel</button>
            <button type="button" onClick={() => void submitAddGc()} disabled={busy || !addGc.gcId} style={btnPrimary}>{busy ? 'Working…' : 'Add GC'}</button>
          </div>
        </Overlay>
      )}

      {renaming && (
        <Overlay onClose={() => !busy && setRenaming(null)}>
          <h3 style={{ margin: '0 0 1rem' }}>Version</h3>
          <label style={{ display: 'block', marginBottom: '0.75rem' }}>
            <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500, fontSize: '0.875rem' }}>Name</span>
            <input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} autoFocus style={inputStyle} />
          </label>
          <label style={{ display: 'block', marginBottom: '0.35rem' }}>
            <span style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500, fontSize: '0.875rem' }}>GC this version goes to</span>
            {/* Same long list as Add GC — searchable too (v2.2399). */}
            <SearchableSelect
              value={renameGcCustomerId}
              onChange={setRenameGcCustomerId}
              options={(gcCustomers ?? []).map((c) => ({ value: c.id, label: c.name }))}
              emptyOption={{ value: '', label: `The bid's GC${bidGcName ? ` (${bidGcName})` : ''}` }}
              searchable
              fillViewportHeight
              listAriaLabel="GC this version goes to"
            />
          </label>
          <p style={{ margin: '0 0 1rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Cover letters group versions by GC — each GC gets its own document with only their pricing.
          </p>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
            <button type="button" onClick={() => deleteVersion(renaming)} disabled={busy}
              style={{ ...btnGhost, color: 'var(--text-red-700)', borderColor: '#fecaca' }}>Delete</button>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={() => setRenaming(null)} disabled={busy} style={btnGhost}>Cancel</button>
              <button type="button" onClick={submitRename} disabled={busy || !renameValue.trim()} style={btnPrimary}>Save</button>
            </div>
          </div>
        </Overlay>
      )}
    </div>
  )
}

const inputStyle: React.CSSProperties = { width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box' }
const btnGhost: React.CSSProperties = { padding: '0.5rem 1rem', background: 'var(--bg-muted)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer' }
const btnPrimary: React.CSSProperties = { padding: '0.5rem 1rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }

function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 760, paddingTop: 'var(--app-top-chrome, 0px)' }} onClick={onClose}>
      <div role="dialog" aria-modal="true" style={{ background: 'var(--surface)', borderRadius: 8, padding: '1.5rem', minWidth: 360, maxWidth: '90vw', boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}
