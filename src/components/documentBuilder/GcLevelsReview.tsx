/**
 * The review of a GC's levels for one job (punch list #456, step 4). The GC went first: they walked the builder for
 * this job and sent the levels they picked. Here those levels wait on the office. A column **The GC picked** stands
 * beside **On the paper**, a level is changed where it sits, a changed one is marked, and a count says how many
 * differ. Two presses answer: **Keep these levels** and **Decline their levels**.
 *
 * The GC picked on the builder's topics and levels, and a job's paper is built from a Contract library entry's
 * settings list. The two are matched by key (`gcLevelsReview.ts`). A topic one side lacks is said on its own line,
 * and a topic whose level could not be placed holds the keep until someone picks it.
 *
 * Nothing is on the paper until a press, and a keep requires nothing of anyone: the paper is required on the job
 * afterwards. A reader who cannot answer sees the same levels in bold, with no press. The database decides who may
 * answer and every other rule (`gcLevelsIo.ts`).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { usePromptDialog } from '../../contexts/ConfirmDialogContext'
import { useToastContext } from '../../contexts/ToastContext'
import { levelWords } from '../../lib/contracts/paperSummary'
import { settingOf, type PaperPicks } from '../../lib/contracts/paperSettings'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import type { PaperDef } from '../../lib/documentBuilder/documentBuilder'
import { GC_LEVELS_DECLINE_WORDS, gcLevelsDecidedWords, gcLevelsDeclineWhy, gcLevelsStandingWords, type JobGcLevels } from '../../lib/documentBuilder/gcLevels'
import type { GcLevelsIo } from '../../lib/documentBuilder/gcLevelsIo'
import { GC_LEVELS_WORDS, gcLevelRows, gcLevelsChanged, gcLevelsChangedWords, keepProblem, keptPicks, matchGcLevels } from '../../lib/documentBuilder/gcLevelsReview'
import { gcPickLines } from '../../lib/documentBuilder/gcPicks'
import type { BookSettingsPaper } from '../../lib/jobs/jobPaperSettingsIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ChangeableValue, ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

export interface GcLevelsReviewProps {
  /** The job's newest picks from the GC, and the answer that stands on them. */
  levels: JobGcLevels
  /** The builder as published now, which names the topics and levels the GC saw. */
  builder: PaperDef
  /** The builder's published revision now. */
  revision: number
  /** The Contract library paper the levels go on. Null when the library has none built from settings. */
  book: BookSettingsPaper | null
  io: GcLevelsIo
  /** Whether this reader may keep or decline. False draws the levels in bold, with no press. */
  canDecide?: boolean
  disabled?: boolean
  /** An answer landed: the screen reads again. */
  onDecided: (answer: 'kept' | 'declined') => void | Promise<void>
}

