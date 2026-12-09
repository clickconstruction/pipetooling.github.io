/**
 * The Google Doc copy of a change order (punch list #491, *The Google Doc copy stays*).
 *
 * The office copies a change order into a Google Doc template to make the final copy exact to the letter.
 * The form on Bids → Change Order has always offered that. This file holds the template's address, so the
 * list's rows offer the same press, and the document of a change order that is already saved, built from
 * the saved row. The app's lines are the money of record: the copy is always built from them.
 *
 * A saved copy prints what the form's document prints (the live walk's note on card #491): *Date issued* under
 * the title, the *Contract Summary* and the standard terms. The words of each come from the form's own builder
 * (`bidDocuments/changeOrder.ts`), so the two documents cannot say them two ways.
 */
import { buildEstimateChangeOrderDocHtml, buildEstimateChangeOrderDocText, changeOrderNetChangeCents, parseEstimateChangeOrderFields } from '../estimateChangeOrder'
import { normalizeEstimateLineItemsFromJson } from '../estimateLineItemNormalize'
import { CHANGE_ORDER_TERMS_HEADING, changeOrderHeading, changeOrderTermsText } from '../bidDocuments/changeOrderTerms'
import { CHANGE_ORDER_CONTRACT_SUMMARY_HEADING, changeOrderIssuedWords, changeOrderTermsHtml, contractSummaryHtml, contractSummaryText } from '../bidDocuments/changeOrder'
import { summarizeChangeOrderContract, type ChangeOrderContractSummary, type PriorChangeOrderRow } from '../bidDocuments/changeOrderContract'
import { escapeHtml } from '../bidDocuments/htmlDoc'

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

/** The bid a saved change order sits on and the other change orders on it: what its contract summary adds up. */
export type SavedChangeOrderContract = {
  bid: { agreed_value?: number | string | null; bid_value?: number | string | null }
  /** Every other change order on the bid, this one left out. */
  others: ReadonlyArray<PriorChangeOrderRow>
}

/**
 * The contract summary a saved change order's copy prints, the form's own four lines: the bid's price, the other
 * change orders the customer signed on it, this one, and the price after it. `thisCents` is the net of the lines
 * the copy prints, so the two always agree. Null when no bid was read.
 */
export function savedChangeOrderContractSummary(contract: SavedChangeOrderContract | null | undefined, thisCents: number, number: number | null): ChangeOrderContractSummary | null {
  if (!contract) return null
  const summary = summarizeChangeOrderContract({ bid: contract.bid, prior: contract.others, thisCents })
  return number === null ? summary : { ...summary, number }
}

/** The three sections the Bids form's document has always printed, which a saved copy now prints too. */
type CopySections = { issued: string; contractHtml: string; contractText: string }

const P_OPEN = '<p style="margin: 0 0 0.5em 0">'
const para = (inner: string): string => P_OPEN + inner + '</p>'
const BLANK = para('&nbsp;')
/** The section the saved copy's sections are placed around. */
const SCHEDULE_HTML = '<strong>Impact on schedule</strong>'
const SCHEDULE_TEXT = 'Impact on schedule:'

/**
 * The saved copy's HTML with the three sections in the form's order: the day under the title, the contract
 * summary before the schedule, the terms after it. The document comes as paragraphs, so the sections go in as
 * paragraphs. A document with no schedule section takes them at its end, so nothing is ever dropped.
 */
function htmlWithSections(html: string, sections: CopySections): string {
  const parts = html
    .split('</p>')
    .filter((p) => p !== '')
    .map((p) => p + '</p>')
  const head = parts[0]
  if (sections.issued && head !== undefined) parts[0] = head.slice(0, -'</p>'.length) + '<br/>' + escapeHtml(sections.issued) + '</p>'
  const terms = [BLANK, para('<strong>' + CHANGE_ORDER_TERMS_HEADING + '</strong>'), para(changeOrderTermsHtml())]
  const contract = sections.contractHtml ? [para('<strong>' + CHANGE_ORDER_CONTRACT_SUMMARY_HEADING + '</strong>'), para(sections.contractHtml), BLANK] : []
  const schedule = parts.findIndex((p) => p.includes(SCHEDULE_HTML))
  if (schedule === -1) return [...parts, BLANK, ...contract, ...terms].join('')
  // The rule above the schedule is the paragraph before it: the summary goes above that rule, under the cost.
  const ruleAt = Math.max(0, schedule - 1)
  return [...parts.slice(0, ruleAt), ...contract, ...parts.slice(ruleAt, schedule + 1), ...terms, ...parts.slice(schedule + 1)].join('')
}

/** The same three sections in the plain text, in the same places. `tail` is how many lines close the document after the schedule. */
function textWithSections(text: string, sections: CopySections, tail: number): string {
  const lines = text.split('\n')
  const terms = ['', CHANGE_ORDER_TERMS_HEADING, changeOrderTermsText()]
  const contract = sections.contractText ? [CHANGE_ORDER_CONTRACT_SUMMARY_HEADING, sections.contractText, ''] : []
  const head = sections.issued ? [lines[0] ?? '', sections.issued] : [lines[0] ?? '']
  const body = lines.slice(1)
  const schedule = body.indexOf(SCHEDULE_TEXT)
  if (schedule === -1) return [...head, ...body, '', ...contract, ...terms.slice(1)].join('\n')
  const end = body.length - tail
  return [...head, ...body.slice(0, schedule), ...contract, ...body.slice(schedule, end), ...terms, ...body.slice(end)].join('\n')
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
  /** The day the copy is made, as YYYY-MM-DD: printed under the title as *Date issued*. */
  dateIssued?: string
  /** The bid and the other change orders on it, for the contract summary. Left out, the copy prints none. */
  contract?: SavedChangeOrderContract | null
}): { html: string; text: string } {
  const lines = normalizeEstimateLineItemsFromJson(input.row.line_items_snapshot)
  const args = {
    documentLabel: changeOrderHeading(input.number),
    customerName: input.customerName,
    customerAddress: input.customerAddress,
    projectLabel: input.projectLabel,
    projectAddress: input.projectAddress,
    fields: parseEstimateChangeOrderFields(input.row.change_order_fields),
    lines,
    companyName: input.companyName,
  }
  const summary = savedChangeOrderContractSummary(input.contract, changeOrderNetChangeCents(lines), input.number)
  const sections: CopySections = {
    issued: changeOrderIssuedWords(input.dateIssued),
    contractHtml: contractSummaryHtml({ contract: summary }),
    contractText: contractSummaryText({ contract: summary }),
  }
  // The company's name closes the plain text on two lines, a blank and the name, when there is one.
  const tail = input.companyName?.trim() ? 2 : 0
  return { html: htmlWithSections(buildEstimateChangeOrderDocHtml(args), sections), text: textWithSections(buildEstimateChangeOrderDocText(args), sections, tail) }
}
