/**
 * Permits, the sheet of what we want (punch list #464, step 2): the mock-up's section 2. One line a
 * subject, three bands across. A number a person can change is pressed in place, says what the change
 * would move on the skim before it is kept, and is refused in words when it makes no sense. A kept
 * change can be undone, and the record under the sheet says who changed what.
 *
 * The lists of kinds of work and the Never line are read from the sheet and not yet changed here.
 */
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { ChangeableValue, ValueSentence, ValuesLegend, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { usePermitSheet } from '../../hooks/usePermitSheet'
import { BANDS, BAND_WORDS, type BandKey } from '../../lib/research/permitBand'
import {
  SHEET_SAME_WORDS,
  sheetChangeWords,
  sheetField,
  sheetKindsWords,
  sheetMovedWords,
  sheetMoves,
  sheetNumber,
  sheetNumberFromField,
  sheetNumberName,
  sheetNumberWords,
  sheetPreviewWords,
  sheetRecord,
  sheetRefusal,
  sheetUndoInsert,
  withSheetNumber,
  isSheetNumberKey,
  type SheetChangeRow,
  type SheetDeck,
  type SheetNumberKey,
} from '../../lib/research/permitSheet'
import { loadSkimDecks } from '../../lib/research/permitSheetIo'
import { ensurePermitSheet, keepSheetNumber, undoSheetChange } from '../../lib/research/permitSheetStore'
import { plainSentence } from '../../lib/valuesInPlace'
import { formatErrorMessage } from '../../utils/errorHandling'
import { formatDenverDateTimeShort } from '../../utils/dateUtils'

const BAND_EDGE: Record<BandKey, string> = { want: 'var(--text-green-700)', acceptable: 'var(--text-amber-700)', not_fit: 'var(--border-strong)' }
const RECORD_FIRST = 5

const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.8125rem' }
const wordPress: CSSProperties = { background: 'none', border: 'none', padding: 0, color: 'inherit', fontFamily: 'inherit', fontSize: 'inherit', textDecoration: 'underline', cursor: 'pointer' }

type SheetLineCells = { name: string; cells: Record<BandKey, ReactNode> }

/** The skim's decks, read once when the sheet opens: what a change would move is counted over them. */
type DecksState = { state: 'reading' } | { state: 'held'; decks: SheetDeck[] } | { state: 'failed' }

export function PermitSheetPanel({
  userId,
  isMobile,
  todayYmd,
  nameOf,
}: {
  userId: string
  isMobile: boolean
  todayYmd: string
  /** A login's name for the record of changes, or null when the screen does not hold it. */
  nameOf: (userId: string) => string | null
}) {
  const { sheet, rows, failure } = usePermitSheet(userId)
  const [decks, setDecks] = useState<DecksState>({ state: 'reading' })
  const [kept, setKept] = useState<{ row: SheetChangeRow; moved: string; undone: boolean } | null>(null)
  const [undoFailed, setUndoFailed] = useState<string | null>(null)
  const [undoing, setUndoing] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    let live = true
    setDecks({ state: 'reading' })
    loadSkimDecks(todayYmd).then(
      (d) => live && setDecks(d ? { state: 'held', decks: d } : { state: 'failed' }),
      () => live && setDecks({ state: 'failed' }),
    )
    return () => {
      live = false
    }
  }, [todayYmd])

  const held = decks.state === 'held' ? decks.decks : null
  const waiting = useMemo(() => (held ? held.reduce((n, d) => n + d.cards.length, 0) : 0), [held])

  const keep = useCallback(
    async (key: SheetNumberKey, value: number) => {
      const moved = held ? sheetMovedWords(sheetMoves(held, sheet, withSheetNumber(sheet, key, value))) : ''
      setUndoFailed(null)
      const row = await keepSheetNumber(key, value)
      setKept({ row, moved, undone: false })
    },
    [held, sheet],
  )

  const undo = useCallback(async (row: SheetChangeRow) => {
    setUndoFailed(null)
    setUndoing(row.id)
    try {
      const back = await undoSheetChange(row)
      if (back) setKept({ row: back, moved: '', undone: true })
    } catch (e) {
      setUndoFailed(formatErrorMessage(e))
    } finally {
      setUndoing(null)
    }
  }, [])

  const number = (key: SheetNumberKey) => {
    const field = sheetField(sheet, key)
    return (
      <ChangeableValue
        text={sheetNumberWords(key, sheetNumber(sheet, key))}
        label={sheetNumberName(key)}
        type="number"
        value={field.value}
        whole
        hint={field.suffix ? 'Typed in thousands of dollars.' : undefined}
        check={(draft) => {
          const value = sheetNumberFromField(key, draft)
          return value == null ? null : sheetRefusal(sheet, key, value)
        }}
        preview={(draft) => {
          const value = sheetNumberFromField(key, draft)
          if (value == null) return null
          // The refusal is said while a person types, so nobody presses Keep to find out. Keep says it again.
          const no = sheetRefusal(sheet, key, value)
          if (no) return <span style={{ color: 'var(--text-red-700)' }}>{no}</span>
          if (value === sheetNumber(sheet, key)) return SHEET_SAME_WORDS
          return <ValueSentence text={sheetPreviewWords(sheet, key, value, held ? sheetMoves(held, sheet, withSheetNumber(sheet, key, value)) : null)} />
        }}
        onKeep={async (draft) => {
          const value = sheetNumberFromField(key, draft)
          if (value == null) return
          await keep(key, value)
        }}
      />
    )
  }
  /** The words after a number. They step aside while its field is open, so the line under the field ends the cell. */
  const tail = (words: string) => <span data-sheet-tail>{words}</span>
  const worked = (key: SheetNumberKey) => <WorkedOutValue>{sheetNumberWords(key, sheetNumber(sheet, key))}</WorkedOutValue>
  const kinds = (list: readonly string[]) => sheetKindsWords(list) ?? 'Nothing named'

  const lines: SheetLineCells[] = [
    { name: 'Kind of work', cells: { want: kinds(sheet.wantKinds), acceptable: kinds(sheet.acceptableKinds), not_fit: kinds(sheet.notFitKinds) } },
    {
      name: 'Size',
      cells: {
        want: (
          <>
            {number('want_usd')} declared or more, or {number('want_sq_ft')} {tail('sq ft')}
          </>
        ),
        acceptable: (
          <>
            {number('acceptable_usd')} to {worked('want_usd')}
          </>
        ),
        not_fit: <>Under {worked('acceptable_usd')}</>,
      },
    },
    {
      name: 'Distance',
      cells: {
        want: <>Within {number('want_miles')} {tail('miles of the office')}</>,
        acceptable: <>Within {number('acceptable_miles')} {tail('miles')}</>,
        not_fit: <>Over {worked('acceptable_miles')} miles</>,
      },
    },
    {
      name: 'The builder',
      cells: {
        want: 'We won with them, or they are marked Good',
        acceptable: 'New to us, or bid and not yet won',
        not_fit: <>Marked Avoid, or {number('cold_bids')} {tail('bids priced and none won')}</>,
      },
    },
    {
      name: 'Timing',
      cells: {
        want: 'Applied, not yet issued',
        acceptable: <>Filed within {number('fresh_days')} {tail('days')}</>,
        not_fit: <>Older than {worked('fresh_days')} days</>,
      },
    },
  ]

  const record = useMemo(() => sheetRecord(rows), [rows])
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows])
  const shownRecord = showAll ? record : record.slice(0, RECORD_FIRST)
  /** A standing change can be undone from the record when what it would put back still fits the sheet. */
  const canUndo = (row: SheetChangeRow): boolean => {
    const back = sheetUndoInsert(row)
    if (!back) return false
    return !isSheetNumberKey(row.key) || sheetRefusal(sheet, row.key, back.value as number) == null
  }

  const bandHead = (b: BandKey): CSSProperties => ({ borderLeft: `3px solid ${BAND_EDGE[b]}`, paddingLeft: 8, fontWeight: 700, fontSize: '0.8125rem' })
  const cell: CSSProperties = { padding: '8px 10px', minWidth: 0, lineHeight: 1.6 }
  const keptWords = kept ? sheetChangeWords(kept.row) : null

  return (
    <section aria-label="What we want" data-permit-sheet style={{ display: 'flex', flexDirection: 'column', gap: 10, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', padding: isMobile ? 10 : 14 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <b style={{ fontSize: '1rem' }}>What we want</b>
        <span style={muted}>One sheet for every permit. A permit lands in the lowest band any one line puts it in.</span>
        <ValuesLegend />
      </div>

      {failure && (
        <div role="alert" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', color: 'var(--text-red-700)', fontSize: '0.8125rem' }}>
          <span>{failure.replace(/\.$/, '')}. The sheet below is the last one read.</span>
          <button type="button" style={{ ...wordPress, minHeight: isMobile ? 44 : undefined }} onClick={() => void ensurePermitSheet(userId, true)}>
            Read it again
          </button>
        </div>
      )}

      {isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {lines.map((line) => (
            <div key={line.name} role="group" aria-label={line.name} style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <b style={{ fontSize: '0.875rem' }}>{line.name}</b>
              {BANDS.map((b) => (
                <div key={b} style={{ display: 'flex', flexDirection: 'column', gap: 2, borderLeft: `3px solid ${BAND_EDGE[b]}`, paddingLeft: 8 }}>
                  <span style={{ ...muted, fontWeight: 700 }}>{BAND_WORDS[b]}</span>
                  <span style={{ fontSize: '0.875rem', lineHeight: 1.7 }}>{line.cells[b]}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div role="table" aria-label="The sheet, a line a subject and a band a column" style={{ display: 'grid', gridTemplateColumns: 'minmax(96px, 0.6fr) repeat(3, minmax(0, 1fr))', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', fontSize: '0.875rem' }}>
          <div role="row" style={{ display: 'contents' }}>
            <span role="columnheader" style={{ ...cell, background: 'var(--bg-subtle)' }} />
            {BANDS.map((b) => (
              <span key={b} role="columnheader" style={{ ...cell, background: 'var(--bg-subtle)' }}>
                <span style={bandHead(b)}>{BAND_WORDS[b]}</span>
              </span>
            ))}
          </div>
          {lines.map((line) => (
            <div key={line.name} role="row" style={{ display: 'contents' }}>
              <b role="rowheader" style={{ ...cell, borderTop: '1px solid var(--border)' }}>
                {line.name}
              </b>
              {BANDS.map((b) => (
                <span key={b} role="cell" style={{ ...cell, borderTop: '1px solid var(--border)' }}>
                  {line.cells[b]}
                </span>
              ))}
            </div>
          ))}
        </div>
      )}

      <div style={{ fontSize: '0.875rem', lineHeight: 1.6 }}>
        <b>Never, whatever else.</b>{' '}
        {sheet.neverFilesForOthers ? 'A name that only files permits for others. It lands in the last band with a red flag.' : 'The Never list is switched off, so a name that only files permits for others is read like any other.'}
      </div>

      <div style={muted}>
        {decks.state === 'reading' && 'Reading the skim, to count what a change would move.'}
        {decks.state === 'held' && `A change is counted over the ${waiting.toLocaleString('en-US')} ${waiting === 1 ? 'permit that waits' : 'permits that wait'} on the skim, in every city.`}
        {decks.state === 'failed' && 'The skim could not be read, so a change is kept without its count.'}
      </div>

      {kept && keptWords && (
        <div role="status" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'baseline', padding: '8px 10px', borderRadius: 8, background: 'var(--bg-subtle)', border: '1px solid var(--border)', fontSize: '0.875rem' }}>
          <span>
            <ValueSentence text={keptWords} /> {kept.moved ? <ValueSentence text={kept.moved} /> : null}
          </span>
          {!kept.undone && (
            <button type="button" disabled={undoing === kept.row.id} style={{ ...wordPress, minHeight: isMobile ? 44 : undefined }} onClick={() => void undo(kept.row)}>
              {undoing === kept.row.id ? 'Undoing…' : 'Undo'}
            </button>
          )}
        </div>
      )}
      {undoFailed && (
        <div role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.8125rem' }}>
          {undoFailed}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <b style={{ fontSize: '0.875rem' }}>Changes</b>
        {record.length === 0 ? (
          <span style={muted}>Every line reads the rules the sheet opened with. A kept change is listed here with who made it.</span>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {shownRecord.map((line) => {
              const row = byId.get(line.id)
              return (
                <li key={line.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'baseline', fontSize: '0.8125rem', color: line.standing ? 'var(--text)' : 'var(--text-muted)' }}>
                  <span>
                    <ValueSentence text={line.words} />
                  </span>
                  <span style={muted}>
                    {(line.by && nameOf(line.by)) || 'A teammate'} · {formatDenverDateTimeShort(Date.parse(line.at))}
                    {line.undone ? ' · undone' : ''}
                  </span>
                  {row && line.standing && canUndo(row) && (
                    <button type="button" disabled={undoing === row.id} aria-label={`Undo: ${plainSentence(line.words)}`} style={{ ...wordPress, minHeight: isMobile ? 44 : undefined }} onClick={() => void undo(row)}>
                      {undoing === row.id ? 'Undoing…' : 'Undo'}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {record.length > RECORD_FIRST && (
          <button type="button" style={{ ...wordPress, alignSelf: 'flex-start', fontSize: '0.8125rem', minHeight: isMobile ? 44 : undefined }} onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show the newest five' : `Show all ${record.length} changes`}
          </button>
        )}
      </div>
    </section>
  )
}
