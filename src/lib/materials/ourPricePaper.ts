/**
 * The paper a customer sees (punch list #461, step 2): each part on a site with its count and our price for it,
 * adding up to the site's Ledger value.
 *
 * The owner's call of 2026-12-02: a paper a customer sees shows our price alone. So a line carries a name, a count
 * and one amount, and nothing here hands the paper the price of one, where a price came from, or the multiplier.
 * The figure is named for what it is, our price, and no word on the paper says or implies what the material cost.
 *
 * The lines add up to the tile's own figure, to the cent. Each line is its Worth times the multiplier, and the cents
 * a rounding leaves over go to the lines with the largest part of a cent, so the paper's total is never a cent off
 * the Ledger value the office reads on the site's screen.
 *
 * Only what the Ledger value counts is on the paper: the pieces that have a price. A row with no price, the pieces
 * of a row with no price, and a row set aside as not a part are held back and counted for the office, who reads
 * that count in the window and never on the paper.
 *
 * Pure: the site's rows, the price lookup and the multiplier come in; the lines, the total and the words go out.
 */
import { escapeHtml } from '../bidDocuments/escapeHtml'
import type { PricePick } from './bookPrice'
import { manifestDateWords } from './containerManifest'
import { ledgerValue } from './siteLedgerValue'
import type { SitePartRow } from './siteRollup'

export type OurPriceLine = {
  key: string
  name: string
  /** The pieces on hand that have a price: the pieces the amount is for. */
  pieces: number
  /** Our price for those pieces, in dollars to the cent. */
  ourPrice: number
}

export type OurPriceHeld = {
  /** Rows none of whose pieces has a price. */
  noPriceRows: number
  /** Pieces with no price, on those rows and on rows priced in part. */
  noPricePieces: number
  /** Rows a person set aside as not a part. */
  leftOutRows: number
}

export type OurPricePaper = {
  /** By name, as people read a list. */
  lines: OurPriceLine[]
  /** The Ledger value: what the lines add up to. */
  total: number
  pieces: number
  held: OurPriceHeld
}

type RowIn = Pick<SitePartRow, 'key' | 'name' | 'partId' | 'boxes'>

/** The paper's title, its column heads and its total line. No word of them names cost, Worth or the multiplier. */
export const OUR_PRICE_TITLE = 'Materials on site at our price'
export const OUR_PRICE_HEADS = { part: 'Part', pieces: 'Count', ourPrice: 'Our price' } as const
export const OUR_PRICE_TOTAL_WORDS = 'Total at our price'

/**
 * The paper, or null when it cannot be drawn: no multiplier is set, or nothing on the site has a price. A paper is
 * never made of a guess.
 */
export function buildOurPricePaper<R extends RowIn>(rows: ReadonlyArray<R>, priceFor: (partKey: string) => PricePick | null, multiplier: number | null | undefined, isLeftOut: (row: R) => boolean = () => false): OurPricePaper | null {
  if (multiplier == null || !Number.isFinite(multiplier) || multiplier <= 0) return null
  const held: OurPriceHeld = { noPriceRows: 0, noPricePieces: 0, leftOutRows: 0 }
  const priced: Array<{ key: string; name: string; pieces: number; worthCents: number }> = []
  for (const row of rows) {
    if (isLeftOut(row)) {
      held.leftOutRows += 1
      continue
    }
    // The same rule `rowWorth` reads: a parts-book row's price across its lines, a typed row's line by line.
    const book = row.partId ? priceFor(`id:${row.partId}`) : null
    let money = 0
    let pieces = 0
    let unpriced = 0
    for (const b of row.boxes) {
      if (b.onHand <= 0) continue
      const pick = book ?? priceFor(b.partKey)
      if (!pick) {
        unpriced += b.onHand
        continue
      }
      money += b.onHand * pick.price
      pieces += b.onHand
    }
    held.noPricePieces += unpriced
    if (pieces === 0) {
      if (unpriced > 0) held.noPriceRows += 1
      continue
    }
    priced.push({ key: row.key, name: row.name, pieces, worthCents: Math.round(money * 100) })
  }
  if (priced.length === 0) return null

  // The total is the tile's own sum: Worth to the cent, times the multiplier, to the cent.
  const known = priced.reduce((n, r) => n + r.worthCents, 0) / 100
  const total = ledgerValue(known, multiplier)
  if (total == null) return null
  const cents = shareCents(priced.map((r) => r.worthCents * multiplier), Math.round(total * 100))
  const lines = priced.map((r, i) => ({ key: r.key, name: r.name, pieces: r.pieces, ourPrice: cents[i]! / 100 }))
  lines.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }) || a.key.localeCompare(b.key))
  return { lines, total, pieces: priced.reduce((n, r) => n + r.pieces, 0), held }
}

