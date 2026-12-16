import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { LABELS_SHOWN, bidDayMoreLabel, type BidDayBar, type BidDayLabel } from '../../lib/clock/bidDayLabels'
import type { SessionBidDay } from '../../hooks/useSessionsBidDay'

/**
 * The bids of a session's day as labels, in the place the note has always been (punch list #469,
 * to-dos/bids-on-my-time, the mock-up's section 2). One sentence that sums the session, a bar of where the bids fell
 * when the day kept its stretches, a label a bid with a press that says what was done on it, and last the note the
 * person typed. The words, the order and the bar's blocks are the kernel's (`bidDayLabels.ts`).
 *
 * On a session whose quiet time is spread over its bids (punch list #475) the bar draws the likely time too, as a
 * lighter block of the bid's colour under the blocks the app saw, and a label says both times. Quiet time the person
 * placed draws as a band of the same height at full strength, striped where they marked it as not on a bid.
 */

const muted: CSSProperties = { color: 'var(--text-muted)' }

const pressStyle: CSSProperties = {
  border: '1px solid var(--border-strong)',
  borderRadius: 7,
  background: 'var(--surface)',
  color: 'var(--text-link)',
  fontFamily: 'inherit',
  fontSize: '0.78rem',
  fontWeight: 600,
  padding: '2px 10px',
  cursor: 'pointer',
}

function labelStyle(label: BidDayLabel, on: boolean): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    border: `1px ${label.kind === 'changed' ? 'solid' : 'dashed'} var(--border-strong)`,
    borderRadius: 7,
    background: 'var(--surface)',
    color: 'inherit',
    fontFamily: 'inherit',
    fontSize: '0.78rem',
    padding: '2px 9px 2px 3px',
    cursor: 'pointer',
    textAlign: 'left',
    outline: on ? '2px solid #2563eb' : undefined,
    outlineOffset: 1,
  }
}

/** Where a bid opens: its row on the Bid Board, scrolled to and lit. */
const bidHref = (bidId: string) => `/bids?tab=bid-board&bidId=${encodeURIComponent(bidId)}`

/** How strong a likely block draws. An opened bid's seen block draws at 0.55, so the guess sits well under it. */
const LIKELY_OPACITY = 0.5
/** Quiet time the person marked as not on a bid: stripes, so it reads apart from the grey of time nobody placed. */
const SAID_NONE_FILL = 'repeating-linear-gradient(135deg, var(--text-muted) 0 2px, transparent 2px 5px)'

function DayBar({ bar }: { bar: BidDayBar }) {
  const said = bar.said.length > 0
  const spread = bar.likely.length > 0 || said
  return (
    <div style={{ marginTop: 6 }} data-bid-day-bar>
      <div
        role="img"
        aria-label={
          spread
            ? `Where the bids fell in the session. A strong block is time the app saw. A lighter block is likely time.${said ? ' A thin strong band is time placed by hand. Stripes are marked as not on a bid.' : ''} Grey is on no bid.`
            : 'Where the bids fell in the session. Grey is time the app did not see.'
        }
        style={{ position: 'relative', height: 14, borderRadius: 4, background: 'var(--bg-200)', overflow: 'hidden' }}
      >
        {bar.likely.map((b, i) => (
          <span
            key={`likely-${b.bidId}-${i}`}
            title={b.title}
            data-likely-block
            style={{ position: 'absolute', top: 4, bottom: 4, left: `${b.leftPct}%`, width: `${b.widthPct}%`, background: b.color, opacity: LIKELY_OPACITY }}
          />
        ))}
        {bar.said.map((b, i) => (
          <span
            key={`said-${b.bidId}-${i}`}
            title={b.title}
            data-said-block={b.bidId ? 'bid' : 'none'}
            style={{ position: 'absolute', top: 4, bottom: 4, left: `${b.leftPct}%`, width: `${b.widthPct}%`, background: b.color || SAID_NONE_FILL }}
          />
        ))}
        {bar.blocks.map((b, i) => (
          <span
            key={`${b.bidId}-${i}`}
            title={b.title}
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `${b.leftPct}%`,
              width: `max(2px, ${b.widthPct}%)`,
              borderRadius: 2,
              background: b.color,
              opacity: b.changed ? 1 : 0.55,
            }}
          />
        ))}
      </div>
      <div style={{ position: 'relative', height: 14, fontSize: '0.66rem', ...muted }} aria-hidden>
        {bar.ticks.map((t, i) => (
          <span
            key={`${t.pct}-${t.label}`}
            style={{
              position: 'absolute',
              top: 1,
              left: `${t.pct}%`,
              transform: i === 0 ? undefined : i === bar.ticks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
              whiteSpace: 'nowrap',
            }}
          >
            {t.label}
          </span>
        ))}
      </div>
    </div>
  )
}

