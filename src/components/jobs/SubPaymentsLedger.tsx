/**
 * Jobs → Subs → Ledger (punch list #347, PR 2): every payment and back-charge made against a sub sheet as one
 * dated line, newest first, under its month with the month's total. The screen to hold beside a bank statement.
 *
 * It reads what the Pay view already holds: the page's `laborJobs`, each with its `payments` and `payment_events`.
 * Nothing is fetched for it but the roster that says whose a sheet is (the Pay view's own hook), and nothing is
 * written. A job's name opens the sheet, where a payment's Date sent and memo are edited.
 *
 * At a desk it is a table. On a phone each line is a card and Print and the file move under the list.
 *
 * PR 3: the same lines **By sub**. One row per person, and a name (or the Paid to picker) opens that person's
 * statement with what we owed after each line. People → Subs mounts this too, opening on By sub.
 */
import { useMemo, useState, type CSSProperties } from 'react'
import type { LaborJob, SubSendingResult } from '../../types/laborJob'
import { subLaborJobBalance } from '../../lib/subLaborOutstanding'
import { sheetLabel } from '../../lib/jobs/subPaymentMoveRemove'
import { buildSheetPartiesLookup, sheetParties } from '../../lib/subWorkOrders/sheetParties'
import { sheetOwedTo, sheetOwedToNobody, TEAM_SHEET_RULE } from '../../lib/subWorkOrders/teamSheetRule'
import {
  buildLedgerLines,
  buildLedgerTraces,
  buildSubStatement,
  filterLedger,
  ledgerBySub,
  ledgerBySubTotals,
  ledgerCheckedWords,
  ledgerMethodOptions,
  ledgerDayWords,
  ledgerHowPaidWords,
  ledgerSubKeyFromParam,
  ledgerSubParam,
  overPaidWords,
  sendingTagWords,
  statementCheckWords,
  subStatementCsv,
  subStatementCsvFileName,
  subStatementHtml,
  weOweWords,
  ledgerMonths,
  ledgerPaidToOptions,
  ledgerPaidWords,
  ledgerPeriodRange,
  ledgerTotals,
  leftOnSheetWords,
  LEDGER_PERIODS,
  subPaymentsCsv,
  subPaymentsCsvFileName,
  subPaymentsLedgerHtml,
  type LedgerLine,
  type LedgerPeriodKey,
  type LedgerRow,
  type LedgerSheet,
} from '../../lib/subWorkOrders/subPaymentsLedger'
import { useRosterSubKinds } from '../../hooks/useRosterSubKinds'
import { useIsNarrowScreen } from '../../hooks/useIsNarrowScreen'
import { useToastContext } from '../../contexts/ToastContext'
import { openHtmlPrintWindow } from '../../lib/jobsDocuments/printWindow'
import { saveBlobAs } from '../../lib/storageSave'
import { proposeSendingGroups } from '../../lib/subWorkOrders/subSendingRepair'
import { GatherSendingsWindow } from './SubSendingRepairWindows'
import { calendarYmdInAppTzFromIso, formatDenverDateTimeShort, todayYmdInAppTz } from '../../utils/dateUtils'
import { AmountSmallCents } from '../AmountSmallCents'
import { EmptyState } from '../EmptyState'
import { creditNoteWords } from '../../lib/subWorkOrders/subSending'
import { bankLineWords, bankMatchedWords, bankReadFromYmd, bankReadWords, matchUnits, suggestBankMatches, type BankCandidate } from '../../lib/subWorkOrders/subPaymentBankMatch'
import { useSubPaymentBank } from '../../hooks/useSubPaymentBank'
import { SubLedgerPeople, SubLedgerStatement } from './SubLedgerBySub'
import { chip, field, jobLink, outPress, pill, td, th, tile, tileLabel, tileSub } from './subLedgerStyles'
import { MoneyText } from '../Money'
import { PAY_WINDOW_PHONE_CSS } from '../../lib/pay/payWindowPhone'
import { PHONE_PRESS_MIN_HEIGHT, PICK_BOX_THUMB } from '../../lib/phonePress'
import { ledgerTickPhoneWords } from '../../lib/subWorkOrders/subLedgerPhone'

export type LedgerGrouping = 'date' | 'sub'

export type SubPaymentsLedgerProps = {
  error?: string | null
  /** Only a failed read withholds the ledger. Other actions have their own errors. */
  readError: string | null
  onRetry: () => void
  laborJobs: LaborJob[]
  laborJobsLoading: boolean
  laborJobNamesByJobId: Record<string, string>
  laborJobAssigneesByJobId: Map<string, { personId: string; personName: string | null }[]>
  /** Open a sheet's own window, where its payments are edited. */
  onOpenSheet: (job: LaborJob) => void
  /** The Pay view, where a payment is recorded: the empty ledger's way out. */
  onOpenPay: () => void
  /** Which grouping shows. Left out, the ledger keeps its own and opens on `initialBy` (By date). */
  by?: LedgerGrouping
  onByChange?: (by: LedgerGrouping) => void
  initialBy?: LedgerGrouping
  /** The person whose statement is open, as the address carries them (`ledgerSubParam`). Left out, the ledger keeps its own. */
  sub?: string | null
  onSubChange?: (sub: string | null) => void
  /** People → Subs' Balance due by person id, for the statement's check. Left out, the foot says what we owe and checks nothing. */
  balanceDueByPersonId?: ReadonlyMap<string, number>
  /** v2.7237: tick or clear a payment against the bank. Left out, the list has no ✓ column. */
  onSetChecked?: (paymentId: string, checked: boolean) => Promise<SubSendingResult>
  /** v2.7239: read the sheets again after a match or an unmatch, which tick and untick payments in the database. */
  onBankChanged?: () => void | Promise<void>
}

