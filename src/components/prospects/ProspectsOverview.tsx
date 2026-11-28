/**
 * Prospects → Overview (punch list #450): the landing page. Three funnels, Jobs, Hires and Subs, each the same four
 * steps with a count, what the step is for, and a press that opens it. A band over each funnel is tall where there
 * are many and thin where there are few, and the pill on a slope is how many go in for each one that comes through.
 *
 * The words, the ratio and the Next line are `lib/prospects/funnelOverview.ts`'s; the reads are `funnelOverviewIo.ts`'s,
 * one for each door the viewer holds, each on its own so a slow one holds nothing back. A step behind a door the
 * viewer does not hold is words alone, never a dead press.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../EmptyState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { emptyWordsWithPress } from '../../lib/emptyWords'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import {
  OVERVIEW_INTRO,
  STEP_NAMES,
  bandShare,
  buildOverview,
  isNextStep,
  throughRatio,
  weekParts,
  type FunnelKey,
  type OverviewCounts,
  type OverviewDoors,
  type OverviewFunnel,
  type OverviewPart,
  type OverviewStep,
} from '../../lib/prospects/funnelOverview'
import { loadDeckCounts, loadHiringCounts, loadPermitCounts, loadRollCounts } from '../../lib/prospects/funnelOverviewIo'

/** Each funnel's band has a colour of its own. They are marks, not words, so they stay literal in both themes. */
const BAND: Record<FunnelKey, string> = { jobs: '#93c5fd', hires: '#c4b5fd', subs: '#5eead4' }
const BAND_HEIGHT = 44
const GAP = 14
/** How much of a step's column its block of the band takes; the slope to the next block takes the rest. */
const BLOCK_SHARE = 0.6

const NO_COUNTS: OverviewCounts = { permits: null, deck: null, subs: null, week: null, roll: null, hiring: null }

const card: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '12px 14px', marginBottom: 12 }
const bucketHeading: CSSProperties = { fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', fontWeight: 700, margin: '16px 0 6px' }
const stepName: CSSProperties = { fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5 }
const stepMark: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: '50%', background: 'var(--bg-muted)', color: 'var(--text-700)', fontSize: '0.6875rem' }
const quiet: CSSProperties = { color: 'var(--text-600)', fontSize: '0.875rem' }

function pressStyle(main: boolean, isMobile: boolean): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: isMobile ? 44 : 36,
    padding: '6px 12px',
    borderRadius: 6,
    fontFamily: 'inherit',
    fontSize: '0.875rem',
    fontWeight: 600,
    textDecoration: 'none',
    border: main ? '1px solid #2563eb' : '1px solid var(--border-strong)',
    backgroundColor: main ? '#2563eb' : 'var(--surface)',
    color: main ? 'white' : 'var(--text-700)',
    alignSelf: isMobile ? 'stretch' : 'flex-start',
    marginTop: 'auto',
  }
}

const ratioPill = (none: boolean): CSSProperties => ({
  position: 'absolute',
  transform: 'translate(-50%, -50%)',
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 999,
  padding: '0 7px',
  fontSize: '0.75rem',
  lineHeight: 1.5,
  fontWeight: none ? 400 : 700,
  color: none ? 'var(--text-muted)' : 'var(--text-strong)',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
  zIndex: 1,
})

type PartState = { reading: boolean; failure: OfflineRecoveryLastError | null }
type Parts = Record<OverviewPart, PartState>
const IDLE: PartState = { reading: false, failure: null }

/** The ratio between two steps the viewer may both read, once both are read. */
function ratioBetween(a: OverviewStep, b: OverviewStep, ready: (s: OverviewStep) => boolean) {
  return a.open && b.open && ready(a) && ready(b) ? throughRatio(a.count, b.count) : null
}

