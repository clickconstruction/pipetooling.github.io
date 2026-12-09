import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ROBOT_FIRST_TIME_GUIDE, ROBOT_FIRST_TIME_LINK, ROBOT_FIRST_TIME_WORDS } from '../../lib/bids/robotFixturesNeedsYou'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import {
  CHECK_ANSWER_WORDS,
  CHECK_ANSWERS,
  CHECK_BLIND_WORDS,
  CHECK_CHECKED_CHIP,
  CHECK_COLUMNS,
  CHECK_COUNT_LABEL,
  CHECK_MISSED_ADD_LABEL,
  CHECK_MISSED_COUNT_LABEL,
  CHECK_MISSED_HEAD,
  CHECK_MISSED_NAME_LABEL,
  CHECK_MISSED_REMOVE_LABEL,
  CHECK_MISSED_WAIT_WORDS,
  CHECK_MISSED_WORDS,
  CHECK_OPEN_LABEL,
  CHECK_REASON_LABEL,
  CHECK_SET_ASIDE_REASONS,
  CHECK_TITLE,
  CHECK_WINDOW_LABEL,
  checkAnswerOf,
  checkAnswerRefusal,
  checkCostWords,
  checkFoundWords,
  checkPercent,
  checkProgressWords,
  checkReasonOf,
  checkReasonWords,
  checkRowTaken,
  checkScoreWords,
  checkSheetsWords,
  checkTakeIds,
  checkTakeLabel,
  checkTakenCount,
  checkTakenWords,
  checkTally,
  countWords,
  missedRowRefusal,
  missedRowWords,
  type CheckAnswer,
  type CheckRow,
  type MissedRow,
} from '../../lib/bids/robotFixturesCheck'
import { numberOf } from '../../lib/bids/robotFixtures'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { TWIN_VIOLET } from './twinConsoleStyles'

/**
 * The fixtures check on Counts (punch list #468, step 2, the mock-up's *The Counts step, open*): the robot's side
 * of the step, with a violet edge. Shut, it says how many fixtures the robot found, that she sees them by checking
 * them and about how long that takes, with one press. Open, one row a fixture, its name, the robot's count, the
 * sheets it is on and three answers. A bar and a line count the answers. When every row has one the line says how
 * many were right, fixed and set aside, the press takes the right and the fixed into her count, a row the robot
 * missed can be added, and the fixtures window opens. Pure over its props: the kernel is `robotFixturesCheck.ts`.
 */
export type RobotFixturesCheckProps = {
  stage: 'shut' | 'open' | 'checked'
  /** How many fixtures the robot found (`robot_progress()`), for the shut side. */
  found: number
  rows: readonly CheckRow[]
  missed: readonly MissedRow[]
  /** The rows are being read, after the press that opened the check. */
  loading?: boolean
  busy?: boolean
  /** She has not finished a check before: the shut side explains itself in three sentences, with the guide. */
  firstTime?: boolean
  error?: string | null
  onOpen: () => void
  onAnswer: (row: CheckRow, answer: CheckAnswer, count: number | null, reason: string | null) => void
  onAddMissed: (name: string, count: number) => void
  onRemoveMissed: (id: string) => void
  onTake: (rowIds: string[]) => void
  onOpenWindow: () => void
}

