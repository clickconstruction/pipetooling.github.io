import { PaySourcePicker } from './PaySourcePicker'
import { AmountPaidField, PaidDateField, PaymentNoteField, RecordPaymentFooter, RecordPaymentHelp, RecordPaymentShell, RecordPaymentSummary } from './RecordPaymentPieces'
import { PersonOffsetFormModal } from './PersonOffsetFormModal'
import { formatCurrency } from '../../lib/format'
import { parsePayStubPaymentAmount, payStubBalance, payStubPaymentExcess } from '../../lib/pay/recordPayStubPayment'
import type { RecordPayStubPaymentApi } from '../../hooks/useRecordPayStubPayment'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { Money, MoneyText } from '../Money'

/** Above the pay overlays it is opened from (Draft Payroll, Catch-up). */
const Z_RECORD_PAYMENT = 1200
/** Above Record payment: the Add offset form it opens for money sent past the report, an advance. */
const Z_RECORD_PAYMENT_OFFSET_FORM = 1210

export type RecordPayStubPaymentModalProps = {
  /** `useRecordPayStubPayment`'s value — the page holds it, because its doors and `markingPayStubId` are read page-wide. */
  recordPayment: RecordPayStubPaymentApi
  personNameOptions: string[]
  /** The Add offset form's refusals ("Amount must be a positive number", a failed save). */
  onOffsetError: (message: string) => void
}

/** People → Payroll → Record payment, and the Add offset form behind its "Record the extra as an advance…". */
export function RecordPayStubPaymentModal({ recordPayment, personNameOptions, onOffsetError }: RecordPayStubPaymentModalProps) {
  const {
    payStubLineMaps,
    markingPayStubId,
    payStubMarkPaidTarget,
    payStubMarkPaidDate,
    setPayStubMarkPaidDate,
    payStubMarkPaidAmount,
    setPayStubMarkPaidAmount,
    payStubMarkPaidNote,
    setPayStubMarkPaidNote,
    payStubMarkPaidCashAppId,
    setPayStubMarkPaidCashAppId,
    payStubMarkPaidKind,
    setPayStubMarkPaidKind,
    closePayStubMarkPaidModal,
    openAdvanceFromRecordPayment,
    confirmPayStubMarkPaid,
    offsetFormOpen,
    offsetFormInitialCreateDraft,
    closeOffsetForm,
    onOffsetSaved,
  } = recordPayment

  return (
    <>
      {payStubMarkPaidTarget && (
        <RecordPaymentShell title="Record payment" zIndex={Z_RECORD_PAYMENT}>
          <RecordPaymentSummary>
            {payStubMarkPaidTarget.person_name} · Gross <Money amount={payStubMarkPaidTarget.gross_pay} />
            <MoneyText text={` · Net Pay $${formatCurrency(payStubBalance(payStubMarkPaidTarget, payStubLineMaps).netPay)}`} />{' '}
            · Remaining <Money amount={payStubBalance(payStubMarkPaidTarget, payStubLineMaps).remaining} />
          </RecordPaymentSummary>
          <AmountPaidField value={payStubMarkPaidAmount} onChange={setPayStubMarkPaidAmount} />
          <RecordPaymentHelp>
            <strong>Confirm</strong> records up to the <strong>remaining balance</strong> shown above from this amount (partial payments allowed). If you paid more than the remainder, use <strong>Record the extra as an advance…</strong> below. It opens <strong>Add offset</strong> on top of this dialog, so the extra comes off a later report.
          </RecordPaymentHelp>
          <PaidDateField value={payStubMarkPaidDate} onChange={setPayStubMarkPaidDate} />
            <PaySourcePicker kind={payStubMarkPaidKind} onKind={setPayStubMarkPaidKind} cashAppId={payStubMarkPaidCashAppId} onCashAppId={setPayStubMarkPaidCashAppId} disabled={markingPayStubId === payStubMarkPaidTarget.id} idPrefix="record-payment" />
            <PaymentNoteField value={payStubMarkPaidNote} onChange={setPayStubMarkPaidNote} placeholder="e.g. check #, Venmo, GL code…" />
            {(() => {
              const rem = payStubBalance(payStubMarkPaidTarget, payStubLineMaps).remaining
              const excess = payStubPaymentExcess(payStubMarkPaidAmount, rem)
              if (excess === null) return null
              const parsedPaid = parsePayStubPaymentAmount(payStubMarkPaidAmount)
              return (
                <div
                  style={{
                    marginBottom: '0.75rem',
                    padding: '0.75rem',
                    background: 'var(--bg-slate-tint)',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                  }}
                >
                  <p style={{ margin: '0 0 0.5rem', fontSize: '0.8125rem', color: 'var(--text-slate-600)', lineHeight: 1.45 }}>
                    You entered <strong><Money amount={parsedPaid} /></strong>, which is more than the remaining balance (<strong><Money amount={rem} /></strong>).{' '}
                    <strong>Confirm</strong> will apply <strong><Money amount={rem} /></strong> to this pay report.{' '}
                    <strong>Extra:</strong> <Money amount={excess} />. It is pay sent ahead. The button below opens <strong>Add offset</strong> to record it as an advance, which comes off a later report. You can confirm the payment first.
                  </p>
                  <button
                    type="button"
                    onClick={openAdvanceFromRecordPayment}
                    disabled={markingPayStubId === payStubMarkPaidTarget.id}
                    style={{
                      padding: '0.4rem 0.85rem',
                      fontSize: '0.875rem',
                      background: markingPayStubId === payStubMarkPaidTarget.id ? DEAD_PRESS_FILL : '#2563eb',
                      color: markingPayStubId === payStubMarkPaidTarget.id ? DEAD_PRESS_TEXT : 'white',
                      border: 'none',
                      borderRadius: 6,
                      cursor: markingPayStubId === payStubMarkPaidTarget.id ? 'not-allowed' : 'pointer',
                      fontWeight: 500,
                    }}
                  >
                    Record the extra as an advance…
                  </button>
                </div>
              )
            })()}
            <RecordPaymentFooter onCancel={closePayStubMarkPaidModal} onConfirm={() => void confirmPayStubMarkPaid()} confirmLabel="Confirm" busy={markingPayStubId === payStubMarkPaidTarget.id} />
        </RecordPaymentShell>
      )}

      <PersonOffsetFormModal
        open={offsetFormOpen}
        onClose={closeOffsetForm}
        editingOffset={null}
        initialCreateDraft={offsetFormInitialCreateDraft}
        zIndex={Z_RECORD_PAYMENT_OFFSET_FORM}
        personNameOptions={personNameOptions}
        onSaved={onOffsetSaved}
        onError={onOffsetError}
      />
    </>
  )
}
