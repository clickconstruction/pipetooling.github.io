/**
 * The pay ledger as a Letter page (punch list #467, step 3): the paper `buildPayLedgerPaper`'s result prints as.
 * Pure: it takes the ledger and the header facts and returns one HTML document string. The window shows the same
 * string as its preview and opens it to print, so what is read on the screen is what comes out of the printer.
 *
 * The shape: the company and the person, the range and the day it was printed, a band of four totals, then a table
 * with one block a week (the week's dates and hours, a line for what was earned, every Additional and Less line,
 * every payment, and what is left on the week), the totals box, and a foot. No block splits across a page.
 */

import { PAY_REPORT_EMPLOYER_NAME } from '../../constants/payReportEmployerHeader'
import { escapeHtml } from '../bidDocuments/escapeHtml'
import { payCountingStartDayWords } from '../people/payCountingStart'
import { ledgerDayWords, ledgerUnreportedWords, type LedgerPaper, type LedgerPaperWeek } from '../people/payLedgerPaper'

const usd = (n: number) => `${n < -0.005 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const hoursWords = (h: number) => `${h.toLocaleString('en-US', { maximumFractionDigits: 2 })} h`

/** `Closed`, `Still owed` or `Paid past the week`. */
export function ledgerWeekLeftWords(w: Pick<LedgerPaperWeek, 'state'>): string {
  return w.state === 'owed' ? 'Still owed' : w.state === 'over' ? 'Paid past the week' : 'Closed'
}

export type PayLedgerHtmlContext = {
  paper: LedgerPaper
  personName: string
  /** The day it is printed, `YYYY-MM-DD`. */
  printedYmd: string
}

export function buildPayLedgerHtml(ctx: PayLedgerHtmlContext): string {
  const { paper } = ctx
  const year = Number(paper.to.slice(0, 4))
  const range = `${payCountingStartDayWords(paper.from)} to ${payCountingStartDayWords(paper.to)}`
  const t = paper.totals
  const weeksHtml = paper.weeks
    .map((w) => {
      const lines = w.lines
        .map((l) => `<tr class="line ${l.kind}"><td></td><td>${escapeHtml(l.label)}</td><td class="num">${usd(l.amount)}</td><td></td></tr>`)
        .join('')
      return `<tbody class="week">
<tr class="head"><td colspan="4">${escapeHtml(ledgerDayWords(w.periodStart, year))} – ${escapeHtml(ledgerDayWords(w.periodEnd, year))}${w.hours > 0 ? ` · ${hoursWords(w.hours)}` : ''}</td></tr>
${lines}
<tr class="left"><td></td><td>${ledgerWeekLeftWords(w)}</td><td></td><td class="num">${usd(w.left)}</td></tr>
</tbody>`
    })
    .join('\n')
  const unreported = ledgerUnreportedWords(paper.unreported)
  const foot = [
    unreported,
    paper.countFrom != null ? `Pay is counted from ${payCountingStartDayWords(paper.countFrom)}. Anything earlier is not on this ledger.` : null,
    'Questions about a line? Talk to the office.',
  ].filter((x): x is string => x != null)
  const totalsRows = [
    `<tr><td>Earned on ${paper.weeks.length} week${paper.weeks.length === 1 ? '' : 's'}</td><td class="num">${usd(t.earned)}</td></tr>`,
    Math.abs(t.additional) > 0.005 ? `<tr><td>Additional</td><td class="num">${usd(t.additional)}</td></tr>` : '',
    `<tr><td>Taken out</td><td class="num">${usd(-t.takenOut)}</td></tr>`,
    `<tr><td>Paid, ${t.payments} payment${t.payments === 1 ? '' : 's'}</td><td class="num">${usd(-t.paid)}</td></tr>`,
    `<tr class="sum"><td>${t.owed < -0.005 ? 'Paid past these weeks' : 'Still owed on these weeks'}</td><td class="num">${usd(Math.abs(t.owed))}</td></tr>`,
  ].join('')
  const body =
    paper.weeks.length === 0
      ? '<p class="muted">These dates hold no pay report.</p>'
      : `<table>
<thead><tr><th colspan="2">Week</th><th class="num">Amount</th><th class="num">Left on the week</th></tr></thead>
${weeksHtml}
</table>
<div class="totals"><table>${totalsRows}</table></div>`
  return `<!DOCTYPE html><html data-theme="light"><head><meta charset="utf-8"><title>Pay ledger — ${escapeHtml(ctx.personName)}</title><style>
@page { size: letter; margin: 0.5in 0.5in 0.6in; }
body { font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; color: #1f2937; margin: 1.5rem auto; max-width: 720px; padding: 0 1rem; font-size: 0.84rem; line-height: 1.4; }
header { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; border-bottom: 2px solid #1f2937; padding-bottom: 8px; margin-bottom: 10px; }
h1 { font-size: 1.15rem; margin: 0; }
.muted { color: #6b7280; font-size: 0.78rem; }
.facts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px 18px; margin-bottom: 12px; }
.facts span { display: block; color: #6b7280; font-size: 0.7rem; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.03em; color: #6b7280; padding: 5px 6px; border-bottom: 1px solid #d1d5db; }
td { padding: 2px 6px; vertical-align: top; }
td.num, th.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
tbody.week { break-inside: avoid; page-break-inside: avoid; }
tr.head td { padding-top: 10px; font-weight: 700; }
tr.line td:first-child { width: 14px; }
tr.less td { color: #991b1b; }
tr.left td { font-weight: 700; border-top: 1px solid #e5e7eb; border-bottom: 1px solid #e5e7eb; padding-top: 3px; padding-bottom: 3px; }
.totals { margin-top: 14px; border: 1px solid #1f2937; border-radius: 6px; padding: 6px 12px; break-inside: avoid; page-break-inside: avoid; }
.totals td { padding: 3px 0; }
.totals tr.sum td { border-top: 2px solid #1f2937; font-weight: 800; font-size: 0.95rem; padding-top: 6px; }
footer { margin-top: 12px; color: #6b7280; font-size: 0.74rem; }
footer p { margin: 0 0 2px; }
@media print { body { margin: 0 auto; padding: 0; max-width: none; } }
</style></head><body>
<header>
  <div><h1>Pay ledger — ${escapeHtml(ctx.personName)}</h1><div class="muted">${escapeHtml(PAY_REPORT_EMPLOYER_NAME)} · ${escapeHtml(range)}</div></div>
  <div class="muted">Printed ${escapeHtml(payCountingStartDayWords(ctx.printedYmd))}</div>
</header>
<div class="facts">
  <div><span>Earned</span><b>${usd(t.earned + t.additional)}</b></div>
  <div><span>Taken out</span><b>${usd(t.takenOut)}</b></div>
  <div><span>Paid</span><b>${usd(t.paid)}</b></div>
  <div><span>${t.owed < -0.005 ? 'Paid past these weeks' : 'Still owed'}</span><b>${usd(Math.abs(t.owed))}</b></div>
</div>
${body}
<footer>${foot.map((f) => `<p>${escapeHtml(f)}</p>`).join('')}</footer>
</body></html>`
}
