/**
 * Bids → Estimators: the bids still to send. One row a bid (`OpenBidRows`), the three counts over the page
 * (`EstimatorCounts`) and the list of bids nobody is working (`UnattendedBids`). The rules are in
 * `src/lib/bids/estimatorDue.ts`.
 */
import { useState, type CSSProperties, type ReactNode } from 'react'
import { dueTone, dueWords, openBidState, type DueTone, type OpenBid } from '../../lib/bids/estimatorDue'
import { ESTIMATOR_WINDOW_DAYS } from '../../lib/bids/estimatorWeek'
import { ChangeableValue } from '../valuesInPlace/ValuesInPlace'

const muted: CSSProperties = { color: 'var(--text-muted)' }
const textPress: CSSProperties = { background: 'none', border: 'none', padding: 0, color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.8125rem', textAlign: 'left' }

const DUE_LOOK: Record<DueTone, CSSProperties> = {
  past: { color: 'var(--text-red-700)', fontWeight: 600 },
  soon: { color: 'var(--text-amber-700)', fontWeight: 600 },
  later: { color: 'var(--text-700)' },
  none: muted,
}

export type OpenBidNames = {
  todayYmd: string
  numberOf: (bid: OpenBid) => string
  onOpenBid: (bidId: string) => void
}

export function OpenBidRows({ bids, first = bids.length, columns = false, after, todayYmd, numberOf, onOpenBid }: OpenBidNames & {
  bids: readonly OpenBid[]
  /** How many rows before *Show all*. */
  first?: number
  /** Side by side where there is room: a list as wide as the page. */
  columns?: boolean
  /** What ends a row: its estimator. */
  after?: (bid: OpenBid) => ReactNode
}) {
  const [all, setAll] = useState(false)
  // One row more is shorter than the press that would hide it.
  const shown = all || bids.length <= first + 1 ? bids : bids.slice(0, first)
  return (
    <>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: columns ? 'repeat(auto-fill, minmax(min(100%, 17rem), 1fr))' : 'minmax(0, 1fr)', gap: '0.45rem 1rem', fontSize: '0.8125rem' }}>
        {shown.map((b) => (
          <li key={b.id}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 0.5rem', alignItems: 'baseline' }}>
              <button type="button" onClick={() => onOpenBid(b.id)} style={textPress}>
                {numberOf(b)}
              </button>
              <span style={DUE_LOOK[dueTone(b.bid_due_date, todayYmd)]}>{dueWords(b.bid_due_date, todayYmd)}</span>
              {after?.(b)}
            </div>
            <div style={{ color: 'var(--text-700)' }}>{b.project_name?.trim()}</div>
            <div style={muted}>{openBidState(b)}</div>
          </li>
        ))}
      </ul>
      {shown.length < bids.length ? (
        <button type="button" onClick={() => setAll(true)} style={{ ...textPress, marginTop: '0.5rem' }}>
          Show all {bids.length}
        </button>
      ) : null}
    </>
  )
}

export type EstimatorCount = { key: string; count: number; words: string; tone: 'amber' | 'red' | 'plain'; onPress: () => void; pressed?: boolean }

const COUNT_COLOR = { amber: 'var(--text-amber-700)', red: 'var(--text-red-700)', plain: 'var(--text-strong)' } as const

/** The counts over the page. A count of none is plain words with no press. */
export function EstimatorCounts({ counts }: { counts: readonly EstimatorCount[] }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(6.5rem, 1fr))', gap: '0.5rem', marginBottom: '0.75rem' }}>
      {counts.map((c) => (
        <button
          key={c.key}
          type="button"
          disabled={c.count === 0}
          aria-pressed={c.pressed}
          onClick={c.onPress}
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left', padding: '0.6rem 0.75rem', border: `1px solid ${c.pressed ? 'var(--border-blue)' : 'var(--border)'}`, borderRadius: 8, background: c.pressed ? 'var(--bg-blue-tint)' : 'var(--surface)', cursor: c.count === 0 ? 'default' : 'pointer', color: 'var(--text-700)', fontSize: '0.8125rem' }}
        >
          <b style={{ display: 'block', fontSize: '1.375rem', lineHeight: 1.2, color: c.count === 0 ? 'var(--text-muted)' : COUNT_COLOR[c.tone] }}>{c.count}</b>
          {c.words}
        </button>
      ))}
    </div>
  )
}

export function UnattendedBids({ bids, estimatorName, choices, onAssign, ...names }: OpenBidNames & {
  bids: readonly OpenBid[]
  estimatorName: (userId: string) => string
  /** Who a bid can be given to, or null for a reader who may not change a bid. */
  choices: ReadonlyArray<{ value: string; label: string }> | null
  onAssign: (bid: OpenBid, estimatorId: string) => Promise<void>
}) {
  const estimatorOf = (b: OpenBid) => {
    const who = b.estimator_id ? estimatorName(b.estimator_id) : ''
    if (!choices) return <span style={muted}>{who || 'no estimator'}</span>
    return (
      <span>
        <ChangeableValue
          text={who || 'Pick an estimator'}
          label={`the estimator on ${names.numberOf(b)}`}
          type="choice"
          value={b.estimator_id ?? ''}
          choices={b.estimator_id && !choices.some((c) => c.value === b.estimator_id) ? [{ value: b.estimator_id, label: who }, ...choices] : choices}
          onKeep={(id) => onAssign(b, id)}
        />
      </span>
    )
  }
  return (
    <section aria-labelledby="estimators-unattended" style={{ padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', marginTop: '0.6rem' }}>
      <h3 id="estimators-unattended" tabIndex={-1} style={{ margin: 0, fontSize: '1rem', color: 'var(--text-strong)' }}>
        {bids.length} {bids.length === 1 ? 'bid' : 'bids'} with nobody working {bids.length === 1 ? 'it' : 'them'}
      </h3>
      <p style={{ ...muted, margin: '0.15rem 0 0.6rem', fontSize: '0.8125rem' }}>Not on anyone’s day in {ESTIMATOR_WINDOW_DAYS} days, and the estimator is not on this page.</p>
      <OpenBidRows {...names} bids={bids} first={9} columns after={estimatorOf} />
    </section>
  )
}
