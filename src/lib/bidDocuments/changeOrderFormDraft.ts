import type { ChangeOrderFormData } from './changeOrder'
import { isBlankCostLine, type ChangeOrderCostLine } from './changeOrderLines'

/**
 * The Bids change-order form, kept on the device as it is typed. The form lived only in the
 * page's memory, so a reload, a closed tab or a phone that slept lost everything typed, and a
 * change order is the longest thing the office types into Bids. One draft a person a bid, in
 * the browser's own storage: nothing is sent anywhere, and it is cleared once the draft is made
 * in Estimates or the person clears the form.
 *
 * The reading side trusts nothing it finds: a stored draft is rebuilt field by field onto a blank
 * form, so an old shape or a damaged entry gives a blank field and never a crash.
 */

export const CHANGE_ORDER_FORM_DRAFT_KEY_PREFIX = 'bid_change_order_form_v1'

export type ChangeOrderFormDraft = { savedAt: string; form: ChangeOrderFormData }

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function changeOrderFormDraftKey(userId: string, bidId: string): string {
  return `${CHANGE_ORDER_FORM_DRAFT_KEY_PREFIX}:${userId}:${bidId}`
}

/** A form with nothing typed: the two prefilled fields, and every other field blank. */
export function blankChangeOrderForm(seed: { contactPerson: string; responseRequestDate: string }): ChangeOrderFormData {
  return {
    bidSubmittedDate: '',
    submittedTo: '',
    companyName: '',
    contactPerson: seed.contactPerson,
    phoneEmail: '',
    responseRequestDate: seed.responseRequestDate,
    detailedDescriptionOfChange: '',
    reasonForChange: '',
    impactOnCost: '',
    costLines: [],
    impactOnSchedule: '',
    scheduleDays: '',
    revisedCompletionDate: '',
    checklistDetailedDesc: false,
    checklistExactWork: false,
    checklistReferences: false,
    checklistSupportingDetails: false,
    checklistReasonForChange: false,
    checklistCostBreakdown: false,
    checklistNetChange: false,
    checklistUpdatedTotal: false,
    checklistScheduleDuration: false,
    checklistRevisedDate: false,
    checklistScheduleJustification: false,
  }
}

const TEXT_FIELDS = [
  'contactPerson',
  'phoneEmail',
  'responseRequestDate',
  'detailedDescriptionOfChange',
  'reasonForChange',
  'impactOnCost',
  'impactOnSchedule',
  'scheduleDays',
  'revisedCompletionDate',
] as const

const CHECK_FIELDS = [
  'checklistDetailedDesc',
  'checklistExactWork',
  'checklistReferences',
  'checklistSupportingDetails',
  'checklistReasonForChange',
  'checklistCostBreakdown',
  'checklistNetChange',
  'checklistUpdatedTotal',
  'checklistScheduleDuration',
  'checklistRevisedDate',
  'checklistScheduleJustification',
] as const

/** The fields a person types that say the form holds work: the two prefilled ones do not count. */
const WORK_TEXT_FIELDS = ['phoneEmail', 'detailedDescriptionOfChange', 'reasonForChange', 'impactOnCost', 'impactOnSchedule', 'scheduleDays', 'revisedCompletionDate'] as const

/** Nothing typed that is worth keeping: such a form is not stored, and it offers no Clear. */
export function isUntouchedChangeOrderForm(form: ChangeOrderFormData): boolean {
  if (WORK_TEXT_FIELDS.some((k) => (form[k] ?? '').trim() !== '')) return false
  if ((form.costLines ?? []).some((l) => !isBlankCostLine(l))) return false
  return !CHECK_FIELDS.some((k) => form[k] === true)
}

function restoreCostLines(value: unknown): ChangeOrderCostLine[] {
  if (!Array.isArray(value)) return []
  const out: ChangeOrderCostLine[] = []
  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  for (const raw of value) {
    if (typeof raw !== 'object' || raw === null) continue
    const r = raw as Record<string, unknown>
    // Ids are given afresh in order: a stored id may repeat or be missing, and a row needs its own.
    out.push({ id: String(out.length + 1), item: text(r.item), quantity: text(r.quantity), unitPrice: text(r.unitPrice) })
  }
  return out
}

/** A stored form laid field by field onto a blank one. Anything of the wrong kind keeps the blank's value. */
export function restoreChangeOrderForm(stored: unknown, blank: ChangeOrderFormData): ChangeOrderFormData {
  if (typeof stored !== 'object' || stored === null) return blank
  const s = stored as Record<string, unknown>
  const form: ChangeOrderFormData = { ...blank, costLines: restoreCostLines(s.costLines) }
  for (const k of TEXT_FIELDS) if (typeof s[k] === 'string') form[k] = s[k]
  for (const k of CHECK_FIELDS) if (typeof s[k] === 'boolean') form[k] = s[k]
  return form
}

/** A stored entry as a draft, or null when it is missing, damaged or holds nothing typed. */
export function parseChangeOrderFormDraft(raw: string | null, blank: ChangeOrderFormData): ChangeOrderFormDraft | null {
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const p = parsed as Record<string, unknown>
  const form = restoreChangeOrderForm(p.form, blank)
  if (isUntouchedChangeOrderForm(form)) return null
  return { savedAt: typeof p.savedAt === 'string' ? p.savedAt : '', form }
}

function deviceStorage(): DraftStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function readChangeOrderFormDraft(userId: string, bidId: string, blank: ChangeOrderFormData, storage: DraftStorage | null = deviceStorage()): ChangeOrderFormDraft | null {
  try {
    return storage ? parseChangeOrderFormDraft(storage.getItem(changeOrderFormDraftKey(userId, bidId)), blank) : null
  } catch {
    return null
  }
}

/**
 * Keep the form, or drop the entry when nothing typed is left in it. Returns whether an entry is
 * held after the call: false also when the device refuses the write (a full or private store).
 */
export function writeChangeOrderFormDraft(userId: string, bidId: string, form: ChangeOrderFormData, savedAt: string, storage: DraftStorage | null = deviceStorage()): boolean {
  try {
    if (!storage) return false
    const key = changeOrderFormDraftKey(userId, bidId)
    if (isUntouchedChangeOrderForm(form)) {
      storage.removeItem(key)
      return false
    }
    storage.setItem(key, JSON.stringify({ savedAt, form }))
    return true
  } catch {
    return false
  }
}

export function clearChangeOrderFormDraft(userId: string, bidId: string, storage: DraftStorage | null = deviceStorage()): void {
  try {
    storage?.removeItem(changeOrderFormDraftKey(userId, bidId))
  } catch {
    // A store that refuses a removal holds nothing worth an error.
  }
}
