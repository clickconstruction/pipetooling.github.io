/**
 * The site's materials screen, Running low (punch list #503, PR 2a): the parts that need an order, soonest first,
 * drawn above By part. Each row reads what is on hand, the pace of the last two weeks, the boxes that hold it, the
 * days left and the count that covers two more weeks. The rows and the arithmetic are `runningLowRows`
 * (`lib/materials/runningLow.ts`); nothing here reads or writes but the one Settings number, which a dev changes
 * where it sits. A part listed by the office's own mark alone (`lowMark.ts`) reads the mark where the days sit, and
 * the head then says a marked part is listed too. With no part low the section is not drawn, and the tile says none. The Tally's On site tab draws
 * the same section over one job's rows (`tally/TallyRunningLow.tsx`, PR 2b), where a box's chip is a press and a
 * row ends in its ask (PR 3, `rowPress`): **Ask for 6 more**, or **Tell the office** for a seat that cannot file.
 */
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ChangeableValue, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { LOW_AT_MARK_RULE, LOW_DAYS_LOCKED_WHY, LOW_DAYS_MAX, LOW_DAYS_MIN, MARKS_NOT_READ, PACE_IS_A_FLOOR, RUNNING_LOW, askForWords, lowByMarkCount, lowDaysCheck, lowDaysText, lowWhyWords, onHandWords, runningLowRule, usedAWeekWords, type RunningLowRow } from '../../lib/materials/runningLow'

