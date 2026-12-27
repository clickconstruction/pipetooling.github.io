import type { CSSProperties, ReactNode } from 'react'
import { PhoneSheet } from '../PhoneSheet'
import { Money } from '../Money'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { formatCurrency } from '../../lib/format'
import { ledgerPayPeriodShortLabel } from '../../lib/pay/payPeriodShortLabel'
import { PAY_RUN_STATE_COLOR, PAY_RUN_STATE_WORDS, payRunDelayWords, type PayRunReportFigures } from '../../lib/pay/payRunReport'
import type { PayStubRow } from '../../lib/pay/payStubsData'

/** Under every window a press of the sheet opens, so the sheet waits beneath and shows the new balance when one closes. */
const Z_PAY_RUN_SHEET = 1050

const PRESS: CSSProperties = {
  flex: '1 1 0',
  minWidth: 0,
  minHeight: PHONE_PRESS_MIN_HEIGHT,
  padding: '0.5rem 0.75rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 8,
  background: 'var(--surface)',
  color: 'var(--text-base)',
  fontFamily: 'inherit',
  fontSize: '0.9375rem',
  fontWeight: 600,
  cursor: 'pointer',
}

/** An amount that opens its window of lines: it looks like a value that can change, and the class gives it a thumb's reach on a phone. */
/** Less and Additional are presses on a phone's sheet, so each stands a fingertip tall with its amount in the middle (they stood 26 px, punch list #524). */
const AMOUNT_PRESS: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', minHeight: PHONE_PRESS_MIN_HEIGHT, minWidth: PHONE_PRESS_MIN_HEIGHT }

function AmountPress({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <button type="button" className="vipChange" aria-label={label} onClick={onPress} style={AMOUNT_PRESS}>
      {children}
    </button>
  )
}

const day = (stamp: string): string => new Date(stamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

/**
 * One pay report on a phone (punch list #516): the numbers of the desktop row one a line, and its presses a thumb
 * tall. Record payment is the first press and stands here alone, never on the row, so a scroll of the list cannot
 * record anything. Delete stands last, under a line of its own. Every press opens the window the desktop opens.
 */
export function PayRunReportSheet({
  report,
  figures: f,
  recording,
  canDelete,
  deleting,
  onRecordPayment,
  onCopyBalance,
  onView,
  onPrint,
  onLess,
  onAdditional,
  onPaymentDetails,
  onCalendar,
  onDelete,
  onClose,
}: {
  report: PayStubRow
  figures: PayRunReportFigures
  recording: boolean
  canDelete: boolean
  deleting: boolean
  onRecordPayment: () => void
  onCopyBalance: () => void
  onView: () => void
  onPrint: () => void
  onLess: () => void
  onAdditional: () => void
  onPaymentDetails: () => void
  onCalendar: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const paid = f.state === 'paid'
  const waited = payRunDelayWords(f.delay)
  return (
    <PhoneSheet label={`Pay report for ${report.person_name}`} title={report.person_name} zIndex={Z_PAY_RUN_SHEET} dataAttrs={{ 'data-pay-run-sheet': report.id }} onClose={onClose}>
      <div style={{ overflowY: 'auto', padding: '0.75rem 1rem 1rem' }}>
        <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>
          <WorkedOutValue>{ledgerPayPeriodShortLabel(report.period_start, report.period_end)}</WorkedOutValue>{' '}
          <span style={{ marginLeft: '0.5rem', fontWeight: 600, color: PAY_RUN_STATE_COLOR[f.state] }}>{PAY_RUN_STATE_WORDS[f.state]}</span>
        </p>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', margin: '0.5rem 0 0.75rem' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Balance</div>
            <div data-pay-run-sheet-balance style={{ fontSize: '1.625rem', fontWeight: 700, lineHeight: 1.2, color: 'var(--text-strong)', fontVariantNumeric: 'tabular-nums' }}><Money amount={f.remaining} /></div>
          </div>
          <button type="button" onClick={onCopyBalance} aria-label={`Copy balance ${formatCurrency(f.remaining)}`} style={{ ...PRESS, flex: '0 0 auto' }}>Copy</button>
        </div>
        {paid ? null : (
          <button
            type="button"
            onClick={onRecordPayment}
            disabled={recording}
            style={{ ...PRESS, width: '100%', minHeight: 48, border: 'none', background: recording ? DEAD_PRESS_FILL : '#15803d', color: recording ? DEAD_PRESS_TEXT : '#fff', cursor: recording ? 'not-allowed' : 'pointer' }}
          >
            {recording ? 'Saving…' : 'Record payment'}
          </button>
        )}
        <div style={{ display: 'flex', gap: '0.5rem', margin: '0.5rem 0 1rem' }}>
          <button type="button" onClick={onView} style={PRESS}>View</button>
          <button type="button" onClick={onPrint} style={PRESS}>Print</button>
        </div>
        <div style={{ fontSize: '0.9375rem', fontVariantNumeric: 'tabular-nums' }}>
          <ValueLines>
            <ValueLine label="Hours"><WorkedOutValue>{report.hours_total.toFixed(2)}</WorkedOutValue></ValueLine>
            <ValueLine label="Gross pay"><WorkedOutValue><Money amount={report.gross_pay} /></WorkedOutValue></ValueLine>
            <ValueLine label="Less">
              {paid ? <WorkedOutValue><Money amount={f.less} /></WorkedOutValue> : <AmountPress label={`Less, $${formatCurrency(f.less)}. Open its lines.`} onPress={onLess}><Money amount={f.less} /></AmountPress>}
            </ValueLine>
            <ValueLine label="Additional">
              {paid ? <WorkedOutValue><Money amount={f.additional} /></WorkedOutValue> : <AmountPress label={`Additional, $${formatCurrency(f.additional)}. Open its lines.`} onPress={onAdditional}><Money amount={f.additional} /></AmountPress>}
            </ValueLine>
            <ValueLine label="Net pay"><WorkedOutValue><Money amount={f.net} /></WorkedOutValue></ValueLine>
            <ValueLine label="Paid to date"><WorkedOutValue><Money amount={f.paid} /></WorkedOutValue></ValueLine>
            {report.created_at ? <ValueLine label="Created"><WorkedOutValue>{day(report.created_at)}</WorkedOutValue></ValueLine> : null}
            {f.lastPaidAt ? (
              <ValueLine label="Last paid">
                <WorkedOutValue>{day(f.lastPaidAt)}</WorkedOutValue>
                {waited ? <span style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{waited}</span> : null}
              </ValueLine>
            ) : waited ? (
              <ValueLine label="Waiting"><WorkedOutValue>{waited}</WorkedOutValue></ValueLine>
            ) : null}
          </ValueLines>
        </div>
        {paid ? (
          <p style={{ margin: '0.75rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>This report is paid. To change Less or Additional, delete a payment in Payment details first.</p>
        ) : null}
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
          {f.hasPaymentDetails ? <button type="button" onClick={onPaymentDetails} style={PRESS}>Payment details</button> : null}
          <button type="button" onClick={onCalendar} style={PRESS}>Year calendar</button>
        </div>
        {canDelete ? (
          <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
            <button type="button" onClick={onDelete} disabled={deleting} style={{ ...PRESS, width: '100%', color: deleting ? 'var(--text-faint)' : 'var(--text-red-700)', cursor: deleting ? 'not-allowed' : 'pointer' }}>
              {deleting ? 'Deleting…' : 'Delete pay report'}
            </button>
          </div>
        ) : null}
      </div>
    </PhoneSheet>
  )
}
