import type { CSSProperties } from 'react'
import { ON_THIS_JOB_NOW, changesCountWords, onThisJobNowParts } from '../../lib/jobChanges/changeReceiptLines'

/**
 * The Job Mode card's one line under the job's name (punch list #494, PR 3): *On this job now · 2 changes*, with
 * **Open** at its end, which opens the job's window where each change is held until **I saw it**. The count is the
 * reader's own changes not yet seen. Cards #502, #503 and #507 write their own part on this same line, so the parts
 * are handed in and a part with nothing to say is left out. With no part the card draws no line. `more` carries the
 * other cards' parts after the changes: card #503's *1 part running low* is the first. `press` is a part's own press,
 * drawn before Open: card #502's **It's here**, which opens the arrival sheet for the loads its part counts.
 */
const line: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'center', gap: '0 0.4rem', marginTop: 4, fontSize: '0.875rem', color: 'var(--text-muted)' }
const part: CSSProperties = { fontWeight: 700, color: 'var(--text-strong)' }
const open: CSSProperties = { padding: '0.35rem 0.2rem', border: 'none', background: 'none', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-link)', cursor: 'pointer' }

export const OPEN_THE_JOB = 'Open'

export default function JobModeChangesLine({ changes, more, press, onOpen }: { changes: number; /** Other cards' parts of the line, drawn after the changes. An empty one is left out. */ more?: ReadonlyArray<string | null | undefined>; /** A part's own press, before Open. Left out or null: none. */ press?: { label: string; name: string; onPress: () => void } | null; onOpen?: (() => void) | null }) {
  const parts = onThisJobNowParts([changesCountWords(changes), ...(more ?? [])])
  if (!parts) return null
  return (
    <div style={line} data-testid="job-mode-on-this-job-now">
      <span>{ON_THIS_JOB_NOW}</span>
      {parts.map((words) => (
        <span key={words}>
          <span aria-hidden>· </span>
          <span style={part}>{words}</span>
        </span>
      ))}
      {press ? (
        <button type="button" onClick={press.onPress} style={open} aria-label={press.name} data-testid="job-mode-line-press">
          {press.label}
        </button>
      ) : null}
      {onOpen ? (
        <button type="button" onClick={onOpen} style={open} aria-label={`${OPEN_THE_JOB} this job`}>
          {OPEN_THE_JOB}
        </button>
      ) : null}
    </div>
  )
}
