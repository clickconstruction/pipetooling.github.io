/**
 * Printable account packet (Legal desk PR 1): cover sheet (theory, worth, the
 * gap list), then the five sections, held-back entries omitted. Light-themed
 * HTML for openHtmlPrintWindow; the browser's print-to-PDF is the PDF. Print
 * surfaces pin light — every color is literal on purpose.
 */
import { formatLegalMoney, legalSessionWords, type LegalPacket } from './legalPacket'
import { canWeSue, whatCouldGoWrong, whatsLeftForUs } from './deskQuestions'
import { exhibitDetails } from './exhibitDetail'
import { agreementCountsForSuit } from './legalContractBasis'
import { theirPaperWords } from '../jobs/theirPaper'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { envelopeAnswersWords, envelopeKindWords, envelopeMonthsWords, envelopeSharesWords, envelopeWentOutWords } from './legalLienPaper'
import { legalRunningLedger } from './legalMoney'
import { claimEvidenceWords, claimSettlementOnlyPrintWords, claimTable, claimTotalWords } from './legalClaimLines'
import { ownerMailingAddressCell } from './legalProperty'
import { gapAnswerByline } from './legalGapAnswers'
import type { SettlementPaths } from './settlementPaths'

function esc(s: string | null | undefined): string {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
function row(cells: string[], num: boolean[] = []): string {
  return `<tr>${cells.map((c, i) => `<td${num[i] ? ' class="num"' : ''}>${c}</td>`).join('')}</tr>`
}
function table(head: string[], rows: string[], empty: string): string {
  if (rows.length === 0) return `<p class="muted">${esc(empty)}</p>`
  return `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`
}

export function buildLegalPacketPrintHtml(packet: LegalPacket, opts: { omitLedger?: boolean; preparedOn: string; companyName: string; /** v2.6177 (punch list #218 PR 4): what each path nets, on the cover sheet. */ paths?: SettlementPaths }): string {
  const a = packet.account
  const shared = packet.theirWord.timeline.filter((e) => e.shared)
  const jobsRows = a.jobs.map((j) => row([esc(j.label), esc(j.name), esc(j.address), j.agingDays == null ? '—' : `${j.agingDays}d`, agreementCountsForSuit(j.contract) ? (j.contract.kind === 'their_paper' ? 'their paper, relied on' : 'signed') : j.swornMissing.length === 0 ? 'sworn account holds' : `needs ${esc(j.swornMissing.join(', '))}`, formatLegalMoney(j.balance)], [false, false, false, true, false, true]))
  const ledgerRows = legalRunningLedger(a.ledger).map((e) => row([esc(e.ymd ?? '—'), esc(e.jobLabel), esc(e.text), formatLegalMoney(e.amount), formatLegalMoney(e.running)], [false, false, false, true, true]))
  // Where each job stands (#41 PR 1): the rail cannot print, so each step is a row — the job on its first.
  const timelineRows = packet.paper.timelines.flatMap((t) => t.timeline.steps.map((s, i) => row([i === 0 ? `<b>${esc(t.jobLabel)}</b>` : '', i === 0 ? formatLegalMoney(t.openBalance) : '', esc(s.label), esc(s.dateWords), esc(s.state), esc(s.words)], [false, true, false, false, false, false])))
  const nextRows = packet.paper.timelines.map((t) => row([`<b>${esc(t.jobLabel)}</b>`, esc(t.timeline.next.words), esc(t.timeline.next.aside), esc(t.retainageWords || '—')]))
  const demandRows = packet.paper.demandLetters.map((d) => row([esc(d.jobLabel), esc(d.sentYmd ?? 'not sent'), esc(d.method), esc(d.tracking || '—'), `${esc(d.deadlineYmd ?? '—')}${d.deadlinePassed ? ' (passed)' : ''}`, formatLegalMoney(d.amount)], [false, false, false, false, false, true]))
  // Under a notice (#41 PR 1b): the owner's answers, letter two and the GC's okay as a full-width row under the envelope.
  const gcName = a.payer.viaGc ? a.payer.name : 'the GC'
  const envelopeRows = packet.paper.envelopes.flatMap((e) => {
    const main = row([`<b>${esc(e.letter)}</b>`, esc(envelopeKindWords(e)), esc(envelopeWentOutWords(e, packet.todayYmd)), formatLegalMoney(e.claim), esc(envelopeMonthsWords(e) || '—'), esc(envelopeSharesWords(e, formatLegalMoney)), esc([e.county, e.recordingNumber].filter(Boolean).join(' · ') || '—'), e.documentUrl ? `<a href="${esc(e.documentUrl)}">${esc(e.documentUrl)}</a>` : '—'], [false, false, false, true, false, false, false, false])
    if (!e.answers) return [main]
    const w = envelopeAnswersWords(e.answers, { todayYmd: packet.todayYmd, gcName, formatMoney: formatLegalMoney })
    return [main, `<tr><td colspan="8" class="band"><b>The owner's answers</b> · ${esc(w.owner)}<br><b>Attorney’s letter</b> · ${esc(w.letterTwo)} &nbsp; <b>GC's written okay to pay Click direct:</b> ${esc(w.gcOkay)}</td></tr>`]
  })
  const agreementRows = packet.paper.agreements.map((g) => {
    const c = g.coverage
    const text = c.kind === 'signed' ? `Signed${c.signedAt ? ` ${calendarYmdInAppTzFromIso(c.signedAt)}` : ''}${c.signerName ? ` by ${c.signerName}` : ''} · ${c.source}` : c.kind === 'their_paper' ? theirPaperWords(c.record) : c.kind === 'sent' ? `Sent ${calendarYmdInAppTzFromIso(c.sentAt)} · viewed ${c.viewCount}× · never signed` : 'Draft'
    return row([esc(g.jobLabel), esc(text)])
  })
  const saidRows = shared.map((e) => row([esc(e.ymd), esc(e.kind), esc(e.jobLabel ?? ''), esc(e.text), esc(e.by ?? '—')]))
  const evidenceRows = packet.evidence.map((e) => row([esc(e.jobLabel), `${e.reports} (${e.reportsWithGps} with GPS)`, esc(legalSessionWords(e)), `${e.hours}h`, `${esc(e.firstWorkYmd ?? '—')} → ${esc(e.lastWorkYmd ?? '—')}`, String(e.threadNotes)]))
  const propertyRows = a.properties.map((p) => row([esc(p.jobLabels.join(', ')), esc(p.address), esc(p.county || '—'), esc(p.owner || '—'), esc(ownerMailingAddressCell(p)), esc(p.legalDescription || '—'), esc(p.parcelId || '—'), p.gaps.length ? `missing ${esc(p.gaps.join(', '))}` : 'complete']))
  const stepRows = packet.feesAndSteps.steps.map((s) => row([esc(s.ymd ?? '—'), esc(s.jobLabel ?? ''), esc(s.kind), esc(s.text)]))
  // v2.5923: an answered gap prints the office's line under it, the document named; an answered note softens to the answered class.
  const gapItems = packet.gaps.map((g) => `<li class="${g.answer && g.severity === 'warn' ? 'answered' : g.severity}"><b>${esc(g.label)}</b> — ${esc(g.detail)}${g.answer ? `<div class="answer">The office: ${esc(g.answer.text)}${g.answer.documentTitle ? ` (${esc(g.answer.documentTitle)})` : ''}<span class="muted"> · ${esc(gapAnswerByline(g.answer))}</span></div>` : ''}</li>`).join('')
  const exhibitItems = exhibitDetails(packet).map((x) => `<li><b>${esc(x.section)}</b>${x.section.slice(4).toLowerCase() === x.title.toLowerCase() ? '' : ` ${esc(x.title)}`} <span class="muted">(${x.count})</span></li>`).join('')
  const w = packet.worth
  // v2.6681 (punch list #171, PR 3): the claim as the Account tab draws it — the two rows that fill in, the typed lines, the total — so the firm reads the same table the desk shows and never re-types it from the letters.
  // v2.6697: the print is the demand's paper, so a settlement-only line is left out and a sentence says how many were.
  const claim = claimTable(w, (jobId) => a.jobs.find((j) => j.jobId === jobId)?.label ?? jobId, { forDemand: true })
  const settlementOnlyNote = claimSettlementOnlyPrintWords(claimTable(w, (jobId) => a.jobs.find((j) => j.jobId === jobId)?.label ?? jobId))
  const claimRows = [
    ...claim.rows.map((r) => row([`${esc(r.part)}${r.source === 'typed' ? '' : ' <span class="muted">fills in</span>'}`, esc(r.basis || '—'), esc(claimEvidenceWords(r.evidence)), formatLegalMoney(r.amount)], [false, false, false, true])),
    row([`<b>${esc(claimTotalWords(claim))}</b>`, '', '', `<b>${formatLegalMoney(claim.total)}</b>`], [false, false, false, true]),
  ]
  const sue = canWeSue(packet)
  const left = whatsLeftForUs(packet)
  const wrong = whatCouldGoWrong(packet)

  return `<!doctype html><html><head><meta charset="utf-8"><title>Account packet · ${esc(a.payer.name)}</title>
<style>
  @page { margin: 0.6in; }
  body { font: 12px/1.45 -apple-system, 'Segoe UI', Roboto, sans-serif; color: #16283c; background: #fff; margin: 0; padding: 24px; }
  h1 { font-size: 20px; margin: 0 0 2px; }
  h2 { font-size: 13px; letter-spacing: .06em; text-transform: uppercase; color: #5a6b7e; border-bottom: 2px solid #9a5b2b; padding-bottom: 4px; margin: 22px 0 8px; page-break-after: avoid; }
  h3 { font-size: 12px; margin: 12px 0 4px; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1px solid #ddd6c8; padding-bottom: 8px; }
  .head .co { font-weight: 700; }
  .muted { color: #5e6d7c; }
  .totals { display: flex; gap: 24px; margin: 10px 0; flex-wrap: wrap; }
  .totals div b { display: block; font-size: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin: 4px 0 8px; }
  th { text-align: left; font-size: 10px; letter-spacing: .05em; text-transform: uppercase; color: #5e6d7c; border-bottom: 1px solid #ddd6c8; padding: 4px 6px; }
  td { padding: 4px 6px; border-bottom: 1px solid #eee8dc; vertical-align: top; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  td.band { background: #f1ece2; font-size: 11px; color: #5a6b7e; }
  td.band b { color: #16283c; }
  ul { padding-left: 18px; margin: 4px 0; }
  li.stop { color: #b42318; }
  li.warn { color: #7a5a00; }
  li.answered { color: #1f7a3a; }
  li .answer { color: #16283c; border-left: 3px solid #1f7a3a; padding: 2px 8px; margin: 2px 0 4px; }
</style></head><body>
<div class="head">
  <div><div class="co">${esc(opts.companyName)}</div><div class="muted">Account packet · prepared ${esc(opts.preparedOn)} · ${packet.theirWord.heldCount ? `${packet.theirWord.heldCount} entr${packet.theirWord.heldCount === 1 ? 'y' : 'ies'} held back by the office` : 'nothing held back'}</div></div>
  <div style="text-align:right"><h1>${esc(a.payer.name)}</h1><div class="muted">${esc(a.customerAddress || a.jobs[0]?.address || '')}</div></div>
</div>
<div class="totals">
  <div><span class="muted">Balance</span><b>${formatLegalMoney(a.totals.balance)}</b></div>
  <div><span class="muted">Can we sue?</span><b style="font-size:13px">${esc(sue.answer)}</b><span class="muted">${esc(sue.why)}</span></div>
  <div><span class="muted">What's left for us?</span><b>${formatLegalMoney(w.net)}</b><span class="muted">${esc(w.verdict)} · ${esc(left.why)}</span></div>
  <div><span class="muted">What could go wrong?</span><b style="font-size:13px">${esc(wrong.answer)}</b><span class="muted">${esc(wrong.why)}</span></div>
${opts.paths && opts.paths.paths.length ? `  <div><span class="muted">What each path nets</span><b style="font-size:12px">${opts.paths.line ? `above ${formatLegalMoney(opts.paths.line.amount)}, settling beats a full win` : esc(opts.paths.paths.map((p) => `${p.title}: ${formatLegalMoney(p.keep)}`).join(' · '))}</b><span class="muted">${esc(opts.paths.words)}</span></div>
` : ''}  <div><span class="muted">Oldest</span><b>${a.totals.oldestDays == null ? '—' : `${a.totals.oldestDays}d`}</b></div>
  <div><span class="muted">Terms</span><b style="font-size:12px">${esc(a.paymentTerms)}</b></div>
</div>
<h2>Before release · ${esc(packet.readiness.label)}</h2>
${packet.gaps.length ? `<ul>${gapItems}</ul>` : '<p class="muted">No gaps found.</p>'}
<h2>What goes to the firm</h2>
${packet.exhibits.length ? `<ul>${exhibitItems}</ul>` : '<p class="muted">Nothing goes with the packet yet.</p>'}
<h2>Account</h2>
<h3>Who owes</h3>
<p>${esc(a.payer.name)}${a.payer.viaGc ? ' (general contractor on the job)' : ''}${a.customerType ? ` · ${esc(a.customerType)}` : ''}${a.customerAddress ? ` · ${esc(a.customerAddress)}` : ''}<br>Emails: ${a.emails.length ? esc(a.emails.join(', ')) : '<span class="muted">none on file</span>'} · Phones: ${a.phones.length ? esc(a.phones.join(', ')) : '<span class="muted">none on file</span>'}</p>
${a.contacts.length ? table(['Contact', 'Email', 'Phone', 'Note'], a.contacts.map((c) => row([esc(c.name), esc(c.email ?? '—'), esc(c.phone ?? '—'), esc(c.note ?? '')])), '') : ''}
<h3>Jobs in this account</h3>
${table(['Job', 'Name', 'Address', 'Age', 'Basis', 'Balance'], jobsRows, 'No jobs.')}
<h3>The claim</h3>
${table(['Part of the claim', 'Basis', 'Evidence', 'Amount'], claimRows, '')}${claim.note ? `<p class="muted">${esc(claim.note)}</p>` : ''}${settlementOnlyNote ? `<p class="muted">${esc(settlementOnlyNote)}</p>` : ''}
<h3>Invoices and payments</h3>
${opts.omitLedger ? '<p>Transaction details omitted from this copy. Account totals include all bills and payments.</p>' : table(['Date', 'Job', 'Entry', 'Amount', 'Balance'], ledgerRows, 'No billed lines or payments recorded.')}
<h3>Property record</h3>
${table(['Job', 'Address', 'County', 'Owner of record', 'Owner’s mailing address', 'Legal description', 'Parcel', 'Status'], propertyRows, 'No jobs on this account.')}
<h2>Paper</h2>
<h3>Agreements</h3>
${table(['Job', 'Status'], agreementRows, 'No agreement on file for any job in this account.')}
<h3>Where each job stands</h3>
${table(['Job', 'Open', 'Step', 'Date', 'State', 'Words'], timelineRows, 'No jobs.')}
${table(['Job', 'Next on the path', 'Aside', 'Retainage and bond'], nextRows, 'No jobs.')}
<h3>Final demand letters</h3>
${table(['Job', 'Sent', 'Method', 'Tracking', 'Deadline', 'Amount'], demandRows, 'No demand letter recorded.')}
<h3>The paper that went out</h3>
${table(['', 'Paper', 'Went out', 'Claim', 'Months as printed', 'Jobs and shares', 'County · recording', 'Copy'], envelopeRows, 'No § 53.056 notice, affidavit or release recorded.')}
<h2>Their word</h2>
<p>Promises: ${packet.theirWord.decided ? `kept ${packet.theirWord.kept} of ${packet.theirWord.decided}` : 'none decided yet'}${packet.theirWord.broken ? ` · ${packet.theirWord.broken} broken` : ''}</p>
${table(['Date', 'Kind', 'Job', 'What was said', 'By'], saidRows, 'Nothing on record that goes to counsel.')}
<h2>Evidence</h2>
${table(['Job', 'Field reports', 'Clock sessions', 'Hours', 'Worked', 'Job notes'], evidenceRows, 'No jobs.')}
<h2>Fees &amp; steps</h2>
<p class="muted">Check the current agreement and billing records for fees and costs.</p>
${table(['Date', 'Job', 'Step', 'What happened'], stepRows, 'No steps recorded.')}
</body></html>`
}
