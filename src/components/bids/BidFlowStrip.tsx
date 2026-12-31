import type { CSSProperties } from 'react'
import { bidFlowSummary, type BidFlow, type BidFlowDoor, type BidFlowPhase, type BidFlowStep } from '../../lib/bids/bidFlow'

/**
 * The estimating poster drawn on a bid (v2.3200). Four sizes:
 * - `inline` (v2.3241) — one line beside the bid's title on the workflow tabs: the
 *   hairline ticks, the summary, the review stamp, a chevron; unfolds to `full`.
 * - `full` — the labeled strip with its doors (the Bid Board's expanded row; the
 *   inline variant unfolded).
 * - `compact` — twelve dots on the Bid Board row where the jump icons sit.
 * - `hairline` — the ticks alone under a row's jump icons.
 * Both read one `BidFlow` from `deriveBidFlow`, so they cannot disagree.
 * Colour is never the only channel: every node carries its number or a ✓,
 * a dashed ring means untracked, and the tooltip names the proxy.
 */

type Props = {
  flow: BidFlow
  variant: 'full' | 'compact' | 'hairline' | 'inline'
  /** `inline` only: is the full strip unfolded (the caller renders it with `hideHeader`)? */
  expanded?: boolean
  onToggleExpanded?: () => void
  /** `full` only: skip the "Where this bid is" header row — the inline pill already said it. */
  hideHeader?: boolean
  /** `full` only: leave out the phase names above the nodes, so the unfolded steps take one row less (Counts, v2.9860). */
  hidePhases?: boolean
  /** `inline` only: the ticks sit beside the words, so the pill is one line tall and fits the title's own line (Counts, v2.9860). */
  pillOneLine?: boolean
  /** Open a step's door. Return false (or omit) to render the step without a button. */
  onOpenDoor?: (door: BidFlowDoor, step: BidFlowStep) => void
  canOpenDoor?: (door: BidFlowDoor) => boolean
  bidLabel?: string
  /** The Review step's stamp, once there is one: caption under the node and the tooltip's text. */
  reviewStamp?: { label: string | null; tooltip: string | null } | null
}

const DONE = 'var(--text-green-700, #15803d)'
const NEXT = 'var(--text-blue-500, #3b82f6)'
const TODO = 'var(--border-strong)'
/** Fills under white words, deep in both themes where the tokens above turn pale in dark (v2.6190). */
const DONE_FILL = '#15803d'
const NEXT_PRESS = '#2563eb'

function nodeColors(step: BidFlowStep, decided: boolean): { border: string; bg: string; fg: string; dash: boolean; ring: boolean } {
  switch (step.state) {
    case 'done':
      return { border: DONE_FILL, bg: DONE_FILL, fg: '#fff', dash: false, ring: false }
    case 'next':
      return { border: NEXT, bg: 'var(--surface)', fg: NEXT, dash: false, ring: !decided }
    case 'untracked':
      return { border: 'var(--border)', bg: 'var(--bg-subtle)', fg: 'var(--text-faint)', dash: true, ring: false }
    case 'loading':
      return { border: 'var(--border)', bg: 'var(--bg-muted)', fg: 'transparent', dash: false, ring: false }
    default:
      return { border: TODO, bg: 'var(--surface)', fg: 'var(--text-muted)', dash: false, ring: false }
  }
}

function stateWord(step: BidFlowStep): string {
  switch (step.state) {
    case 'done':
      return 'done'
    case 'next':
      return 'next up'
    case 'untracked':
      return 'not tracked in the app'
    case 'loading':
      return 'reading…'
    default:
      return 'not yet'
  }
}

function tooltip(step: BidFlowStep): string {
  return `${step.n}. ${step.poster} — ${stateWord(step)}. Reads: ${step.proxy}.`
}

/** Phase gaps on the compact strip follow the poster's own order (Intake appears twice). */
function phaseBreakAfter(steps: BidFlowStep[], i: number): boolean {
  const cur = steps[i]
  const nxt = steps[i + 1]
  return !!cur && !!nxt && cur.phase !== nxt.phase
}

