import type { EstimateLineItemNormalized } from '../estimateLineItemNormalize'
import type { EstimateAcceptHeaderBrand } from '../estimateAcceptHeaderBrand'
import type { EstimateChangeOrderFields } from '../estimateChangeOrder'
import { estimateOptionsDraftPersistFields, type EstimateOption } from './estimateOptions'
import { isUnfinishedDate } from '../autosaveDateHold'
import { unfinishedDateMessage, unfinishedDateStopsMessage } from '../dateBoxEntry'

/**
 * The exact draft UPDATE payload (pure) — one builder shared by saveDraft and the autosave
 * dirty check (v2.2592), so "dirty" can never disagree with what a save would write. Lifted
 * out of `src/pages/Estimates.tsx` (Stage A of the Estimates map, v2.3867): it is the one
 * write that carries `total_cents`, and it had no test.
 *
 * Rules kept from the page:
 * - The title falls back by kind: a blank title saves as "Change order" on a change order,
 *   "Estimate" otherwise; a typed title is trimmed.
 * - Options (v2.2457): with options the legacy fields mirror the RECOMMENDED option (owner
 *   decision 3 — the Pipeline and the list show the number you'd forecast) and
 *   `options_snapshot` carries them all; without options the lines and the total write
 *   exactly as before and `options_snapshot` clears.
 * - Blanks save as null: valid-until, for-address, the linked project, internal notes.
 * - Notify ids are de-duplicated and only non-empty strings survive.
 * - `change_order_fields` is written on a change order only — an estimate's payload has no
 *   such key, so it never clears a column it does not own.
 * - A date caught half typed is left out, never written as null (the year "2026" arrives from
 *   a date box as `0002-…`, `0020-…`, `0202-…`, and the autosave writes on a pause): an
 *   unfinished Expires-on leaves `valid_until` out, and an unfinished Response-requested-by
 *   leaves `change_order_fields` out whole, because the date rides inside it. The saved values
 *   stay until the year is finished. Null here would also be the dirty check's answer, and the
 *   autosave would write it.
 */

export type EstimateDraftAttachmentDb = { url: string | null; label: string | null }

export type EstimateDraftPersistFields = {
  isChangeOrder: boolean
  title: string
  terms: string
  /** The lines on screen — the viewed option's when options exist. */
  lines: EstimateLineItemNormalized[]
  /** The sum of `lines` in cents (the legacy total). */
  totalCents: number
  options: EstimateOption[]
  viewedOptionKey: string | null
  validUntil: string
  forAddress: string
  linkedProjectId: string
  internalNotes: string
  customerId: string | null
  /** Resolved by the page: the CRM contact's email, else the send override, else null. */
  customerEmail: string | null
  /** Resolved by the page from the customer-experience picker; null when nothing is overridden. */
  customerExperienceOverrides: Record<string, string> | null
  acceptHeaderBrand: EstimateAcceptHeaderBrand | null
  acceptNotifyUserIds: ReadonlyArray<unknown>
  changeOrderFields: EstimateChangeOrderFields
}

export type EstimateDraftPersistPayload = {
  title: string
  terms_snapshot: string
  line_items_snapshot: EstimateLineItemNormalized[]
  total_cents: number
  options_snapshot: EstimateOption[] | null
  /** Absent while the Expires-on date is half typed. */
  valid_until?: string | null
  for_address: string | null
  project_id: string | null
  internal_notes: string | null
  customer_id: string | null
  customer_email: string | null
  customer_experience_overrides: Record<string, string> | null
  accept_header_brand: EstimateAcceptHeaderBrand | null
  customer_attachment_url: string | null
  customer_attachment_label: string | null
  accept_notify_user_ids: string[]
  /** Absent on an estimate, and on a change order while its Response-requested-by date is half typed. */
  change_order_fields?: EstimateChangeOrderFields
}

export type EstimateDraftDateBox = 'valid_until' | 'response_requested_by'

