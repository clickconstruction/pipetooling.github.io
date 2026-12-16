/**
 * Pure builders for the Change Order document (HTML + plain text), extracted from `src/pages/Bids.tsx`.
 */

import { addressLines, escapeHtml } from './htmlDoc'
import { formatSignedDollars } from './changeOrderBridge'
import {
  NOT_YET_PRICED_HEADING,
  NOT_YET_PRICED_SENTENCE,
  costLinesNetCents,
  formatCostLineQuantity,
  notYetPricedText,
  pricedCostLines,
  toBePricedCostLines,
  toBePricedItemWords,
  type ChangeOrderCostLine,
} from './changeOrderLines'
import { contractSummaryRows, type ChangeOrderContractSummary } from './changeOrderContract'
import { formatLongDate, scheduleFacts, scheduleSectionText } from './changeOrderSchedule'
import {
  CHANGE_ORDER_SIGNATURES_HEADING,
  CHANGE_ORDER_STANDARD_TERMS,
  CHANGE_ORDER_TERMS_HEADING,
  changeOrderHeading,
  changeOrderParties,
  changeOrderTermsText,
  signatureBlockLines,
} from './changeOrderTerms'

export type ChangeOrderFormData = {
  bidSubmittedDate: string
  submittedTo: string
  companyName: string
  contactPerson: string
  phoneEmail: string
  responseRequestDate: string
  detailedDescriptionOfChange: string
  reasonForChange: string
  impactOnCost: string
  /** The cost broken into lines (item, quantity, unit price). When any line is priced, the lines are the cost and `impactOnCost` is a note under them. */
  costLines?: ChangeOrderCostLine[]
  impactOnSchedule: string
  /** Whole days this change adds (14) or takes off (-3), as typed; blank when not stated. */
  scheduleDays?: string
  /** The completion date after this change, as YYYY-MM-DD; blank when not stated. */
  revisedCompletionDate?: string
  checklistDetailedDesc?: boolean
  checklistExactWork?: boolean
  checklistReferences?: boolean
  checklistSupportingDetails?: boolean
  checklistReasonForChange?: boolean
  checklistCostBreakdown?: boolean
  checklistNetChange?: boolean
  checklistUpdatedTotal?: boolean
  checklistScheduleDuration?: boolean
  checklistRevisedDate?: boolean
  checklistScheduleJustification?: boolean
}

/** What the document says beyond the form: facts the app works out from the bid. */
export type ChangeOrderDocInfo = {
  /** The number this change order takes on the bid. Left out, the heading reads "Change Order". */
  number?: number | null
  /** The day the document is issued, as YYYY-MM-DD. */
  dateIssued?: string
  /** The contract price before and after this change order. Printed when the bid holds a price. */
  contract?: ChangeOrderContractSummary | null
}

function contractCents(cents: number | null): string {
  return cents === null ? '—' : formatSignedDollars(cents)
}

/** "Date issued: December 9, 2026", or '' with no day. One wording for the form's document and a saved change order's copy. */
export function changeOrderIssuedWords(dateIssued: string | undefined): string {
  const issued = formatLongDate(dateIssued)
  return issued ? 'Date issued: ' + issued : ''
}

/** The heading over the contract summary, in both documents. */
export const CHANGE_ORDER_CONTRACT_SUMMARY_HEADING = 'Contract Summary'

/** The standard terms as HTML, numbered, one a line. */
export function changeOrderTermsHtml(): string {
  return CHANGE_ORDER_STANDARD_TERMS.map((t, i) => i + 1 + '. ' + escapeHtml(t)).join('<br/>')
}

/** The contract summary as an HTML table, or '' when the bid holds no price to start from. */
export function contractSummaryHtml(doc: ChangeOrderDocInfo | undefined): string {
  const summary = doc?.contract
  if (!summary || summary.originalCents === null) return ''
  const rows = contractSummaryRows(summary)
    .map((r) => {
      const top = r.total ? ' border-top: 1px solid #444;' : ''
      const pad = r.total ? '6px' : '2px'
      const label = r.total ? '<strong>' + escapeHtml(r.label) + '</strong>' : escapeHtml(r.label)
      const value = r.total ? '<strong>' + escapeHtml(contractCents(r.cents)) + '</strong>' : escapeHtml(contractCents(r.cents))
      return '<tr><td style="padding: ' + pad + ' 16px 2px 0;' + top + '">' + label + '</td><td style="padding: ' + pad + ' 0 2px 16px; text-align: right;' + top + '">' + value + '</td></tr>'
    })
    .join('')
  return '<table style="border-collapse: collapse; white-space: normal;">' + rows + '</table>'
}