export function BidFlowStrip({ flow, variant, onOpenDoor, canOpenDoor, bidLabel, reviewStamp, expanded = false, onToggleExpanded, hideHeader = false, hidePhases = false, pillOneLine = false }: Props) {
  const ariaLabel = `Bid flow${bidLabel ? ` for ${bidLabel}` : ''}: ${bidFlowSummary(flow)}`
  const openable = (door: BidFlowDoor) => door != null && !!onOpenDoor && (canOpenDoor ? canOpenDoor(door) : true)

  if (variant === 'hairline') {
    const segBg: Record<string, string> = { done: DONE, next: NEXT, todo: TODO, loading: 'var(--bg-muted)', untracked: 'transparent' }
    return (
      <span
        role="img"
        aria-label={ariaLabel}
        title={ariaLabel}
        style={{ display: 'flex', gap: 2, height: 3, marginTop: 1, width: '100%' }}
      >
        {/* Ten equal ticks, one per step, one gap width throughout — the wider
            phase-break gaps (v2.3206) made seven of the nine gaps different from
            the other two, and the bar read as unevenly spaced (v2.3211). The
            phases live on the full strip's labels, not here. */}
        {flow.steps.map((step) => (
          <span
            key={step.key}
            style={{
              flex: 1,
              borderRadius: 2,
              background: segBg[step.state],
              border: step.state === 'untracked' ? '1px dashed var(--border)' : undefined,
              boxSizing: 'border-box',
            }}
          />
        ))}
      </span>
    )
  }

  if (variant === 'compact') {
    return (
      <span
        role="img"
        aria-label={ariaLabel}
        title={ariaLabel}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 3, verticalAlign: 'middle' }}
      >
        {flow.steps.map((step, i) => {
          const c = nodeColors(step, flow.decided)
          const dotStyle: CSSProperties = {
            width: 11,
            height: 11,
            borderRadius: '50%',
            boxSizing: 'border-box',
            border: `2px ${c.dash ? 'dashed' : 'solid'} ${c.border}`,
            background: c.bg,
            boxShadow: c.ring ? `0 0 0 2px color-mix(in srgb, ${NEXT} 25%, transparent)` : undefined,
            padding: 0,
            display: 'inline-block',
            cursor: openable(step.door) ? 'pointer' : 'default',
            marginRight: phaseBreakAfter(flow.steps, i) ? 4 : 0,
          }
          const t = tooltip(step)
          return openable(step.door) ? (
            <button
              data-bid-action={`Flow/${step.key}`} key={step.key}
              type="button"
              title={t}
              aria-label={t}
              onClick={(e) => {
                e.stopPropagation()
                onOpenDoor?.(step.door, step)
              }}
              style={dotStyle}
            />
          ) : (
            <span key={step.key} title={t} style={dotStyle} />
          )
        })}
      </span>
    )
  }

  // ---- full (and inline, unfolded) ----
  const phases: Array<{ phase: BidFlowPhase; from: number; to: number }> = []
  flow.steps.forEach((s, i) => {
    const last = phases[phases.length - 1]
    if (last && last.phase === s.phase && last.to === i - 1) last.to = i
    else phases.push({ phase: s.phase, from: i, to: i })
  })
  const currentPhase = flow.next?.phase ?? null

  const inline = variant === 'inline'
  const bare = inline || hideHeader
  const full = (
    <div
      role="group"
      aria-label={ariaLabel}
      style={{
        // Unfolded above a workflow tab's title the steps sit straight on the bid's card: no box of
        // their own (the card already frames them), so the top of the tab stays short.
        border: bare ? 0 : '1px solid var(--border)',
        borderRadius: 8,
        background: bare ? 'transparent' : 'var(--surface)',
        padding: bare ? '0 0 0.2rem' : '0.6rem 0.9rem 0.75rem',
        marginBottom: bare ? '0.6rem' : '1rem',
        overflowX: 'auto',
      }}
    >
      {bare ? null : (
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-strong)' }}>
          Where this bid is <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>· {bidFlowSummary(flow)}</span>
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.72rem', color: 'var(--text-faint)' }}>
          {flow.untrackedCount > 0 ? <span>{flow.untrackedCount} step not tracked in the app</span> : null}
          {(() => {
            const review = flow.steps.find((s) => s.key === 'review')
            if (!review || review.state === 'untracked' || !openable('review')) return null
            const stamped = review.state === 'done'
            return (
              <button
                type="button"
                data-bid-action="Flow/mark-reviewed" onClick={() => onOpenDoor?.('review', review)}
                title={stamped ? (reviewStamp?.tooltip ?? 'Reviewed. Click to review again.') : 'Mark this bid reviewed — who, when, and your notes'}
                style={{
                  font: 'inherit',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  padding: '0.25rem 0.65rem',
                  borderRadius: 6,
                  cursor: 'pointer',
                  border: stamped ? '1px solid var(--border)' : `1px solid ${NEXT_PRESS}`,
                  background: stamped ? 'var(--surface)' : NEXT_PRESS,
                  color: stamped ? 'var(--text-muted)' : '#fff',
                }}
              >
                {stamped ? `Reviewed ${reviewStamp?.label ?? ''} · Review again`.replace('  ', ' ') : 'Record my review of this bid'}
              </button>
            )
          })()}
        </span>
      </div>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${flow.steps.length}, minmax(58px, 1fr))`,
          minWidth: flow.steps.length * 62,
          maxWidth: flow.steps.length * 88,
          // v2.3278: the unfolded drawer under the title row centers its steps in the card (the
          // header-bearing full strip stays left-aligned under its "Where this bid is" line).
          ...(hideHeader ? { marginLeft: 'auto', marginRight: 'auto' } : {}),
        }}
      >
        {hidePhases ? null : phases.map((p) => (
          <div
            key={`${p.phase}-${p.from}`}
            style={{
              gridColumn: `${p.from + 1} / ${p.to + 2}`,
              gridRow: 1,
              margin: '0 3px',
              padding: '0 0.3rem 0.1rem',
              borderBottom: `1px solid ${currentPhase === p.phase && !flow.decided ? NEXT : 'var(--border)'}`,
              fontSize: '0.62rem',
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              fontWeight: 600,
              textAlign: 'center',
              color: currentPhase === p.phase && !flow.decided ? NEXT : 'var(--text-faint)',
            }}
          >
            {p.phase}
          </div>
        ))}
        {flow.steps.map((step, i) => {
          const c = nodeColors(step, flow.decided)
          const prevDone = i > 0 && flow.steps[i - 1]?.state === 'done'
          const lineLeft = i === 0 ? 'transparent' : prevDone && (step.state === 'done' || step.state === 'next') ? DONE : TODO
          const lineRight = i === flow.steps.length - 1 ? 'transparent' : step.state === 'done' ? DONE : TODO
          const isReview = step.key === 'review'
          // An untracked Review (no columns on the row yet) has no door: nothing to write to.
          // An untracked Job accounts step (a surface that does not read the strips, or no job yet) has nothing to open either.
          const stepOpenable = openable(step.door) && !(isReview && step.state === 'untracked') && !(step.key === 'accounts' && step.state === 'untracked')
          const t = isReview && step.state === 'done' && reviewStamp?.tooltip ? `${step.n}. ${reviewStamp.tooltip}` : isReview && stepOpenable ? `${tooltip(step)} Click to mark reviewed.` : tooltip(step)
          const caption = isReview && step.state === 'done' ? reviewStamp?.label ?? null : step.detail ?? null
          const inner = (
            <>
              <span style={{ position: 'relative', width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', height: 24 }}>
                <span style={{ position: 'absolute', left: 0, right: '50%', top: 11, height: 2, background: lineLeft }} />
                <span style={{ position: 'absolute', left: '50%', right: 0, top: 11, height: 2, background: lineRight }} />
                <span
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    boxSizing: 'border-box',
                    border: `2px ${c.dash ? 'dashed' : 'solid'} ${c.border}`,
                    background: c.bg,
                    color: c.fg,
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    display: 'grid',
                    placeItems: 'center',
                    fontVariantNumeric: 'tabular-nums',
                    boxShadow: c.ring ? `0 0 0 4px color-mix(in srgb, ${NEXT} 18%, transparent)` : undefined,
                  }}
                >
                  {step.state === 'done' ? '✓' : step.n}
                </span>
              </span>
              <span
                style={{
                  fontSize: '0.7rem',
                  lineHeight: 1.15,
                  textAlign: 'center',
                  color: step.state === 'next' ? 'var(--text-strong)' : step.state === 'untracked' ? 'var(--text-faint)' : 'var(--text-muted)',
                  fontWeight: step.state === 'next' ? 600 : 400,
                  textWrap: 'balance',
                }}
              >
                {step.key === 'rfq' ? 'Request supplier prices (RFQ)'
                    : step.key === 'tooling' ? 'Check the Count Tooling link'
                    : step.key === 'count' ? 'Enter fixture counts'
                    : step.key === 'filed' ? 'Save a copy of the bid PDF'
                    : step.label}
              </span>
              {caption ? (
                <span style={{ fontSize: '0.62rem', lineHeight: 1.1, textAlign: 'center', color: 'var(--text-faint)', maxWidth: '9ch', textWrap: 'balance' }}>{caption}</span>
              ) : null}
            </>
          )
          const cell: CSSProperties = {
            gridColumn: i + 1,
            gridRow: hidePhases ? 1 : 2,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
            padding: '0.35rem 0.1rem 0.2rem',
            border: 0,
            background: 'transparent',
            font: 'inherit',
            color: 'inherit',
            borderRadius: 6,
            cursor: stepOpenable ? 'pointer' : 'default',
          }
          return stepOpenable ? (
            <button data-bid-action={`Flow/${step.key}`} key={step.key} type="button" title={t} aria-label={t} onClick={() => onOpenDoor?.(step.door, step)} style={cell}>
              {inner}
            </button>
          ) : (
            <div key={step.key} title={t} style={cell}>
              {inner}
            </div>
          )
        })}
      </div>
    </div>
  )
  if (!inline) return full

  // ---- inline: the pill beside the title; the caller renders the full strip (hideHeader) when unfolded ----
  const review = flow.steps.find((st) => st.key === 'review')
  const reviewOpenable = !!review && review.state !== 'untracked' && openable('review')
  const reviewStamped = review?.state === 'done'
  const segBg: Record<string, string> = { done: DONE, next: NEXT, todo: TODO, loading: 'var(--bg-muted)', untracked: 'transparent' }
  const summary = bidFlowSummary(flow)
  return (
    <>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap', minWidth: 0 }}>
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={`${ariaLabel}. ${expanded ? 'Fold the flow strip' : 'Unfold the flow strip'}`}
          title={`${summary}${flow.next && !flow.decided ? '' : ''} — click for the full flow`}
          onClick={onToggleExpanded}
          // v2.3278 (owner): the ticks sit on their own line ABOVE the words, spanning the pill, not beside them.
          // fontFamily, not the `font` shorthand: the shorthand plus a longhand resets on re-render (the v2.770 pill bug).
          style={{
            display: 'inline-flex',
            flexDirection: pillOneLine ? 'row' : 'column',
            alignItems: pillOneLine ? 'center' : 'stretch',
            gap: pillOneLine ? '0.5rem' : '0.22rem',
            fontFamily: 'inherit',
            fontSize: '0.78rem',
            lineHeight: 1.2,
            color: 'var(--text-muted)',
            padding: pillOneLine ? '0.26rem 0.7rem' : '0.3rem 0.65rem 0.28rem',
            borderRadius: pillOneLine ? 999 : 10,
            border: `1px solid ${expanded ? NEXT : 'var(--border)'}`,
            background: 'var(--surface)',
            cursor: onToggleExpanded ? 'pointer' : 'default',
            whiteSpace: 'nowrap',
          }}
        >
          <span aria-hidden style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
            {flow.steps.map((step) => (
              <span
                key={step.key}
                title={tooltip(step)}
                style={{ display: 'block', flex: pillOneLine ? '0 0 10px' : 1, minWidth: 10, height: 5, borderRadius: 2, background: segBg[step.state], border: step.state === 'untracked' ? '1px dashed var(--border)' : undefined, boxSizing: 'border-box' }}
              />
            ))}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
            <span>{summary}</span>
            {reviewStamped && reviewStamp?.label ? <span style={{ color: 'var(--text-faint)' }}>· {reviewStamp.label}</span> : null}
            <span aria-hidden style={{ fontSize: '0.65rem', color: 'var(--text-faint)' }}>{expanded ? '▴' : '▾'}</span>
          </span>
        </button>
        {review && reviewOpenable && !reviewStamped && !flow.decided ? (
          <button
            type="button"
            data-bid-action="Flow/mark-reviewed" onClick={() => onOpenDoor?.('review', review)}
            title="Mark this bid reviewed — who, when, and your notes"
            style={{ fontFamily: 'inherit', fontSize: '0.74rem', fontWeight: 600, padding: '0.2rem 0.6rem', borderRadius: 999, cursor: 'pointer', border: `1px solid ${NEXT_PRESS}`, background: NEXT_PRESS, color: '#fff', whiteSpace: 'nowrap' }}
          >
            Record my review of this bid
          </button>
        ) : null}
      </span>
    </>
  )
}
