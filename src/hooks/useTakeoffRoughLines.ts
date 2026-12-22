import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { arrayMove } from '@dnd-kit/sortable'
import type { DragEndEvent } from '@dnd-kit/core'
import { supabase } from '../lib/supabase'
import { expandTemplate } from '../lib/materialPOUtils'
import { fetchLowestPartPrice, fetchLowestPartPricesBatch } from '../lib/materialPartCatalogPrice'
import { loadPartsByIds, missingPartIds, mergeCatalogParts } from '../lib/materials/partsCatalog'
import { effectiveOrderIncrement, type OrderIncrementFields } from '../lib/materials/orderIncrement'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'
import type { useToastContext } from '../contexts/ToastContext'
import type { TakeoffRoughPartLineRow } from '../lib/bids/bidPricingEngineTypes'
import { refusedUpdateMessage, updateRefused } from '../lib/refusedWrite'
import { replaceLinesWithBundle } from '../lib/bids/bundlePriceNotInUseIo'

const TAKEOFF_LINE_NOT_APPLIED_MESSAGE = refusedUpdateMessage('takeoff line')

/**
 * The Combined ("rough") takeoff persistence engine — the T9 seam of
 * docs/BIDS_TAKEOFF_TAB_ARCHITECTURE.md, moved out of BidsTakeoffTab as is
 * (v2.2770, docs/TAKEOFFS_REFRESH_PLAN.md PR 3). Every rough-line write
 * goes through here: Old's sheet, and New 1 / New 2 after them, call the
 * same handlers, so there is one persistence path.
 *
 * Preserve-quirks (load-bearing): the `queueMicrotask` persistence pairs
 * (`updateTakeoffRoughPartLine` → `persistTakeoffRoughPartLine`) stay
 * together; a line persists only once it holds a part or is a bundle;
 * the v2.2755 missing-part fallback never re-requests an id it has tried.
 */