/** The date boxes a draft save holds back half typed, in the order the page shows them. */
export function estimateDraftUnfinishedDates(f: Pick<EstimateDraftPersistFields, 'isChangeOrder' | 'validUntil' | 'changeOrderFields'>): EstimateDraftDateBox[] {
  const held: EstimateDraftDateBox[] = []
  if (isUnfinishedDate(f.validUntil)) held.push('valid_until')
  if (f.isChangeOrder && isUnfinishedDate(f.changeOrderFields.response_requested_by)) held.push('response_requested_by')
  return held
}

/** What the page says when a save held a date back. The change order's other lines wait with its date, so that one says so. */
export function estimateDraftHeldDateMessage(held: readonly EstimateDraftDateBox[], thisYear: number): string {
  if (held.includes('response_requested_by')) {
    return `“Response requested by” is not a finished date, so the change order details were not saved. Type the year in full, like ${thisYear}.`
  }
  return unfinishedDateMessage(thisYear)
}

/**
 * Why a draft whose lines net below $0 is not saved, or null (finding 1109, punch list #507). The database holds an
 * estimate's total at $0 or more (`estimates_total_cents_check`), so the write would be refused whole in the
 * database's own words. The page says it first, in plain words with the next press, and makes no write.
 *
 * Whether a change order that is a credit alone may be saved is the owner's call, and it owes a migration. The day
 * one lifts the rule, this goes with it.
 */
export function estimateDraftNetBelowZeroStopsSave(totalCents: number, isChangeOrder: boolean): string | null {
  if (!(totalCents < 0)) return null
  return isChangeOrder
    ? 'A change order whose net is below $0 cannot be saved yet. Nothing typed since the last save is kept. Press + Added work to bring Net change to contract to $0 or more.'
    : 'An estimate whose total is below $0 cannot be saved. Nothing typed since the last save is kept. Add a line to bring the total to $0 or more.'
}

/** Why a draft cannot go out yet, or null: what is sent is what is saved, and a half-typed date is not. */
export function estimateDraftUnfinishedDateBlocksSend(held: readonly EstimateDraftDateBox[], thisYear: number): string | null {
  if (held.length === 0) return null
  const box = held[0] === 'valid_until' ? 'Expires on' : 'Response requested by'
  return unfinishedDateStopsMessage(box, 'this goes out', thisYear)
}

const blankToNull = (s: string): string | null => (s.trim() ? s.trim() : null)

export function buildEstimateDraftPersistPayload(f: EstimateDraftPersistFields, attDb: EstimateDraftAttachmentDb): EstimateDraftPersistPayload {
  const optionsPersist = estimateOptionsDraftPersistFields(f.options, f.viewedOptionKey, f.lines)
  const held = estimateDraftUnfinishedDates(f)
  return {
    title: f.title.trim() || (f.isChangeOrder ? 'Change order' : 'Estimate'),
    terms_snapshot: f.terms,
    line_items_snapshot: optionsPersist.line_items_snapshot ?? f.lines,
    total_cents: optionsPersist.total_cents ?? f.totalCents,
    options_snapshot: optionsPersist.options_snapshot,
    ...(held.includes('valid_until') ? {} : { valid_until: blankToNull(f.validUntil) }),
    for_address: blankToNull(f.forAddress),
    project_id: f.linkedProjectId || null,
    internal_notes: blankToNull(f.internalNotes),
    customer_id: f.customerId,
    customer_email: f.customerEmail,
    customer_experience_overrides: f.customerExperienceOverrides,
    accept_header_brand: f.acceptHeaderBrand,
    customer_attachment_url: attDb.url,
    customer_attachment_label: attDb.label,
    accept_notify_user_ids: [...new Set(f.acceptNotifyUserIds.filter((id): id is string => typeof id === 'string' && id.length > 0))],
    ...(f.isChangeOrder && !held.includes('response_requested_by') ? { change_order_fields: f.changeOrderFields } : {}),
  }
}