/** The amount cell: a payment plain, a back-charge red with its minus sign. */
function Amount({ line }: { line: LedgerLine }) {
  return line.amount < 0 ? (
    <span style={{ color: 'var(--text-red-700)', fontWeight: 700 }}>
      −<AmountSmallCents value={-line.amount} />
    </span>
  ) : (
    <>
      <span style={{ fontWeight: 700, color: line.fromCredit ? 'var(--text-muted)' : 'var(--text-strong)' }}>
        <AmountSmallCents value={line.amount} />
      </span>
      {line.creditKept > 0 ? (
        <span data-ledger-kept={line.id} title="Sent with this payment, past what the sheets needed. It is kept as their credit." style={{ display: 'block', fontSize: '0.72rem', fontWeight: 400, color: 'var(--text-green-700)' }}>
          + <MoneyText text={`$${line.creditKept.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} /> kept as credit
        </span>
      ) : null}
    </>
  )
}

/** A phone's ledger line (punch list #521): the card, the press that opens its sheet, and the bank row under it. */
const phoneCard: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }
const phoneLine: CSSProperties = { display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 10px', padding: '0.55rem 0.7rem', background: 'none', border: 'none', color: 'inherit', fontFamily: 'inherit', fontSize: 'inherit', textAlign: 'left', cursor: 'pointer', width: '100%', minHeight: PHONE_PRESS_MIN_HEIGHT }
const phoneBankRow: CSSProperties = { display: 'grid', borderTop: '1px solid var(--border)', padding: '0 0.7rem' }
const phoneTick: CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, minHeight: PHONE_PRESS_MIN_HEIGHT, cursor: 'pointer', fontSize: '0.8125rem' }
const phoneTickBox: CSSProperties = { width: 20, height: 20, flex: 'none', margin: 0, cursor: 'pointer' }
const phoneMatched: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 8, fontSize: '0.78rem', color: 'var(--text-green-700)' }

function Left({ line }: { line: LedgerLine }) {
  if (line.leftOnSheet === 0) return <span style={pill('green')}>paid in full</span>
  if (line.leftOnSheet < 0) return <span style={{ color: 'var(--text-green-700)' }}><MoneyText text={leftOnSheetWords(line.leftOnSheet)} /></span>
  return <AmountSmallCents value={line.leftOnSheet} />
}

export function SubPaymentsLedger({ error, readError, onRetry, laborJobs, laborJobsLoading, laborJobNamesByJobId, laborJobAssigneesByJobId, onOpenSheet, onOpenPay, by: byProp, onByChange, initialBy, sub: subProp, onSubChange, balanceDueByPersonId, onSetChecked, onBankChanged }: SubPaymentsLedgerProps) {
  const narrow = useIsNarrowScreen()
  const { showToast } = useToastContext()
  const { roster } = useRosterSubKinds()
  const teamRule = TEAM_SHEET_RULE
  const today = todayYmdInAppTz()
  const [period, setPeriod] = useState<LedgerPeriodKey>('month')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [ownPaidToKey, setOwnPaidToKey] = useState('')
  const [search, setSearch] = useState('')
  const [ownBy, setOwnBy] = useState<LedgerGrouping>(initialBy ?? 'date')
  // v2.7237: the two bank filters. They narrow the by-date list and the people it counts, never a statement.
  const [notChecked, setNotChecked] = useState(false)
  const [method, setMethod] = useState('')
  // v2.7239: which payments are matched to a bank line, and the bank lines a person asks to be read.
  const bankApi = useSubPaymentBank(!!onSetChecked)
  const toggleChecked = async (line: LedgerLine) => {
    if (!onSetChecked) return
    const wasMatched = bankApi.matchedByPayment.has(line.id)
    const res = await onSetChecked(line.id, !line.checkedAt)
    if (!res.ok) showToast(res.missing ? 'Ticking a payment against the bank is not switched on yet.' : res.message, 'error')
    // Clearing a tick clears its match in the database: read the matches back.
    else if (wasMatched) await bankApi.reloadMatches()
  }
  const matchLine = async (line: LedgerLine, transactionId: string) => {
    const res = await bankApi.match(line.id, transactionId)
    if (!res.ok) showToast(res.missing ? 'Matching a payment to the bank is not switched on yet.' : res.message, 'error')
    else await onBankChanged?.()
  }
  const unmatchLine = async (line: LedgerLine) => {
    const res = await bankApi.unmatch(line.id)
    if (!res.ok) showToast(res.missing ? 'Matching a payment to the bank is not switched on yet.' : res.message, 'error')
    else await onBankChanged?.()
  }
  const by = byProp ?? ownBy
  const setBy = (next: LedgerGrouping) => {
    setOwnBy(next)
    onByChange?.(next)
  }

  /** Every sheet as the ledger reads it: whose it is by the Pay view's rule, which job, what was agreed. */
  const sheets = useMemo<LedgerSheet[]>(() => {
    const lookup = buildSheetPartiesLookup(roster)
    return laborJobs.map((job) => {
      const parties = sheetParties(job, laborJobAssigneesByJobId.get(job.id), lookup)
      return {
        id: job.id,
        paidTo: parties.label || job.assigned_to_name || 'nobody named',
        paidToKey: parties.key || `sheet:${job.id}`,
        // Owed to nobody. A teammate's own sheet is owed like any sheet (Taunya, 2026-11-15) and wears *team* instead.
        crew: roster.length > 0 && sheetOwedToNobody(parties, teamRule),
        job: sheetLabel(job, laborJobNamesByJobId),
        address: (job.address ?? '').trim(),
        agreed: subLaborJobBalance(job).totalCost,
        day: (job.job_date ?? '').slice(0, 10) || (job.created_at ? calendarYmdInAppTzFromIso(job.created_at) : ''),
        payments: job.payments ?? [],
        events: job.payment_events ?? [],
      }
    })
  }, [laborJobs, laborJobAssigneesByJobId, laborJobNamesByJobId, roster, teamRule])
  const jobById = useMemo(() => new Map(laborJobs.map((j) => [j.id, j])), [laborJobs])

  const allLines = useMemo(() => buildLedgerLines(sheets), [sheets])
  // Punch list #347's residue: payments typed one per sheet before sendings, offered as the sendings they were.
  const gatherGroups = useMemo(
    () => proposeSendingGroups(allLines.map((l) => ({ id: l.id, sheetId: l.sheetId, paidToKey: l.crew ? '' : l.paidToKey, paidTo: l.paidTo, job: l.job, ymd: l.ymd, recorded: l.recorded, method: l.method, methodRef: l.methodRef, amount: l.amount, hasSending: l.sendingNo != null, fromCredit: l.fromCredit, bankLineId: bankApi.matchedByPayment.get(l.id) ?? null }))),
    [allLines, bankApi.matchedByPayment],
  )
  const [gatherOpen, setGatherOpen] = useState(false)
  const allTraces = useMemo(() => buildLedgerTraces(sheets), [sheets])
  /** The people whose sheets are a teammate's own: sub labor paid to someone on payroll. */
  const teamKeys = useMemo(() => {
    const lookup = buildSheetPartiesLookup(roster)
    const keys = new Set<string>()
    if (roster.length === 0) return keys
    for (const job of laborJobs) {
      const parties = sheetParties(job, laborJobAssigneesByJobId.get(job.id), lookup)
      if (sheetOwedTo(parties, teamRule).kind === 'team' && parties.key) keys.add(parties.key)
    }
    return keys
  }, [laborJobs, laborJobAssigneesByJobId, roster, teamRule])
  /** Everyone a sheet is for, paid yet or not: the Paid to picker and the statement's address read this. */
  const paidToOptions = useMemo(() => ledgerPaidToOptions(sheets.map((s) => ({ paidToKey: s.paidToKey, paidTo: s.paidTo, crew: s.crew }))), [sheets])
  // The person picked. With an address handed in (`sub`), that is the truth, so a link to one sub's statement opens it.
  const paidToKey = subProp !== undefined ? ledgerSubKeyFromParam(subProp, paidToOptions.map((o) => o.key)) : ownPaidToKey
  const setPaidToKey = (key: string) => {
    setOwnPaidToKey(key)
    onSubChange?.(key ? ledgerSubParam(key) : null)
  }
  const range = useMemo(() => ledgerPeriodRange(period, today, { from, to }), [period, today, from, to])
  const shownLines = useMemo(() => filterLedger(allLines, { ...range, paidToKey, search, check: notChecked ? 'unchecked' : null, method: method || null }), [allLines, range, paidToKey, search, notChecked, method])
  /** The period's own lines, before the two bank filters: the bank tile counts these, so ticking a line never moves its own total. */
  const periodLines = useMemo(() => filterLedger(allLines, { ...range, paidToKey, search }), [allLines, range, paidToKey, search])
  const periodTotals = useMemo(() => ledgerTotals(periodLines), [periodLines])
  const methodOptions = useMemo(() => ledgerMethodOptions(allLines), [allLines])
  /** Each unmatched payment's bank lines, once the bank has been read. Held against every line, so a line outside the period cannot be offered a bank line a shown one should take. */
  const bankOffers = useMemo(() => (bankApi.bank ? suggestBankMatches(allLines, bankApi.bank, bankApi.matchedByPayment) : new Map<string, BankCandidate[]>()), [allLines, bankApi.bank, bankApi.matchedByPayment])
  const findBankLines = async () => {
    const res = await bankApi.readBank(bankReadFromYmd(periodLines))
    if (!res.ok) showToast(res.message, 'error')
  }
  // What the read found, said once it lands and again as matches are made.
  const bankWords = useMemo(() => {
    if (!bankApi.bank) return ''
    const open = matchUnits(periodLines).filter((u) => bankOffers.has(u.paymentId)).length
    return bankReadWords(bankApi.bank.length, open)
  }, [bankApi.bank, periodLines, bankOffers])
  const bank = ledgerCheckedWords(periodTotals)
  const shownTraces = useMemo(() => filterLedger(allTraces, { ...range, paidToKey, search, check: notChecked ? 'unchecked' : null, method: method || null }), [allTraces, range, paidToKey, search, notChecked, method])
  const months = useMemo(() => ledgerMonths([...shownLines, ...shownTraces] as LedgerRow[]), [shownLines, shownTraces])
  const totals = useMemo(() => ledgerTotals(shownLines), [shownLines])
  const subRows = useMemo(() => ledgerBySub(sheets, shownLines, { paidToKey, search }), [sheets, shownLines, paidToKey, search])
  const subTotals = useMemo(() => ledgerBySubTotals(subRows), [subRows])
  /** By sub with a person picked is that person's statement. It reads the period and never the search: a line left out would break the running figure. */
  const statement = useMemo(() => (by === 'sub' && paidToKey ? buildSubStatement(sheets, paidToKey, range) : null), [by, paidToKey, sheets, range])
  const statementCheck = useMemo(() => {
    if (!statement) return null
    const personId = statement.key.startsWith('id:') ? statement.key.slice(3) : ''
    const known = balanceDueByPersonId && personId && !statement.crew ? (balanceDueByPersonId.get(personId) ?? null) : null
    return statementCheckWords(statement, known)
  }, [statement, balanceDueByPersonId])
  /** The lines in the screen's order, for the file. */
  const orderedLines = useMemo(() => months.flatMap((m) => m.rows).filter((r): r is LedgerLine => r.kind !== 'trace'), [months])

  if (readError || (laborJobsLoading && laborJobs.length === 0)) {
    return (
      <div data-sub-payments-ledger aria-busy={laborJobsLoading}>
        {laborJobsLoading ? (
          <p role="status">Loading the ledger…</p>
        ) : (
          <>
            <p role="alert" style={{ color: 'var(--text-red-700)' }}>Ledger unavailable. {readError}</p>
            <button type="button" onClick={onRetry} style={{ ...outPress, minHeight: 44 }}>Retry ledger</button>
          </>
        )}
      </div>
    )
  }

  const periodLabel = period === 'custom' ? [from ? ledgerDayWords(from, true) : 'the start', to ? ledgerDayWords(to, true) : 'today'].join(' to ') : (LEDGER_PERIODS.find((p) => p.key === period)?.label ?? 'All')
  const paidToLabel = paidToOptions.find((o) => o.key === paidToKey)?.label ?? ''
  const methodLabel = methodOptions.find((o) => o.key === method)?.label ?? ''
  const shownWords = [`${periodLabel}.`, paidToLabel ? `Paid to ${paidToLabel}.` : '', methodLabel ? `How paid: ${methodLabel}.` : '', notChecked ? 'Not checked against the bank.' : '', search.trim() ? `Search “${search.trim()}”.` : ''].filter(Boolean).join(' ')

  const printList = () => {
    const html = statement
      ? subStatementHtml(statement, { periodWords: `${periodLabel}.`, checkWords: statementCheck?.words ?? '', printedWords: formatDenverDateTimeShort(Date.now()) })
      : subPaymentsLedgerHtml(months, totals, { shownWords, printedWords: formatDenverDateTimeShort(Date.now()) })
    if (!openHtmlPrintWindow(html)) showToast('The print window was blocked. Allow pop-ups for this site and press it again.', 'error')
  }
  const saveCsv = () =>
    statement
      ? saveBlobAs(new Blob(['﻿', subStatementCsv(statement)], { type: 'text/csv;charset=utf-8' }), subStatementCsvFileName(statement.name, today))
      : saveBlobAs(new Blob(['﻿', subPaymentsCsv(orderedLines)], { type: 'text/csv;charset=utf-8' }), subPaymentsCsvFileName(today))
  const nothingToSend = statement ? statement.entries.length === 0 : orderedLines.length === 0
  /** The ✓ column, when the caller can tick. */
  const checkCols = onSetChecked ? 1 : 0
  const withYear = period === 'all' || period === 'custom'

  const openSheet = (sheetId: string) => {
    const job = jobById.get(sheetId)
    if (job) onOpenSheet(job)
  }
  const dayCell = (r: LedgerLine) => (
    <>
      <span style={{ fontWeight: r.recorded ? 400 : 700, color: r.recorded ? 'var(--text-muted)' : 'var(--text-strong)' }}>{ledgerDayWords(r.ymd, r.ymd.slice(0, 4) !== today.slice(0, 4))}</span>
      {r.kind === 'payment' && (r.recorded || !r.ymd) ? (
        <span title="This payment was saved with no Date sent. The day shown is the day it was recorded. Open the sheet to set the date." style={{ ...pill('amber'), marginLeft: narrow ? 6 : 0, display: narrow ? 'inline-block' : 'block', width: 'fit-content', marginTop: narrow ? 0 : 2 }}>
          no date sent
        </span>
      ) : r.kind === 'backcharge' ? (
        <span style={{ display: narrow ? 'inline' : 'block', marginLeft: narrow ? 6 : 0, fontSize: '0.72rem', color: 'var(--text-muted)' }}>recorded</span>
      ) : null}
    </>
  )

  /** What a phone's tick says: the day it was ticked and who ticked it, since a phone has no hover to say it. */
  const tickWords = (r: LedgerLine) => ledgerTickPhoneWords({ checkedDay: r.checkedAt ? ledgerDayWords(calendarYmdInAppTzFromIso(r.checkedAt), true) : '', checkedBy: r.checkedBy, sending: !!r.sendingNo })

  const outPresses = (
    <span data-pay-window={narrow ? '' : undefined} style={{ display: 'inline-flex', gap: 8, flexWrap: narrow ? 'wrap' : undefined }}>
      <button type="button" onClick={printList} disabled={nothingToSend} style={outPress}>
        {statement ? 'Print the statement' : 'Print'}
      </button>
      <button type="button" onClick={saveCsv} disabled={nothingToSend} style={outPress}>
        Download CSV
      </button>
      {gatherGroups.length > 0 && onBankChanged ? (
        <button type="button" data-testid="sub-ledger-gather" onClick={() => setGatherOpen(true)} title="Payments typed one per sheet that were one check or one transfer" style={outPress}>
          Gather old payments…
        </button>
      ) : null}
    </span>
  )

  const empty =
    allLines.length === 0 ? (
      <EmptyState main="Nothing has been paid on a sub sheet yet." next={{ label: 'Pay', onPress: onOpenPay }} tail="is where a payment is recorded." />
    ) : notChecked && periodLines.length > 0 ? (
      <EmptyState main="Nothing waiting on a check against the bank in this period." next={{ label: 'Show every payment', onPress: () => setNotChecked(false) }} />
    ) : method && periodLines.length > 0 ? (
      <EmptyState main={`Nothing in this period was paid by ${methodLabel || 'that method'}.`} next={{ label: 'Show every method', onPress: () => setMethod('') }} />
    ) : search.trim() ? (
      <EmptyState main={`Nothing here matches “${search.trim()}”.`} next={{ label: 'Clear the search', onPress: () => setSearch('') }} />
    ) : paidToKey ? (
      <EmptyState main={`Nothing was paid to ${paidToLabel || 'them'} in this period.`} next={{ label: 'Show everyone', onPress: () => setPaidToKey('') }} orNext={period === 'all' ? undefined : { label: 'show all dates', onPress: () => setPeriod('all') }} />
    ) : (
      <EmptyState main="Nothing was paid in this period." next={{ label: 'Show all dates', onPress: () => setPeriod('all') }} />
    )

  return (
    <div data-sub-payments-ledger>
      {/* On a phone the bar's presses and the list's stand a fingertip tall, by the pay windows' own rule (#516). A desk takes nothing from it. */}
      {narrow ? <style>{PAY_WINDOW_PHONE_CSS}</style> : null}
      {error ? <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{error}</p> : null}
      <div data-pay-window={narrow ? '' : undefined} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        <span role="group" aria-label="Group the ledger" style={{ display: 'inline-flex', gap: 4 }}>
          <button type="button" aria-pressed={by === 'date'} onClick={() => setBy('date')} style={chip(by === 'date')}>
            By date
          </button>
          <button type="button" aria-pressed={by === 'sub'} onClick={() => setBy('sub')} style={chip(by === 'sub')}>
            By sub
          </button>
        </span>
        {statement ? (
          <span data-statement-head style={{ flex: '1 1 220px', minWidth: 0, display: 'inline-flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setPaidToKey('')} style={{ ...jobLink, fontSize: '0.8125rem' }}>
              ‹ Everyone
            </button>
            <strong style={{ fontSize: '1rem', color: 'var(--text-strong)' }}>{statement.name || 'Statement'}</strong>
            {statement.crew ? <span style={pill('gray')}>crew</span> : null}
            {paidToKey && teamKeys.has(paidToKey) ? <span style={pill('gray')}>team · sub labor</span> : null}
          </span>
        ) : (
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a sub, a job, a memo, an amount…" aria-label="Search the ledger" style={{ ...field, flex: '1 1 220px' }} />
        )}
        {narrow ? null : outPresses}
      </div>
      <div data-pay-window={narrow ? '' : undefined} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        {LEDGER_PERIODS.map((p) => (
          <button key={p.key} type="button" aria-pressed={period === p.key} onClick={() => setPeriod(p.key)} style={chip(period === p.key)}>
            {p.label}
          </button>
        ))}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          <input type="date" aria-label="From" value={period === 'custom' ? from : ''} onChange={(e) => { setFrom(e.target.value); setPeriod('custom') }} style={{ ...field, padding: '0.2rem 0.4rem', fontSize: '0.78rem' }} />
          to
          <input type="date" aria-label="To" value={period === 'custom' ? to : ''} onChange={(e) => { setTo(e.target.value); setPeriod('custom') }} style={{ ...field, padding: '0.2rem 0.4rem', fontSize: '0.78rem' }} />
        </span>
        <select aria-label="Paid to" value={paidToKey} onChange={(e) => setPaidToKey(e.target.value)} style={{ ...field, maxWidth: narrow ? '100%' : 260 }}>
          <option value="">Paid to: everyone</option>
          {paidToOptions.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
              {o.crew ? ' (crew)' : teamKeys.has(o.key) ? ' (team)' : ''}
            </option>
          ))}
        </select>
        {statement ? null : (
          <>
            {methodOptions.length > 0 ? (
              <select aria-label="How paid" value={method} onChange={(e) => setMethod(e.target.value)} style={{ ...field, maxWidth: narrow ? '100%' : 200 }}>
                <option value="">How paid: any</option>
                {methodOptions.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : null}
            <button type="button" aria-pressed={notChecked} onClick={() => setNotChecked((v) => !v)} title="Show only the payments not yet ticked against the bank" style={chip(notChecked)}>
              Not checked
            </button>
            {onSetChecked && by === 'date' ? (
              <button type="button" data-ledger-find-bank onClick={() => void findBankLines()} disabled={bankApi.reading || periodLines.length === 0} title="Read the bank's outgoing lines for this period and offer the ones that line up with a payment" style={narrow ? { ...outPress, minHeight: PHONE_PRESS_MIN_HEIGHT } : outPress}>
                {bankApi.reading ? 'Reading the bank…' : bankApi.bank ? 'Read the bank again' : 'Find bank lines'}
              </button>
            ) : null}
          </>
        )}
      </div>
      {bankWords ? (
        <p data-ledger-bank-said role="status" style={{ margin: '-4px 2px 10px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          {bankWords}
        </p>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginBottom: 12 }}>
        <div style={tile} data-ledger-tile="paid">
          <span style={tileLabel}>Paid in this period</span>
          <strong style={{ fontSize: '1.15rem', color: 'var(--text-strong)' }}>
            <AmountSmallCents value={totals.paidTotal} />
          </strong>
          <span style={tileSub}>
            {ledgerPaidWords(totals)}
            {totals.creditKept ? <MoneyText text={` · $${totals.creditKept.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} of it kept as credit`} /> : ''}
          </span>
        </div>
        <div style={tile} data-ledger-tile="backcharged">
          <span style={tileLabel}>Back-charged</span>
          <strong style={{ fontSize: '1.15rem', color: totals.backcharges ? 'var(--text-red-700)' : 'var(--text-strong)' }}>
            <AmountSmallCents value={totals.backchargeTotal} />
          </strong>
          <span style={tileSub}>{totals.backcharges === 1 ? '1 back-charge' : `${totals.backcharges} back-charges`}</span>
        </div>
        {statement ? null : (
          <div style={tile} data-ledger-tile="bank">
            <span style={tileLabel}>Checked against the bank</span>
            <strong style={{ fontSize: '1.15rem', color: 'var(--text-strong)' }}>{bank.head}</strong>
            <span style={tileSub}>{bank.sub}</span>
          </div>
        )}
        {by === 'sub' ? (
          <div style={tile} data-ledger-tile="owed">
            <span style={tileLabel}>We owe today</span>
            <strong style={{ fontSize: '1.15rem', color: 'var(--text-strong)' }}>{statement ? <MoneyText text={weOweWords(statement.owedToday)} /> : <AmountSmallCents value={subTotals.weOwe} />}</strong>
            <span style={tileSub}>
              {statement
                ? statement.crew
                  ? 'crew pay runs through payroll'
                  : creditNoteWords(statement.credit)
                    ? <MoneyText text={`after their ${creditNoteWords(statement.credit)}`} />
                    : 'every sheet of theirs, whatever the period'
                : ['still open on sheets', overPaidWords(subTotals.over), creditNoteWords(subTotals.credit) ? `${creditNoteWords(subTotals.credit)} held` : ''].filter(Boolean).join(' · ')}
            </span>
          </div>
        ) : (
          <div style={tile} data-ledger-tile="undated">
            <span style={tileLabel}>Without a date sent</span>
            <strong style={{ fontSize: '1.15rem', color: 'var(--text-strong)' }}>{totals.undated}</strong>
            <span style={tileSub}>{totals.undated ? 'shown by the day recorded' : 'every payment has its date'}</span>
          </div>
        )}
      </div>

      {statement && statementCheck ? (
        <>
          {statement.entries.length === 0 && !statement.from ? (
            <div style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)' }}>
              <EmptyState main={`Nothing was agreed or paid for ${statement.name || 'them'} in this period.`} next={{ label: 'Show all dates', onPress: () => setPeriod('all') }} />
            </div>
          ) : (
            <SubLedgerStatement statement={statement} check={statementCheck} narrow={narrow} withYear={withYear} onOpenSheet={openSheet} />
          )}
          {narrow ? <div style={{ marginTop: 10 }}>{outPresses}</div> : null}
        </>
      ) : by === 'sub' ? (
        subRows.length === 0 ? (
          <div style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)' }}>{empty}</div>
        ) : (
          <>
            <SubLedgerPeople rows={subRows} totals={subTotals} periodLabel={periodLabel} narrow={narrow} withYear={withYear} onOpen={setPaidToKey} teamKeys={teamKeys} />
            {narrow ? <div style={{ marginTop: 10 }}>{outPresses}</div> : null}
          </>
        )
      ) : months.length === 0 ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)' }}>{empty}</div>
      ) : narrow ? (
        <div data-ledger-phone data-pay-window style={{ display: 'grid', gap: 8 }}>
          {months.map((m) => (
            <div key={m.ym || 'undated'} style={{ display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)', marginTop: 4 }}>
                <span>{m.label}</span>
                <span>
                  <AmountSmallCents value={m.totals.paidTotal} />
                </span>
              </div>
              {m.rows.map((r) =>
                r.kind === 'trace' ? (
                  <div key={r.id} style={{ fontSize: '0.75rem', color: 'var(--text-muted)', padding: '0.3rem 0.6rem', background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: 8 }}>
                    {ledgerDayWords(r.ymd)} · {r.text}
                  </div>
                ) : (
                  <div key={r.id} data-ledger-card={r.id} style={phoneCard}>
                    <button type="button" data-ledger-line={r.id} onClick={() => openSheet(r.sheetId)} style={phoneLine}>
                      <span style={{ minWidth: 0, fontWeight: 600 }}>
                        {dayCell(r)} <span style={{ fontWeight: 600 }}>· {r.paidTo}</span>
                        {r.crew ? <span style={{ ...pill('gray'), marginLeft: 6 }}>crew</span> : teamKeys.has(r.paidToKey) ? <span style={{ ...pill('gray'), marginLeft: 6 }}>team</span> : null}
                      </span>
                      <span style={{ whiteSpace: 'nowrap' }}>
                        <Amount line={r} />
                      </span>
                      <span style={{ gridColumn: '1 / -1', fontSize: '0.75rem', color: 'var(--text-muted)', minWidth: 0 }}>
                        {/* With the tick under the line, the tick says it. Without one, the line still does. */}
                        {r.checkedAt && !(onSetChecked && r.checkable) ? <span style={{ color: 'var(--text-green-700)', fontWeight: 600 }}>✓ checked · </span> : null}
                        {r.job}
                        {r.kind === 'backcharge' ? ' · Back-charge' : ''}
                        {r.fromCredit ? ' · From credit' : ledgerHowPaidWords(r) ? ` · ${ledgerHowPaidWords(r)}` : ''}
                        {r.sendingNo ? ` · ${sendingTagWords(r.sendingNo)}` : ''}
                        {r.memo ? ` · ${r.memo}` : ''}
                      </span>
                      <span data-ledger-left={r.id} style={{ gridColumn: '1 / -1', fontSize: '0.75rem', color: 'var(--text-muted)', minWidth: 0 }}>
                        {r.leftOnSheet === 0 ? null : 'Left on the sheet '}
                        <Left line={r} />
                      </span>
                    </button>
                    {onSetChecked && (r.checkable || bankApi.matchedByPayment.has(r.id) || bankOffers.has(r.id)) ? (
                      <div data-ledger-bank-row={r.id} style={phoneBankRow}>
                        {r.checkable ? (
                          <label data-ledger-tick={r.id} style={{ ...phoneTick, color: r.checkedAt ? 'var(--text-green-700)' : 'var(--text-strong)' }}>
                            <input
                              type="checkbox"
                              data-ledger-check={r.id}
                              checked={!!r.checkedAt}
                              onChange={() => void toggleChecked(r)}
                              aria-label={`Checked against the bank: ${r.paidTo}, ${ledgerDayWords(r.ymd, true)}`}
                              style={phoneTickBox}
                            />
                            <span style={{ minWidth: 0 }}>
                              {tickWords(r).main}
                              {tickWords(r).note ? <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)' }}>{tickWords(r).note}</span> : null}
                            </span>
                          </label>
                        ) : null}
                        {bankApi.matchedByPayment.has(r.id) ? (
                          <div data-ledger-matched={r.id} style={phoneMatched}>
                            <span style={{ minWidth: 0 }}>{bankMatchedWords(bankApi.bankById.get(bankApi.matchedByPayment.get(r.id) ?? ''), withYear)}</span>
                            <button type="button" onClick={() => void unmatchLine(r)} aria-label="Take this payment off its bank line" title="Take this payment off its bank line. Its tick is cleared with it." style={{ ...outPress, flex: 'none', minHeight: PHONE_PRESS_MIN_HEIGHT }}>
                              Undo
                            </button>
                          </div>
                        ) : bankOffers.has(r.id) ? (
                          <select
                            data-ledger-match={r.id}
                            aria-label={`Match to a bank line: ${r.paidTo}, ${ledgerDayWords(r.ymd, true)}`}
                            value=""
                            onChange={(e) => {
                              if (e.target.value) void matchLine(r, e.target.value)
                            }}
                            style={{ ...field, ...PICK_BOX_THUMB, width: '100%', marginBottom: 8, fontSize: 16 }}
                          >
                            <option value="">Match to a bank line…</option>
                            {(bankOffers.get(r.id) ?? []).map((c) => (
                              <option key={c.id} value={c.id}>
                                {bankLineWords(c, withYear)}
                              </option>
                            ))}
                          </select>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ),
              )}
            </div>
          ))}
          <div style={{ marginTop: 6 }}>{outPresses}</div>
        </div>
      ) : (
        <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflowX: 'auto', background: 'var(--surface)' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 960 }}>
            <thead>
              <tr>
                {onSetChecked ? (
                  <th style={{ ...th, width: 1, paddingRight: 0 }} title="Tick a payment once you have found it on the bank statement">
                    ✓
                  </th>
                ) : null}
                <th style={th}>Date sent</th>
                <th style={th}>Paid to</th>
                <th style={th}>Job</th>
                <th style={th}>How paid</th>
                <th style={th}>Memo</th>
                <th style={{ ...th, textAlign: 'right' }}>Amount</th>
                <th style={{ ...th, textAlign: 'right' }}>Left on the sheet</th>
              </tr>
            </thead>
            {months.map((m) => (
              <tbody key={m.ym || 'undated'} data-ledger-month={m.ym || 'undated'}>
                <tr>
                  <td colSpan={checkCols + 5} style={{ ...td, background: 'var(--bg-muted)', fontWeight: 700, color: 'var(--text-strong)' }}>
                    {m.label}
                    <span style={{ fontWeight: 500, color: 'var(--text-muted)', marginLeft: 8 }}>{m.words}</span>
                  </td>
                  <td style={{ ...td, background: 'var(--bg-muted)', fontWeight: 700, color: 'var(--text-strong)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <AmountSmallCents value={m.totals.paidTotal} />
                  </td>
                  <td style={{ ...td, background: 'var(--bg-muted)' }} />
                </tr>
                {m.rows.map((r) =>
                  r.kind === 'trace' ? (
                    <tr key={r.id} data-ledger-trace={r.id}>
                      {onSetChecked ? <td style={{ ...td, background: 'var(--bg-subtle)' }} /> : null}
                      <td style={{ ...td, background: 'var(--bg-subtle)', color: 'var(--text-muted)', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>{ledgerDayWords(r.ymd)}</td>
                      <td colSpan={6} style={{ ...td, background: 'var(--bg-subtle)', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                        {r.text}
                      </td>
                    </tr>
                  ) : (
                    <tr key={r.id} data-ledger-line={r.id}>
                      {onSetChecked ? (
                        <td style={{ ...td, paddingRight: 0 }}>
                          {r.checkable ? (
                            <input
                              type="checkbox"
                              data-ledger-check={r.id}
                              checked={!!r.checkedAt}
                              onChange={() => void toggleChecked(r)}
                              aria-label={`Checked against the bank: ${r.paidTo}, ${ledgerDayWords(r.ymd, true)}`}
                              title={r.checkedAt ? `Checked ${ledgerDayWords(calendarYmdInAppTzFromIso(r.checkedAt), true)}${r.checkedBy ? ` by ${r.checkedBy}` : ''}. Untick to clear it.` : r.sendingNo ? 'Tick it once it is found on the bank statement. Every line of the same sending is ticked with it.' : 'Tick it once it is found on the bank statement.'}
                              style={{ width: 16, height: 16, cursor: 'pointer' }}
                            />
                          ) : null}
                        </td>
                      ) : null}
                      <td style={{ ...td, whiteSpace: 'nowrap' }}>{dayCell(r)}</td>
                      <td style={td}>
                        {r.paidTo}
                        {r.crew ? <span style={{ ...pill('gray'), marginLeft: 6 }}>crew</span> : teamKeys.has(r.paidToKey) ? <span style={{ ...pill('gray'), marginLeft: 6 }}>team</span> : null}
                      </td>
                      <td style={td}>
                        <button type="button" onClick={() => openSheet(r.sheetId)} title="Open the sheet" style={jobLink}>
                          {r.job}
                        </button>
                        {r.address && !r.job.includes(r.address) ? <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{r.address}</div> : null}
                      </td>
                      <td style={{ ...td, whiteSpace: 'nowrap' }} data-ledger-how={r.id}>
                        {r.fromCredit ? <span style={pill('gray')}>From credit</span> : ledgerHowPaidWords(r) || <span style={{ color: 'var(--text-faint)' }}>—</span>}
                        {r.sendingNo ? (
                          <span data-ledger-sending={r.sendingNo} title="Lines with the same number were one check or one transfer." style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {sendingTagWords(r.sendingNo)}
                          </span>
                        ) : null}
                        {bankApi.matchedByPayment.has(r.id) ? (
                          <span data-ledger-matched={r.id} style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-green-700)' }}>
                            {bankMatchedWords(bankApi.bankById.get(bankApi.matchedByPayment.get(r.id) ?? ''), withYear)}
                            {onSetChecked ? (
                              <button type="button" onClick={() => void unmatchLine(r)} aria-label="Take this payment off its bank line" title="Take this payment off its bank line. Its tick is cleared with it." style={{ ...jobLink, marginLeft: 6, fontSize: '0.72rem' }}>
                                undo
                              </button>
                            ) : null}
                          </span>
                        ) : onSetChecked && bankOffers.has(r.id) ? (
                          <select
                            data-ledger-match={r.id}
                            aria-label={`Match to a bank line: ${r.paidTo}, ${ledgerDayWords(r.ymd, true)}`}
                            value=""
                            onChange={(e) => {
                              if (e.target.value) void matchLine(r, e.target.value)
                            }}
                            style={{ ...field, display: 'block', marginTop: 3, padding: '0.1rem 0.3rem', fontSize: '0.72rem', maxWidth: 220 }}
                          >
                            <option value="">Match to a bank line…</option>
                            {(bankOffers.get(r.id) ?? []).map((c) => (
                              <option key={c.id} value={c.id}>
                                {bankLineWords(c, withYear)}
                              </option>
                            ))}
                          </select>
                        ) : null}
                      </td>
                      <td style={td}>
                        {r.kind === 'backcharge' ? <span style={{ ...pill('red'), marginRight: 6 }}>Back-charge</span> : null}
                        {r.memo || (r.kind === 'backcharge' ? '' : <span style={{ color: 'var(--text-faint)' }}>—</span>)}
                      </td>
                      <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <Amount line={r} />
                      </td>
                      <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <Left line={r} />
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            ))}
            <tfoot>
              <tr data-ledger-foot>
                <td colSpan={checkCols + 5} style={{ ...td, borderBottom: 'none', background: 'var(--bg-subtle)', fontWeight: 700, color: 'var(--text-strong)' }}>
                  {periodLabel} · {ledgerPaidWords(totals)}
                  {totals.backcharges ? `, less ${totals.backcharges === 1 ? '1 back-charge' : `${totals.backcharges} back-charges`}` : ''}
                </td>
                <td style={{ ...td, borderBottom: 'none', background: 'var(--bg-subtle)', fontWeight: 700, color: 'var(--text-strong)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <AmountSmallCents value={totals.paidTotal} />
                </td>
                <td style={{ ...td, borderBottom: 'none', background: 'var(--bg-subtle)' }} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {gatherOpen ? <GatherSendingsWindow groups={gatherGroups} onDone={() => void onBankChanged?.()} onClose={() => setGatherOpen(false)} /> : null}
    </div>
  )
}

export default SubPaymentsLedger
