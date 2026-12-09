import { useMemo, useState, type CSSProperties } from 'react'
import { foldPulseGcRows, type PulseBreakdownGcRow, type PulsePersonBreakdown, type PulseRates } from '../../lib/bids/pulsePersonBreakdown'
import {
  PULSE_BREAKDOWN_GC_COLUMNS,
  PULSE_BREAKDOWN_GCS_HEAD,
  PULSE_BREAKDOWN_GCS_HINT,
  PULSE_BREAKDOWN_GCS_NOTE,
  PULSE_BREAKDOWN_NONE_MARKED,
  PULSE_BREAKDOWN_SMALL_MARK,
  pulseBreakdownGcMore,
  pulseRateCell,
} from '../../lib/bids/pulseBreakdownWords'

/**
 * A person's won rate by GC, against the company's (punch list #509, PR 3): a block of the breakdown window.
 * One row a GC, the busiest first, with the rest folded into one row that adds them up. The rate is by count,
 * among marked bids, since a GC's numbers are small. A GC is a press that lists the person's bids with it.
 *
 * On a phone the won, lost and waiting counts are left out, and the list a GC opens holds them.
 */

const th: CSSProperties = { textAlign: 'right', fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', padding: '0.25rem 0.3rem', whiteSpace: 'nowrap' }
const tdBase: CSSProperties = { textAlign: 'right', borderTop: '1px solid var(--border)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
/** A phone's row is already 44 px tall by its press, so its cells add little of their own. */
const tdOf = (compact: boolean): CSSProperties => ({ ...tdBase, padding: compact ? '0.1rem 0.3rem' : '0.42rem 0.3rem' })
const first: CSSProperties = { textAlign: 'left', paddingLeft: 0, whiteSpace: 'normal' }

/** A rate with the small-sample mark in a slot of its own, so the percents of every row end at one place. */
function Rate({ rates }: { rates: Pick<PulseRates, 'byCount' | 'smallSample'> }) {
  const cell = pulseRateCell(rates)
  const star = cell.endsWith(PULSE_BREAKDOWN_SMALL_MARK)
  return (
    <>
      {star ? cell.slice(0, -PULSE_BREAKDOWN_SMALL_MARK.length) : cell}
      <span style={{ display: 'inline-block', width: '0.9em', textAlign: 'right', whiteSpace: 'pre' }}>{star ? PULSE_BREAKDOWN_SMALL_MARK : ''}</span>
    </>
  )
}

function Counts({ person, company, sent, compact }: { person: PulseRates; company: PulseRates; sent: number; compact: boolean }) {
  const td = tdOf(compact)
  return (
    <>
      <td style={td}>{sent}</td>
      {compact ? null : (
        <>
          <td style={td}>{person.won.count}</td>
          <td style={td}>{person.lost.count}</td>
          <td style={td}>{person.waiting.count}</td>
        </>
      )}
      <td style={{ ...td, fontWeight: 800 }} aria-label={person.byCount == null ? PULSE_BREAKDOWN_NONE_MARKED : undefined}>
        <Rate rates={person} />
      </td>
      <td style={{ ...td, color: 'var(--text-700)' }} aria-label={company.byCount == null ? PULSE_BREAKDOWN_NONE_MARKED : undefined}>
        {/* Finding 1075: the company's rate carries the mark as the person's does, since the note under the table speaks of any rate. */}
        <Rate rates={company} />
      </td>
    </>
  )
}

export function BidBoardPersonBreakdownByGc({
  breakdown,
  name,
  compact,
  onList,
}: {
  breakdown: Pick<PulsePersonBreakdown, 'gcs'>
  /** The person's name, over their column. */
  name: string
  /** A phone: the three counts are left out and a press is 44 px. */
  compact: boolean
  /** Lists the person's bids with one GC. */
  onList: (gc: { label: string; bidIds: string[] }) => void
}) {
  const fold = useMemo(() => foldPulseGcRows(breakdown.gcs), [breakdown.gcs])
  const [restOpen, setRestOpen] = useState(false)
  // A person the window opens for holds a sent bid, and a sent bid has a GC row, so there is always one.
  if (breakdown.gcs.length === 0) return null

  const press: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    minHeight: compact ? 44 : undefined,
    padding: 0,
    border: 'none',
    background: 'transparent',
    color: 'var(--text-link)',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    fontWeight: 600,
    textAlign: 'left',
    cursor: 'pointer',
  }
  const td = tdOf(compact)
  const gcRow = (g: PulseBreakdownGcRow) => (
    <tr key={g.gcKey} data-breakdown-gc={g.gcKey}>
      <td style={{ ...td, ...first }}>
        <button type="button" onClick={() => onList({ label: g.label, bidIds: g.bidIds })} style={press}>
          <span>{g.label}</span>
          <span aria-hidden>›</span>
        </button>
      </td>
      <Counts person={g.person} company={g.company} sent={g.sent} compact={compact} />
    </tr>
  )
  const cols = PULSE_BREAKDOWN_GC_COLUMNS

  return (
    <section data-testid="person-breakdown-gcs" style={{ marginTop: '1rem' }}>
      <h4 style={{ margin: '0 0 0.1rem', fontSize: '0.92rem', fontWeight: 600 }}>{PULSE_BREAKDOWN_GCS_HEAD}</h4>
      <p style={{ margin: '0 0 0.3rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>{PULSE_BREAKDOWN_GCS_HINT}</p>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
        <thead>
          <tr>
            <th scope="col" style={{ ...th, ...first }}>
              {cols.gc}
            </th>
            <th scope="col" style={th}>
              {cols.sent}
            </th>
            {compact ? null : (
              <>
                <th scope="col" style={th} aria-label={cols.won.spoken}>
                  {cols.won.mark}
                </th>
                <th scope="col" style={th} aria-label={cols.lost.spoken}>
                  {cols.lost.mark}
                </th>
                <th scope="col" style={th} aria-label={cols.waiting.spoken}>
                  {cols.waiting.mark}
                </th>
              </>
            )}
            <th scope="col" style={th} title={name}>
              <span style={{ display: 'inline-block', maxWidth: '6rem', overflow: 'hidden', textOverflow: 'ellipsis', verticalAlign: 'bottom' }}>{name}</span>
            </th>
            <th scope="col" style={th}>
              {cols.company}
            </th>
          </tr>
        </thead>
        <tbody>
          {fold.shown.map(gcRow)}
          {fold.rest ? (
            <tr data-breakdown-gc-rest>
              <td style={{ ...td, ...first }}>
                <button type="button" aria-expanded={restOpen} onClick={() => setRestOpen((o) => !o)} style={press}>
                  <span>{pulseBreakdownGcMore(fold.rest.gcCount)}</span>
                  <span aria-hidden>{restOpen ? '▾' : '▸'}</span>
                </button>
              </td>
              <Counts person={fold.rest.person} company={fold.rest.company} sent={fold.rest.sent} compact={compact} />
            </tr>
          ) : null}
          {/* The folded GCs open under the row that adds them up. */}
          {restOpen && fold.rest ? fold.rest.rows.map(gcRow) : null}
        </tbody>
      </table>
      <p style={{ margin: '0.3rem 0 0', fontSize: '0.74rem', color: 'var(--text-muted)' }}>{PULSE_BREAKDOWN_GCS_NOTE}</p>
    </section>
  )
}
