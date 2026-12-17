import { Money } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { ledgerPayPeriodShortLabel, payWeekNumberWord } from '../../lib/pay/payPeriodShortLabel'
import { PAY_RUN_STATE_COLOR, PAY_RUN_STATE_WORDS, payRunRowStateWords, type PayRunReportFigures } from '../../lib/pay/payRunReport'
import type { PayRunWeekBand } from '../../lib/payRunWeekBands'
import type { PayStubRow } from '../../lib/pay/payStubsData'

/**
 * The Pay run on a phone (punch list #516): one row a report, under the same week bands the desktop table draws and
 * in the same order. A row holds what a person looks for first: who, what is left and whether it was paid. The whole
 * row is the press, and it opens the report's sheet, where every press of the desktop row stands.
 */
export function PayRunPhoneList({
  reports,
  bands,
  figuresById,
  onOpen,
}: {
  reports: readonly PayStubRow[]
  bands: ReadonlyMap<number, PayRunWeekBand>
  figuresById: ReadonlyMap<string, PayRunReportFigures>
  onOpen: (report: PayStubRow) => void
}) {
  return (
    <ul data-pay-run-phone-list style={{ listStyle: 'none', margin: 0, padding: 0, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
      {reports.flatMap((report, i) => {
        const band = bands.get(i)
        const f = figuresById.get(report.id)
        if (!f) return []
        const paid = f.state === 'paid'
        const row = (
          <li key={report.id}>
            <button
              type="button"
              data-pay-run-phone-row={report.id}
              aria-label={`${report.person_name}, ${ledgerPayPeriodShortLabel(report.period_start, report.period_end)}, ${PAY_RUN_STATE_WORDS[f.state]}. Open the pay report.`}
              onClick={() => onOpen(report)}
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) auto auto',
                alignItems: 'center',
                gap: '0 0.625rem',
                width: '100%',
                minHeight: PHONE_PRESS_MIN_HEIGHT + 16,
                padding: '0.5rem 0.75rem',
                border: 'none',
                borderTop: i === 0 && !band ? 'none' : '1px solid var(--border)',
                borderRadius: 0,
                background: 'var(--surface)',
                color: 'var(--text-base)',
                fontFamily: 'inherit',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: '1rem', fontWeight: 600, overflowWrap: 'anywhere' }}>{report.person_name}</span>
                <span style={{ display: 'flex', flexWrap: 'wrap', gap: '0 0.625rem', fontSize: '0.8125rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                  <span style={{ whiteSpace: 'nowrap' }}><WorkedOutValue>{report.hours_total.toFixed(2)}</WorkedOutValue> h</span>
                  {/* An unpaid report's net is the amount at the right, so it is not said twice. */}
                  {f.state === 'unpaid' ? null : <span style={{ whiteSpace: 'nowrap' }}>net <WorkedOutValue><Money amount={f.net} /></WorkedOutValue></span>}
                  {f.state === 'partial' ? <span style={{ whiteSpace: 'nowrap' }}>paid <WorkedOutValue><Money amount={f.paid} /></WorkedOutValue></span> : null}
                </span>
              </span>
              <span style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {paid ? null : <span style={{ display: 'block', fontSize: '1.0625rem', fontWeight: 700, color: 'var(--text-strong)' }}><Money amount={f.remaining} /></span>}
                <span style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, color: PAY_RUN_STATE_COLOR[f.state] }}>{payRunRowStateWords(f)}</span>
              </span>
              <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: '1.25rem', lineHeight: 1 }}>›</span>
            </button>
          </li>
        )
        if (!band) return [row]
        return [
          <li
            key={`band:${i}`}
            data-pay-run-phone-band
            style={{ padding: '0.45rem 0.75rem', background: 'var(--bg-subtle)', borderTop: i === 0 ? 'none' : '1px solid var(--border)', fontSize: '0.78125rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}
          >
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem' }}>
              <span><WorkedOutValue>{ledgerPayPeriodShortLabel(band.periodStart, band.periodEnd, false)}</WorkedOutValue> {payWeekNumberWord(band.periodStart)}</span>
              <span><WorkedOutValue>{band.openCount}</WorkedOutValue> of <WorkedOutValue>{band.count}</WorkedOutValue> open</span>
            </span>
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem' }}>
              <span><WorkedOutValue>{band.hours.toFixed(2)}</WorkedOutValue> h</span>
              <span><WorkedOutValue><Money amount={band.gross} /></WorkedOutValue> gross</span>
            </span>
          </li>,
          row,
        ]
      })}
    </ul>
  )
}