/** The contract summary as plain text, one line a row, or '' when the bid holds no price. */
export function contractSummaryText(doc: ChangeOrderDocInfo | undefined): string {
  const summary = doc?.contract
  if (!summary || summary.originalCents === null) return ''
  return contractSummaryRows(summary)
    .map((r) => `${r.label}: ${contractCents(r.cents)}`)
    .join('\n')
}

/** The schedule section as HTML: the stated facts a line each, then the narrative. */
function scheduleSectionHtml(form: ChangeOrderFormData): string {
  const br = '<br/>'
  const facts = scheduleFacts(form)
    .map((f) => escapeHtml(f.label) + ': <strong>' + escapeHtml(f.value) + '</strong>')
    .join(br)
  const narrative = escapeHtml(form.impactOnSchedule.trim()).replace(/\n/g, br)
  return [facts, narrative].filter(Boolean).join(br + br) || '—'
}

/** The not-yet-priced items as HTML under their heading, or '' when there are none. */
function notYetPricedHtml(form: ChangeOrderFormData): string {
  const open = toBePricedCostLines(form.costLines ?? [])
  if (open.length === 0) return ''
  const br = '<br/>'
  return '<strong>' + escapeHtml(NOT_YET_PRICED_HEADING) + '</strong>' + br + open.map((l) => '• ' + escapeHtml(toBePricedItemWords(l))).join(br) + br + escapeHtml(NOT_YET_PRICED_SENTENCE)
}

/** The cost section as HTML: the priced lines in a table with their net, then the typed note, then the items not yet priced; with no lines, the typed text alone. */
function costSectionHtml(form: ChangeOrderFormData): string {
  const br = '<br/>'
  const note = escapeHtml(form.impactOnCost || '').replace(/\n/g, br)
  const open = notYetPricedHtml(form)
  const lines = pricedCostLines(form.costLines ?? [])
  if (lines.length === 0) return [note, open].filter(Boolean).join(br + br) || '—'
  const cell = 'padding: 2px 16px 2px 0;'
  const right = 'padding: 2px 0 2px 16px; text-align: right;'
  const head =
    '<tr><td style="' + cell + '"><strong>Item</strong></td><td style="' + right + '"><strong>Qty</strong></td><td style="' + right + '"><strong>Unit price</strong></td><td style="' + right + '"><strong>Amount</strong></td></tr>'
  const rows = lines
    .map(
      (l, i) =>
        '<tr><td style="' + cell + '">' + escapeHtml(l.item || 'Line ' + (i + 1)) + '</td><td style="' + right + '">' + escapeHtml(formatCostLineQuantity(l.quantity)) + '</td><td style="' + right + '">' + escapeHtml(formatSignedDollars(l.unitPriceCents)) + '</td><td style="' + right + '">' + escapeHtml(formatSignedDollars(l.amountCents)) + '</td></tr>',
    )
    .join('')
  const net =
    '<tr><td colspan="3" style="padding: 6px 16px 2px 0; border-top: 1px solid #444;"><strong>Net change to contract</strong></td><td style="padding: 6px 0 2px 16px; border-top: 1px solid #444; text-align: right;"><strong>' +
    escapeHtml(formatSignedDollars(costLinesNetCents(form.costLines ?? []))) +
    '</strong></td></tr>'
  return '<table style="border-collapse: collapse; white-space: normal;">' + head + rows + net + '</table>' + (note ? br + note : '') + (open ? br + br + open : '')
}

/** The cost section as plain text, one line a row. */
function costSectionText(form: ChangeOrderFormData): string {
  const open = notYetPricedText(form.costLines ?? [])
  const lines = pricedCostLines(form.costLines ?? [])
  if (lines.length === 0) return [form.impactOnCost.trim() ? form.impactOnCost : '', open].filter(Boolean).join('\n\n') || '—'
  const rows = lines.map(
    (l, i) => `${l.item || 'Line ' + (i + 1)}: ${formatCostLineQuantity(l.quantity)} × ${formatSignedDollars(l.unitPriceCents)} = ${formatSignedDollars(l.amountCents)}`,
  )
  rows.push(`Net change to contract: ${formatSignedDollars(costLinesNetCents(form.costLines ?? []))}`)
  if (form.impactOnCost.trim()) rows.push('', form.impactOnCost)
  if (open) rows.push('', open)
  return rows.join('\n')
}

