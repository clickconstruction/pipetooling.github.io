/**
 * The step row over a funnel's tabs (punch list #450): the funnel's steps in order, each with its count, the lit one
 * the step on screen. A press opens that step. It shows only the steps the viewer holds a door to, so there is no
 * dead press. The counts are the Overview's own, read from the page's store.
 */
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import type { FunnelPartState } from '../../lib/prospects/funnelCountsStore'
import { STEP_NAMES, type OverviewFunnel, type OverviewPart, type StepKey } from '../../lib/prospects/funnelOverview'

const cell = (lit: boolean, isMobile: boolean, last: boolean): CSSProperties => ({
  flex: 1,
  minWidth: 0,
  display: 'block',
  padding: isMobile ? '6px 6px' : '7px 12px',
  minHeight: isMobile ? 52 : undefined,
  textAlign: isMobile ? 'center' : 'left',
  textDecoration: 'none',
  color: 'inherit',
  borderRight: last ? 'none' : '1px solid var(--border)',
  backgroundColor: lit ? 'var(--bg-blue-tint)' : 'var(--surface)',
  boxShadow: lit ? 'inset 0 -3px 0 #2563eb' : undefined,
})

export function FunnelStepRow({
  funnel,
  current,
  parts,
  isMobile,
  homeOf,
  hide,
}: {
  funnel: OverviewFunnel
  current: StepKey | null
  parts: Record<OverviewPart, FunnelPartState>
  isMobile: boolean
  /** A step's address when the page knows a better one than its home: the lane a person is on, kept. */
  homeOf?: (step: StepKey) => string | undefined
  /** A step left off the row: one whose page the viewer cannot open. */
  hide?: (step: StepKey) => boolean
}) {
  const steps = funnel.steps.filter((s) => s.open && !hide?.(s.key))
  if (steps.length === 0) return null
  return (
    <nav aria-label={`${funnel.name}, step by step`} data-step-row={funnel.key} style={{ display: 'flex', alignItems: 'stretch', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', marginBottom: isMobile ? 8 : 12 }}>
      {steps.map((s, i) => {
        const lit = s.key === current
        const ready = !parts[s.part].reading && !parts[s.part].failure
        const index = funnel.steps.indexOf(s)
        return (
          <Link key={s.key} to={homeOf?.(s.key) ?? s.home} aria-current={lit ? 'step' : undefined} data-step={s.key} style={cell(lit, isMobile, i === steps.length - 1)}>
            <span style={{ display: 'block', fontSize: isMobile ? '0.64rem' : '0.72rem', textTransform: 'uppercase', letterSpacing: isMobile ? '0.02em' : '0.05em', color: 'var(--text-muted)', fontWeight: 700, whiteSpace: 'nowrap' }}>
              {index < 3 ? `${index + 1} ` : ''}
              {STEP_NAMES[s.key]}
            </span>
            <span style={{ display: 'block', fontSize: '1.05rem', fontVariantNumeric: 'tabular-nums', minHeight: '1.4em' }}>{ready ? <WorkedOutValue>{s.count.toLocaleString('en-US')}</WorkedOutValue> : <span style={{ color: 'var(--text-muted)' }}>…</span>}</span>
            {!isMobile && <span style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-600)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.unit}</span>}
          </Link>
        )
      })}
    </nav>
  )
}
