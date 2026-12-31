import type { CSSProperties } from 'react'
import { shortUsd } from '../../lib/bridge/calls'
import type { TruckLadder } from '../../lib/bridge/truckLadder'
import { ChangeableValue, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

/**
 * The truck ladder, behind a press on the Talent card (punch list #442, a spike for the owner to walk). The rule in
 * one sentence, with its two inputs changed in place, then the steps from the trucks that run now to the goal: what
 * each needs sold a week, and the people it takes. The step the company stands on is green, the next is how far the
 * work sold reaches.
 *
 * A spike: the two inputs are kept on this screen only. Nothing is saved, so a reload reads the placeholders again.
 */

const label: CSSProperties = { fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const det: CSSProperties = { fontSize: '0.78rem', color: 'var(--text-muted)' }
const head: CSSProperties = { ...det, fontSize: '0.72rem' }
const GRID = 'minmax(5.5rem, auto) minmax(0, 1fr) minmax(3.5rem, auto) minmax(5.5rem, auto)'

export function BridgeTruckLadder({
  ladder,
  peoplePerTruck,
  weeklyUsdPerTruck,
  onPeople,
  onWeekly,
}: {
  ladder: TruckLadder
  peoplePerTruck: number
  weeklyUsdPerTruck: number
  onPeople: (n: number) => void
  onWeekly: (usd: number) => void
}) {
  return (
    <div id="bridge-truck-ladder" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.7rem 0.9rem', marginTop: '0.6rem', scrollMarginTop: 'calc(var(--app-top-chrome, 0px) + 3rem)' }} data-testid="bridge-truck-ladder">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.9rem', alignItems: 'baseline' }}>
        <span style={label}>The truck ladder</span>
        <span style={det}>what each truck added needs sold a week, and the people it takes</span>
      </div>
      {/* The rule, with its two inputs changed in place. */}
      <div style={{ fontSize: '0.9rem', margin: '0.5rem 0 0.6rem', lineHeight: 1.9 }} data-testid="bridge-truck-rule">
        A truck is{' '}
        <ChangeableValue text={String(peoplePerTruck)} label="people to a truck" type="number" whole min="1" max="20" value={String(peoplePerTruck)} onKeep={(v) => onPeople(Number(v))} hint="people" />{' '}
        {peoplePerTruck === 1 ? 'person' : 'people'} and needs{' '}
        <ChangeableValue text={shortUsd(weeklyUsdPerTruck)} label="work a truck needs sold a week" type="number" whole min="1" max="1000000" value={String(weeklyUsdPerTruck)} onKeep={(v) => onWeekly(Number(v))} hint="dollars a week" />{' '}
        of work sold a week.
      </div>
      {ladder.state === 'unread' ? (
        <div style={det}>The work sold a week is not read yet, so there is no ladder to draw.</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: GRID, gap: '0.35rem 0.8rem', alignItems: 'center' }}>
            <span style={head}>Trucks</span>
            <span />
            <span style={{ ...head, textAlign: 'right' }}>A week</span>
            <span style={{ ...head, textAlign: 'right' }}>People</span>
            {ladder.rows.map((r) => {
              const strong = r.mark === 'now' || r.mark === 'next'
              const bar = r.mark === 'now' ? 'var(--text-green-700)' : 'var(--text-amber-800)'
              return (
                <div key={r.trucks} style={{ display: 'contents' }} data-testid={`bridge-truck-row-${r.trucks}`}>
                  <span style={{ fontSize: '0.86rem', fontWeight: strong ? 700 : 400, color: strong ? 'var(--text-strong)' : 'var(--text-muted)' }}>
                    {r.trucks}
                    {r.mark ? ` · ${r.mark}` : ''}
                  </span>
                  <span aria-hidden="true" style={{ height: 6, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                    <span style={{ display: 'block', height: '100%', width: `${Math.round(r.fill * 100)}%`, background: bar, borderRadius: 999 }} />
                  </span>
                  <span style={{ fontSize: '0.86rem', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: strong ? 'var(--text-strong)' : 'var(--text-muted)' }}>
                    {strong ? <WorkedOutValue>{shortUsd(r.usd)}</WorkedOutValue> : shortUsd(r.usd)}
                  </span>
                  <span style={{ fontSize: '0.86rem', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: strong ? 'var(--text-strong)' : 'var(--text-muted)' }}>
                    {r.people}
                    {r.mark === 'next' && r.hire > 0 ? ` · hire ${r.hire}` : ''}
                  </span>
                </div>
              )
            })}
          </div>
          <div style={{ ...det, marginTop: '0.55rem' }} data-testid="bridge-truck-line">
            <ValueSentence text={ladder.line} />
          </div>
          <div style={det} data-testid="bridge-truck-foot">
            {ladder.foot}
            {ladder.approx ? ' ≈ means a job with no price counts as zero.' : ''}
          </div>
        </>
      )}
      <div style={{ ...det, marginTop: '0.4rem', fontStyle: 'italic' }}>A spike: the two values above are kept on this screen only. Nothing is saved.</div>
    </div>
  )
}