export function buildChangeOrderHtml(
  customerName: string,
  customerAddress: string,
  projectName: string,
  projectAddress: string,
  form: ChangeOrderFormData,
  doc?: ChangeOrderDocInfo
): string {
  const br = '<br/>'
  const contract = contractSummaryHtml(doc)
  const pStyle = 'margin: 0 0 0.5em 0'
  const customerAddr = addressLines(customerAddress).map((l) => escapeHtml(l)).join(br)
  const projectAddr = addressLines(projectAddress).map((l) => escapeHtml(l)).join(br)
  const customerBlock = '<strong>' + escapeHtml(customerName) + '</strong><br/>' + customerAddr
  const projectBlock = '<strong>' + escapeHtml(projectName) + '</strong><br/>' + projectAddr
  const issued = changeOrderIssuedWords(doc?.dateIssued)
  const terms = changeOrderTermsHtml()
  const signatures = changeOrderParties(form.companyName, customerName).map((party) => signatureBlockLines(party).map((l) => escapeHtml(l)).join(br))
  const paragraphs: string[] = [
    '<strong style="font-size: 1.25em">' + escapeHtml(changeOrderHeading(doc?.number)) + '</strong>' + (issued ? br + escapeHtml(issued) : ''),
    '',
    customerBlock + br + br + projectBlock,
    '',
    'Bid was submitted: ' + escapeHtml(form.bidSubmittedDate || '—') + br + 'The bid was submitted to ' + escapeHtml(form.submittedTo || '—'),
    '',
    'Response requested by ' + escapeHtml(form.responseRequestDate || '—'),
    '',
    '<strong>Detailed Description of the Change</strong>',
    escapeHtml(form.detailedDescriptionOfChange || '').replace(/\n/g, br) || '—',
    '',
    '<strong>Reason for the Change</strong>',
    escapeHtml(form.reasonForChange || '').replace(/\n/g, br) || '—',
    '',
    '<strong>Impact on Cost (Contract Sum Adjustment)</strong>',
    costSectionHtml(form),
    '',
    ...(contract ? ['<strong>' + CHANGE_ORDER_CONTRACT_SUMMARY_HEADING + '</strong>', contract, ''] : []),
    '<strong>Impact on Schedule (Contract Time Adjustment)</strong>',
    scheduleSectionHtml(form),
    '',
    '<strong>' + CHANGE_ORDER_TERMS_HEADING + '</strong>',
    terms,
    '',
    '<strong>' + CHANGE_ORDER_SIGNATURES_HEADING + '</strong>',
    ...signatures.flatMap((block) => [block, '']),
    'From ' + escapeHtml(form.companyName || '—') + br + escapeHtml(form.contactPerson || '—') + br + escapeHtml(form.phoneEmail || '—'),
  ]
  return '<div style="white-space: pre-wrap">' + paragraphs.map((p) => (p ? '<p style="' + pStyle + '">' + p + '</p>' : '<p style="' + pStyle + '">&nbsp;</p>')).join('') + '</div>'
}

export function buildChangeOrderText(
  customerName: string,
  customerAddress: string,
  projectName: string,
  projectAddress: string,
  form: ChangeOrderFormData,
  doc?: ChangeOrderDocInfo
): string {
  const contract = contractSummaryText(doc)
  const issued = changeOrderIssuedWords(doc?.dateIssued)
  const lines: string[] = [
    changeOrderHeading(doc?.number),
    ...(issued ? [issued] : []),
    '',
    customerName,
    ...addressLines(customerAddress),
    '',
    projectName,
    ...addressLines(projectAddress),
    '',
    'Bid was submitted: ' + (form.bidSubmittedDate || '—') + '\nThe bid was submitted to ' + (form.submittedTo || '—'),
    '',
    'Response requested by ' + (form.responseRequestDate || '—'),
    '',
    'Detailed Description of the Change',
    form.detailedDescriptionOfChange || '—',
    '',
    'Reason for the Change',
    form.reasonForChange || '—',
    '',
    'Impact on Cost (Contract Sum Adjustment)',
    costSectionText(form),
    '',
    ...(contract ? [CHANGE_ORDER_CONTRACT_SUMMARY_HEADING, contract, ''] : []),
    'Impact on Schedule (Contract Time Adjustment)',
    scheduleSectionText(form) || '—',
    '',
    CHANGE_ORDER_TERMS_HEADING,
    changeOrderTermsText(),
    '',
    CHANGE_ORDER_SIGNATURES_HEADING,
    ...changeOrderParties(form.companyName, customerName).flatMap((party) => [...signatureBlockLines(party), '']),
    'From ' + (form.companyName || '—') + '\n' + (form.contactPerson || '—') + '\n' + (form.phoneEmail || '—'),
  ]
  return lines.join('\n')
}
