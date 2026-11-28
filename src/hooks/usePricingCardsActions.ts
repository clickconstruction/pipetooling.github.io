/**
 * Bids → Pricing, the cards-row actions: what a press on a price card, behind ＋ Add price and on the start panel
 * does. Moved out of `BidsPricingTab` as they stood (punch list #46, row 1, v2.8790): the seven state values these
 * actions set, and nine functions.
 *
 * - `viewWorkbenchScenario`: a card's click. It views a price and saves nothing.
 * - `makeScenarioCustomerFacing`: ☆ make base, after its confirm window.
 * - `setScenarioOffered`: offer as alternate, and stop offering.
 * - `createOwnTakeoffAlternate`: the door's own-takeoff choice, one of two rpcs by whether the bid is in versions yet.
 * - `createPriceOption`: Another price, a named copy of a price.
 * - `copyBasePriceFromVersion`: the start panel's copy of another version's ★, re-keyed to this version's rows
 *   through `rekeyClonedPricingToVersion`, which stays inside the hook.
 * - `copyPricesIntoViewedScenario`: copy prices, onto an empty price.
 * - `savePricingEdit`: the ✎ window's Save, a rename.
 *
 * The hook holds no effect, so where the tab calls it changes no order among the tab's effects. The tab still owns
 * the door's open flag, the adopt window's, the freeze after a write, the lock on a sent bid's price rows and one
 * row's price write, and hands the last three in. The hook draws nothing: the row is `PricingCardsRow`, the
 * windows are in `PricingPriceWindows`, and the start panel is `PricingStartPanel`.
 */
import { useState } from 'react'

import type { BidAction } from '../lib/bids/bidActionHeader'
import type { BidCountRowCustomPrice, BidPricingAssignment, BidVersion, PriceBookEntryWithFixture, PriceBookVersion } from '../lib/bids/bidPricingEngineTypes'
import { copyPricesCrossesVersions, copyPricesOutcomeWords, copyPricesPlan } from '../lib/bids/copyPricesPlan'
import { rekeyClonedPricingToVersion as rekeyClonedPricing, rekeyRowMap } from '../lib/bids/rekeyClonedPricing'
import { scenarioPricingRows } from '../lib/bids/scenarioPricingRows'
import { formatCurrency } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { BidWithBuilder } from '../types/bidWithBuilder'
import type { BidCountRow } from '../types/bids'

export type PricingCardsActionsArgs = {
  selectedBidForPricing: BidWithBuilder | null
  bidVersions: BidVersion[]
  /** Every price of the bid. */
  priceBookVersions: PriceBookVersion[]
  /** The count rows of the version on screen: where copied prices land. */
  pricingCountRows: BidCountRow[]
  selectedBidVersionId: string | null
  /** The price open on the Workbench. */
  selectedPricingVersionId: string | null
  /** The solver's proposals on screen, if any: viewing another price says they are set aside. */
  wbPreview: Record<string, number> | null
  setSelectedPricingVersionId: (pricingId: string | null) => void
  /** The solve's landing chip describes the price it was solved on, so a view clears it. */
  setWbSolveLanding: (landing: { pct: number; rows: number } | null) => void
  setError: (message: string | null) => void
  showToast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void
  confirmDialog: (options: { title: string; message: string; confirmLabel: string }) => Promise<boolean>
  loadPriceBookEntries: (versionId: string | null) => Promise<void>
  loadBidPricings: (bidId: string) => Promise<PriceBookVersion[] | null>
  loadBidPricingAssignments: (bidId: string, versionId: string | null, signal?: AbortSignal) => Promise<void>
  reloadPricingForBid: (bidId: string, signal?: AbortSignal) => Promise<void>
  reloadBidVersions: () => Promise<void>
  saveBidSelectedPriceBookVersion: (bidId: string, versionId: string | null, action?: BidAction) => Promise<boolean>
  onSwitchBidVersion: (versionId: string) => void
  /** The GC a version's letter goes to, as the tab names it. */
  gcNameForVersion: (versionId: string | null) => string
  shortGc: (name: string) => string
  /** A price write landed: the priced-margin stamp reads the strip once it settles. */
  armPricedMarginStamp: () => void
  /** The tab's sent-bid lock on its price rows: false, with its toast, when a write must not happen. */
  guardPriceRowsWrite: () => boolean
  /** One row's price write, with no reload. */
  writeUnitPriceOverrideRow: (countRowId: string, value: number | null, action?: BidAction) => Promise<{ message: string } | null>
  /** The first price written on a shared book freezes the bid's own copy. */
  freezeSharedPricingAfterWrite: () => Promise<void>
  /** Copies a price into the bid and makes it the open one; answers the copy's id. */
  cloneTemplateIntoBidAndActivate: (sourceVersionId: string, name: string, action?: BidAction) => Promise<string | null>
}