const WRAP: CSSProperties = { display: 'grid', gap: 10, minWidth: 0 }
const HEAD: CSSProperties = { margin: 0, fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-strong)' }
const MUTED: CSSProperties = { margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }
const WARN: CSSProperties = { border: '1px solid var(--text-amber-700)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', borderRadius: 8, padding: '7px 10px', fontSize: '0.8rem', margin: 0 }
const REFUSAL: CSSProperties = { margin: 0, fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-red-700)' }
const GRID: CSSProperties = { display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1.25fr)', columnGap: 10, rowGap: 0, minWidth: 0, fontSize: '0.85rem' }
const COL_HEAD: CSSProperties = { fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', padding: '0 0 6px', borderBottom: '1px solid var(--border)' }
const CELL: CSSProperties = { padding: '9px 0', borderBottom: '1px solid var(--border)', minWidth: 0, overflowWrap: 'anywhere', color: 'var(--text-base)' }
const NOTE: CSSProperties = { gridColumn: '1 / -1', margin: 0, padding: '0 0 8px', fontSize: '0.78rem', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }
const NOTE_ASKS: CSSProperties = { ...NOTE, color: 'var(--text-amber-800)', fontWeight: 600 }
const MARK: CSSProperties = { display: 'inline-flex', alignItems: 'center', marginLeft: 6, borderRadius: 999, padding: '1px 8px', fontSize: '0.7rem', fontWeight: 600, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', whiteSpace: 'nowrap' }
const KEEP: CSSProperties = { minHeight: 44, padding: '0.5rem 1rem', fontSize: '0.875rem', fontWeight: 600, borderRadius: 7, cursor: 'pointer', border: '1px solid #2563eb', background: '#2563eb', color: '#fff', fontFamily: 'inherit' }
const DEAD: CSSProperties = { ...KEEP, background: DEAD_PRESS_FILL, border: `1px solid ${DEAD_PRESS_FILL}`, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
const QUIET: CSSProperties = { minHeight: 44, padding: '0.5rem 1rem', fontSize: '0.875rem', fontWeight: 600, borderRadius: 7, cursor: 'pointer', border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit' }

export function GcLevelsReview({ levels, builder, revision, book, io, canDecide = true, disabled = false, onDecided }: GcLevelsReviewProps) {
  const { showToast } = useToastContext()
  const promptDialog = usePromptDialog()
  const match = useMemo(() => (book ? matchGcLevels(builder, levels.picks.settings, book.def) : null), [book, builder, levels.picks.settings])
  // The picks on the paper: the kept ones once an answer stands, else where the match put the GC's.
  const [picks, setPicks] = useState<PaperPicks>(() => levels.answer?.picks ?? match?.start ?? {})
  const [busy, setBusy] = useState<'keep' | 'decline' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const live = useRef(true)
  const seenFor = useRef(`${levels.picks.id} ${levels.answer?.id ?? ''} ${book?.id ?? ''}`)

  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])

  // Other picks, another answer or another paper: the review starts over from them. What a person moved on the same
  // picks is never thrown away by a read that changed nothing.
  useEffect(() => {
    const now = `${levels.picks.id} ${levels.answer?.id ?? ''} ${book?.id ?? ''}`
    if (now === seenFor.current) return
    seenFor.current = now
    setPicks(levels.answer?.picks ?? match?.start ?? {})
    setError(null)
  }, [levels.picks.id, levels.answer, book?.id, match])

  const words = gcLevelsStandingWords(levels, revision)
  const waiting = levels.state === 'waiting'
  const mayChange = waiting && canDecide && !disabled && busy == null
  const problem = book && match ? keepProblem(book.def, match, picks) : GC_LEVELS_WORDS.noPaper
  const changed = book && match ? gcLevelsChanged(book.def, match, picks) : 0
  const count = gcLevelsChangedWords(changed)

  const keep = async () => {
    if (!book || !match || problem || busy || disabled) return
    setBusy('keep')
    setError(null)
    try {
      await io.keep(levels.picks.id, book.id, keptPicks(book.def, picks), match.basis)
      if (!live.current) return
      showToast(gcLevelsDecidedWords('kept'), 'success')
      await onDecided('kept')
    } catch (e) {
      if (live.current) setError(formatErrorMessage(e, 'The levels were not kept.'))
    } finally {
      if (live.current) setBusy(null)
    }
  }

  const decline = async () => {
    if (busy || disabled) return
    // The reason is required: the window's press is dead until words are typed.
    const typed = await promptDialog({ title: GC_LEVELS_DECLINE_WORDS.title, message: `${GC_LEVELS_DECLINE_WORDS.line} ${GC_LEVELS_DECLINE_WORDS.whyLabel}:`, defaultValue: '', confirmLabel: GC_LEVELS_DECLINE_WORDS.confirm, required: true })
    const why = gcLevelsDeclineWhy(typed)
    if (why === null || !live.current) return
    setBusy('decline')
    setError(null)
    try {
      await io.decline(levels.picks.id, why)
      if (!live.current) return
      showToast(gcLevelsDecidedWords('declined'), 'success')
      await onDecided('declined')
    } catch (e) {
      if (live.current) setError(formatErrorMessage(e, "The GC's levels were not declined."))
    } finally {
      if (live.current) setBusy(null)
    }
  }

  return (
    <div style={WRAP} role="group" aria-label={`The levels ${words.who} picked`} data-gc-levels-review={levels.picks.id}>
      <p style={HEAD}>{words.head}</p>
      {words.older ? <p style={WARN}>{words.older}</p> : null}
      {match?.off ? <p style={WARN}>{GC_LEVELS_WORDS.off}</p> : null}
      {match?.basisNote ? <p style={MUTED}>{match.basisNote}</p> : null}

      {book && match ? (
        <div style={GRID} role="table" aria-label="The GC's levels beside the paper's">
          <div role="row" style={{ display: 'contents' }}>
            <span role="columnheader" style={COL_HEAD}>
              {GC_LEVELS_WORDS.topic}
            </span>
            <span role="columnheader" style={COL_HEAD}>
              {GC_LEVELS_WORDS.gcPicked}
            </span>
            <span role="columnheader" style={COL_HEAD}>
              {GC_LEVELS_WORDS.onPaper}
            </span>
          </div>
          <div role="row" style={{ display: 'contents' }}>
            <span role="cell" style={CELL}>
              {GC_LEVELS_WORDS.wholePaper}
            </span>
            <span role="cell" style={CELL}>
              <WorkedOutValue>{match.gcBasisSays}</WorkedOutValue>
            </span>
            <span role="cell" style={CELL}>
              <WorkedOutValue>{levelWords(book.def, picks).name}</WorkedOutValue>
            </span>
          </div>
          {gcLevelRows(book.def, match, picks).map((row) => {
            const setting = row.onPaper ? settingOf(book.def, row.key) : null
            return (
              <div role="row" style={{ display: 'contents' }} key={row.key} data-gc-level-row={row.key}>
                <span role="cell" style={{ ...CELL, borderBottom: row.note ? 'none' : CELL.borderBottom }}>
                  {row.label}
                </span>
                <span role="cell" style={{ ...CELL, borderBottom: row.note ? 'none' : CELL.borderBottom }}>
                  <WorkedOutValue>{row.gcSays}</WorkedOutValue>
                </span>
                <span role="cell" style={{ ...CELL, borderBottom: row.note ? 'none' : CELL.borderBottom }}>
                  {!setting ? (
                    <span style={{ color: 'var(--text-muted)' }}>{row.onPaperSays}</span>
                  ) : mayChange ? (
                    <ChangeableValue
                      text={row.onPaperSays}
                      label={`${row.label} on the paper`}
                      type="choice"
                      value={row.onPaperChoice ?? ''}
                      choices={setting.choices.map((c) => ({ value: c.key, label: c.label }))}
                      onKeep={(value) => setPicks((held) => ({ ...held, [row.key]: value }))}
                    />
                  ) : (
                    <WorkedOutValue>{row.onPaperSays}</WorkedOutValue>
                  )}
                  {row.changed ? <span style={MARK}>{GC_LEVELS_WORDS.changedMark}</span> : null}
                </span>
                {row.note ? (
                  <span role="cell" style={row.onPaper && row.onPaperChoice == null ? NOTE_ASKS : NOTE}>
                    {row.note}
                  </span>
                ) : null}
              </div>
            )
          })}
        </div>
      ) : (
        <>
          <p style={WARN}>{GC_LEVELS_WORDS.noPaper}</p>
          <ValueLines>
            {gcPickLines(builder, levels.picks.settings).map((line) => (
              <ValueLine key={line.key} label={line.label}>
                <WorkedOutValue>{line.stop}</WorkedOutValue>
              </ValueLine>
            ))}
          </ValueLines>
        </>
      )}

      {book && match && !match.off ? (
        <ValueLines>
          <ValueLine label={count.label}>
            <WorkedOutValue>{count.value}</WorkedOutValue>
          </ValueLine>
        </ValueLines>
      ) : null}

      {words.answered ? (
        <ValueLines>
          <ValueLine label="Answered">
            <WorkedOutValue>{words.answered}</WorkedOutValue>
          </ValueLine>
          {words.why ? (
            <ValueLine label="Why">
              <span>{words.why}</span>
            </ValueLine>
          ) : null}
        </ValueLines>
      ) : null}

      {error ? (
        <div role="alert" style={REFUSAL}>
          {error}
        </div>
      ) : null}

      {waiting && canDecide ? (
        <>
          {problem && !match?.off && book ? <p style={MUTED}>{problem}</p> : null}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button type="button" style={problem || busy != null || disabled ? DEAD : KEEP} disabled={problem != null || busy != null || disabled} onClick={() => void keep()}>
              {busy === 'keep' ? 'Keeping the levels…' : GC_LEVELS_WORDS.keep}
            </button>
            <button type="button" style={QUIET} disabled={busy != null || disabled} onClick={() => void decline()}>
              {busy === 'decline' ? 'Declining…' : GC_LEVELS_WORDS.decline}
            </button>
          </div>
          <p style={MUTED}>{GC_LEVELS_WORDS.foot}</p>
        </>
      ) : null}
      {waiting && !canDecide ? <p style={MUTED}>{GC_LEVELS_WORDS.waitsOn}</p> : null}
    </div>
  )
}

export default GcLevelsReview