function StepBox({ funnel, step, index, isMobile, ready, failed, ratio }: { funnel: OverviewFunnel; step: OverviewStep; index: number; isMobile: boolean; ready: boolean; failed: boolean; ratio: ReturnType<typeof throughRatio> }) {
  const max = Math.max(...funnel.steps.map((s) => (s.open ? s.count : 0)))
  const barWidth = step.open && ready ? Math.max(4, Math.round(bandShare(step.count, max) * 44)) : 4
  const body = !step.open ? (
    <div style={{ ...quiet, color: 'var(--text-muted)', marginTop: 6 }}>{step.closedWords}</div>
  ) : failed ? (
    <div style={{ ...quiet, color: 'var(--text-muted)', marginTop: 6 }}>This part was not read.</div>
  ) : !ready ? (
    <div style={{ ...quiet, color: 'var(--text-muted)', marginTop: 6 }} aria-busy="true">
      Reading…
    </div>
  ) : (
    <>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
        <span style={{ fontSize: '1.7rem', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
          <WorkedOutValue>{step.count.toLocaleString('en-US')}</WorkedOutValue>
        </span>
        <span style={quiet}>{step.unit}</span>
      </div>
      {step.empty ? (
        <div style={{ background: 'var(--bg-subtle)', border: '1px dashed var(--border-strong)', borderRadius: 6, margin: '4px 0 8px', textAlign: 'left' }}>
          <EmptyState compact {...emptyWordsWithPress(step.empty, { to: step.press?.to ?? '/prospects' })} />
        </div>
      ) : (
        <div style={{ ...quiet, margin: '3px 0 6px' }}>{step.line}</div>
      )}
      {step.facts.length > 0 && (
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-600)', margin: '0 0 8px' }}>
          {step.facts.map((f) => (
            <div key={f.words} style={{ display: 'flex', gap: 6 }}>
              <span style={{ minWidth: '2.6em', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                <WorkedOutValue>{f.value}</WorkedOutValue>
              </span>
              <span>{f.words}</span>
            </div>
          ))}
        </div>
      )}
      {step.press && (
        <Link to={step.press.to} style={pressStyle(isNextStep(funnel, step.key), isMobile)}>
          {step.press.label}
        </Link>
      )}
      {step.then ? (
        <div
          style={{
            fontSize: '0.78rem',
            color: step.thenGap ? 'var(--text-amber-800)' : 'var(--text-muted)',
            marginTop: 7,
            paddingTop: 6,
            borderTop: step.thenGap ? '1px dashed #d97706' : '1px dashed var(--border)',
            minHeight: isMobile ? undefined : '3.8em',
          }}
        >
          <ValueSentence text={step.then} />
        </div>
      ) : isMobile ? null : (
        <div style={{ fontSize: '0.78rem', marginTop: 7, paddingTop: 6, borderTop: '1px solid transparent', minHeight: '3.8em' }} aria-hidden="true" />
      )}
    </>
  )
  if (isMobile) {
    return (
      <li data-step={step.key} style={{ position: 'relative', display: 'grid', gridTemplateColumns: '46px minmax(0, 1fr)', columnGap: 10, padding: '10px 0', borderTop: index === 0 ? 'none' : '1px solid var(--border)', listStyle: 'none' }}>
        {ratio && <span data-through style={{ ...ratioPill(ratio.kind === 'none'), top: 0, left: 23 }}>{ratio.text}</span>}
        <div style={{ display: 'flex', justifyContent: 'center' }} aria-hidden="true">
          <span style={{ display: 'block', width: barWidth, borderRadius: 3, background: step.open ? BAND[funnel.key] : 'var(--border)' }} />
        </div>
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div style={stepName}>
            <span style={stepMark}>{index < 3 ? index + 1 : '✓'}</span>
            {STEP_NAMES[step.key]}
          </div>
          {body}
        </div>
      </li>
    )
  }
  return (
    <li data-step={step.key} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', listStyle: 'none' }}>
      <div style={stepName}>
        <span style={stepMark}>{index < 3 ? index + 1 : '✓'}</span>
        {STEP_NAMES[step.key]}
      </div>
      {body}
    </li>
  )
}

/** The band at a desk: a block over each step, a slope to the next, and the ratio floating on the slope. */
function Band({ funnel, ready }: { funnel: OverviewFunnel; ready: (s: OverviewStep) => boolean }) {
  const shown = funnel.steps.map((s) => s.open && ready(s))
  const max = Math.max(...funnel.steps.map((s, i) => (shown[i] ? s.count : 0)))
  const heights = funnel.steps.map((s, i) => (shown[i] ? Math.max(3, bandShare(s.count, max) * (BAND_HEIGHT - 4)) : 0))
  const pct = (h: number, top: boolean) => `${(((BAND_HEIGHT - h) / 2 + (top ? 0 : h)) / BAND_HEIGHT) * 100}%`
  return (
    <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', columnGap: GAP, height: BAND_HEIGHT, margin: '4px 0 2px' }}>
      {funnel.steps.map((s, i) => {
        const next = funnel.steps[i + 1]
        const h = heights[i] ?? 0
        const h2 = heights[i + 1] ?? 0
        const joined = shown[i] && next != null && shown[i + 1]
        const ratio = next ? ratioBetween(s, next, ready) : null
        return (
          <div key={s.key} style={{ position: 'relative', height: BAND_HEIGHT }}>
            {shown[i] && <div style={{ position: 'absolute', left: 0, width: `${BLOCK_SHARE * 100}%`, top: pct(h, true), height: h, background: BAND[funnel.key] }} />}
            {joined && (
              <div
                style={{
                  position: 'absolute',
                  left: `${BLOCK_SHARE * 100}%`,
                  right: -GAP,
                  top: 0,
                  bottom: 0,
                  background: BAND[funnel.key],
                  opacity: 0.45,
                  clipPath: `polygon(0 ${pct(h, true)}, 100% ${pct(h2, true)}, 100% ${pct(h2, false)}, 0 ${pct(h, false)})`,
                }}
              />
            )}
            {ratio && (
              <span data-through style={{ ...ratioPill(ratio.kind === 'none'), top: '50%', left: `calc(${(BLOCK_SHARE + (1 - BLOCK_SHARE) / 2) * 100}% + ${GAP / 2}px)` }}>
                {ratio.text}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function FunnelCard({ funnel, isMobile, parts, onRetry }: { funnel: OverviewFunnel; isMobile: boolean; parts: Parts; onRetry: (part: OverviewPart) => void }) {
  const ready = (s: OverviewStep) => !parts[s.part].reading && !parts[s.part].failure
  const failedParts = [...new Set(funnel.steps.filter((s) => s.open && parts[s.part].failure).map((s) => s.part))]
  const allRead = funnel.steps.every((s) => !s.open || ready(s))
  return (
    <section aria-label={funnel.name} data-funnel={funnel.key} style={card}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
        <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-strong)' }}>{funnel.name}</h2>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>{funnel.sub}</span>
        {allRead && funnel.alive && (
          <span
            style={{
              marginLeft: 'auto',
              fontSize: '0.8125rem',
              color: funnel.alive.stale ? 'var(--text-amber-800)' : 'var(--text-muted)',
              background: funnel.alive.stale ? 'var(--bg-amber-100)' : undefined,
              padding: funnel.alive.stale ? '1px 8px' : undefined,
              borderRadius: 999,
            }}
          >
            {funnel.alive.words} <WorkedOutValue>{funnel.alive.day}</WorkedOutValue>
          </span>
        )}
      </div>
      {failedParts.map((part) => (
        <OfflineRetryPanel key={part} failure={parts[part].failure} onRetry={() => onRetry(part)} surface={`prospects-overview-${part}`} idempotent busy={parts[part].reading} style={{ margin: '6px 0' }} />
      ))}
      {!isMobile && <Band funnel={funnel} ready={ready} />}
      <ol style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(4, minmax(0, 1fr))', columnGap: GAP, margin: 0, padding: 0 }}>
        {funnel.steps.map((s, i) => {
          const before = funnel.steps[i - 1]
          return (
            <StepBox
              key={s.key}
              funnel={funnel}
              step={s}
              index={i}
              isMobile={isMobile}
              ready={ready(s)}
              failed={!!parts[s.part].failure}
              ratio={isMobile && before ? ratioBetween(before, s, ready) : null}
            />
          )
        })}
      </ol>
      {allRead && funnel.next && (
        <div data-next style={{ marginTop: 10, padding: '8px 10px', background: 'var(--bg-blue-tint)', borderRadius: 6, fontSize: '0.9rem', color: 'var(--text-700)' }}>
          <b style={{ color: 'var(--text-strong)' }}>Next:</b>
          <ValueSentence text={funnel.next.words.replace(/^Next:/, '')} />
        </div>
      )}
    </section>
  )
}

export function ProspectsOverview({ doors, hideZz, isMobile }: { doors: OverviewDoors; hideZz: boolean; isMobile: boolean }) {
  const [counts, setCounts] = useState<OverviewCounts>(NO_COUNTS)
  const [parts, setParts] = useState<Parts>({ permits: IDLE, deck: IDLE, roll: IDLE, hiring: IDLE })
  // A read that answers after the page has gone, or after a newer read of its part began, writes nothing.
  const runs = useRef<Record<OverviewPart, number>>({ permits: 0, deck: 0, roll: 0, hiring: 0 })
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const read = useCallback(
    async (part: OverviewPart) => {
      const run = ++runs.current[part]
      setParts((p) => ({ ...p, [part]: { reading: true, failure: null } }))
      try {
        let patch: Partial<OverviewCounts>
        if (part === 'permits') patch = { permits: await loadPermitCounts() }
        else if (part === 'deck') patch = await loadDeckCounts({ hideZz, nowMs: Date.now() })
        else if (part === 'roll') patch = { roll: await loadRollCounts() }
        else patch = { hiring: await loadHiringCounts() }
        if (!alive.current || runs.current[part] !== run) return
        setCounts((c) => ({ ...c, ...patch }))
        setParts((p) => ({ ...p, [part]: IDLE }))
      } catch (e) {
        if (!alive.current || runs.current[part] !== run) return
        setParts((p) => ({ ...p, [part]: { reading: false, failure: recoveryFailureFromError(e, 'This part of Prospects could not be read.') } }))
      }
    },
    [hideZz],
  )

  useEffect(() => {
    if (doors.permits) void read('permits')
    if (doors.deck) void read('deck')
    if (doors.roll) void read('roll')
    if (doors.hiring) void read('hiring')
  }, [doors.permits, doors.deck, doors.roll, doors.hiring, read])

  // A part with nothing read yet reads as still on its way, so no step ever draws a count the page does not hold.
  const shownParts: Parts = useMemo(() => {
    const held: Record<OverviewPart, boolean> = { permits: counts.permits != null, deck: counts.deck != null, roll: counts.roll != null, hiring: counts.hiring != null }
    const out = { ...parts }
    for (const part of Object.keys(held) as OverviewPart[]) {
      if (!held[part] && !out[part].failure) out[part] = { reading: true, failure: null }
    }
    return out
  }, [parts, counts])

  const page = useMemo(() => buildOverview(counts, doors, Date.now()), [counts, doors])

  return (
    <div data-prospects-overview>
      <p style={{ color: 'var(--text-600)', margin: '0 0 12px' }}>{OVERVIEW_INTRO}</p>
      {page.buckets.map((bucket) => (
        <div key={bucket.heading}>
          <div style={bucketHeading}>{bucket.heading}</div>
          {bucket.funnels.map((funnel) => (
            <FunnelCard key={funnel.key} funnel={funnel} isMobile={isMobile} parts={shownParts} onRetry={(part) => void read(part)} />
          ))}
        </div>
      ))}
      {page.week && (
        <div data-week style={{ ...card, display: 'flex', gap: '8px 26px', flexWrap: 'wrap', alignItems: 'baseline', fontSize: '0.9rem', padding: '10px 14px' }}>
          <span style={{ color: 'var(--text-muted)' }}>This week</span>
          {weekParts(page.week).map((words) => (
            <span key={words}>
              <ValueSentence text={words} />
            </span>
          ))}
          {page.report && (
            <Link to={page.report.to} style={{ color: 'var(--text-link)', textDecoration: 'none', minHeight: isMobile ? 44 : undefined, display: 'inline-flex', alignItems: 'center' }}>
              {page.report.label}
            </Link>
          )}
        </div>
      )}
      {page.hint && <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: '10px 2px 0' }}>{page.hint}</p>}
    </div>
  )
}