export function usePricingCardsActions({
  selectedBidForPricing,
  bidVersions,
  priceBookVersions,
  pricingCountRows,
  selectedBidVersionId,
  selectedPricingVersionId,
  wbPreview,
  setSelectedPricingVersionId,
  setWbSolveLanding,
  setError,
  showToast,
  confirmDialog,
  loadPriceBookEntries,
  loadBidPricings,
  loadBidPricingAssignments,
  reloadPricingForBid,
  reloadBidVersions,
  saveBidSelectedPriceBookVersion,
  onSwitchBidVersion,
  gcNameForVersion,
  shortGc,
  armPricedMarginStamp,
  guardPriceRowsWrite,
  writeUnitPriceOverrideRow,
  freezeSharedPricingAfterWrite,
  cloneTemplateIntoBidAndActivate,
}: PricingCardsActionsArgs) {
  const [wbCopyingPrices, setWbCopyingPrices] = useState(false)
  const [wbCloning, setWbCloning] = useState(false)
  const [addPriceOpen, setAddPriceOpen] = useState<{ name: string; fromId: string | null; offer: boolean } | null>(null)
  const [copyingGcPrice, setCopyingGcPrice] = useState(false)
  const [addOwnTakeoffOpen, setAddOwnTakeoffOpen] = useState<{ name: string } | null>(null)
  const [creatingOwnTakeoffAlt, setCreatingOwnTakeoffAlt] = useState(false)

  /** The ✎ on a price card opens this modal — rename + delete, mirroring the Version modal (artifact a4133103). */
  const [pricingEdit, setPricingEdit] = useState<{ id: string; name: string } | null>(null)
  async function savePricingEdit() {
    if (!pricingEdit) return
    const name = pricingEdit.name.trim()
    const current = priceBookVersions.find((p) => p.id === pricingEdit.id)?.name
    setPricingEdit(null)
    if (!name || !current || name === current) return
    const { error: renameErr } = await supabase.from('price_book_versions').update({ name }).eq('id', pricingEdit.id)
    if (renameErr) { showToast('Could not rename: ' + renameErr.message, 'error'); return }
    if (selectedBidForPricing) await loadBidPricings(selectedBidForPricing.id)
    window.dispatchEvent(new Event('bid-version-picker-reload'))
  }

  /** View a scenario without touching what the customer sees. The outgoing scenario's preview stays stashed under its own id. */
  function viewWorkbenchScenario(versionId: string) {
    if (wbPreview && Object.keys(wbPreview).length > 0) {
      showToast('Preview set aside — it’ll be here when you view this price again.', 'info')
    }
    setWbSolveLanding(null)
    setSelectedPricingVersionId(versionId)
    void loadPriceBookEntries(versionId)
  }

  /** The deliberate ★ action: confirm, then persist the scenario the customer sees. */
  async function makeScenarioCustomerFacing(v: { id: string; name: string }, revenue: number | null) {
    const bid = selectedBidForPricing
    if (!bid) return
    const amount = revenue != null ? `$${formatCurrency(revenue)}` : 'its current total'
    const gc = gcNameForVersion(selectedBidVersionId)
    const ok = await confirmDialog({
      title: `Make "${v.name}" the base price for ${gc}?`,
      message: `The Cover Letter, Share, Print, and the bid value will show ${amount}.`,
      confirmLabel: 'Make base',
    })
    if (!ok) return
    if (v.id !== selectedPricingVersionId) viewWorkbenchScenario(v.id)
    if (!(await saveBidSelectedPriceBookVersion(bid.id, v.id))) return
    // The base is never also an "offered alternate".
    await supabase.from('price_book_versions').update({ include_in_submission: false }).eq('id', v.id)
    await loadBidPricings(bid.id)
    armPricedMarginStamp()
    showToast(`"${v.name}" is now ${gc}'s base price.`, 'success')
  }

  /** G1: offer (or stop offering) a non-base price to this GC as an alternate on their letter. */
  async function setScenarioOffered(v: { id: string; name: string }, offered: boolean) {
    const bid = selectedBidForPricing
    if (!bid) return
    const { error: err } = await supabase.from('price_book_versions').update({ include_in_submission: offered }).eq('id', v.id)
    if (err) { showToast('Could not update: ' + err.message, 'error'); return }
    await loadBidPricings(bid.id)
    const gc = shortGc(gcNameForVersion(selectedBidVersionId))
    showToast(offered ? `"${v.name}" offered to ${gc} as an alternate.` : `"${v.name}" no longer offered to ${gc}.`, 'success')
  }

  /** The ＋ Add price door's new choice: a same-GC version marked Alternate — its own
      counts + takeoff + prices, cloned from the active version (clone-all, v2.2395). */
  async function createOwnTakeoffAlternate(name: string) {
    const bid = selectedBidForPricing
    const trimmed = name.trim()
    if (!bid || !trimmed || creatingOwnTakeoffAlt) return
    setCreatingOwnTakeoffAlt(true)
    try {
      const activeVersion = selectedBidVersionId ? (bidVersions.find((v) => v.id === selectedBidVersionId) ?? null) : null
      const pricingSourceId = activeVersion?.starred_price_book_version_id ?? selectedPricingVersionId
      let newId: string | null = null
      if (!selectedBidVersionId) {
        // Unsplit bid: one atomic split — the current setup becomes the named base.
        const { data, error: err } = await supabase.rpc('split_bid_into_versions', {
          p_bid_id: bid.id,
          p_current_name: gcNameForVersion(null),
          p_new_name: trimmed,
          p_clone_pricing: true,
          p_pricing_source_version_id: pricingSourceId as string,
        })
        if (err) {
          showToast(`Could not create the alternate: ${err.message}`, 'error')
          return
        }
        newId = (data as string) ?? null
      } else {
        const { data, error: err } = await supabase.rpc('create_bid_version', {
          p_bid_id: bid.id,
          p_name: trimmed,
          p_source_bid_version_id: selectedBidVersionId,
          p_clone_pricing: true,
          p_pricing_source_version_id: pricingSourceId as string,
        })
        if (err) {
          showToast(`Could not create the alternate: ${err.message}`, 'error')
          return
        }
        newId = (data as string) ?? null
      }
      if (!newId) return
      const { error: stampErr } = await supabase
        .from('bid_versions')
        .update({ is_alternate: true, include_in_submission: true, customer_id: activeVersion?.customer_id ?? null })
        .eq('id', newId)
      if (stampErr) showToast(`Created, but couldn't mark it as an alternate: ${stampErr.message}`, 'error')
      await reloadBidVersions()
      window.dispatchEvent(new Event('bid-version-picker-reload'))
      setAddOwnTakeoffOpen(null)
      onSwitchBidVersion(newId)
      showToast(`"${trimmed}" created with its own takeoff — a copy of this bid's counts, takeoff and prices. Swap materials in Takeoffs; the margin follows.`, 'success')
    } finally {
      setCreatingOwnTakeoffAlt(false)
    }
  }

  /** G1: "Another price for this GC" — named clone of a scenario, optionally offered right away. */
  async function createPriceOption(name: string, fromId: string | null, offer: boolean) {
    const bid = selectedBidForPricing
    const source = priceBookVersions.find((p) => p.id === (fromId ?? selectedPricingVersionId))
    if (!bid || !source) return
    setWbCloning(true)
    try {
      const { data, error: err } = await supabase.rpc('clone_price_book_version_to_bid', { p_source_version_id: source.id, p_bid_id: bid.id, p_name: name })
      if (err) { setError(err.message); return }
      const newId = (data as string) ?? null
      if (newId) {
        const patch: { bid_version_id?: string; include_in_submission: boolean } = { include_in_submission: offer }
        if (selectedBidVersionId) patch.bid_version_id = selectedBidVersionId
        await supabase.from('price_book_versions').update(patch).eq('id', newId)
      }
      await loadBidPricings(bid.id)
      if (newId) viewWorkbenchScenario(newId)
      const gc = shortGc(gcNameForVersion(selectedBidVersionId))
      showToast(offer ? `"${name}" created from ${source.name} — offered to ${gc} as an alternate.` : `"${name}" created from ${source.name}.`, 'success')
      setAddPriceOpen(null)
    } finally {
      setWbCloning(false)
    }
  }

  /**
   * Re-key a just-cloned pricing's count-row children (custom prices, assignments, submission hides)
   * from the SOURCE version's rows onto the TARGET version's rows, matched by fixture name (v2.2405).
   * The reads, the plan and the writes are `lib/bids/rekeyClonedPricing.ts`; a failure is said here.
   */
  async function rekeyClonedPricingToVersion(
    bidId: string,
    pricingId: string,
    sourceBidVersionId: string,
    targetBidVersionId: string,
  ): Promise<{ matched: number; dropped: number } | null> {
    const res = await rekeyClonedPricing(supabase, { bidId, pricingId, sourceBidVersionId, targetBidVersionId, alternateGroupTags: selectedBidForPricing?.alternate_group_tags ?? [] })
    if (!res.ok) {
      setError(res.error)
      return null
    }
    return { matched: res.matched, dropped: res.dropped }
  }

  /** G1: a GC with no prices yet starts from another GC's base price (clone of that version's ★). */
  async function copyBasePriceFromVersion(sourceVersionId: string) {
    const bid = selectedBidForPricing
    const src = bidVersions.find((v) => v.id === sourceVersionId)
    const starId = src?.starred_price_book_version_id ?? null
    const star = starId ? priceBookVersions.find((p) => p.id === starId) : null
    if (!bid || !star || !selectedBidVersionId) return
    setCopyingGcPrice(true)
    try {
      const newId = await cloneTemplateIntoBidAndActivate(star.id, star.name)
      if (!newId) return
      // Each version owns its OWN count rows (v2.2132) — re-key the clone's prices
      // onto THIS packet's rows by fixture name or the copy is invisible (v2.2405).
      const rekey = await rekeyClonedPricingToVersion(bid.id, newId, sourceVersionId, selectedBidVersionId)
      await Promise.all([loadBidPricingAssignments(bid.id, newId), reloadPricingForBid(bid.id)])
      // Two versions of the SAME GC (#137): the GC's name twice says nothing — name the versions.
      const target = bidVersions.find((v) => v.id === selectedBidVersionId)
      const sameGc = (src?.customer_id ?? null) === (target?.customer_id ?? null)
      const gcFrom = sameGc ? src?.name || gcNameForVersion(sourceVersionId) : gcNameForVersion(sourceVersionId)
      const gcTo = sameGc ? target?.name || gcNameForVersion(selectedBidVersionId) : gcNameForVersion(selectedBidVersionId)
      const copiedWhat = sameGc ? `Copied the prices from ${gcFrom}` : `Copied ${gcFrom}'s base price`
      if (rekey && rekey.dropped > 0) {
        showToast(
          `${copiedWhat} into ${gcTo} — ${rekey.matched} price${rekey.matched === 1 ? '' : 's'} matched this packet's counts; ${rekey.dropped} had no matching row here.`,
          'info',
        )
      } else {
        showToast(`${copiedWhat} into ${gcTo} — now its base.`, 'success')
      }
    } finally {
      setCopyingGcPrice(false)
    }
  }

  /**
   * Fill the VIEWED (empty) scenario with another scenario's effective prices. Computes the
   * source's per-row prices with the shared calc kernel, then writes them through the same
   * per-row override path as hand-typing each one.
   *
   * A source from ANOTHER packet keys its assignments/custom prices to that version's own
   * count rows (v2.2132), so it must be computed against THOSE rows and re-keyed onto this
   * packet's rows by fixture name — same repair as copyBasePriceFromVersion (v2.2405).
   */
  async function copyPricesIntoViewedScenario(sourceId: string) {
    if (!guardPriceRowsWrite()) return
    const bid = selectedBidForPricing
    const targetId = selectedPricingVersionId
    if (!bid || !targetId || targetId === sourceId) return
    setWbCopyingPrices(true)
    try {
      const sourceBidVersionId = priceBookVersions.find((p) => p.id === sourceId)?.bid_version_id ?? null
      const crossVersion = copyPricesCrossesVersions(sourceBidVersionId, selectedBidVersionId)
      let sourceCountRows: Array<{ id: string; fixture: string | null; count: number | string | null; group_tag: string | null }> = pricingCountRows
      if (crossVersion && sourceBidVersionId != null) {
        const { data, error: err } = await supabase
          .from('bids_count_rows')
          .select('id, fixture, count, group_tag')
          .eq('bid_id', bid.id)
          .eq('bid_version_id', sourceBidVersionId)
        if (err) {
          setError(err.message)
          return
        }
        sourceCountRows = (data ?? []) as Array<{ id: string; fixture: string | null; count: number | string | null; group_tag: string | null }>
      }
      const [entriesRes, assignRes, customRes] = await Promise.all([
        supabase.from('price_book_entries').select('*, fixture_types(name)').eq('version_id', sourceId),
        supabase.from('bid_pricing_assignments').select('*').eq('bid_id', bid.id).eq('price_book_version_id', sourceId),
        supabase.from('bid_count_row_custom_prices').select('*').eq('bid_id', bid.id).eq('price_book_version_id', sourceId),
      ])
      // Prices only, on the source's own rows; the reads above are already scoped to sourceId (v2.3853: the one kernel).
      const result = scenarioPricingRows({
        scenarioId: sourceId,
        countRows: sourceCountRows,
        entries: (entriesRes.data as PriceBookEntryWithFixture[]) ?? [],
        assignments: (assignRes.data as BidPricingAssignment[]) ?? [],
        customPrices: (customRes.data as BidCountRowCustomPrice[]) ?? [],
      })
      const rowMap = crossVersion
        ? rekeyRowMap(
            sourceCountRows.map((r) => ({ id: r.id, fixture: r.fixture, group_tag: r.group_tag })),
            pricingCountRows.map((r) => ({ id: r.id, fixture: r.fixture, group_tag: r.group_tag })),
            selectedBidForPricing?.alternate_group_tags ?? [],
          )
        : null
      // Which price lands on which row, and how many had no row here: `lib/bids/copyPricesPlan.ts`.
      const plan = copyPricesPlan(result.rows, rowMap)
      let copied = 0
      for (const w of plan.writes) {
        const err = await writeUnitPriceOverrideRow(w.targetRowId, w.unitPrice)
        if (err) {
          setError(err.message)
          return
        }
        copied++
      }
      await loadBidPricingAssignments(bid.id, targetId)
      await freezeSharedPricingAfterWrite()
      const sourceName = priceBookVersions.find((p) => p.id === sourceId)?.name ?? 'the other scenario'
      const said = copyPricesOutcomeWords(copied, plan.dropped, sourceName)
      showToast(said.message, said.tone)
    } finally {
      setWbCopyingPrices(false)
    }
  }

  return {
    wbCopyingPrices,
    wbCloning,
    addPriceOpen,
    setAddPriceOpen,
    copyingGcPrice,
    addOwnTakeoffOpen,
    setAddOwnTakeoffOpen,
    creatingOwnTakeoffAlt,
    pricingEdit,
    setPricingEdit,
    savePricingEdit,
    viewWorkbenchScenario,
    makeScenarioCustomerFacing,
    setScenarioOffered,
    createOwnTakeoffAlternate,
    createPriceOption,
    copyBasePriceFromVersion,
    copyPricesIntoViewedScenario,
  }
}