export function useTakeoffRoughLines<P extends { id: string; name: string }>(args: {
  selectedBidForTakeoff: { id: string } | null
  selectedBidVersionId: string | null
  activeTab: string
  takeoffRoughPartLines: TakeoffRoughPartLineRow[]
  setTakeoffRoughPartLines: Dispatch<SetStateAction<TakeoffRoughPartLineRow[]>>
  takeoffAddTemplateParts: P[]
  setTakeoffAddTemplateParts: Dispatch<SetStateAction<P[]>>
  materialTemplates: ReadonlyArray<{ id: string; name: string }>
  setError: (message: string | null) => void
  showToast: ReturnType<typeof useToastContext>['showToast']
  refreshTakeoffRoughCatalogLowest: (partIds: string[]) => Promise<void>
  setRoughAddAssemblyExpanding: (v: boolean) => void
  closeRoughAddAssemblyModal: () => void
}) {
  const {
    selectedBidForTakeoff,
    selectedBidVersionId,
    activeTab,
    takeoffRoughPartLines,
    setTakeoffRoughPartLines,
    takeoffAddTemplateParts,
    setTakeoffAddTemplateParts,
    materialTemplates,
    setError,
    showToast,
    refreshTakeoffRoughCatalogLowest,
    setRoughAddAssemblyExpanding,
    closeRoughAddAssemblyModal,
  } = args
  const [reorderingRoughPartLine, setReorderingRoughPartLine] = useState(false)

  async function persistTakeoffRoughPartLine(line: TakeoffRoughPartLineRow) {
    if (!selectedBidForTakeoff?.id) return
    const isBundle = line.partId == null && line.sourceTemplateId != null
    if (!isBundle && !line.partId?.trim()) return
    const q = Math.max(0.0001, Number(line.quantity) || 0.0001)
    const up = Math.max(0, Number(line.unitPrice) || 0)
    const src = line.sourceMaterialPartPriceId
    if (line.isSaved) {
      const { data: rows, error } = await supabase
        .from('bids_takeoff_rough_part_lines')
        .update({
          part_id: line.partId,
          quantity: q,
          unit_price: up,
          sequence_order: line.sequenceOrder,
          source_material_part_price_id: src,
          source_template_id: line.sourceTemplateId ?? null,
          order_increment: line.orderIncrement ?? null,
          order_increment_unit: line.orderIncrement != null ? (line.orderIncrementUnit ?? null) : null,
        })
        .eq('id', line.id)
        .select('id')
      if (error) {
        console.error('Failed to update rough part line:', error)
        setError(`Failed to save rough part line: ${error.message}`)
      } else if (updateRefused(rows, 'bids_takeoff_rough_part_lines')) {
        setError(TAKEOFF_LINE_NOT_APPLIED_MESSAGE)
      }
    } else {
      const { data, error } = await supabase
        .from('bids_takeoff_rough_part_lines')
        .insert({
          bid_id: selectedBidForTakeoff.id,
          bid_version_id: selectedBidVersionId,
          count_row_id: line.countRowId,
          part_id: line.partId,
          quantity: q,
          unit_price: up,
          sequence_order: line.sequenceOrder,
          source_material_part_price_id: src,
          source_template_id: line.sourceTemplateId ?? null,
          order_increment: line.orderIncrement ?? null,
          order_increment_unit: line.orderIncrement != null ? (line.orderIncrementUnit ?? null) : null,
        })
        .select('id')
        .single()
      if (error) {
        console.error('Failed to insert rough part line:', error)
        setError(`Failed to save rough part line: ${error.message}`)
        return
      }
      const newId = (data as { id: string }).id
      setTakeoffRoughPartLines((prev) =>
        prev.map((l) => (l.id === line.id ? { ...l, id: newId, isSaved: true } : l))
      )
    }
  }

  type CatalogPartLike = OrderIncrementFields & { id: string; part_types?: OrderIncrementFields | null }
  /**
   * Sold in (v2.3406): the effective order increment per part — the part's own rule, else its
   * type's — read off the loaded catalog rows, with a by-id read for parts not loaded yet
   * (an assembly's parts, a copied bid's). The value is snapshotted onto the line.
   */
  async function orderIncrementsFor(partIds: readonly string[]): Promise<Map<string, { increment: number; unit: string }>> {
    const out = new Map<string, { increment: number; unit: string }>()
    const missing: string[] = []
    for (const id of new Set(partIds)) {
      const row = (takeoffAddTemplateParts as unknown as CatalogPartLike[]).find((p) => p.id === id)
      if (row) {
        const eff = effectiveOrderIncrement(row, row.part_types ?? null).value
        if (eff) out.set(id, eff)
      } else missing.push(id)
    }
    if (missing.length > 0) {
      try {
        const rows = await loadPartsByIds<CatalogPartLike>(supabase, missing)
        for (const row of rows) {
          const eff = effectiveOrderIncrement(row, row.part_types ?? null).value
          if (eff) out.set(row.id, eff)
        }
      } catch {
        /* the rule is a nicety at pick time — a later Refresh from the catalog can fill it */
      }
    }
    return out
  }

  async function setRoughPartLinePartAndCatalogPrice(lineId: string, partId: string) {
    let low: Awaited<ReturnType<typeof fetchLowestPartPrice>> = null
    try {
      low = await fetchLowestPartPrice(supabase, partId)
    } catch (e) {
      showToast(formatErrorMessage(e, 'Failed to load catalog price'), 'error')
    }
    const unitPrice = low != null ? low.price : 0
    const sourceMaterialPartPriceId = low != null ? low.priceId : null
    if (!low) {
      showToast('No catalog price for this part. Add prices in Materials or use Catalog prices.', 'info')
    }
    const inc = (await orderIncrementsFor([partId])).get(partId) ?? null
    setTakeoffRoughPartLines((prev) => {
      const mapped = prev.map((l) =>
        l.id === lineId ? { ...l, partId, unitPrice, sourceMaterialPartPriceId, sourceTemplateId: null, orderIncrement: inc?.increment ?? null, orderIncrementUnit: inc?.unit ?? null } : l
      )
      const line = mapped.find((l) => l.id === lineId)
      if (line?.partId?.trim()) {
        queueMicrotask(() => {
          void persistTakeoffRoughPartLine(line)
        })
      }
      return mapped
    })
  }

  async function resetRoughLineToCatalogPrice(lineId: string) {
    const line = takeoffRoughPartLines.find((l) => l.id === lineId)
    const partId = line?.partId
    if (!partId?.trim()) return
    let low: Awaited<ReturnType<typeof fetchLowestPartPrice>> = null
    try {
      low = await fetchLowestPartPrice(supabase, partId)
    } catch (e) {
      showToast(formatErrorMessage(e, 'Failed to load catalog price'), 'error')
      return
    }
    if (!low) {
      showToast('No catalog price to reset to.', 'info')
      return
    }
    updateTakeoffRoughPartLine(lineId, {
      unitPrice: low.price,
      sourceMaterialPartPriceId: low.priceId,
    })
  }


  function updateTakeoffRoughPartLine(
    lineId: string,
    updates: Partial<
      Pick<
        TakeoffRoughPartLineRow,
        'partId' | 'quantity' | 'unitPrice' | 'sequenceOrder' | 'sourceMaterialPartPriceId' | 'sourceTemplateId' | 'orderIncrement' | 'orderIncrementUnit'
      >
    >
  ) {
    setTakeoffRoughPartLines((prev) => {
      const mapped = prev.map((l) => (l.id === lineId ? { ...l, ...updates } : l))
      const line = mapped.find((l) => l.id === lineId)
      // Persist parts (partId set) and assembly-bundle lines (partId null + sourceTemplateId),
      // matching persistTakeoffRoughPartLine's own isBundle guard.
      const persistable = !!line && (!!line.partId?.trim() || (line.partId == null && !!line.sourceTemplateId))
      if (persistable && line) {
        queueMicrotask(() => {
          void persistTakeoffRoughPartLine(line)
        })
      }
      return mapped
    })
  }

  /**
   * Opens an empty line at the foot of a fixture's lines and returns its id, so a caller can aim a part at it
   * (Save & add another on the part form). The order is read off the lines as they stand when the line goes in,
   * since that caller adds a line after an await.
   */
  function addTakeoffRoughPartLine(countRowId: string): string {
    const id = crypto.randomUUID()
    setTakeoffRoughPartLines((prev) => {
      const forRow = prev.filter((l) => l.countRowId === countRowId)
      const maxSeq = forRow.length === 0 ? 0 : Math.max(...forRow.map((l) => l.sequenceOrder), 0)
      return [
        ...prev,
        {
          id,
          countRowId,
          partId: '',
          quantity: 1,
          unitPrice: 0,
          sourceMaterialPartPriceId: null,
          sourceTemplateId: null,
          sequenceOrder: maxSeq + 1,
          isSaved: false,
        },
      ]
    })
    return id
  }

  async function removeTakeoffRoughPartLine(lineId: string) {
    const line = takeoffRoughPartLines.find((l) => l.id === lineId)
    setTakeoffRoughPartLines((prev) => prev.filter((l) => l.id !== lineId))
    if (line?.isSaved) {
      const { error } = await supabase.from('bids_takeoff_rough_part_lines').delete().eq('id', lineId)
      if (error) {
        console.error('Failed to delete rough part line:', error)
        setTakeoffRoughPartLines((prev) => [...prev, line])
        setError(`Failed to remove line: ${error.message}`)
      }
    }
  }

  async function handleRoughPartLinesDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id || reorderingRoughPartLine) return
    const activeId = String(active.id)
    const overId = String(over.id)
    const activeLine = takeoffRoughPartLines.find((l) => l.id === activeId)
    const overLine = takeoffRoughPartLines.find((l) => l.id === overId)
    if (!activeLine || !overLine || activeLine.countRowId !== overLine.countRowId) return

    const sorted = takeoffRoughPartLines
      .filter((l) => l.countRowId === activeLine.countRowId)
      .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
    const oldIndex = sorted.findIndex((l) => l.id === activeId)
    const newIndex = sorted.findIndex((l) => l.id === overId)
    if (oldIndex < 0 || newIndex < 0) return

    const reordered = arrayMove(sorted, oldIndex, newIndex)
    const withSeq: TakeoffRoughPartLineRow[] = reordered.map((l, i) => ({ ...l, sequenceOrder: i }))

    const prevSnapshot = takeoffRoughPartLines.map((l) => ({ ...l }))
    setReorderingRoughPartLine(true)
    setTakeoffRoughPartLines((prev) => {
      const map = new Map(withSeq.map((l) => [l.id, l]))
      return prev.map((l) => (map.has(l.id) ? map.get(l.id)! : l))
    })
    try {
      const saved = withSeq.filter((l) => l.isSaved)
      const unsavedWithPart = withSeq.filter((l) => !l.isSaved && (l.partId?.trim() || l.sourceTemplateId))
      await Promise.all(
        saved.map((l) =>
          withSupabaseRetry(
            async () =>
              await supabase.from('bids_takeoff_rough_part_lines').update({ sequence_order: l.sequenceOrder }).eq('id', l.id).select('id'),
            'reorder rough part line'
          ).then((rows) => {
            if (updateRefused(rows, 'bids_takeoff_rough_part_lines')) throw new Error(TAKEOFF_LINE_NOT_APPLIED_MESSAGE)
          })
        )
      )
      for (const l of unsavedWithPart) {
        await persistTakeoffRoughPartLine(l)
      }
    } catch (e) {
      setTakeoffRoughPartLines(prevSnapshot)
      showToast(formatErrorMessage(e, 'Failed to save line order'), 'error')
    } finally {
      setReorderingRoughPartLine(false)
    }
  }

  async function applyRoughAddAssemblyTemplate(countRowId: string, templateId: string) {
    if (!selectedBidForTakeoff?.id) return
    setRoughAddAssemblyExpanding(true)
    setError(null)
    try {
      const expanded = await expandTemplate(supabase, templateId, 1)
      if (expanded.length === 0) {
        showToast('This assembly has no parts to add.', 'info')
        return
      }
      const mergedQty = new Map<string, number>()
      for (const { part_id, quantity } of expanded) {
        mergedQty.set(part_id, (mergedQty.get(part_id) ?? 0) + quantity)
      }
      const partIds = Array.from(mergedQty.keys())
      const [priceMap, incMap] = await Promise.all([fetchLowestPartPricesBatch(supabase, partIds), orderIncrementsFor(partIds)])

      const forRow = takeoffRoughPartLines.filter((l) => l.countRowId === countRowId)
      let maxSeq = forRow.length === 0 ? 0 : Math.max(...forRow.map((l) => l.sequenceOrder), 0)

      const newLines: TakeoffRoughPartLineRow[] = []
      for (const [partId, qty] of mergedQty) {
        maxSeq += 1
        const low = priceMap.get(partId)
        const inc = incMap.get(partId) ?? null
        newLines.push({
          id: crypto.randomUUID(),
          countRowId,
          partId,
          quantity: Math.max(0.0001, Number(qty) || 0.0001),
          unitPrice: low != null ? low.price : 0,
          sourceMaterialPartPriceId: low != null ? low.priceId : null,
          sourceTemplateId: templateId,
          orderIncrement: inc?.increment ?? null,
          orderIncrementUnit: inc?.unit ?? null,
          sequenceOrder: maxSeq,
          isSaved: false,
        })
      }

      const missingPrice = newLines.filter((l) => !priceMap.has(l.partId ?? ''))
      if (missingPrice.length > 0) {
        showToast(
          `${missingPrice.length} part(s) have no catalog price; set prices in Materials or edit lines.`,
          'info'
        )
      }

      setTakeoffRoughPartLines((prev) => [...prev, ...newLines])

      for (const line of newLines) {
        await persistTakeoffRoughPartLine(line)
      }

      if (activeTab === 'takeoffs' && selectedBidForTakeoff?.id) {
        void refreshTakeoffRoughCatalogLowest(partIds)
      }

      showToast(`Added ${newLines.length} part line(s) from assembly.`, 'success')
      closeRoughAddAssemblyModal()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Failed to add assembly'), 'error')
    } finally {
      setRoughAddAssemblyExpanding(false)
    }
  }

  /** Add an assembly as a single opaque BUNDLE line, priced at its lowest supply-house price. */
  /**
   * Append one assembly-bundle rough line (partId=null, sourceTemplateId set) to a
   * count row at the given unit price and persist it. Returns the new line so callers
   * can chain. Shared by "Add as bundle" and Save-as-Assembly's bundle override.
   */
  async function insertRoughBundleLine(
    countRowId: string,
    templateId: string,
    unitPrice: number,
  ): Promise<TakeoffRoughPartLineRow> {
    const forRow = takeoffRoughPartLines.filter((l) => l.countRowId === countRowId)
    const maxSeq = forRow.length === 0 ? 0 : Math.max(...forRow.map((l) => l.sequenceOrder), 0)
    const newLine: TakeoffRoughPartLineRow = {
      id: crypto.randomUUID(),
      countRowId,
      partId: null,
      quantity: 1,
      unitPrice: Math.max(0, Number(unitPrice) || 0),
      sourceMaterialPartPriceId: null,
      sourceTemplateId: templateId,
      sequenceOrder: maxSeq + 1,
      isSaved: false,
    }
    setTakeoffRoughPartLines((prev) => [...prev, newLine])
    await persistTakeoffRoughPartLine(newLine)
    return newLine
  }

  /**
   * Replace a fixture's part lines with one bundle line at a price (punch list #474, step 2). One function for the
   * Add Assembly window's save with **Use for takeoff** and for the press on the list of bundle prices not in use.
   * The write and its order are `replaceLinesWithBundle`; this holds the screen's lines to what the database says.
   */
  async function replaceRowLinesWithBundle(
    countRowId: string,
    templateId: string,
    unitPrice: number,
  ): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (!selectedBidForTakeoff?.id) return { ok: false, reason: 'No bid is open.' }
    const forRow = takeoffRoughPartLines.filter((l) => l.countRowId === countRowId)
    const sequenceOrder = (forRow.length === 0 ? 0 : Math.max(...forRow.map((l) => l.sequenceOrder), 0)) + 1
    const price = Math.max(0, Number(unitPrice) || 0)
    let result: Awaited<ReturnType<typeof replaceLinesWithBundle>>
    try {
      result = await replaceLinesWithBundle(supabase, {
        bidId: selectedBidForTakeoff.id,
        bidVersionId: selectedBidVersionId,
        countRowId,
        templateId,
        unitPrice: price,
        savedLineIds: forRow.filter((l) => l.isSaved).map((l) => l.id),
        sequenceOrder,
      })
    } catch (e) {
      return { ok: false, reason: formatErrorMessage(e, 'The bundle line was not saved') }
    }
    if (!result.ok) {
      const gone = new Set(result.goneLineIds)
      if (gone.size > 0) setTakeoffRoughPartLines((prev) => prev.filter((l) => !gone.has(l.id)))
      return { ok: false, reason: result.reason }
    }
    const bundleLine: TakeoffRoughPartLineRow = {
      id: result.lineId,
      countRowId,
      partId: null,
      quantity: 1,
      unitPrice: price,
      sourceMaterialPartPriceId: null,
      sourceTemplateId: templateId,
      sequenceOrder,
      isSaved: true,
    }
    setTakeoffRoughPartLines((prev) => [...prev.filter((l) => l.countRowId !== countRowId), bundleLine])
    return { ok: true }
  }

  async function applyRoughAddAssemblyBundle(countRowId: string | null, templateId: string) {
    if (!countRowId || !selectedBidForTakeoff?.id) return
    setRoughAddAssemblyExpanding(true)
    setError(null)
    try {
      const { data: priceRows } = await supabase
        .from('material_template_prices')
        .select('id, price')
        .eq('template_id', templateId)
        .order('price', { ascending: true })
        .limit(1)
      const lowest = (priceRows ?? [])[0]
      const unitPrice = lowest ? Math.max(0, Number(lowest.price) || 0) : 0

      await insertRoughBundleLine(countRowId, templateId, unitPrice)

      const asmName = materialTemplates.find((t) => t.id === templateId)?.name ?? 'Assembly'
      if (lowest) {
        showToast(`Added "${asmName}" as a bundle ($${unitPrice.toFixed(2)}).`, 'success')
      } else {
        showToast(`Added "${asmName}" as a bundle at $0 — set a supply-house price in Materials → Assembly Book.`, 'info')
      }
      closeRoughAddAssemblyModal()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Failed to add assembly bundle'), 'error')
    } finally {
      setRoughAddAssemblyExpanding(false)
    }
  }

  // Rows must never render blank because their part is missing from the loaded
  // list (v2.2755): whatever the catalog load dropped — or a part from another
  // service type — is fetched by id and merged in. Ids already tried are not
  // re-requested, so a part RLS hides can't loop the effect.
  const roughLineMissingPartTriedRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (takeoffAddTemplateParts.length === 0) return
    const missing = missingPartIds(takeoffRoughPartLines, takeoffAddTemplateParts).filter(
      (id) => !roughLineMissingPartTriedRef.current.has(id),
    )
    if (missing.length === 0) return
    for (const id of missing) roughLineMissingPartTriedRef.current.add(id)
    let cancelled = false
    void (async () => {
      try {
        const found = await loadPartsByIds<P>(supabase, missing)
        if (cancelled || found.length === 0) return
        setTakeoffAddTemplateParts((prev) => mergeCatalogParts(prev, found))
      } catch (e) {
        console.error('Failed to load parts referenced by takeoff rows:', e)
      }
    })()
    return () => { cancelled = true }
  }, [takeoffRoughPartLines, takeoffAddTemplateParts, supabase])

  /**
   * Fill from book (v2.2776): expand each matched assembly into priced part
   * lines on its fixture — the same lines Add assembly → expand would make,
   * but quiet (one summary for the caller) and sequenced per row so several
   * assemblies on one fixture stack in book order. Rows are persisted as
   * they complete, so a failure mid-way leaves the earlier fixtures filled.
   */
  async function fillRowsFromAssemblies(
    fills: ReadonlyArray<{ countRowId: string; templateIds: ReadonlyArray<string> }>,
  ): Promise<{ fixturesFilled: number; linesAdded: number; partsWithoutPrice: number; emptyAssemblies: number }> {
    const result = { fixturesFilled: 0, linesAdded: 0, partsWithoutPrice: 0, emptyAssemblies: 0 }
    if (!selectedBidForTakeoff?.id) return result
    const allPartIds = new Set<string>()
    for (const fill of fills) {
      const forRow = takeoffRoughPartLines.filter((l) => l.countRowId === fill.countRowId)
      let seq = forRow.length === 0 ? 0 : Math.max(...forRow.map((l) => l.sequenceOrder), 0)
      const rowLines: TakeoffRoughPartLineRow[] = []
      for (const templateId of fill.templateIds) {
        const expanded = await expandTemplate(supabase, templateId, 1)
        if (expanded.length === 0) {
          result.emptyAssemblies += 1
          continue
        }
        const mergedQty = new Map<string, number>()
        for (const { part_id, quantity } of expanded) {
          mergedQty.set(part_id, (mergedQty.get(part_id) ?? 0) + quantity)
        }
        const partIds = Array.from(mergedQty.keys())
        const [priceMap, incMap] = await Promise.all([fetchLowestPartPricesBatch(supabase, partIds), orderIncrementsFor(partIds)])
        for (const [partId, qty] of mergedQty) {
          seq += 1
          const low = priceMap.get(partId)
          const inc = incMap.get(partId) ?? null
          if (low == null) result.partsWithoutPrice += 1
          allPartIds.add(partId)
          rowLines.push({
            id: crypto.randomUUID(),
            countRowId: fill.countRowId,
            partId,
            quantity: Math.max(0.0001, Number(qty) || 0.0001),
            unitPrice: low != null ? low.price : 0,
            sourceMaterialPartPriceId: low != null ? low.priceId : null,
            sourceTemplateId: templateId,
            orderIncrement: inc?.increment ?? null,
            orderIncrementUnit: inc?.unit ?? null,
            sequenceOrder: seq,
            isSaved: false,
          })
        }
      }
      if (rowLines.length === 0) continue
      setTakeoffRoughPartLines((prev) => [...prev, ...rowLines])
      for (const line of rowLines) {
        await persistTakeoffRoughPartLine(line)
      }
      result.fixturesFilled += 1
      result.linesAdded += rowLines.length
    }
    if (allPartIds.size > 0 && activeTab === 'takeoffs') {
      void refreshTakeoffRoughCatalogLowest(Array.from(allPartIds))
    }
    return result
  }

  /**
   * Copy a previous bid's lines onto a fixture (docs/TAKEOFFS_REFRESH_PLAN.md
   * decision 6): part lines re-price to today's lowest catalog price (the
   * source bid's overrides are NOT carried); bundle lines re-price to the
   * assembly's lowest supply-house price. Quiet — returns a summary.
   */
  async function copyLinesToRow(
    countRowId: string,
    source: ReadonlyArray<{ part_id: string | null; quantity: number; source_template_id: string | null }>,
  ): Promise<{ linesAdded: number; partsWithoutPrice: number }> {
    const result = { linesAdded: 0, partsWithoutPrice: 0 }
    if (!selectedBidForTakeoff?.id || source.length === 0) return result
    const forRow = takeoffRoughPartLines.filter((l) => l.countRowId === countRowId)
    let seq = forRow.length === 0 ? 0 : Math.max(...forRow.map((l) => l.sequenceOrder), 0)
    const partIds = Array.from(new Set(source.map((l) => l.part_id).filter((id): id is string => !!id)))
    const priceMap = partIds.length > 0 ? await fetchLowestPartPricesBatch(supabase, partIds) : new Map<string, { price: number; priceId: string }>()
    const incMap = partIds.length > 0 ? await orderIncrementsFor(partIds) : new Map<string, { increment: number; unit: string }>()
    const bundleIds = Array.from(new Set(source.filter((l) => !l.part_id && l.source_template_id).map((l) => l.source_template_id as string)))
    const bundlePrice = new Map<string, number>()
    for (const tid of bundleIds) {
      const { data } = await supabase.from('material_template_prices').select('price').eq('template_id', tid).order('price', { ascending: true }).limit(1)
      const low = (data ?? [])[0] as { price: number } | undefined
      bundlePrice.set(tid, low ? Math.max(0, Number(low.price) || 0) : 0)
    }
    const newLines: TakeoffRoughPartLineRow[] = []
    for (const src of source) {
      if (!src.part_id && !src.source_template_id) continue
      seq += 1
      if (src.part_id) {
        const low = priceMap.get(src.part_id)
        const inc = incMap.get(src.part_id) ?? null
        if (low == null) result.partsWithoutPrice += 1
        newLines.push({
          id: crypto.randomUUID(),
          countRowId,
          partId: src.part_id,
          quantity: Math.max(0.0001, Number(src.quantity) || 0.0001),
          unitPrice: low != null ? low.price : 0,
          sourceMaterialPartPriceId: low != null ? low.priceId : null,
          sourceTemplateId: src.source_template_id ?? null,
          orderIncrement: inc?.increment ?? null,
          orderIncrementUnit: inc?.unit ?? null,
          sequenceOrder: seq,
          isSaved: false,
        })
      } else {
        newLines.push({
          id: crypto.randomUUID(),
          countRowId,
          partId: null,
          quantity: Math.max(0.0001, Number(src.quantity) || 1),
          unitPrice: bundlePrice.get(src.source_template_id as string) ?? 0,
          sourceMaterialPartPriceId: null,
          sourceTemplateId: src.source_template_id,
          sequenceOrder: seq,
          isSaved: false,
        })
      }
    }
    if (newLines.length === 0) return result
    setTakeoffRoughPartLines((prev) => [...prev, ...newLines])
    for (const line of newLines) {
      await persistTakeoffRoughPartLine(line)
    }
    result.linesAdded = newLines.length
    if (partIds.length > 0 && activeTab === 'takeoffs') {
      void refreshTakeoffRoughCatalogLowest(partIds)
    }
    return result
  }

  /**
   * Sold in (v2.3409): re-snapshot every line's rule from the catalog — for bids costed before
   * the rule existed, or after a Part Type's rule changed. Lines whose value already matches
   * are left alone; a part whose rule was removed has its snapshot cleared.
   */
  async function refreshOrderIncrementsFromCatalog(): Promise<{ updated: number; cleared: number }> {
    const partIds = Array.from(new Set(takeoffRoughPartLines.map((l) => l.partId).filter((id): id is string => !!id)))
    if (partIds.length === 0) return { updated: 0, cleared: 0 }
    const incMap = await orderIncrementsFor(partIds)
    let updated = 0
    let cleared = 0
    for (const l of takeoffRoughPartLines) {
      if (!l.partId || !l.isSaved) continue
      const inc = incMap.get(l.partId) ?? null
      const same = (inc?.increment ?? null) === (l.orderIncrement ?? null) && (inc ? inc.unit : null) === (l.orderIncrement != null ? (l.orderIncrementUnit ?? null) : null)
      if (same) continue
      updateTakeoffRoughPartLine(l.id, { orderIncrement: inc?.increment ?? null, orderIncrementUnit: inc?.unit ?? null })
      if (inc) updated += 1
      else cleared += 1
    }
    return { updated, cleared }
  }

  return {
    persistTakeoffRoughPartLine,
    setRoughPartLinePartAndCatalogPrice,
    resetRoughLineToCatalogPrice,
    updateTakeoffRoughPartLine,
    addTakeoffRoughPartLine,
    removeTakeoffRoughPartLine,
    handleRoughPartLinesDragEnd,
    reorderingRoughPartLine,
    applyRoughAddAssemblyTemplate,
    insertRoughBundleLine,
    replaceRowLinesWithBundle,
    applyRoughAddAssemblyBundle,
    fillRowsFromAssemblies,
    copyLinesToRow,
    refreshOrderIncrementsFromCatalog,
  }
}