const sec: CSSProperties = { background: 'var(--surface)', borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--text-amber-800)', borderRadius: 10, overflow: 'hidden', minWidth: 0 }
const head: CSSProperties = { padding: '0.45rem 0.75rem', background: 'var(--bg-amber-100)', borderBottom: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', gap: '0.15rem 0.6rem', alignItems: 'baseline' }
const title: CSSProperties = { fontWeight: 800, color: 'var(--text-amber-800)' }
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.8rem' }
const line: CSSProperties = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '3px 12px', padding: '0.5rem 0.75rem', borderBottom: '1px solid var(--border)', alignItems: 'baseline' }
const name: CSSProperties = { fontWeight: 700, color: 'var(--text-strong)', minWidth: 0, overflowWrap: 'anywhere' }
const left: CSSProperties = { whiteSpace: 'nowrap', textAlign: 'right', color: 'var(--text-amber-800)' }
const facts: CSSProperties = { ...muted, display: 'flex', flexWrap: 'wrap', gap: '2px 8px', alignItems: 'center', minWidth: 0 }
const chipBox: CSSProperties = { display: 'inline-flex', alignItems: 'center', padding: '0 0.45rem', borderRadius: 999, fontSize: '0.72rem', fontWeight: 600, borderWidth: 1, borderStyle: 'solid', whiteSpace: 'nowrap', color: 'var(--text-link)', borderColor: 'var(--border-strong)', background: 'var(--bg-subtle)', textDecoration: 'none' }
const chipPress: CSSProperties = { ...chipBox, minHeight: 36, padding: '0 0.7rem', fontSize: '0.8rem', fontFamily: 'inherit', cursor: 'pointer' }
const ask: CSSProperties = { ...muted, whiteSpace: 'nowrap', textAlign: 'right' }
const pressRow: CSSProperties = { gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', minWidth: 0 }
const pressBtn: CSSProperties = { minHeight: 44, padding: '0 0.9rem', borderRadius: 8, borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', fontFamily: 'inherit', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer' }

/** A low row's one press on the Tally, or the words that stand in its place once it was pressed. */
export type RunningLowRowPress = { label: string; onPress: () => void; busy?: boolean } | { done: string }

/** The boxes a low row names before it says how many more hold the part. */
const BOXES_SHOWN = 3

export default function SiteRunningLow({ rows, lowUnderDays, whole, marksRead = true, canSet, onKeepDays, boxHref, onOpenBox, rowPress }: {
  rows: ReadonlyArray<RunningLowRow>
  /** The Settings number the rows were read under. */
  lowUnderDays: number
  /** False when a job's ledger read came back full inside the last two weeks: every pace is then a floor. */
  whole: boolean
  /** False when the office's low marks could not be read: the list then goes by the pace alone, and says so. */
  marksRead?: boolean
  /** The viewer may change the Settings number: a dev. */
  canSet: boolean
  onKeepDays: (days: number) => Promise<void>
  /** Where a box's chip leads on the office's screen. */
  boxHref?: (jobId: string, containerId: string) => string
  /** On the Tally a box opens in place: the chip is then a press, tall enough for a thumb. */
  onOpenBox?: (containerId: string) => void
  /** The Tally's ask on a row (PR 3). The office's screen hands none: its rows span jobs, and a request is one job's. */
  rowPress?: (row: RunningLowRow) => RunningLowRowPress | null
}) {
  if (rows.length === 0) return null
  return (
    <section style={sec} aria-label={RUNNING_LOW} data-testid="site-running-low">
      <div style={head}>
        <span style={title}>{RUNNING_LOW}</span>
        <span style={muted}>
          <ValueSentence<'lowDays'>
            text={runningLowRule(lowUnderDays)}
            values={{
              lowDays: (text) => (
                <ChangeableValue
                  text={text}
                  label="days left that count as low"
                  type="number"
                  whole
                  min={String(LOW_DAYS_MIN)}
                  max={String(LOW_DAYS_MAX)}
                  value={String(lowUnderDays)}
                  check={lowDaysCheck}
                  preview={(draft) => (lowDaysCheck(draft) ? null : `A part would be low under ${lowDaysText(Number(draft))} left.`)}
                  onKeep={(value) => onKeepDays(Number(value))}
                  locked={canSet ? undefined : { tag: 'set by a dev', why: LOW_DAYS_LOCKED_WHY }}
                />
              ),
            }}
          />
          {lowByMarkCount(rows) > 0 ? <span data-testid="running-low-mark-rule"> {LOW_AT_MARK_RULE}</span> : null}
        </span>
      </div>
      {rows.map((r) => {
        const boxes = r.row?.boxes ?? []
        const used = usedAWeekWords(r)
        const asked = askForWords(r)
        const press = rowPress?.(r) ?? null
        return (
          <div key={r.key} style={line} data-running-low-row={r.key}>
            <span style={name}>
              {r.name}
              {r.manufacturer ? <span style={{ ...muted, fontWeight: 500 }}> · {r.manufacturer}</span> : null}
            </span>
            <span style={left} data-testid="running-low-days-left">
              <ValueSentence text={lowWhyWords(r)} values={{ days: (text) => <WorkedOutValue tone="red">{text}</WorkedOutValue>, mark: (text) => <WorkedOutValue tone="red">{text}</WorkedOutValue> }} />
            </span>
            <span style={facts}>
              <span><ValueSentence text={onHandWords(r)} /></span>
              {used ? <span><ValueSentence text={used} /></span> : null}
              {boxes.slice(0, BOXES_SHOWN).map((b) =>
                onOpenBox ? (
                  <button key={`${b.containerId}:${b.spelling}`} type="button" onClick={() => onOpenBox(b.containerId)} style={chipPress} title={`Open ${b.label}`}>
                    {b.label} · {b.onHand.toLocaleString('en-US')}
                  </button>
                ) : boxHref ? (
                  <Link key={`${b.containerId}:${b.spelling}`} to={boxHref(b.jobId, b.containerId)} style={chipBox} title={`Open ${b.label} on ${b.jobLabel}`}>
                    {b.label} · {b.onHand.toLocaleString('en-US')}
                  </Link>
                ) : (
                  <span key={`${b.containerId}:${b.spelling}`} style={{ ...chipBox, color: 'var(--text-strong)' }}>{b.label} · {b.onHand.toLocaleString('en-US')}</span>
                ),
              )}
              {boxes.length > BOXES_SHOWN ? <span>and {(boxes.length - BOXES_SHOWN).toLocaleString('en-US')} more</span> : null}
            </span>
            {asked ? <span style={ask} data-testid="running-low-ask"><ValueSentence text={asked} /></span> : <span />}
            {press ? (
              <span style={pressRow} data-testid="running-low-press">
                {'done' in press ? (
                  <span style={muted} role="status">{press.done}</span>
                ) : (
                  <button type="button" style={{ ...pressBtn, ...(press.busy ? { opacity: 0.45, cursor: 'default' } : {}) }} disabled={press.busy} onClick={press.onPress} aria-label={`${press.label}: ${r.name}`}>
                    {press.label}
                  </button>
                )}
              </span>
            ) : null}
          </div>
        )
      })}
      {whole ? null : <p style={{ ...muted, margin: 0, padding: '0.4rem 0.75rem' }} role="note">{PACE_IS_A_FLOOR}</p>}
      {marksRead ? null : <p style={{ ...muted, margin: 0, padding: '0.4rem 0.75rem' }} role="note" data-testid="running-low-marks-not-read">{MARKS_NOT_READ}</p>}
    </section>
  )
}
