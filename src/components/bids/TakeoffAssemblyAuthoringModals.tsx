import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { supabase } from '../../lib/supabase'
import { ModalShell } from './ModalShell'
import { SearchableSelect } from '../SearchableSelect'
import { TakeoffItemSearchCombobox } from './TakeoffItemSearchCombobox'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { mergeItemIntoDrafts, mergeTemplateItemDrafts, mergedPartQuantity } from '../../lib/bids/mergeTemplateItemDrafts'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import type { RoughTakeoffMaterialPart } from './SortableRoughPartLineRow'
import type { TakeoffPartPricesModalTarget } from './TakeoffPartPricesModal'
import type { Database } from '../../types/database'
import type { MaterialTemplateWithAssemblyType, TakeoffRoughPartLineRow } from '../../lib/bids/bidPricingEngineTypes'
import { EmptyState } from '../EmptyState'
import { MoneyText } from '../Money'
import {
  BUNDLE_KEEP_PART_LINES_LABEL,
  BUNDLE_USE_UNSET,
  bundleKeepPicked,
  bundleLineWords,
  bundlePriceAddedGoesOnLine,
  bundlePriceInUse,
  bundlePriceLineIsAt,
  bundleSaveLabel,
  bundleUseAfterRemove,
  bundleUseLine,
  type BundlePriceDraft,
  type BundlePriceOnFile,
  type BundleUseChoice,
} from '../../lib/bids/bundleUseChoice'

/** A bundle price row of Edit Assembly, as the rule reads it. */
const priceOnFile = (p: { id: string; supply_house_name: string; price: number }): BundlePriceOnFile => ({ id: p.id, supplyHouseName: p.supply_house_name, price: p.price })

type SupplyHouse = Database['public']['Tables']['supply_houses']['Row']

/** Draft row of the Add Assembly modal's item list (parent-owned state — the
 * rough region's Save-as-Assembly seeds it via mergePartLinesToTakeoffTemplateItems). */
export type TakeoffNewTemplateItemDraft = {
  item_type: 'part' | 'template'
  part_id: string | null
  nested_template_id: string | null
  quantity: number
}

export type TakeoffAssemblyAuthoringModalsProps = {
  // Shared context
  error: string | null
  setError: (message: string | null) => void
  selectedServiceTypeId: string
  supplyHouses: SupplyHouse[]
  materialTemplates: MaterialTemplateWithAssemblyType[]
  loadMaterialTemplates: () => Promise<void>
  /** Parts catalog stays parent-owned (its two load effects are shared with the
   * rough body until T8's `useTakeoffPartsCatalog` seam). */
  takeoffAddTemplateParts: RoughTakeoffMaterialPart[]
  invalidateBundleParts: (templateId: string) => void
  filterPartsByQuery: (parts: RoughTakeoffMaterialPart[], query: string, limit?: number) => RoughTakeoffMaterialPart[]
  filterTemplatesByQuery: (templates: MaterialTemplateWithAssemblyType[], query: string, limit?: number) => MaterialTemplateWithAssemblyType[]
  openBidsPartFormForCreate: (initialName: string) => void
  setPartPricesModal: (target: TakeoffPartPricesModalTarget | null) => void
  // Add Assembly modal (open pointer + PartFormModal-routed picker states +
  // Save-as-Assembly bridge stay PARENT-owned — see BIDS_TAKEOFF_TAB_ARCHITECTURE.md T7)
  takeoffAddTemplateModalOpen: boolean
  setTakeoffAddTemplateModalOpen: Dispatch<SetStateAction<boolean>>
  takeoffNewTemplateName: string
  setTakeoffNewTemplateName: Dispatch<SetStateAction<string>>
  takeoffNewTemplateItems: TakeoffNewTemplateItemDraft[]
  setTakeoffNewTemplateItems: Dispatch<SetStateAction<TakeoffNewTemplateItemDraft[]>>
  takeoffNewItemPartId: string
  setTakeoffNewItemPartId: Dispatch<SetStateAction<string>>
  saveAsAssemblyCountRowId: string | null
  setSaveAsAssemblyCountRowId: Dispatch<SetStateAction<string | null>>
  takeoffNewTemplateBundleUse: BundleUseChoice
  setTakeoffNewTemplateBundleUse: Dispatch<SetStateAction<BundleUseChoice>>
  takeoffRoughPartLines: TakeoffRoughPartLineRow[]
  setTakeoffRoughPartLines: Dispatch<SetStateAction<TakeoffRoughPartLineRow[]>>
  insertRoughBundleLine: (countRowId: string, templateId: string, unitPrice: number) => Promise<TakeoffRoughPartLineRow>
  // Edit Template modal (open pointer + PartFormModal-routed part id parent-owned)
  editTemplateModalOpen: boolean
  setEditTemplateModalOpen: Dispatch<SetStateAction<boolean>>
  editTemplateModalId: string | null
  setEditTemplateModalId: Dispatch<SetStateAction<string | null>>
  editTemplateModalName: string | null
  setEditTemplateModalName: Dispatch<SetStateAction<string | null>>
  editTemplateNewItemPartId: string
  setEditTemplateNewItemPartId: Dispatch<SetStateAction<string>>
  /** The bundle line Edit Assembly was opened from, with its fixture's name (punch list #474). Null from any other door. */
  editTemplateLine?: { lineId: string; fixture: string } | null
  /** Puts a bundle price on that line: the write the breakdown's Use this price makes. */
  putBundlePriceOnLine?: (lineId: string, price: number) => void
}

/**
 * Assembly authoring modal cluster — Add Assembly / Edit Template — extracted
 * verbatim from BidsTakeoffTab.tsx (T7; see BIDS_TAKEOFF_TAB_ARCHITECTURE.md).
 * Writes the org-wide materials catalog (material_templates /
 * material_template_items / material_template_prices).
 *
 * Parent-owned (passed as props): the modal open pointers, the picker states
 * `handleBidsPartFormSave` routes into after a PartFormModal save, the
 * Save-as-Assembly bridge (`saveAsAssemblyCountRowId` +
 * `takeoffNewTemplateBundleUse`), the Add Assembly name/items drafts
 * (seeded by the rough region's `openSaveAsAssemblyFromRough`), and the parts
 * catalog + its load effects. The Add Parts to Template modal and the parts-preview
 * cache went with By Stage, the only editor that opened or read them (v2.4389).
 */