export function SessionBidLabels({
  day,
  personName,
  noBidDoor = false,
  labelsOnly = false,
}: {
  day: SessionBidDay
  personName: string | null
  /** Leaves *Open the bid* out of a pressed label's box: for a window with edits a move to Bids would drop. */
  noBidDoor?: boolean
  /**
   * The labels and their press alone, with no sentence, bar or typed note (punch list #488): for the Pending window
   * of People → Hours, which is narrow and says a session's note in its own place. It draws nothing with no label.
   */
  labelsOnly?: boolean
}) {
  const [all, setAll] = useState(false)
  const [openBid, setOpenBid] = useState<string | null>(null)
  const labels = day.labels?.labels ?? []
  const shown = all ? labels : labels.slice(0, LABELS_SHOWN)
  const more = bidDayMoreLabel(labels.length, all)
  const open = shown.find((l) => l.bidId === openBid) ?? null
  const first = (personName ?? '').trim().split(/\s+/)[0] ?? ''
  if (labelsOnly && labels.length === 0) return null

  return (
    <div data-session-bid-labels>
      {day.labels ? (
        <>
          {labelsOnly ? null : (
            <div style={{ fontSize: '0.8125rem' }}>
              <ValueSentence text={day.labels.sentence} />
            </div>
          )}
          {day.labels.bar && !labelsOnly ? <DayBar bar={day.labels.bar} /> : null}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: labelsOnly ? 0 : 6 }}>
            {shown.map((l) => (
              <button
                key={l.bidId}
                type="button"
                aria-pressed={openBid === l.bidId}
                data-label-kind={l.kind}
                style={labelStyle(l, openBid === l.bidId)}
                onClick={(e) => {
                  e.stopPropagation()
                  setOpenBid((prev) => (prev === l.bidId ? null : l.bidId))
                }}
              >
                <span aria-hidden style={{ width: 6, height: 18, borderRadius: 3, flex: 'none', background: l.color }} />
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <b>{l.number}</b> {l.name}
                  {l.jobLabel ? <span style={muted}> · {l.jobLabel}</span> : null}
                  <span style={muted}>
                    {' '}
                    · {l.did}
                    {l.times ? (
                      <>
                        {' · '}
                        <ValueSentence text={l.times} />
                      </>
                    ) : l.size ? (
                      ` · ${l.size}`
                    ) : (
                      ''
                    )}
                  </span>
                </span>
              </button>
            ))}
            {more ? (
              <button
                type="button"
                style={pressStyle}
                onClick={(e) => {
                  e.stopPropagation()
                  setAll((prev) => !prev)
                }}
              >
                {more}
              </button>
            ) : null}
          </div>
          {open ? (
            <div
              style={{ marginTop: 8, border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', background: 'var(--bg-subtle)', fontSize: '0.8125rem' }}
              data-label-detail
            >
              <b>
                {open.number} · {open.name}
              </b>
              <div>
                <ValueSentence text={open.detail} />
              </div>
              {noBidDoor ? null : (
                <Link to={bidHref(open.bidId)} style={{ display: 'inline-block', marginTop: 4, fontWeight: 600, color: 'var(--text-link)' }}>
                  Open the bid ›
                </Link>
              )}
            </div>
          ) : null}
        </>
      ) : null}
      {labelsOnly ? null : day.typedNote ? (
        <div style={{ marginTop: day.labels ? 6 : 0, fontSize: '0.8125rem', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }} data-typed-note>
          <span style={muted}>{first ? `${first} wrote:` : 'Typed at clock out:'}</span> {day.typedNote}
        </div>
      ) : day.labels ? null : (
        '—'
      )}
    </div>
  )
}
