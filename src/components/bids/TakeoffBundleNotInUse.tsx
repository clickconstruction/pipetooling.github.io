/**
 * Takeoffs: the fixtures whose bundle price is not in use (punch list #474, step 2). One quiet row above both
 * views when any fixture qualifies. It opens the list: each fixture with what its part lines add up to, the
 * assembly they match and each house's price as a press. The rule and every word are `bundlePriceNotInUse.ts`;
 * the write is the tab's (`replaceRowLinesWithBundle`). Nothing here changes a bid by itself.
 */
import { useState, type CSSProperties } from 'react'
import {
  NOT_IN_USE_FOOT,
  NOT_IN_USE_HELD_WHY,
  notInUseBatchWords,
  notInUseGap,
  notInUseHeadline,
  notInUseHeldFoot,
  notInUseLockedWords,
  notInUsePartLineWords,
  notInUseWhy,
  type NotInUsePrice,
  type NotInUseRow,
} from '../../lib/bids/bundlePriceNotInUse'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import type { PricingLockState } from '../../lib/bids/pricingLock'
import { Money } from '../Money'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

const press: CSSProperties = { minHeight: 36, padding: '0 0.8rem', borderRadius: 8, border: '1px solid #2563eb', background: 'var(--surface)', color: 'var(--text-blue-700)', fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const pressAll: CSSProperties = { ...press, minHeight: 40, background: '#2563eb', color: '#fff', whiteSpace: 'normal', textAlign: 'left' }
const dead: CSSProperties = { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, borderColor: 'var(--border)', cursor: 'default' }
const toggle: CSSProperties = { fontFamily: 'inherit', fontSize: '0.8125rem', padding: 0, border: 'none', background: 'none', color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer', whiteSpace: 'nowrap' }
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.8125rem' }

/** A row that did not take in the last batch, with the reason the database gave. */
export type NotInUseFailure = { countRowId: string; reason: string }

function GapWords({ row, price }: { row: NotInUseRow; price: number }) {
  const gap = notInUseGap(row, price)
  if (gap.direction === 'same') return <span style={muted}>the same as the part lines</span>
  return (
    <span style={muted}>
      <WorkedOutValue>
        <Money amount={gap.amount} />
      </WorkedOutValue>{' '}
      {gap.direction} than the part lines
    </span>
  )
}

export function TakeoffBundleNotInUse({
  rows,
  lock,
  sentDay,
  busy,
  failures,
  headOverFailures,
  onUse,
  onUseReady,
}: {
  rows: readonly NotInUseRow[]
  lock: PricingLockState
  /** The day the bid was sent, as the lock chip says it; null when not sent. */
  sentDay: string | null
  /** A press is in flight: every press waits. */
  busy: boolean
  /** The rows the last batch could not change, which stay listed with the reason. */
  failures: readonly NotInUseFailure[]
  /** The line over those rows, from the batch's outcome; null when every row took. */
  headOverFailures: string | null
  onUse: (row: NotInUseRow, price: NotInUsePrice) => void
  onUseReady: () => void
}) {
  const [open, setOpen] = useState(false)
  const headline = notInUseHeadline(rows)
  if (!headline) return null
  const batch = notInUseBatchWords(rows)
  const heldFoot = notInUseHeldFoot(rows)
  const locked = lock === 'locked'
  const failedById = new Map(failures.map((f) => [f.countRowId, f.reason]))
  return (
    <section aria-label="Bundle prices not in use" style={{ border: '1px solid var(--border)', background: 'var(--surface)', borderRadius: 10, padding: '0.6rem 0.8rem', margin: '0 0 0.9rem', fontSize: '0.875rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 18rem', minWidth: 0 }}>
          <div>
            <ValueSentence text={headline} />
          </div>
          <div style={muted}>{notInUseWhy(rows)}</div>
        </div>
        <button type="button" style={toggle} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? 'Hide the list' : rows.length === 1 ? 'See the fixture' : `See the ${rows.length} fixtures`}
        </button>
      </div>
      {open ? (
        <div style={{ marginTop: '0.5rem' }}>
          {locked ? (
            <p style={{ ...muted, margin: '0 0 0.4rem' }}>{notInUseLockedWords(sentDay)}</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.3rem', margin: '0 0 0.4rem' }}>
              <button type="button" style={batch.dead || busy ? { ...pressAll, ...dead } : pressAll} disabled={batch.dead || busy} onClick={onUseReady}>
                {busy ? 'Working…' : batch.button}
              </button>
              {heldFoot ? <span style={muted}>{heldFoot}</span> : null}
            </div>
          )}
          {headOverFailures ? (
            <p role="alert" style={{ margin: '0 0 0.4rem', color: 'var(--text-red-700)', fontSize: '0.8125rem', fontWeight: 600 }}>
              {headOverFailures}
            </p>
          ) : null}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {rows.map((row) => {
              const words = notInUsePartLineWords(row)
              const failed = failedById.get(row.countRowId)
              return (
                <li key={row.countRowId} data-testid={`not-in-use-${row.countRowId}`} style={{ borderTop: '1px solid var(--border)', padding: '0.5rem 0', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <div style={{ overflowWrap: 'anywhere' }}>
                    <WorkedOutValue>{row.fixture}</WorkedOutValue>
                    {row.count > 1 ? <span style={muted}> · {row.count} on the bid, priced each</span> : null}
                  </div>
                  <div style={{ ...muted, overflowWrap: 'anywhere' }}>
                    {words.lines}{' '}
                    <WorkedOutValue>
                      <Money amount={row.partsEach} />
                    </WorkedOutValue>
                    {words.unpriced ? <> · {words.unpriced}</> : null}
                    {' · '}they match <WorkedOutValue>{row.assemblyName}</WorkedOutValue>
                  </div>
                  {row.only == null ? <div style={{ fontSize: '0.8125rem', color: 'var(--text-amber-900)' }}>{NOT_IN_USE_HELD_WHY}</div> : null}
                  {row.prices.map((p) => (
                    <div key={p.supplyHouseId} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                      <div style={{ flex: '1 1 14rem', minWidth: 0, fontSize: '0.8125rem', overflowWrap: 'anywhere' }}>
                        <WorkedOutValue>{p.supplyHouseName}</WorkedOutValue> quotes{' '}
                        <WorkedOutValue>
                          <Money amount={p.price} />
                        </WorkedOutValue>
                        {' · '}
                        <GapWords row={row} price={p.price} />
                      </div>
                      {locked ? null : (
                        <button type="button" style={busy ? { ...press, ...dead } : press} disabled={busy} onClick={() => onUse(row, p)}>
                          Use <Money amount={p.price} />
                        </button>
                      )}
                    </div>
                  ))}
                  {failed ? (
                    <div role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.8125rem' }}>
                      {failed}
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
          {locked ? null : <p style={{ ...muted, margin: '0.4rem 0 0' }}>{NOT_IN_USE_FOOT}</p>}
        </div>
      ) : null}
    </section>
  )
}
