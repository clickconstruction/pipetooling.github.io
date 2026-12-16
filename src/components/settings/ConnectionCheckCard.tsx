/**
 * Settings → Advanced → Fix app: **Check my connection** (v2.9273).
 *
 * One press times the site, the API, a small read and the Bid Board's read from the person's own browser, three tries
 * each, and says in one sentence whether the slow part is their connection or the app's own reads. **Copy the report**
 * puts the plain lines on the clipboard. Nothing is kept and nothing is sent. The words and the sums are
 * `lib/connectionCheck.ts`; the timings are `lib/connectionCheckIo.ts`.
 */
import { useEffect, useRef, useState } from 'react'
import { canOpenBids } from '../../lib/bids/bidsTabAccess'
import {
  CHECK_AGAIN_LABEL,
  CHECK_COPIED_WORDS,
  CHECK_COPY_FAILED_WORDS,
  CHECK_COPY_LABEL,
  CHECK_LEAD_WORDS,
  CHECK_LINE_HINTS,
  CHECK_LINE_LABELS,
  CHECK_PRESS_LABEL,
  CHECK_SPEED_WORDS,
  CHECK_TRIES,
  checkVerdict,
  factLines,
  lineSlowestWords,
  lineSpeed,
  lineTimeWords,
  progressWords,
  reportText,
  type CheckFacts,
  type CheckLine,
} from '../../lib/connectionCheck'
import { checkFactsNow, runConnectionCheck } from '../../lib/connectionCheckIo'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

type Copied = 'no' | 'yes' | 'failed'

export default function ConnectionCheckCard({ userId, role }: { userId: string | null; role: string | null }) {
  const [running, setRunning] = useState<string | null>(null)
  const [lines, setLines] = useState<ReadonlyArray<CheckLine>>([])
  const [facts, setFacts] = useState<CheckFacts | null>(null)
  const [copied, setCopied] = useState<Copied>('no')
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const withBidBoard = canOpenBids(role as Parameters<typeof canOpenBids>[0])
  const dead = !userId || running != null

  async function run() {
    if (!userId || running != null) return
    setCopied('no')
    setLines([])
    setFacts(null)
    setRunning('Checking…')
    const done = await runConnectionCheck({
      userId,
      withBidBoard,
      onStart: (key, keys) => {
        if (alive.current) setRunning(progressWords(key, keys))
      },
      onLine: (soFar) => {
        if (alive.current) setLines(soFar)
      },
      alive: () => alive.current,
    })
    if (!alive.current) return
    setLines(done)
    setFacts(checkFactsNow(role))
    setRunning(null)
  }

  async function copy() {
    if (!facts) return
    try {
      await navigator.clipboard.writeText(reportText(lines, facts))
      setCopied('yes')
    } catch {
      setCopied('failed')
    }
  }

  const finished = facts != null && running == null
  const verdict = finished ? checkVerdict(lines) : null

  return (
    <div id="settings-connection-check" style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
      <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{CHECK_LEAD_WORDS}</p>
      <button
        type="button"
        onClick={() => void run()}
        disabled={dead}
        style={{
          minHeight: 44,
          padding: '0.5rem 1rem',
          border: 'none',
          borderRadius: 6,
          fontFamily: 'inherit',
          fontSize: '0.9375rem',
          fontWeight: 600,
          cursor: dead ? 'default' : 'pointer',
          background: dead ? DEAD_PRESS_FILL : '#2563eb',
          color: dead ? DEAD_PRESS_TEXT : '#fff',
        }}
      >
        {finished ? CHECK_AGAIN_LABEL : CHECK_PRESS_LABEL}
      </button>
      <p role="status" aria-live="polite" style={{ margin: '0.75rem 0 0 0', fontSize: '0.875rem', color: 'var(--text-muted)', minHeight: running ? undefined : 0 }}>
        {running}
      </p>

      {verdict && (
        <p data-check-verdict={verdict.kind} style={{ margin: '0.25rem 0 0.75rem 0', fontSize: '1rem', fontWeight: 600 }}>
          {verdict.words}
        </p>
      )}

      {lines.length > 0 && (
        <ValueLines>
          {lines.map((line) => {
            const speed = lineSpeed(line)
            return (
              <ValueLine key={line.key} label={<span title={CHECK_LINE_HINTS[line.key]}>{CHECK_LINE_LABELS[line.key]}</span>}>
                <WorkedOutValue tone={speed === 'fast' ? 'green' : 'red'}>{lineTimeWords(line)}</WorkedOutValue>
                {speed !== 'none' && (
                  <span style={{ color: 'var(--text-muted)' }}>
                    {' '}
                    · {CHECK_SPEED_WORDS[speed]} · {lineSlowestWords(line)}
                  </span>
                )}
              </ValueLine>
            )
          })}
        </ValueLines>
      )}

      {finished && facts && (
        <>
          <p style={{ margin: '0.5rem 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Each line is the middle of {CHECK_TRIES} tries.</p>
          <ValueLines>
            {factLines(facts).map((f) => (
              <ValueLine key={f.label} label={f.label}>
                <WorkedOutValue>{f.value}</WorkedOutValue>
              </ValueLine>
            ))}
          </ValueLines>
          <button
            type="button"
            onClick={() => void copy()}
            style={{
              marginTop: '0.75rem',
              minHeight: 44,
              padding: '0.5rem 1rem',
              border: '1px solid var(--border)',
              borderRadius: 6,
              fontFamily: 'inherit',
              fontSize: '0.9375rem',
              fontWeight: 600,
              cursor: 'pointer',
              background: 'var(--surface)',
              color: 'var(--text)',
            }}
          >
            {CHECK_COPY_LABEL}
          </button>
          {copied === 'yes' && (
            <p role="status" style={{ margin: '0.5rem 0 0 0', fontSize: '0.875rem', color: 'var(--text-green-700)' }}>
              {CHECK_COPIED_WORDS}
            </p>
          )}
          {copied === 'failed' && (
            <>
              <p role="status" style={{ margin: '0.5rem 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                {CHECK_COPY_FAILED_WORDS}
              </p>
              <textarea
                readOnly
                aria-label="The report"
                value={reportText(lines, facts)}
                rows={12}
                style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: '0.8125rem', color: 'var(--text)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.5rem' }}
              />
            </>
          )}
        </>
      )}
    </div>
  )
}