const SIDE: CSSProperties = { border: '1px solid var(--border)', borderLeft: `4px solid ${TWIN_VIOLET}`, borderRadius: 10, padding: '0.8rem 1rem', margin: '0 0 0.9rem', background: 'var(--surface)' }
const SMALL: CSSProperties = { fontSize: '0.8rem', color: 'var(--text-muted)' }
const CHIP: CSSProperties = { fontSize: '0.68rem', fontWeight: 700, borderRadius: 999, padding: '0.1rem 0.5rem', marginLeft: '0.5rem', verticalAlign: '2px' }
const VIOLET_PRESS: CSSProperties = { fontFamily: 'inherit', fontSize: '0.84rem', fontWeight: 600, padding: '0.45rem 0.9rem', border: 'none', borderRadius: 6, background: TWIN_VIOLET, color: '#fff', cursor: 'pointer' }
const PLAIN_PRESS: CSSProperties = { fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 600, padding: '0.35rem 0.75rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-700)', cursor: 'pointer' }
const DEAD: CSSProperties = { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }
const FIELD: CSSProperties = { fontFamily: 'inherit', fontSize: '0.8rem', padding: '0.25rem 0.4rem', border: '1px solid var(--border-strong)', borderRadius: 5, background: 'var(--surface)', color: 'var(--text-base)' }
const TH: CSSProperties = { textAlign: 'left', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', padding: '0.3rem 0.5rem', borderBottom: '1px solid var(--border)' }
const TD: CSSProperties = { padding: '0.4rem 0.5rem', borderBottom: '1px solid var(--border)', fontSize: '0.84rem', verticalAlign: 'top' }

export function RobotFixturesCheck(props: RobotFixturesCheckProps) {
  const { stage, found, rows, missed, loading = false, busy = false, error = null } = props
  // A row she pressed Wrong count or Set aside on, before the count or the reason that keeps it.
  const [draft, setDraft] = useState<Record<string, { answer: CheckAnswer; count: string }>>({})
  const [why, setWhy] = useState<Record<string, string>>({})
  const [missedName, setMissedName] = useState('')
  const [missedCount, setMissedCount] = useState('1')
  const [missedWhy, setMissedWhy] = useState<string | null>(null)

  const head = (
    <h3 style={{ margin: '0 0 0.5rem', fontSize: '0.95rem', fontWeight: 700 }}>
      {CHECK_TITLE}
      {stage === 'checked' ? <span style={{ ...CHIP, background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }} data-testid="robot-check-chip">{CHECK_CHECKED_CHIP}</span> : null}
    </h3>
  )

  if (stage === 'shut') {
    return (
      <section style={SIDE} data-testid="robot-fixtures-check" data-stage="shut" aria-label={CHECK_TITLE}>
        {head}
        <div style={{ fontSize: '0.9rem' }}><ValueSentence text={checkFoundWords(found)} /></div>
        <div style={{ ...SMALL, margin: '0.15rem 0 0.6rem' }}><ValueSentence text={checkCostWords(found)} /></div>
        <button type="button" style={{ ...VIOLET_PRESS, ...(busy ? DEAD : null) }} disabled={busy} onClick={props.onOpen} data-testid="robot-check-open">{CHECK_OPEN_LABEL}</button>
        <p style={{ ...SMALL, margin: '0.6rem 0 0' }}>{CHECK_BLIND_WORDS}</p>
        {props.firstTime ? (
          <p style={{ fontSize: '0.85rem', margin: '0.6rem 0 0', paddingTop: '0.6rem', borderTop: '1px dashed var(--border)' }} data-testid="robot-check-first-time">
            {ROBOT_FIRST_TIME_WORDS.join(' ')}{' '}
            <Link to={ROBOT_FIRST_TIME_GUIDE} style={{ color: 'var(--text-link)', whiteSpace: 'nowrap' }}>{ROBOT_FIRST_TIME_LINK}</Link>
          </p>
        ) : null}
        {error ? <p role="alert" style={{ margin: '0.5rem 0 0', fontSize: '0.8rem', color: 'var(--text-red-700)' }}>{error}</p> : null}
      </section>
    )
  }

  const tally = checkTally(rows)
  const takeIds = checkTakeIds(rows)
  const taken = checkTakenCount(rows)

  function keep(row: CheckRow, answer: CheckAnswer, count: string | null, reason: string | null) {
    const refusal = checkAnswerRefusal(row, answer, count, reason)
    setWhy((w) => ({ ...w, [row.id]: refusal ?? '' }))
    if (refusal) return
    setDraft((d) => {
      const next = { ...d }
      delete next[row.id]
      return next
    })
    props.onAnswer(row, answer, answer === 'wrong_count' ? numberOf(count) : null, answer === 'set_aside' ? reason : null)
  }

  function addMissed() {
    const refusal = missedRowRefusal(missedName, missedCount)
    setMissedWhy(refusal)
    if (refusal) return
    props.onAddMissed(missedName.trim(), numberOf(missedCount) ?? 1)
    setMissedName('')
    setMissedCount('1')
  }

  return (
    <section style={SIDE} data-testid="robot-fixtures-check" data-stage={stage} aria-label={CHECK_TITLE}>
      {head}
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={checkPercent(tally)} aria-label={CHECK_TITLE} style={{ height: 6, borderRadius: 3, background: 'var(--bg-200)', overflow: 'hidden' }}>
        <div style={{ width: `${checkPercent(tally)}%`, height: '100%', background: TWIN_VIOLET }} />
      </div>
      <div style={{ ...SMALL, margin: '0.35rem 0 0.5rem' }} data-testid="robot-check-progress">
        {loading && rows.length === 0 ? 'Reading the robot’s fixtures…' : <ValueSentence text={checkProgressWords(tally)} />}
      </div>
      {rows.length > 0 ? (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={TH}>{CHECK_COLUMNS.fixture}</th>
                <th style={{ ...TH, textAlign: 'right' }}>{CHECK_COLUMNS.robot}</th>
                <th style={TH}>{CHECK_COLUMNS.sheets}</th>
                <th style={TH}>{CHECK_COLUMNS.answer}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const saved = checkAnswerOf(row)
                const d = draft[row.id]
                const shown = d?.answer ?? saved
                const inCount = checkRowTaken(row)
                const fixedCount = saved === 'wrong_count' && row.check_count != null ? countWords(row.check_count) : null
                return (
                  <tr key={row.id} data-testid="robot-check-row" data-answer={saved ?? ''} style={{ opacity: saved && !d ? 0.85 : 1 }}>
                    <td style={TD}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', marginRight: '0.4rem' }}>{row.tag}</span>
                      {row.name}
                    </td>
                    <td style={{ ...TD, textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {fixedCount ? (
                        <>
                          <s style={{ color: 'var(--text-muted)' }}>{countWords(row.count)}</s> <WorkedOutValue>{fixedCount}</WorkedOutValue>
                        </>
                      ) : (
                        <WorkedOutValue>{countWords(row.count)}</WorkedOutValue>
                      )}
                    </td>
                    <td style={{ ...TD, ...SMALL }}>{checkSheetsWords(row)}</td>
                    <td style={TD}>
                      <div role="group" aria-label={`${CHECK_COLUMNS.answer}, ${row.name}`} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
                        {CHECK_ANSWERS.map((a) => {
                          const on = shown === a
                          return (
                            <button
                              key={a}
                              type="button"
                              aria-pressed={on}
                              data-answer={a}
                              disabled={busy || inCount}
                              onClick={() => {
                                if (a === 'right') keep(row, 'right', null, null)
                                else {
                                  setWhy((w) => ({ ...w, [row.id]: '' }))
                                  setDraft((prev) => ({ ...prev, [row.id]: { answer: a, count: a === 'wrong_count' && row.check_count != null ? countWords(row.check_count) : '' } }))
                                }
                              }}
                              style={{ ...PLAIN_PRESS, padding: '0.25rem 0.6rem', fontSize: '0.76rem', ...(on ? { border: `2px solid ${TWIN_VIOLET}`, margin: -1, background: 'var(--bg-violet-100)', color: 'var(--text-strong)' } : null), ...(busy || inCount ? { cursor: 'default' } : null) }}
                            >
                              {CHECK_ANSWER_WORDS[a]}
                            </button>
                          )
                        })}
                        {shown === 'wrong_count' && d ? (
                          <input
                            type="number"
                            min={0}
                            step="any"
                            autoFocus
                            aria-label={`${CHECK_COUNT_LABEL}, ${row.name}`}
                            placeholder="is"
                            value={d.count}
                            disabled={busy}
                            onChange={(e) => setDraft((prev) => ({ ...prev, [row.id]: { answer: 'wrong_count', count: e.target.value } }))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') keep(row, 'wrong_count', d.count, null)
                              if (e.key === 'Escape') setDraft((prev) => { const next = { ...prev }; delete next[row.id]; return next })
                            }}
                            onBlur={() => { if (d.count.trim() !== '') keep(row, 'wrong_count', d.count, null) }}
                            style={{ ...FIELD, width: '4.5rem' }}
                          />
                        ) : null}
                        {shown === 'set_aside' ? (
                          <select
                            aria-label={`${CHECK_REASON_LABEL}, ${row.name}`}
                            value={d ? '' : checkReasonOf(row) ?? ''}
                            disabled={busy || inCount}
                            onChange={(e) => { if (e.target.value) keep(row, 'set_aside', null, e.target.value) }}
                            style={FIELD}
                          >
                            <option value="">Why?</option>
                            {CHECK_SET_ASIDE_REASONS.map((r) => <option key={r} value={r}>{checkReasonWords(r)}</option>)}
                          </select>
                        ) : null}
                      </div>
                      {why[row.id] ? <div role="alert" style={{ fontSize: '0.76rem', color: 'var(--text-red-700)', marginTop: '0.25rem' }}>{why[row.id]}</div> : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : null}
      {error ? <p role="alert" style={{ margin: '0.5rem 0 0', fontSize: '0.8rem', color: 'var(--text-red-700)' }}>{error}</p> : null}
      {stage === 'checked' ? (
        <>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.7rem' }}>
            {takeIds.length > 0 ? (
              <button type="button" style={{ ...VIOLET_PRESS, ...(busy ? DEAD : null) }} disabled={busy} onClick={() => props.onTake(takeIds)} data-testid="robot-check-take">{checkTakeLabel(takeIds.length)}</button>
            ) : taken > 0 ? (
              <span style={{ ...CHIP, marginLeft: 0, background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }} data-testid="robot-check-taken"><ValueSentence text={checkTakenWords(taken)} /></span>
            ) : null}
            <button type="button" style={PLAIN_PRESS} onClick={props.onOpenWindow} data-testid="robot-check-window">{CHECK_WINDOW_LABEL}</button>
            <span style={SMALL} data-testid="robot-check-score"><ValueSentence text={checkScoreWords(tally)} /></span>
          </div>
          <div style={{ marginTop: '0.8rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>{CHECK_MISSED_HEAD}</div>
            <p style={{ ...SMALL, margin: '0.15rem 0 0.4rem' }}>{CHECK_MISSED_WORDS}</p>
            {missed.map((m) => (
              <div key={m.id} data-testid="robot-check-missed-row" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', fontSize: '0.84rem', padding: '0.15rem 0' }}>
                <span><ValueSentence text={missedRowWords(m)} /></span>
                <button type="button" disabled={busy} onClick={() => props.onRemoveMissed(m.id)} aria-label={`${CHECK_MISSED_REMOVE_LABEL}, ${m.name}`} style={{ ...PLAIN_PRESS, padding: '0.1rem 0.5rem', fontSize: '0.72rem' }}>{CHECK_MISSED_REMOVE_LABEL}</button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.3rem' }}>
              <input type="text" aria-label={CHECK_MISSED_NAME_LABEL} placeholder={CHECK_MISSED_NAME_LABEL} value={missedName} disabled={busy} onChange={(e) => setMissedName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addMissed() }} style={{ ...FIELD, flex: '1 1 14rem', minWidth: 0 }} />
              <input type="number" min={0} step="any" aria-label={CHECK_MISSED_COUNT_LABEL} value={missedCount} disabled={busy} onChange={(e) => setMissedCount(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addMissed() }} style={{ ...FIELD, width: '4.5rem' }} />
              <button type="button" style={{ ...PLAIN_PRESS, ...(busy ? DEAD : null) }} disabled={busy} onClick={addMissed} data-testid="robot-check-missed-add">{CHECK_MISSED_ADD_LABEL}</button>
            </div>
            {missedWhy ? <div role="alert" style={{ fontSize: '0.76rem', color: 'var(--text-red-700)', marginTop: '0.25rem' }}>{missedWhy}</div> : null}
          </div>
        </>
      ) : (
        <p style={{ ...SMALL, margin: '0.6rem 0 0' }}>{CHECK_MISSED_WAIT_WORDS}</p>
      )}
    </section>
  )
}
