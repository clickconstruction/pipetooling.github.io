import type { PulsePersonBreakdown } from '../../lib/bids/pulsePersonBreakdown'
import {
  PULSE_BREAKDOWN_COMPANY_KEY,
  PULSE_BREAKDOWN_SIZES_HEAD,
  pulseBreakdownSizeKey,
  pulseBreakdownSizeLines,
  type PulseBreakdownSizeLine,
} from '../../lib/bids/pulseBreakdownWords'
import { MoneyText } from '../Money'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

/**
 * A person's won rate by the size of the bid, against the company's (punch list #509, PR 3): a block of the
 * breakdown window. One row a size of the Bridge's `BID_SIZES`. The green bar is the person's rate by dollars,
 * the dark mark on it is the company's over the same board, and the figure beside the rate is the gap in points.
 *
 * The rate is the card's rule, won over won plus lost, so a waiting bid is in neither. The sentence under a
 * bar says what the person's bids of that size hold, so the bar is never the only place a figure is written.
 */

/** A share as a bar's width. A rate above 0 always shows a sliver. */
const widthOf = (share: number | null): string => `${share != null ? Math.max(share > 0 ? 1 : 0, Math.min(100, share * 100)) : 0}%`

/** The rate and its gap sit in a column of one width, so every bar ends at the same place and the bars compare. */
const RATE_COLUMN = '6.9rem'

function Row({ line }: { line: PulseBreakdownSizeLine }) {
  const gap = line.gap
  return (
    <div
      data-breakdown-size={line.id}
      style={{ display: 'grid', gridTemplateColumns: `minmax(6rem, 7.6rem) minmax(0, 1fr) ${RATE_COLUMN}`, gap: '0.15rem 0.7rem', alignItems: 'center', padding: '0.42rem 0', borderTop: '1px solid var(--border)' }}
    >
      <b style={{ fontSize: '0.86rem' }}>{line.label}</b>
      {/* The track carries a hairline, so an empty one still shows on the light ground. */}
      <div aria-hidden style={{ position: 'relative', height: 14, borderRadius: 3, background: 'var(--bg-muted)', boxShadow: 'inset 0 0 0 1px var(--border)' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: widthOf(line.personShare), background: '#16a34a', borderRadius: 3 }} />
        {line.companyShare != null ? (
          <div
            data-breakdown-company-mark
            style={{ position: 'absolute', top: -4, bottom: -4, left: `${Math.min(100, line.companyShare * 100)}%`, width: 3, background: 'var(--text-strong)', borderRadius: 2, transform: 'translateX(-50%)' }}
          />
        ) : null}
      </div>
      <span style={{ fontSize: '0.88rem', fontWeight: 800, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: line.personShare == null ? 'var(--text-muted)' : 'var(--text-strong)' }}>
        {line.rate}
        {gap ? (
          <span
            aria-label={gap.spoken}
            style={{ marginLeft: '0.4rem', fontSize: '0.74rem', fontWeight: 700, color: gap.points > 0 ? 'var(--text-green-700)' : gap.points < 0 ? 'var(--text-red-700)' : 'var(--text-muted)' }}
          >
            {gap.text}
          </span>
        ) : null}
      </span>
      <span style={{ gridColumn: '1 / -1', fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.4, fontVariantNumeric: 'tabular-nums' }}>
        <ValueSentence text={line.why} values={{ usd: (t) => <b style={{ color: 'var(--text-strong)', fontWeight: 600 }}><MoneyText text={t} /></b> }} />
      </span>
    </div>
  )
}

export function BidBoardPersonBreakdownBySize({ breakdown, name }: { breakdown: Pick<PulsePersonBreakdown, 'sizes'>; name: string }) {
  const lines = pulseBreakdownSizeLines(breakdown)
  return (
    <section data-testid="person-breakdown-sizes">
      <h4 style={{ margin: '0 0 0.1rem', fontSize: '0.92rem', fontWeight: 600 }}>{PULSE_BREAKDOWN_SIZES_HEAD}</h4>
      <div style={{ display: 'flex', gap: '0.25rem 1rem', flexWrap: 'wrap', margin: '0.1rem 0 0.3rem', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
        <span>
          <span aria-hidden style={{ display: 'inline-block', width: 14, height: 8, background: '#16a34a', borderRadius: 2, marginRight: '0.3rem' }} />
          {pulseBreakdownSizeKey(name)}
        </span>
        <span>
          <span aria-hidden style={{ display: 'inline-block', width: 3, height: 12, background: 'var(--text-strong)', borderRadius: 2, marginRight: '0.35rem', verticalAlign: -2 }} />
          {PULSE_BREAKDOWN_COMPANY_KEY}
        </span>
      </div>
      {lines.map((line) => (
        <Row key={line.id} line={line} />
      ))}
    </section>
  )
}