export function TakeoffAssemblyAuthoringModals({
  error,
  setError,
  selectedServiceTypeId,
  supplyHouses,
  materialTemplates,
  loadMaterialTemplates,
  takeoffAddTemplateParts,
  invalidateBundleParts,
  filterPartsByQuery,
  filterTemplatesByQuery,
  openBidsPartFormForCreate,
  setPartPricesModal,
  takeoffAddTemplateModalOpen,
  setTakeoffAddTemplateModalOpen,
  takeoffNewTemplateName,
  setTakeoffNewTemplateName,
  takeoffNewTemplateItems,
  setTakeoffNewTemplateItems,
  takeoffNewItemPartId,
  setTakeoffNewItemPartId,
  saveAsAssemblyCountRowId,
  setSaveAsAssemblyCountRowId,
  takeoffNewTemplateBundleUse,
  setTakeoffNewTemplateBundleUse,
  takeoffRoughPartLines,
  setTakeoffRoughPartLines,
  insertRoughBundleLine,
  editTemplateModalOpen,
  setEditTemplateModalOpen,
  editTemplateModalId,
  setEditTemplateModalId,
  editTemplateModalName,
  setEditTemplateModalName,
  editTemplateNewItemPartId,
  setEditTemplateNewItemPartId,
  editTemplateLine = null,
  putBundlePriceOnLine,
}: TakeoffAssemblyAuthoringModalsProps) {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()

  // Add Assembly modal internals (cluster-owned; guaranteed default at open
  // because every close path runs closeTakeoffAddTemplateModal)
  const [takeoffNewTemplateDescription, setTakeoffNewTemplateDescription] = useState('')
  // Draft supply-house bundle prices for the new assembly (saved together on "Save").
  const [takeoffNewTemplatePrices, setTakeoffNewTemplatePrices] = useState<BundlePriceDraft[]>([])
  const [takeoffNewTemplatePriceSupplyHouseId, setTakeoffNewTemplatePriceSupplyHouseId] = useState('')
  const [takeoffNewTemplatePriceValue, setTakeoffNewTemplatePriceValue] = useState('')
  const [savingTakeoffNewTemplate, setSavingTakeoffNewTemplate] = useState(false)
  const narrowViewport = useNarrowViewport640()

  // Edit Template modal internals
  const [editTemplateItems, setEditTemplateItems] = useState<Array<{ id: string; item_type: string; part_id: string | null; nested_template_id: string | null; quantity: number; sequence_order: number }>>([])
  const [editTemplateAddingItem, setEditTemplateAddingItem] = useState(false)
  // Bundle supply-house prices (material_template_prices) edited inline in the Edit Assembly modal.
  const [editTemplatePrices, setEditTemplatePrices] = useState<Array<{ id: string; supply_house_id: string; supply_house_name: string; price: number }>>([])
  const [editTemplateNewPriceSupplyHouseId, setEditTemplateNewPriceSupplyHouseId] = useState('')
  const [editTemplateNewPriceValue, setEditTemplateNewPriceValue] = useState('')
  const [editTemplatePriceSaving, setEditTemplatePriceSaving] = useState(false)
  /** The price the last add put on the open line by itself, so the line of words says that it did. */
  const [editTemplateLineMovedId, setEditTemplateLineMovedId] = useState<string | null>(null)
  const [editTemplatePriceEditing, setEditTemplatePriceEditing] = useState<Record<string, string>>({})
  // Editable assembly name (material_templates.name) draft + in-flight save flag.
  const [editTemplateNameDraft, setEditTemplateNameDraft] = useState('')
  const [editTemplateNameSaving, setEditTemplateNameSaving] = useState(false)

  // The bundle price this save puts on the fixture: only when the window came from Save as Assembly.
  const bundlePriceForFixture = saveAsAssemblyCountRowId ? bundlePriceInUse(takeoffNewTemplatePrices, takeoffNewTemplateBundleUse) : null
  const bundleUseWords = saveAsAssemblyCountRowId ? bundleUseLine(takeoffNewTemplatePrices, takeoffNewTemplateBundleUse) : null

  function closeTakeoffAddTemplateModal() {
    setTakeoffAddTemplateModalOpen(false)
    setTakeoffNewTemplateName('')
    setTakeoffNewTemplateDescription('')
    setTakeoffNewTemplateItems([])
    setTakeoffNewItemPartId('')
    setTakeoffNewTemplatePrices([])
    setTakeoffNewTemplatePriceSupplyHouseId('')
    setTakeoffNewTemplatePriceValue('')
    setSaveAsAssemblyCountRowId(null)
    setTakeoffNewTemplateBundleUse(BUNDLE_USE_UNSET)
  }

  async function saveTakeoffNewTemplate(e: React.FormEvent) {
    e.preventDefault()
    const name = takeoffNewTemplateName.trim()
    if (!name) {
      setError('Assembly name is required')
      return
    }
    setSavingTakeoffNewTemplate(true)
    setError(null)
    const { data: templateData, error: templateError} = await supabase
      .from('material_templates')
      .insert({ name, description: takeoffNewTemplateDescription.trim() || null, service_type_id: selectedServiceTypeId })
      .select('id')
      .single()
    if (templateError) {
      setError(templateError.message)
      setSavingTakeoffNewTemplate(false)
      return
    }
    const templateId = (templateData as { id: string }).id
    // Merge parts by part_id (unique constraint: one part per template) - nested templates can repeat
    const merged = mergeTemplateItemDrafts(takeoffNewTemplateItems)
    for (let i = 0; i < merged.length; i++) {
      const item = merged[i]
      if (!item) continue
      const { error: itemError } = await supabase.from('material_template_items').insert({
        template_id: templateId,
        item_type: item.item_type,
        part_id: item.item_type === 'part' ? item.part_id : null,
        nested_template_id: item.item_type === 'template' ? item.nested_template_id : null,
        quantity: item.quantity,
        sequence_order: i + 1,
        notes: null,
      })
      if (itemError) {
        setError(itemError.message)
        setSavingTakeoffNewTemplate(false)
        return
      }
    }
    if (takeoffNewTemplatePrices.length > 0) {
      const { error: priceError } = await supabase.from('material_template_prices').insert(
        takeoffNewTemplatePrices.map((p) => ({
          template_id: templateId,
          supply_house_id: p.supplyHouseId,
          price: p.price,
        })),
      )
      if (priceError) {
        setError(priceError.message)
        setSavingTakeoffNewTemplate(false)
        return
      }
    }
    await loadMaterialTemplates()

    // Save-as-Assembly override: if launched from a rough count row and a bundle price is
    // in use ("Use for takeoff": a lone price by the rule, else her own pick), collapse that
    // fixture's individual part lines into one bundle line at that price.
    const overrideCountRowId = saveAsAssemblyCountRowId
    const overridePrice = bundlePriceForFixture?.price
    if (overrideCountRowId && overridePrice != null) {
      const existingForRow = takeoffRoughPartLines.filter((l) => l.countRowId === overrideCountRowId)
      const savedIds = existingForRow.filter((l) => l.isSaved).map((l) => l.id)
      if (savedIds.length > 0) {
        const { error: delError } = await supabase
          .from('bids_takeoff_rough_part_lines')
          .delete()
          .in('id', savedIds)
        if (delError) {
          setError(`Failed to replace part lines: ${delError.message}`)
          setSavingTakeoffNewTemplate(false)
          return
        }
      }
      setTakeoffRoughPartLines((prev) => prev.filter((l) => l.countRowId !== overrideCountRowId))
      await insertRoughBundleLine(overrideCountRowId, templateId, overridePrice)
      const asmName = takeoffNewTemplateName.trim() || 'Assembly'
      showToast(`Saved "${asmName}" and applied its bundle price ($${overridePrice.toFixed(2)}).`, 'success')
    }

    closeTakeoffAddTemplateModal()
    setSavingTakeoffNewTemplate(false)
  }

  /** Unified-search pick → item row immediately (parts merge by part_id, so
   * re-picking a part bumps its quantity instead of duplicating the row). */
  function addTakeoffNewTemplateItemDirect(kind: 'part' | 'template', id: string) {
    setTakeoffNewTemplateItems((prev) =>
      mergeItemIntoDrafts(prev, {
        item_type: kind,
        part_id: kind === 'part' ? id : null,
        nested_template_id: kind === 'template' ? id : null,
        quantity: 1,
      })
    )
  }

  // PartFormModal routing: after "Add … as a new part" saves, the parent's
  // handleBidsPartFormSave stages the new part id into takeoffNewItemPartId
  // (the pre-v2.1326 picker contract). With no staged picker anymore, consume
  // it by adding the part straight to the item list.
  useEffect(() => {
    if (!takeoffAddTemplateModalOpen || !takeoffNewItemPartId) return
    addTakeoffNewTemplateItemDirect('part', takeoffNewItemPartId)
    setTakeoffNewItemPartId('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeoffAddTemplateModalOpen, takeoffNewItemPartId])

  function removeTakeoffNewTemplateItem(index: number) {
    setTakeoffNewTemplateItems((prev) => prev.filter((_, i) => i !== index))
  }

  function updateTakeoffNewTemplateItemQuantity(index: number, newQuantity: number) {
    const qty = Math.max(1, Math.floor(newQuantity))
    setTakeoffNewTemplateItems((prev) => {
      const next = [...prev]
      if (next[index]) next[index] = { ...next[index]!, quantity: qty }
      return next
    })
  }

  // Reset + load when the Edit Assembly modal opens — mirrors the pre-T7 async
  // openEditTemplateModal body (the open pointer itself is parent-owned; the
  // parent's opener only sets id/name/open + its part-picker resets).
  useEffect(() => {
    if (!editTemplateModalOpen || !editTemplateModalId) return
    setEditTemplateNameDraft(editTemplateModalName ?? '')
    setEditTemplateNewPriceSupplyHouseId('')
    setEditTemplateNewPriceValue('')
    setEditTemplatePriceEditing({})
    setEditTemplatePrices([])
    setEditTemplateLineMovedId(null)
    void Promise.all([loadEditTemplateItems(editTemplateModalId), loadEditTemplatePrices(editTemplateModalId)])
    // Deliberately NOT keyed on editTemplateModalName: renaming via
    // saveEditTemplateName must not reset/reload the open modal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editTemplateModalOpen, editTemplateModalId])

  // Edit Assembly opened from a bundle line (punch list #474, step 1): the line it came from, while that line is
  // still this assembly's bundle line on the bid. The radios say which price the line is at, and a press moves it.
  const editLine =
    editTemplateModalOpen && editTemplateLine && putBundlePriceOnLine
      ? (takeoffRoughPartLines.find((l) => l.id === editTemplateLine.lineId && l.partId == null && l.sourceTemplateId === editTemplateModalId) ?? null)
      : null
  const editPricesOnFile = editTemplatePrices.map(priceOnFile)
  const editLineAt = editLine ? bundlePriceLineIsAt(editPricesOnFile, editLine.unitPrice) : null
  const editLineWords = editLine ? bundleLineWords({ fixture: editTemplateLine?.fixture ?? '', lineUnitPrice: editLine.unitPrice, prices: editPricesOnFile, movedPriceId: editTemplateLineMovedId }) : null

  function closeEditTemplateModal() {
    setEditTemplateModalOpen(false)
    setEditTemplateModalId(null)
    setEditTemplateModalName(null)
    setEditTemplateNameDraft('')
    setEditTemplateItems([])
    setEditTemplateNewItemPartId('')
    setEditTemplatePrices([])
    setEditTemplateNewPriceSupplyHouseId('')
    setEditTemplateNewPriceValue('')
    setEditTemplatePriceEditing({})
  }

  async function saveEditTemplateName() {
    if (!editTemplateModalId) return
    const newName = editTemplateNameDraft.trim()
    if (!newName || newName === editTemplateModalName) return
    setEditTemplateNameSaving(true)
    setError(null)
    const { error: updErr } = await supabase
      .from('material_templates')
      .update({ name: newName })
      .eq('id', editTemplateModalId)
    if (updErr) {
      setError(`Failed to rename assembly: ${updErr.message}`)
      setEditTemplateNameSaving(false)
      return
    }
    setEditTemplateModalName(newName)
    // Refresh the templates list so the takeoff rows, pickers, and nested-item
    // lookups all reflect the new name.
    await loadMaterialTemplates()
    setEditTemplateNameSaving(false)
  }

  async function loadEditTemplatePrices(templateId: string) {
    const { data, error } = await supabase
      .from('material_template_prices')
      .select('id, supply_house_id, price, supply_houses(name)')
      .eq('template_id', templateId)
      .order('price', { ascending: true })
    if (error) {
      setError(`Failed to load bundle prices: ${error.message}`)
      setEditTemplatePrices([])
      return []
    }
    type Row = { id: string; supply_house_id: string; price: number; supply_houses?: { name: string } | { name: string }[] | null }
    const rows = ((data ?? []) as Row[]).map((r) => {
      const sh = Array.isArray(r.supply_houses) ? r.supply_houses[0] : r.supply_houses
      return { id: r.id, supply_house_id: r.supply_house_id, supply_house_name: sh?.name ?? '—', price: Number(r.price) || 0 }
    })
    setEditTemplatePrices(rows)
    return rows
  }

  async function addEditTemplatePrice() {
    if (!editTemplateModalId) return
    const sh = supplyHouses.find((s) => s.id === editTemplateNewPriceSupplyHouseId)
    const price = parseFloat(editTemplateNewPriceValue)
    if (!sh || Number.isNaN(price) || price < 0) return
    setEditTemplatePriceSaving(true)
    setError(null)
    const { error: insertErr } = await supabase
      .from('material_template_prices')
      .insert({ template_id: editTemplateModalId, supply_house_id: sh.id, price })
    if (insertErr) {
      setError(`Failed to add bundle price: ${insertErr.message}`)
    } else {
      setEditTemplateNewPriceSupplyHouseId('')
      setEditTemplateNewPriceValue('')
      const rows = await loadEditTemplatePrices(editTemplateModalId)
      // Opened from a bundle line, a lone price goes onto that line by itself (the person, 2026-12-02). A second price moves nothing.
      const goes = editLine ? bundlePriceAddedGoesOnLine(rows.map(priceOnFile), editLine.unitPrice) : null
      if (goes && editLine) putBundlePriceOnLine?.(editLine.id, goes.price)
      setEditTemplateLineMovedId(goes?.id ?? null)
    }
    setEditTemplatePriceSaving(false)
  }

  async function updateEditTemplatePrice(priceId: string, newPrice: number) {
    if (!editTemplateModalId) return
    setError(null)
    const { error: updErr } = await supabase
      .from('material_template_prices')
      .update({ price: Math.max(0, Number(newPrice) || 0) })
      .eq('id', priceId)
    if (updErr) {
      setError(`Failed to update bundle price: ${updErr.message}`)
      return
    }
    setEditTemplatePriceEditing((prev) => {
      const next = { ...prev }
      delete next[priceId]
      return next
    })
    await loadEditTemplatePrices(editTemplateModalId)
  }

  async function removeEditTemplatePrice(priceId: string) {
    if (!editTemplateModalId) return
    setError(null)
    const { error: delErr } = await supabase.from('material_template_prices').delete().eq('id', priceId)
    if (delErr) {
      setError(`Failed to remove bundle price: ${delErr.message}`)
      return
    }
    await loadEditTemplatePrices(editTemplateModalId)
  }

  async function loadEditTemplateItems(templateId: string) {
    const { data, error } = await supabase
      .from('material_template_items')
      .select('id, item_type, part_id, nested_template_id, quantity, sequence_order')
      .eq('template_id', templateId)
      .order('sequence_order', { ascending: true })
    if (error) {
      setError(`Failed to load template items: ${error.message}`)
      setEditTemplateItems([])
      return
    }
    setEditTemplateItems((data as Array<{ id: string; item_type: string; part_id: string | null; nested_template_id: string | null; quantity: number; sequence_order: number }>) ?? [])
  }

  /** Shared post-mutation refresh: item list, bundle-parts cache, template preview. */
  async function refreshEditTemplateAfterItemMutation() {
    if (!editTemplateModalId) return
    await loadEditTemplateItems(editTemplateModalId)
    invalidateBundleParts(editTemplateModalId)
  }

  /** Unified-search pick → DB write at qty 1 (existing parts merge +1; adjust
   * quantities inline in the items table). Mirrors Add Assembly's direct-add. */
  async function addEditTemplateItemDirect(kind: 'part' | 'template', id: string) {
    if (!editTemplateModalId || editTemplateAddingItem) return
    if (kind === 'template' && id === editTemplateModalId) {
      setError('Cannot add an assembly to itself')
      return
    }
    setEditTemplateAddingItem(true)
    setError(null)

    if (kind === 'part') {
      const existing = editTemplateItems.find((i) => i.item_type === 'part' && i.part_id === id)
      if (existing) {
        const { error: updateErr } = await supabase
          .from('material_template_items')
          .update({ quantity: mergedPartQuantity(existing.quantity, 1) })
          .eq('id', existing.id)
        if (updateErr) setError(updateErr.message)
        else await refreshEditTemplateAfterItemMutation()
        setEditTemplateAddingItem(false)
        return
      }
    }

    const maxOrder = editTemplateItems.length === 0 ? 0 : Math.max(...editTemplateItems.map((i) => i.sequence_order))
    const { error: insertError } = await supabase.from('material_template_items').insert({
      template_id: editTemplateModalId,
      item_type: kind,
      part_id: kind === 'part' ? id : null,
      nested_template_id: kind === 'template' ? id : null,
      quantity: 1,
      sequence_order: maxOrder + 1,
      notes: null,
    })
    if (insertError) setError(insertError.message)
    else await refreshEditTemplateAfterItemMutation()
    setEditTemplateAddingItem(false)
  }

  /** Inline qty edit in the Existing-items table (commit on blur/Enter). */
  async function updateEditTemplateItemQuantity(itemId: string, newQuantity: number) {
    if (!editTemplateModalId) return
    const qty = Math.max(1, Math.floor(newQuantity) || 1)
    const current = editTemplateItems.find((i) => i.id === itemId)
    if (!current || current.quantity === qty) return
    setError(null)
    const { error: updateErr } = await supabase
      .from('material_template_items')
      .update({ quantity: qty })
      .eq('id', itemId)
    if (updateErr) setError(updateErr.message)
    else await refreshEditTemplateAfterItemMutation()
  }

  // PartFormModal routing for the Edit Assembly modal: the parent stages the
  // newly created part id into editTemplateNewItemPartId (pre-v2.1327 picker
  // contract); consume it by adding the part straight to the assembly.
  useEffect(() => {
    if (!editTemplateModalOpen || !editTemplateNewItemPartId) return
    void addEditTemplateItemDirect('part', editTemplateNewItemPartId)
    setEditTemplateNewItemPartId('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editTemplateModalOpen, editTemplateNewItemPartId])

  async function removeEditTemplateItem(itemId: string) {
    if (!(await confirmDialog({ message: 'Remove this item from the assembly?', confirmLabel: 'Remove', danger: true }))) return
    if (!editTemplateModalId) return
    setError(null)
    const { error: deleteError } = await supabase.from('material_template_items').delete().eq('id', itemId)
    if (deleteError) {
      setError(deleteError.message)
    } else {
      await loadEditTemplateItems(editTemplateModalId)
      invalidateBundleParts(editTemplateModalId)
    }
  }

  return (
    <>
      {/* Add Template modal (from Takeoffs when no templates match) */}
      {takeoffAddTemplateModalOpen && (
        <ModalShell zIndex={1100} cardStyle={{ background: 'var(--surface)', padding: '2rem', borderRadius: 8, maxWidth: 560, width: '90%', maxHeight: 'min(90vh, 100%)', overflowY: 'auto' }} onCardClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h2 style={{ margin: 0 }}>Add Assembly</h2>
              <button type="button" onClick={closeTakeoffAddTemplateModal} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.25rem', lineHeight: 1 }}>×</button>
            </div>
            <form onSubmit={saveTakeoffNewTemplate}>
              <div style={{ display: 'grid', gridTemplateColumns: narrowViewport ? '1fr' : 'minmax(0, 1fr) minmax(0, 1.4fr)', gap: '0.75rem 0.9rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 500, fontSize: '0.875rem' }}>Name *</label>
                  <input type="text" value={takeoffNewTemplateName} onChange={(e) => setTakeoffNewTemplateName(e.target.value)} required autoFocus style={{ width: '100%', boxSizing: 'border-box', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.35rem', fontWeight: 500, fontSize: '0.875rem' }}>Description</label>
                  <input type="text" value={takeoffNewTemplateDescription} onChange={(e) => setTakeoffNewTemplateDescription(e.target.value)} placeholder="optional" style={{ width: '100%', boxSizing: 'border-box', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                </div>
              </div>
              <div style={{ marginBottom: '1rem', border: '1px solid var(--border)', borderRadius: 4 }}>
                <div style={{ padding: '0.6rem 0.9rem', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>Items</span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Picking a result adds it — search again for the next</span>
                </div>
                <div style={{ padding: '0.75rem 0.9rem' }}>
                  <TakeoffItemSearchCombobox
                    parts={takeoffAddTemplateParts}
                    templates={materialTemplates}
                    filterPartsByQuery={filterPartsByQuery}
                    filterTemplatesByQuery={filterTemplatesByQuery}
                    partsLoading={takeoffAddTemplateParts.length === 0}
                    onPick={(pick) => addTakeoffNewTemplateItemDirect(pick.kind, pick.id)}
                    onCreateNew={(q) => openBidsPartFormForCreate(q)}
                  />
                  {takeoffNewTemplateItems.length === 0 ? (
                    <div style={{ marginTop: '0.75rem' }}>
                      <EmptyState compact main="No items yet." tail="Search above to add parts or nested assemblies." />
                    </div>
                  ) : (
                    <div style={{ marginTop: '0.75rem', display: 'grid', gap: '0.4rem' }}>
                      {takeoffNewTemplateItems.map((item, idx) => {
                        const isPart = item.item_type === 'part'
                        const name = isPart && item.part_id ? (takeoffAddTemplateParts.find((p) => p.id === item.part_id)?.name ?? '—') : !isPart && item.nested_template_id ? (materialTemplates.find((t) => t.id === item.nested_template_id)?.name ?? '—') : '—'
                        return (
                          <div key={idx} style={{ display: 'grid', gridTemplateColumns: '20px minmax(0, 1fr) 72px 56px 26px', gap: '0.5rem', alignItems: 'center' }}>
                            <span
                              title={isPart ? 'Part' : 'Assembly'}
                              style={{ width: 20, height: 20, borderRadius: 4, background: isPart ? 'var(--bg-blue-tint)' : 'var(--bg-violet-100)', color: isPart ? 'var(--text-blue-700)' : 'var(--text-violet-700)', fontSize: '0.65rem', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                            >
                              {isPart ? 'P' : 'A'}
                            </span>
                            <span title={name} style={{ fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                            <input
                              type="number"
                              min={1}
                              aria-label={`Quantity for ${name}`}
                              value={item.quantity}
                              onChange={(e) => updateTakeoffNewTemplateItemQuantity(idx, parseInt(e.target.value, 10) || 1)}
                              style={{ width: '100%', boxSizing: 'border-box', padding: '0.25rem 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                            />
                            {isPart && item.part_id ? (
                              <button type="button" onClick={() => setPartPricesModal({ partId: item.part_id!, partName: name })} style={{ padding: '0.25rem 0', background: 'none', color: 'var(--text-blue-700)', border: 'none', cursor: 'pointer', fontSize: '0.8125rem', textAlign: 'center' }}>Prices</button>
                            ) : (
                              <span style={{ fontSize: '0.8125rem', color: 'var(--text-faint)', textAlign: 'center' }}>—</span>
                            )}
                            <button
                              type="button"
                              onClick={() => removeTakeoffNewTemplateItem(idx)}
                              tabIndex={-1}
                              aria-label={`Remove ${name}`}
                              title="Remove item"
                              style={{ width: 26, height: 26, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 4, cursor: 'pointer' }}
                            >
                              ×
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ marginBottom: '1rem', border: '1px solid var(--border)', borderRadius: 4 }}>
                <div style={{ padding: '0.6rem 0.9rem', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>
                    Bundle prices <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span>
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>One whole-assembly quote per supply house</span>
                </div>
                <div style={{ padding: '0.75rem 0.9rem' }}>
                  <p style={{ margin: '0 0 0.75rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                    {saveAsAssemblyCountRowId
                      ? 'A bundle price a supply house quotes for this whole assembly. The one marked “Use for takeoff” replaces this fixture’s part lines with a single bundle line when you save. A lone price starts marked.'
                      : 'A bundle price a supply house quotes for this whole assembly. Saved with the assembly and usable later via Add assembly → Add as bundle.'}
                  </p>
                  {takeoffNewTemplatePrices.length > 0 && (
                    <div style={{ display: 'grid', gap: '0.4rem', marginBottom: '0.75rem' }}>
                      {takeoffNewTemplatePrices.map((p) => (
                        <div key={p.supplyHouseId} style={{ display: 'grid', gridTemplateColumns: saveAsAssemblyCountRowId ? 'auto minmax(0, 1fr) 90px 26px' : 'minmax(0, 1fr) 90px 26px', gap: '0.5rem', alignItems: 'center' }}>
                          {saveAsAssemblyCountRowId && (
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.8125rem', color: 'var(--text-700)', whiteSpace: 'nowrap' }}>
                              <input
                                type="radio"
                                name="takeoff-apply-bundle-price"
                                checked={bundlePriceForFixture?.supplyHouseId === p.supplyHouseId}
                                onChange={() => setTakeoffNewTemplateBundleUse({ kind: 'price', supplyHouseId: p.supplyHouseId })}
                              />
                              Use for takeoff
                            </label>
                          )}
                          <span style={{ fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.supplyHouseName}</span>
                          <span style={{ fontSize: '0.875rem', textAlign: 'right' }}><MoneyText text={`$${p.price.toFixed(2)}`} /></span>
                          <button
                            type="button"
                            onClick={() => {
                              setTakeoffNewTemplatePrices((prev) => prev.filter((x) => x.supplyHouseId !== p.supplyHouseId))
                              setTakeoffNewTemplateBundleUse((cur) => bundleUseAfterRemove(cur, p.supplyHouseId))
                            }}
                            tabIndex={-1}
                            aria-label={`Remove ${p.supplyHouseName} bundle price`}
                            title="Remove bundle price"
                            style={{ width: 26, height: 26, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 4, cursor: 'pointer' }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      {saveAsAssemblyCountRowId && (
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.8125rem', color: 'var(--text-700)', justifySelf: 'start' }}>
                          <input
                            type="radio"
                            name="takeoff-apply-bundle-price"
                            checked={bundleKeepPicked(takeoffNewTemplateBundleUse)}
                            onChange={() => setTakeoffNewTemplateBundleUse({ kind: 'keep' })}
                          />
                          {BUNDLE_KEEP_PART_LINES_LABEL}
                        </label>
                      )}
                      {bundleUseWords && (
                        <p role="status" style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                          <MoneyText text={bundleUseWords} />
                        </p>
                      )}
                    </div>
                  )}
                  {(() => {
                    const used = new Set(takeoffNewTemplatePrices.map((p) => p.supplyHouseId))
                    const available = supplyHouses.filter((sh) => !used.has(sh.id))
                    if (available.length === 0) {
                      return <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Every supply house already has a price.</p>
                    }
                    const priceNum = parseFloat(takeoffNewTemplatePriceValue)
                    const canAdd = !!takeoffNewTemplatePriceSupplyHouseId && !isNaN(priceNum) && priceNum >= 0
                    const addPrice = () => {
                      const sh = supplyHouses.find((s) => s.id === takeoffNewTemplatePriceSupplyHouseId)
                      if (!sh || !canAdd) return
                      setTakeoffNewTemplatePrices((prev) => [...prev, { supplyHouseId: sh.id, supplyHouseName: sh.name, price: priceNum }])
                      setTakeoffNewTemplatePriceSupplyHouseId('')
                      setTakeoffNewTemplatePriceValue('')
                    }
                    return (
                      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 7rem auto', gap: '0.5rem', alignItems: 'center' }}>
                        <SearchableSelect
                          value={takeoffNewTemplatePriceSupplyHouseId}
                          onChange={setTakeoffNewTemplatePriceSupplyHouseId}
                          options={available.map((sh) => ({ value: sh.id, label: sh.name }))}
                          placeholder="Supply house…"
                          listAriaLabel="Supply houses"
                          portalZIndex={1200}
                          triggerMinHeightPx={0}
                        />
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={takeoffNewTemplatePriceValue}
                          onChange={(e) => setTakeoffNewTemplatePriceValue(e.target.value)}
                          onKeyDown={(e) => {
                            // Enter commits the draft price row instead of submitting the form.
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              addPrice()
                            }
                          }}
                          placeholder="0.00"
                          aria-label="Bundle price"
                          style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                        />
                        <button type="button" disabled={!canAdd} onClick={addPrice} style={{ padding: '0.45rem 1rem', background: canAdd ? '#2563eb' : 'var(--bg-200)', color: canAdd ? 'white' : 'var(--text-faint)', border: 'none', borderRadius: 4, cursor: canAdd ? 'pointer' : 'not-allowed' }}>Add</button>
                      </div>
                    )
                  })()}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
                <button type="button" onClick={closeTakeoffAddTemplateModal} style={{ padding: '0.5rem 1rem', background: 'var(--bg-muted)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={savingTakeoffNewTemplate} style={{ padding: '0.5rem 1rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}>{savingTakeoffNewTemplate ? 'Saving…' : <MoneyText text={bundleSaveLabel(bundlePriceForFixture)} />}</button>
              </div>
            </form>
        </ModalShell>
      )}

      {/* Edit Template Modal */}
      {editTemplateModalOpen && editTemplateModalId && editTemplateModalName && (
        <div
          style={{
            position: 'fixed',
            padding: 'calc(1rem + env(safe-area-inset-top, 0px)) 1rem calc(1rem + env(safe-area-inset-bottom, 0px))',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
          }}
          onClick={closeEditTemplateModal}
        >
          <div role="dialog" aria-modal="true"
            style={{
              background: 'var(--surface)',
              padding: '2rem',
              borderRadius: 8,
              maxWidth: 560,
              width: '90%',
              maxHeight: 'min(90vh, 100%)',
              overflowY: 'auto',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', gap: '1rem' }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.35rem' }}>Edit Assembly</label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={editTemplateNameDraft}
                    onChange={(e) => setEditTemplateNameDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveEditTemplateName() } }}
                    placeholder="Assembly name"
                    style={{ flex: 1, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '1rem', fontWeight: 600 }}
                  />
                  {editTemplateNameDraft.trim() && editTemplateNameDraft.trim() !== editTemplateModalName && (
                    <button
                      type="button"
                      onClick={saveEditTemplateName}
                      disabled={editTemplateNameSaving}
                      style={{ padding: '0.5rem 0.85rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 4, cursor: editTemplateNameSaving ? 'default' : 'pointer', fontSize: '0.875rem', fontWeight: 500, opacity: editTemplateNameSaving ? 0.6 : 1, whiteSpace: 'nowrap' }}
                    >
                      {editTemplateNameSaving ? 'Saving…' : 'Save name'}
                    </button>
                  )}
                </div>
              </div>
              <button type="button" onClick={closeEditTemplateModal} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: 'var(--text-muted)', lineHeight: 1 }}>×</button>
            </div>

            {error && (
              <div style={{ marginBottom: '1rem', padding: '0.75rem', background: 'var(--bg-red-100)', color: 'var(--text-red-800)', borderRadius: 4, fontSize: '0.875rem' }}>
                {error}
              </div>
            )}

            {/* Items (v2.1333 restyle): search first, then compact chip rows — the
                Add Assembly modal's layout; all writes are immediate as before. */}
            <div style={{ marginBottom: '1rem', border: '1px solid var(--border)', borderRadius: 4 }}>
              <div style={{ padding: '0.6rem 0.9rem', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>Items</span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {editTemplateAddingItem ? 'Adding…' : 'Picking a result adds it at qty 1 — adjust inline'}
                </span>
              </div>
              <div style={{ padding: '0.75rem 0.9rem' }}>
                <TakeoffItemSearchCombobox
                  parts={takeoffAddTemplateParts}
                  templates={materialTemplates.filter((t) => t.id !== editTemplateModalId)}
                  filterPartsByQuery={filterPartsByQuery}
                  filterTemplatesByQuery={filterTemplatesByQuery}
                  partsLoading={takeoffAddTemplateParts.length === 0}
                  onPick={(pick) => void addEditTemplateItemDirect(pick.kind, pick.id)}
                  onCreateNew={(q) => openBidsPartFormForCreate(q)}
                />
                {editTemplateItems.length === 0 ? (
                  <div style={{ marginTop: '0.75rem' }}>
                    <EmptyState compact main="No items yet." tail="Search above to add parts or nested assemblies." />
                  </div>
                ) : (
                  <div style={{ marginTop: '0.75rem', display: 'grid', gap: '0.4rem' }}>
                    {editTemplateItems.map((item) => {
                      const isPart = item.item_type === 'part'
                      const name = isPart && item.part_id
                        ? (takeoffAddTemplateParts.find((p) => p.id === item.part_id)?.name ?? '—')
                        : !isPart && item.nested_template_id
                          ? (materialTemplates.find((t) => t.id === item.nested_template_id)?.name ?? '—')
                          : '—'
                      return (
                        <div key={item.id} style={{ display: 'grid', gridTemplateColumns: '20px minmax(0, 1fr) 72px 56px 26px', gap: '0.5rem', alignItems: 'center' }}>
                          <span
                            title={isPart ? 'Part' : 'Assembly'}
                            style={{ width: 20, height: 20, borderRadius: 4, background: isPart ? 'var(--bg-blue-tint)' : 'var(--bg-violet-100)', color: isPart ? 'var(--text-blue-700)' : 'var(--text-violet-700)', fontSize: '0.65rem', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            {isPart ? 'P' : 'A'}
                          </span>
                          <span title={name} style={{ fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                          <input
                            key={`${item.id}-${item.quantity}`}
                            type="number"
                            min={1}
                            defaultValue={item.quantity}
                            aria-label={`Quantity for ${name}`}
                            onBlur={(e) => void updateEditTemplateItemQuantity(item.id, parseInt(e.target.value, 10))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                ;(e.target as HTMLInputElement).blur()
                              }
                            }}
                            style={{ width: '100%', boxSizing: 'border-box', padding: '0.25rem 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                          />
                          {isPart && item.part_id ? (
                            <button
                              type="button"
                              onClick={() => setPartPricesModal({ partId: item.part_id!, partName: name })}
                              style={{ padding: '0.25rem 0', background: 'none', color: 'var(--text-blue-700)', border: 'none', cursor: 'pointer', fontSize: '0.8125rem', textAlign: 'center' }}
                            >
                              Prices
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.8125rem', color: 'var(--text-faint)', textAlign: 'center' }}>—</span>
                          )}
                          <button
                            type="button"
                            onClick={() => removeEditTemplateItem(item.id)}
                            tabIndex={-1}
                            aria-label={`Remove ${name}`}
                            title="Remove item"
                            style={{ width: 26, height: 26, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 4, cursor: 'pointer' }}
                          >
                            ×
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Bundle prices (v2.1333 restyle): one-line rows; the price itself is the
                edit control (click → input, Enter/blur commits, Escape cancels). */}
            <div style={{ marginBottom: '1rem', border: '1px solid var(--border)', borderRadius: 4 }}>
              <div style={{ padding: '0.6rem 0.9rem', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>
                  Bundle prices <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span>
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Click a price to change it</span>
              </div>
              <div style={{ padding: '0.75rem 0.9rem' }}>
                <p style={{ margin: '0 0 0.75rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                  {editLine
                    ? 'Bundle prices a supply house quotes for this whole assembly. The one marked “Use for takeoff” is the price this fixture’s line is at. Pick another to put it on the line. A lone price you add goes on the line by itself.'
                    : 'Bundle prices a supply house quotes for this whole assembly. Used when adding this assembly as a bundle and shown in the bundle breakdown.'}
                </p>
                {editTemplatePrices.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.4rem', marginBottom: '0.75rem' }}>
                    {editTemplatePrices.map((p) => {
                      const editingVal = editTemplatePriceEditing[p.id]
                      const isEditing = editingVal !== undefined
                      const cancelEdit = () =>
                        setEditTemplatePriceEditing((prev) => {
                          const next = { ...prev }
                          delete next[p.id]
                          return next
                        })
                      const commitEdit = () => {
                        const n = parseFloat(editingVal ?? '')
                        if (!Number.isNaN(n) && n >= 0 && n !== p.price) void updateEditTemplatePrice(p.id, n)
                        else cancelEdit()
                      }
                      return (
                        // With the radio in the row it wraps: in a narrow window the price drops under the house's name, which keeps its room.
                        <div key={p.id} style={editLine ? { display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.5rem', alignItems: 'center' } : { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 7rem 26px', gap: '0.5rem', alignItems: 'center' }}>
                          {editLine && (
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.8125rem', color: 'var(--text-700)', whiteSpace: 'nowrap' }}>
                              <input
                                type="radio"
                                name="edit-assembly-line-bundle-price"
                                checked={editLineAt?.id === p.id}
                                onChange={() => {
                                  setEditTemplateLineMovedId(null)
                                  putBundlePriceOnLine?.(editLine.id, p.price)
                                }}
                              />
                              Use for takeoff
                            </label>
                          )}
                          <span style={{ flex: '1 1 5rem', minWidth: 0, fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.supply_house_name}</span>
                          <span style={{ flex: '0 0 7rem', marginLeft: 'auto', minWidth: 0, display: 'flex', justifyContent: 'flex-end' }}>
                          {isEditing ? (
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={editingVal}
                              autoFocus
                              onChange={(e) => setEditTemplatePriceEditing((prev) => ({ ...prev, [p.id]: e.target.value }))}
                              onBlur={commitEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  ;(e.target as HTMLInputElement).blur()
                                } else if (e.key === 'Escape') {
                                  e.preventDefault()
                                  cancelEdit()
                                }
                              }}
                              style={{ width: '100%', boxSizing: 'border-box', padding: '0.3rem 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, textAlign: 'right' }}
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => setEditTemplatePriceEditing((prev) => ({ ...prev, [p.id]: String(p.price) }))}
                              title="Click to change this bundle price"
                              aria-label={`Change ${p.supply_house_name} bundle price, currently $${p.price.toFixed(2)}`}
                              style={{ justifySelf: 'end', padding: '0.15rem 0', background: 'none', border: 'none', borderBottom: '1px dashed var(--border-400)', borderRadius: 0, color: 'var(--text-blue-700)', cursor: 'pointer', fontSize: '0.875rem' }}
                            >
                              <MoneyText text={`$${p.price.toFixed(2)}`} />
                            </button>
                          )}
                          </span>
                          <button
                            type="button"
                            onClick={() => void removeEditTemplatePrice(p.id)}
                            tabIndex={-1}
                            aria-label={`Remove ${p.supply_house_name} bundle price`}
                            title="Remove bundle price"
                            style={{ flex: '0 0 26px', width: 26, height: 26, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 4, cursor: 'pointer' }}
                          >
                            ×
                          </button>
                        </div>
                      )
                    })}
                    {editLineWords && (
                      <p role="status" style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                        <MoneyText text={editLineWords} />
                      </p>
                    )}
                  </div>
                )}
                {(() => {
                  const used = new Set(editTemplatePrices.map((p) => p.supply_house_id))
                  const available = supplyHouses.filter((sh) => !used.has(sh.id))
                  if (available.length === 0) {
                    return <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Every supply house already has a price.</p>
                  }
                  const priceNum = parseFloat(editTemplateNewPriceValue)
                  const canAdd = !editTemplatePriceSaving && !!editTemplateNewPriceSupplyHouseId && !Number.isNaN(priceNum) && priceNum >= 0
                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 7rem auto', gap: '0.5rem', alignItems: 'center' }}>
                      <SearchableSelect
                        value={editTemplateNewPriceSupplyHouseId}
                        onChange={setEditTemplateNewPriceSupplyHouseId}
                        options={available.map((sh) => ({ value: sh.id, label: sh.name }))}
                        placeholder="Supply house…"
                        listAriaLabel="Supply houses"
                        portalZIndex={1200}
                        triggerMinHeightPx={0}
                      />
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={editTemplateNewPriceValue}
                        onChange={(e) => setEditTemplateNewPriceValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && canAdd) {
                            e.preventDefault()
                            void addEditTemplatePrice()
                          }
                        }}
                        placeholder="0.00"
                        aria-label="Bundle price"
                        style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                      />
                      <button type="button" disabled={!canAdd} onClick={() => void addEditTemplatePrice()} style={{ padding: '0.45rem 1rem', background: canAdd ? '#2563eb' : 'var(--bg-200)', color: canAdd ? 'white' : 'var(--text-faint)', border: 'none', borderRadius: 4, cursor: canAdd ? 'pointer' : 'not-allowed' }}>{editTemplatePriceSaving ? 'Adding…' : 'Add'}</button>
                    </div>
                  )
                })()}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button type="button" onClick={closeEditTemplateModal} style={{ padding: '0.5rem 1rem', background: 'var(--bg-muted)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer' }}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
