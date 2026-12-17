import { useState, type CSSProperties } from 'react'
import { PhoneSheet } from '../PhoneSheet'
import { Money } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { PAY_RUN_WORDS, payRunMoreRows, type PayRunMoreKey } from '../../lib/pay/payRunPressWords'
import { draftPayrollPressWords } from '../../lib/people/payWeekLinks'
import type { PaidSegment, PaidSegmentCounts } from '../../lib/people/ledgerPaidSegments'

const PRESS: CSSProperties = { minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0.5rem 0.875rem', borderRadius: 8, fontFamily: 'inherit', fontSize: '0.9375rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }

const SEGMENTS: ReadonlyArray<{ key: PaidSegment; label: string }> = [
  { key: 'open', label: 'Open' },
  { key: 'paid', label: 'Paid' },
  { key: 'all', label: 'All' },
]

/**
 * The Pay run's header on a phone (punch list #516): what is left to pay (the Open filter holds the count), **Draft payroll** and its week with
 * **More** beside it, then the filter and the name search on one line. The desktop header's other three presses are
 * the rows of More. At 375 px it stands about half as tall as the desktop header did when it wrapped.
 */
export function PayRunPhoneHeader({
  openCount,
  openAmount,
  hasReports,
  upcoming,
  onUpcoming,
  segment,
  counts,
  onSegment,
  search,
  onSearch,
  onDraftPayroll,
  draftPayrollDeadWhy,
  forecastDisabled,
  onMore,
}: {
  openCount: number
  openAmount: number
  hasReports: boolean
  upcoming: { count: number; amount: number } | null
  onUpcoming: () => void
  segment: PaidSegment
  counts: PaidSegmentCounts
  onSegment: (segment: PaidSegment) => void
  search: string
  onSearch: (search: string) => void
  onDraftPayroll: () => void
  /** Why Draft Payroll cannot be pressed, or null when it can. */
  draftPayrollDeadWhy: string | null
  forecastDisabled: boolean
  onMore: (key: PayRunMoreKey) => void
}) {
  const [moreOpen, setMoreOpen] = useState(false)
  const dead = draftPayrollDeadWhy !== null
  return (
    <div data-pay-run-phone-header style={{ display: 'grid', gap: '0.625rem', marginBottom: '0.75rem' }}>
      {hasReports || upcoming ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0 0.75rem', fontSize: '0.9375rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }} aria-live="polite">
          <span>
            {openCount > 0 ? <><WorkedOutValue><Money amount={openAmount} /></WorkedOutValue> left to pay</> : hasReports ? 'All paid' : null}
          </span>
          {upcoming ? (
            <button type="button" onClick={onUpcoming} style={{ minHeight: PHONE_PRESS_MIN_HEIGHT, padding: 0, border: 'none', background: 'none', fontFamily: 'inherit', fontSize: '0.9375rem', color: 'var(--text-amber-700)', textDecoration: 'underline dotted', textUnderlineOffset: '3px', cursor: 'pointer' }}>
              {PAY_RUN_WORDS.noReport}: {upcoming.count}, about <Money amount={upcoming.amount} />
            </button>
          ) : null}
        </div>
      ) : null}
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button type="button" onClick={onDraftPayroll} disabled={dead} style={{ ...PRESS, flex: '1 1 auto', border: 'none', background: dead ? DEAD_PRESS_FILL : '#2563eb', color: dead ? DEAD_PRESS_TEXT : '#fff', cursor: dead ? 'not-allowed' : 'pointer' }}>
          {draftPayrollPressWords()}
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => setMoreOpen(true)} style={{ ...PRESS, flex: '0 0 auto', border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-base)' }}>
          More
        </button>
      </div>
      {draftPayrollDeadWhy ? <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{draftPayrollDeadWhy}</p> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div role="group" aria-label="Filter pay reports by payment status" style={{ display: 'inline-flex', flex: '0 0 auto', border: '1px solid var(--border-strong)', borderRadius: 8, overflow: 'hidden' }}>
          {SEGMENTS.map((s) => (
            <button key={s.key} type="button" aria-pressed={segment === s.key} onClick={() => onSegment(s.key)} style={{ minHeight: PHONE_PRESS_MIN_HEIGHT - 2, padding: '0 0.625rem', border: 'none', borderRadius: 0, background: segment === s.key ? '#2563eb' : 'var(--surface)', color: segment === s.key ? '#fff' : 'var(--text-700)', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>
              {s.label} {counts[s.key]}
            </button>
          ))}
        </div>
        {/* 16 px: an iPhone zooms the page into a box whose words are smaller. */}
        <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={PAY_RUN_WORDS.searchPlaceholder} autoComplete="off" aria-label="Search pay reports by name" style={{ flex: '1 1 6rem', minWidth: 0, minHeight: PHONE_PRESS_MIN_HEIGHT, boxSizing: 'border-box', padding: '0 0.625rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit', fontSize: '16px' }} />
      </div>
      {moreOpen ? (
        <PhoneSheet label="More on the Pay run" title="More" zIndex={1050} dataAttrs={{ 'data-pay-run-more': 'sheet' }} onClose={() => setMoreOpen(false)}>
          <div style={{ overflowY: 'auto', padding: '0.25rem 0 0.5rem' }}>
            {payRunMoreRows({ forecastDisabled }).map((r) => (
              <button
                key={r.key}
                type="button"
                disabled={r.dead}
                onClick={() => {
                  setMoreOpen(false)
                  onMore(r.key)
                }}
                style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', gap: '0 0.75rem', width: '100%', minHeight: 56, padding: '0.5rem 1rem', border: 'none', borderBottom: '1px solid var(--border)', borderRadius: 0, background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit', textAlign: 'left', cursor: r.dead ? 'not-allowed' : 'pointer' }}
              >
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: '1rem', fontWeight: 600, color: r.dead ? 'var(--text-muted)' : undefined }}>{r.label}</span>
                  <span style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{r.hint}</span>
                </span>
                {r.dead ? null : <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: '1.25rem', lineHeight: 1 }}>›</span>}
              </button>
            ))}
          </div>
        </PhoneSheet>
      ) : null}
    </div>
  )
}
