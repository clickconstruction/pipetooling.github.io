/**
 * One person on Bids → Estimators: their name, the week's time and the bids they have to send on the left, and the
 * bids each day went to on the right. On a phone the days fold under the total. The rules are in `src/lib/bids/estimatorWeek.ts`.
 */
import type { CSSProperties, ReactNode } from 'react'
import { bidHoursWords } from '../../lib/bids/bidHours'
import { estimatorDayKey, estimatorEntryWords, estimatorTotal, type EstimatorDayEntry } from '../../lib/bids/estimatorWeek'
import { formatWorkDateYmdWeekdayShortFriendly } from '../../utils/dateUtils'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

const ENTRY_TITLE: Record<EstimatorDayEntry['kind'], string> = {
  hours: 'Time on the clock that went to this bid',
  seen: 'Rough time the app had this bid in front. It has no approved clock hours yet.',
  kept: 'On their list of bids for the day, with no time kept',
}

const muted: CSSProperties = { color: 'var(--text-muted)' }
const bidPress: CSSProperties = { background: 'none', border: 'none', padding: 0, color: 'var(--text-link)', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.8125rem', textAlign: 'left' }

export type EstimatorPersonBlockProps = {
  person: { id: string; name: string | null }
  /** 'Assistant', 'Estimator'. */
  role: string
  /** The office keeps this person on the page whether or not they worked on a bid. */
  alwaysShown: boolean
  days: ReadonlyMap<string, readonly EstimatorDayEntry[]>
  /** The days drawn, oldest first. */
  shownDays: readonly string[]
  todayYmd: string
  /** 'this week', 'that week', 'on the days found'. */
  when: string
  phone: boolean
  /** The bids a search found, drawn marked. */
  matched: ReadonlySet<string>
  numberOf: (bidId: string) => string
  projectOf: (bidId: string) => string
  onOpenBid: (bidId: string) => void
  /** The bids this person has to send, under their name. */
  toSend?: ReactNode
  /** What follows a bid's time: cost mode's share of its value. */
  afterTime?: (entry: EstimatorDayEntry) => ReactNode
}

export function EstimatorPersonBlock(p: EstimatorPersonBlockProps) {
  const total = estimatorTotal(p.days, p.person.id, p.shownDays)
  const nothing = total.hours === 0 && total.seen === 0
  const name = p.person.name?.trim() ?? ''

  const strip = (
    <div style={{ display: 'grid', gridTemplateColumns: p.phone ? '1fr' : `repeat(${Math.max(1, p.shownDays.length)}, minmax(9.5rem, 1fr))`, gap: '0.5rem', overflowX: p.phone ? undefined : 'auto' }}>
      {p.shownDays.map((d) => {
        const entries = p.days.get(estimatorDayKey(p.person.id, d)) ?? []
        return (
          <div key={d} style={{ padding: '0.4rem 0.5rem', borderRadius: 6, background: d === p.todayYmd ? 'var(--bg-amber-tint)' : 'var(--bg-subtle)' }}>
            <div style={{ ...muted, fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.25rem' }}>{formatWorkDateYmdWeekdayShortFriendly(d)}</div>
            {entries.length === 0 ? (
              <span style={{ ...muted, fontSize: '0.8125rem' }}>{d === p.todayYmd ? 'Shows at clock out' : '—'}</span>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.8125rem' }}>
                {entries.map((e) => {
                  const project = p.projectOf(e.bidId)
                  return (
                    <li key={e.bidId} style={p.matched.has(e.bidId) ? { background: 'var(--bg-amber-100)', borderRadius: 3, boxShadow: 'inset 0 0 0 1px var(--border-amber)', padding: '0.05rem 0.3rem' } : undefined}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                        <button type="button" onClick={() => p.onOpenBid(e.bidId)} title={project || undefined} style={bidPress}>
                          {p.numberOf(e.bidId)}
                        </button>
                        <span title={ENTRY_TITLE[e.kind]} style={{ ...muted, whiteSpace: 'nowrap' }}>
                          {e.kind === 'hours' ? <WorkedOutValue>{estimatorEntryWords(e)}</WorkedOutValue> : estimatorEntryWords(e)}
                        </span>
                      </div>
                      {project ? <div style={{ ...muted, fontSize: '0.75rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{project}</div> : null}
                      {p.afterTime?.(e)}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )

  return (
    <section
      aria-label={name}
      style={{ display: 'grid', gridTemplateColumns: p.phone ? 'minmax(0, 1fr)' : p.toSend ? '16rem minmax(0, 1fr)' : '11rem minmax(0, 1fr)', gap: '0.75rem', padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)' }}
    >
      <div style={{ fontSize: '0.8125rem' }}>
        <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-strong)' }}>{name}</h3>
        <div style={muted}>{p.role}</div>
        {p.alwaysShown ? <div style={muted}>Always shown</div> : null}
        <div style={{ marginTop: '0.5rem', color: 'var(--text-700)' }}>
          {total.hours > 0 ? (
            <div>
              <WorkedOutValue>{bidHoursWords(total.hours)}</WorkedOutValue> on bids {p.when}
            </div>
          ) : null}
          {total.seen > 0 ? (
            <div style={muted} title={ENTRY_TITLE.seen}>
              {bidHoursWords(total.seen)} seen, no approved hours yet
            </div>
          ) : null}
          {nothing ? <div style={muted}>0 min on bids {p.when}</div> : null}
        </div>
        {p.toSend}
      </div>
      {p.phone ? (
        nothing ? null : (
          <details>
            <summary style={{ cursor: 'pointer', fontSize: '0.875rem', padding: '0.6rem 0', color: 'var(--text-link)' }}>Show the week by day</summary>
            {strip}
          </details>
        )
      ) : (
        strip
      )}
    </section>
  )
}
