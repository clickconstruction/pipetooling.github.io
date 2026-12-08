/**
 * The Google Doc copy of a change order (punch list #491, *The Google Doc copy stays*).
 *
 * The office copies a change order into a Google Doc template to make the final copy exact to the letter.
 * The form on Bids → Change Order has always offered that. This file holds the template's address, so the
 * list's rows offer the same press, and the document of a change order that is already saved, built from
 * the saved row. The app's lines are the money of record: the copy is always built from them.
 */
import { buildEstimateChangeOrderDocHtml, buildEstimateChangeOrderDocText, parseEstimateChangeOrderFields } from '../estimateChangeOrder'
import { normalizeEstimateLineItemsFromJson } from '../estimateLineItemNormalize'
import { changeOrderHeading } from '../bidDocuments/changeOrderTerms'

const PLUMBING_TEMPLATE = '1Xs76a1fAZfj4GGyIQ-wH_x98rtjnfoB7RVt7cMBmPP8'
const ELECTRICAL_TEMPLATE = '1WO7egdTaavsl3YABBc7cR9va-IwmF9PTdIubxDw7ips'

/** The address that makes a copy of the change order template, named for the day and the project. */
export function changeOrderGoogleDocCopyUrl(input: { serviceTypeName: string | null | undefined; projectName: string | null | undefined; now?: Date }): string {
  const now = input.now ?? new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const project = (input.projectName ?? '').replace(/[^a-zA-Z0-9]+/g, ' ').trim() || 'Project'
  const template = input.serviceTypeName === 'Electrical' ? ELECTRICAL_TEMPLATE : PLUMBING_TEMPLATE
  return `https://docs.google.com/document/d/${template}/copy?title=` + encodeURIComponent(`ClickChangeOrder ${yy}${mm}${dd} ${project}`)
}

/** A saved change order as a document to copy: the same sections the customer signs, from the saved lines. */
export function savedChangeOrderDoc(input: {
  row: { change_order_fields: unknown; line_items_snapshot?: unknown }
  number: number | null
  customerName: string
  customerAddress: string
  projectLabel: string
  projectAddress: string
  companyName?: string
}): { html: string; text: string } {
  const args = {
    documentLabel: changeOrderHeading(input.number),
    customerName: input.customerName,
    customerAddress: input.customerAddress,
    projectLabel: input.projectLabel,
    projectAddress: input.projectAddress,
    fields: parseEstimateChangeOrderFields(input.row.change_order_fields),
    lines: normalizeEstimateLineItemsFromJson(input.row.line_items_snapshot),
    companyName: input.companyName,
  }
  return { html: buildEstimateChangeOrderDocHtml(args), text: buildEstimateChangeOrderDocText(args) }
}
