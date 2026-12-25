import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import ResponsiveModalShell from '../ResponsiveModalShell'
import { ChangeableValue } from '../valuesInPlace/ValuesInPlace'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import { calendarYmdInAppTzFromIso, todayYmdInAppTz } from '../../utils/dateUtils'
import { fetchLaborPayConfigMap } from '../../utils/teamLabor'
import { chunkPayStubIds } from '../../lib/pay/payStubsData'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { openPayStubWindow } from '../../lib/peopleDocuments/buildPayStubHtml'
import { PayStubViewModal } from '../pay/PayStubViewModal'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { buildPayLedgerHtml } from '../../lib/peopleDocuments/buildPayLedgerHtml'
import { payCountingStartDayWords } from '../../lib/people/payCountingStart'
import {
  buildPayLedgerPaper,
  defaultLedgerRange,
  ledgerRangeCheck,
  type LedgerPaperAdditional,
  type LedgerPaperDay,
  type LedgerPaperLess,
  type LedgerPaperOffset,
  type LedgerPaperPayment,
  type LedgerPaperStub,
} from '../../lib/people/payLedgerPaper'

export type PayLedgerPrintWindowProps = {
  personName: string
  /** This person's pay reports. */
  payStubs: readonly LedgerPaperStub[]
  /** The day pay is counted from, or null. The ledger never starts before it. */
  countFrom: string | null
  /**
   * This person's charges and credits (`person_offsets`), as the screen that opens the window already holds them.
   * One not yet taken from any pay is put in line on the paper by its own date, and the paper ends on the balance.
   * Left out, the paper is the pay reports alone.
   */
  offsets?: readonly LedgerPaperOffset[]
  zIndex?: number
  onClose: () => void
}

type Loaded = { payments: LedgerPaperPayment[]; less: LedgerPaperLess[]; additional: LedgerPaperAdditional[]; dayHours: LedgerPaperDay[]; hourlyWage: number | null }

const SENTENCE: CSSProperties = { margin: '0 0 0.75rem', fontSize: '0.875rem' }
const FRAME: CSSProperties = { width: '100%', height: 'min(62vh, 760px)', border: '1px solid var(--border)', borderRadius: 8 }
const PRINT: CSSProperties = { fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, padding: '0.5rem 1.1rem', borderRadius: 6, border: 'none', background: '#2563eb', color: '#fff', cursor: 'pointer' }
const CLOSE: CSSProperties = { fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, padding: '0.5rem 1.1rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', cursor: 'pointer' }

/** The app's own window for the paper stands over the window that opened it. */
const PAPER_Z_ABOVE = 10
/** `ResponsiveModalShell`'s own height in the stack, which this window takes when it is handed none. */
const SHELL_Z = 1100

/**
 * Print ledger… (punch list #467, step 3): one person's pay ledger as a paper, for two dates the office picks. The
 * preview is the paper itself. The two dates are values in place: a press turns one into its own field. The first
 * cannot go earlier than the day pay is counted from, and the last cannot pass today. A charge or a credit not yet
 * taken from any pay is on the paper too, from the offsets the opening screen hands in (the owner, 2026-12-02).
 *
 * **Print** opens the paper in a tab of its own at a desk. A phone, and any browser that refuses the tab, reads and
 * prints it in the app's own window instead, as a pay report does (punch list #520): the press used to do nothing there.
 */