/**
 * Whole cents for each exact amount, adding up to `totalCents`. Each takes its floor, and the cents left over go
 * one each to the amounts with the largest part of a cent, the earlier amount first on a tie. A total that sits
 * under the floors takes its cents back the other way, from the smallest part of a cent, and never under zero.
 */
export function shareCents(exact: ReadonlyArray<number>, totalCents: number): number[] {
  const out = exact.map((x) => Math.max(0, Math.floor(x + 1e-9)))
  const part = exact.map((x, i) => x - out[i]!)
  let left = totalCents - out.reduce((n, c) => n + c, 0)
  const up = exact.map((_, i) => i).sort((a, b) => part[b]! - part[a]! || a - b)
  const down = [...up].reverse()
  for (let turn = 0; left !== 0 && turn < 1000 && out.length > 0; turn += 1) {
    const order = left > 0 ? up : down
    let moved = false
    for (const i of order) {
      if (left === 0) break
      if (left < 0 && out[i]! === 0) continue
      out[i] = out[i]! + (left > 0 ? 1 : -1)
      left += left > 0 ? -1 : 1
      moved = true
    }
    if (!moved) break
  }
  return out
}

/** "38 parts · 1,204 pieces" over the paper's list. */
export function ourPriceCountWords(paper: Pick<OurPricePaper, 'lines' | 'pieces'>): string {
  const n = paper.lines.length
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'part' : 'parts'} · ${paper.pieces.toLocaleString('en-US')} ${paper.pieces === 1 ? 'piece' : 'pieces'}`
}

/**
 * What the paper holds back, for the office's window and never for the paper: each kind with its count and its
 * reason. Empty when everything on the site is on the paper.
 */
export function ourPriceHeldWords(held: OurPriceHeld): string[] {
  const out: string[] = []
  if (held.noPriceRows > 0) out.push(`${held.noPriceRows.toLocaleString('en-US')} ${held.noPriceRows === 1 ? 'part has' : 'parts have'} no price yet, so ${held.noPriceRows === 1 ? 'it is' : 'they are'} not on this paper.`)
  const partPieces = held.noPricePieces
  if (partPieces > 0) out.push(`${partPieces.toLocaleString('en-US')} ${partPieces === 1 ? 'piece has' : 'pieces have'} no price in all, and ${partPieces === 1 ? 'is' : 'are'} left out of the counts.`)
  if (held.leftOutRows > 0) out.push(`${held.leftOutRows.toLocaleString('en-US')} ${held.leftOutRows === 1 ? 'row was' : 'rows were'} set aside as not a part.`)
  return out
}

/** Why the paper cannot be drawn yet, with what fills it. Null when it can. */
export function ourPriceBlockedWords(input: { hasMultiplier: boolean; pricedLines: number }): string | null {
  if (!input.hasMultiplier) return 'Set the multiplier on the Ledger value tile first. This paper is drawn from it.'
  if (input.pricedLines === 0) return 'Nothing on this site has a price yet, so there is nothing to put on this paper.'
  return null
}

/** The press on the site's screen, beside **Print the material location report** (the owner's call of 2026-12-02). */
export const OUR_PRICE_DOOR_LABEL = 'Print materials at our price'
export const OUR_PRICE_DOOR_TITLE = 'A paper for the customer: each part on this site, its count and our price. It adds up to the Ledger value.'

/** What the window says over the paper, to the office: who the paper is for and what it leaves off. */
export const OUR_PRICE_LEAD = 'This is the paper a customer sees. It shows each part, its count and our price, and nothing else.'
export const OUR_PRICE_PRINT_LABEL = 'Print'
export const OUR_PRICE_KEPT_WORDS = 'Sent to print. A copy is kept in Documents, under Sent copies.'
export const OUR_PRICE_BLOCKED_PRINT_WORDS = 'The print window did not open. Allow pop-ups for this site, then press Print again.'

/** The kind a kept copy is filed under, in Documents, Sent copies. */
export const OUR_PRICE_SENT_KIND = 'materials_our_price'

/** What a kept copy says about itself: the paper and the site. */
export function ourPriceSentTitle(siteName: string | null | undefined): string {
  const site = (siteName ?? '').trim()
  return site ? `${OUR_PRICE_TITLE}, ${site}` : OUR_PRICE_TITLE
}

/** "As of December 2, 2026." under the paper's title and at its foot. */
export function ourPriceAsOfWords(todayYmd: string): string {
  return `As of ${manifestDateWords(todayYmd)}.`
}

/** An amount on the paper, "$1,962.00". */
export function ourPriceMoney(amount: number): string {
  return amount.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/**
 * The paper as a page of its own, as it prints and as its copy is kept: the title, the site, the day, each part
 * with its count and our price, and the total. Nothing of what the window tells the office is on it.
 */
export function ourPricePaperHtml(page: { paper: OurPricePaper; siteName: string | null | undefined; todayYmd: string }): string {
  const site = (page.siteName ?? '').trim()
  const H = OUR_PRICE_HEADS
  const rows = page.paper.lines
    .map((l) => `<tr><td>${escapeHtml(l.name)}</td><td class="n">${escapeHtml(l.pieces.toLocaleString('en-US'))}</td><td class="n">${escapeHtml(ourPriceMoney(l.ourPrice))}</td></tr>`)
    .join('\n')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(ourPriceSentTitle(site))}</title><style>
@page{size:letter;margin:0.75in}
body{font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;color:#111827;margin:0;background:#fff}
h1{font-size:19px;margin:0 0 4px}p{margin:0 0 4px}.muted{color:#4b5563}
table{width:100%;border-collapse:collapse;margin-top:14px}
th{text-align:left;font-size:10px;letter-spacing:.05em;text-transform:uppercase;color:#4b5563;padding:4px 6px;border-bottom:1.5px solid #111827}
td{padding:5px 6px;border-bottom:1px solid #d1d5db;vertical-align:top;overflow-wrap:anywhere}
.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
tr{break-inside:avoid}thead{display:table-header-group}
tfoot td{border-top:1.5px solid #111827;border-bottom:none;font-weight:700;font-size:14px}
.foot{margin-top:18px;color:#4b5563}
</style></head><body>
<h1>${escapeHtml(OUR_PRICE_TITLE)}</h1>
${site ? `<p>${escapeHtml(site)}</p>` : ''}
<p class="muted">${escapeHtml(ourPriceCountWords(page.paper))}</p>
<table><thead><tr><th>${escapeHtml(H.part)}</th><th class="n">${escapeHtml(H.pieces)}</th><th class="n">${escapeHtml(H.ourPrice)}</th></tr></thead>
<tbody>
${rows}
</tbody>
<tfoot><tr><td colspan="2">${escapeHtml(OUR_PRICE_TOTAL_WORDS)}</td><td class="n">${escapeHtml(ourPriceMoney(page.paper.total))}</td></tr></tfoot></table>
<p class="foot">${escapeHtml(ourPriceAsOfWords(page.todayYmd))}</p>
</body></html>`
}