export function PayLedgerPrintWindow({ personName, payStubs, countFrom, offsets, zIndex, onClose }: PayLedgerPrintWindowProps) {
  const today = todayYmdInAppTz()
  const firstPeriodStart = useMemo(() => payStubs.map((s) => s.period_start).sort()[0] ?? null, [payStubs])
  const [range, setRange] = useState(() => defaultLedgerRange({ countFrom, firstPeriodStart, todayYmd: today }))
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  /** The paper as the app's own window shows it: a phone's Print, and a desk's when the browser refused the tab. */
  const [paper, setPaper] = useState<string | null>(null)
  const narrow = useNarrowViewport640()

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const name = personName.trim()
        const payments: LedgerPaperPayment[] = []
        const less: LedgerPaperLess[] = []
        const additional: LedgerPaperAdditional[] = []
        for (const chunk of chunkPayStubIds(payStubs.map((s) => s.id))) {
          const [p, d, a] = await Promise.all([
            withSupabaseRetry(async () => await supabase.from('pay_stub_payments').select('pay_stub_id, amount, paid_at, memo, source_kind, source_id').in('pay_stub_id', chunk), 'read the payments'),
            withSupabaseRetry(async () => await supabase.from('pay_stub_deductions').select('pay_stub_id, description, amount, created_at').in('pay_stub_id', chunk).order('created_at', { ascending: true }), 'read the Less lines'),
            withSupabaseRetry(async () => await supabase.from('pay_stub_additional_lines').select('pay_stub_id, description, line_total, created_at').in('pay_stub_id', chunk).order('created_at', { ascending: true }), 'read the Additional lines'),
          ])
          payments.push(...((p ?? []) as LedgerPaperPayment[]))
          less.push(...((d ?? []) as LedgerPaperLess[]))
          additional.push(...((a ?? []) as LedgerPaperAdditional[]))
        }
        const [hours, payConfig] = await Promise.all([
          withSupabaseRetry(async () => await supabase.from('people_hours').select('work_date, hours').eq('person_name', name), 'read the approved hours'),
          fetchLaborPayConfigMap(supabase, [name]),
        ])
        if (!alive) return
        const wage = payConfig[name]?.hourly_wage
        setLoaded({
          payments,
          less,
          additional,
          dayHours: ((hours ?? []) as Array<{ work_date: string; hours: number }>).map((h) => ({ workDate: h.work_date, hours: Number(h.hours) })),
          hourlyWage: wage != null && wage > 0 ? wage : null,
        })
      } catch (e) {
        if (alive) setLoadError(formatErrorMessage(e, 'The ledger could not be read.'))
      }
    })()
    return () => {
      alive = false
    }
  }, [personName, payStubs])

  const html = useMemo(() => {
    if (!loaded) return null
    const paper = buildPayLedgerPaper({ stubs: payStubs, ...loaded, offsets, from: range.from, to: range.to, countFrom, paidDay: calendarYmdInAppTzFromIso })
    return buildPayLedgerHtml({ paper, personName, printedYmd: today })
  }, [loaded, payStubs, offsets, range, countFrom, personName, today])

  const dead = html == null
  const print = () => {
    if (html == null) return
    if (narrow || !openPayStubWindow(html, true)) setPaper(html)
  }
  return (
    <>
    <ResponsiveModalShell
      title={`Pay ledger · ${personName}`}
      // One Escape closes one window: the paper first, when it is open over this one.
      onRequestClose={() => (paper != null ? setPaper(null) : onClose())}
      maxWidthDesktop={860}
      zIndex={zIndex}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" style={CLOSE} onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            disabled={dead}
            onClick={print}
            style={dead ? { ...PRINT, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' } : PRINT}
          >
            Print
          </button>
        </div>
      }
    >
      <p style={SENTENCE} data-pay-ledger-range={`${range.from}..${range.to}`}>
        From{' '}
        <ChangeableValue
          text={payCountingStartDayWords(range.from)}
          label="the ledger's first day"
          type="date"
          value={range.from}
          min={countFrom ?? undefined}
          max={range.to}
          check={(draft) => ledgerRangeCheck({ from: draft, to: range.to, countFrom, todayYmd: today })}
          onKeep={(value) => setRange((r) => ({ ...r, from: value }))}
        />{' '}
        to{' '}
        <ChangeableValue
          text={payCountingStartDayWords(range.to)}
          label="the ledger's last day"
          type="date"
          value={range.to}
          min={range.from}
          max={today}
          check={(draft) => ledgerRangeCheck({ from: range.from, to: draft, countFrom, todayYmd: today })}
          onKeep={(value) => setRange((r) => ({ ...r, to: value }))}
        />
        . Every pay report in those dates is on the paper.
      </p>
      {loadError ? (
        <p role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.875rem' }}>
          {loadError}
        </p>
      ) : html == null ? (
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Reading the ledger…</p>
      ) : (
        <iframe title={`Pay ledger for ${personName}`} sandbox="" srcDoc={html} style={FRAME} data-testid="pay-ledger-frame" />
      )}
    </ResponsiveModalShell>
    {paper != null ? <PayStubViewModal title={`Pay ledger · ${personName}`} html={paper} zIndex={(zIndex ?? SHELL_Z) + PAPER_Z_ABOVE} printOnOpen onClose={() => setPaper(null)} /> : null}
    </>
  )
}
