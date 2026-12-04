import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import type { FitSheet } from '../../lib/research/permitBand'
import { LESSON_DAYS, lessonPatterns, lessonsAgreeWords, lessonsCountedWords, lessonsHeading, sheetDisagreements, type SheetAnswer } from '../../lib/research/sheetLessons'
import { loadSheetAnswers } from '../../lib/research/sheetLessonsIo'
import { formatErrorMessage } from '../../utils/errorHandling'

/**
 * Permits, the answers teach the sheet (punch list #464, step 5): the mock-up's section 5, its count and
 * its patterns. Under the sheet, how many times in the last 30 days a person and the sheet disagreed, and
 * one paragraph a pattern with its count and what its permits had in common.
 *
 * The answers are read once when the sheet opens. They are read against the sheet as it stands, so a
 * number kept on the sheet above is counted here at once, with no second read. It reads only: every
 * value is worked out, so none is a press. The offered change is not built yet.
 */
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.8125rem' }
const smallPress: CSSProperties = { background: 'var(--surface)', color: 'var(--text-base)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', minHeight: 34, cursor: 'pointer', fontFamily: 'inherit' }

type Read = { state: 'reading' } | { state: 'held'; answers: SheetAnswer[] } | { state: 'absent' } | { state: 'failed'; why: string }

export function PermitSheetLessons({ sheet, todayYmd, isMobile }: { sheet: FitSheet; todayYmd: string; isMobile: boolean }) {
  const [read, setRead] = useState<Read>({ state: 'reading' })
  const [asked, setAsked] = useState(0)

  useEffect(() => {
    let live = true
    setRead({ state: 'reading' })
    loadSheetAnswers(todayYmd).then(
      (answers) => live && setRead(answers ? { state: 'held', answers } : { state: 'absent' }),
      (e) => live && setRead({ state: 'failed', why: formatErrorMessage(e) }),
    )
    return () => {
      live = false
    }
  }, [todayYmd, asked])

  const answers = read.state === 'held' ? read.answers : null
  const disagreements = useMemo(() => (answers ? sheetDisagreements(answers, sheet) : []), [answers, sheet])
  const patterns = useMemo(() => lessonPatterns(disagreements), [disagreements])

  // The permits' read is not on the database: the sheet stands without this part.
  if (read.state === 'absent') return null

  return (
    <div data-sheet-lessons={read.state} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {read.state === 'reading' && (
        <>
          <b style={{ fontSize: '0.875rem' }}>The answers and the sheet</b>
          <span style={muted}>Reading the permits answered in the last {LESSON_DAYS} days.</span>
        </>
      )}
      {read.state === 'failed' && (
        <>
          <b style={{ fontSize: '0.875rem' }}>The answers and the sheet</b>
          <div role="alert" style={{ ...muted, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>{read.why}</span>
            <button type="button" onClick={() => setAsked((n) => n + 1)} style={{ ...smallPress, minHeight: isMobile ? 44 : 34 }}>
              Retry
            </button>
          </div>
        </>
      )}
      {answers && disagreements.length === 0 && (
        <>
          <b style={{ fontSize: '0.875rem' }}>The answers and the sheet</b>
          <span data-sheet-lessons-agree style={muted}>
            <ValueSentence text={lessonsAgreeWords(answers.length)} />
          </span>
        </>
      )}
      {answers && disagreements.length > 0 && (
        <>
          <span data-sheet-lessons-heading style={{ fontSize: '0.875rem', fontWeight: 600 }}>
            <ValueSentence text={lessonsHeading(disagreements.length)} />
          </span>
          {patterns.map((p) => (
            <p key={p.key} data-sheet-lesson={p.key} style={{ margin: 0, fontSize: '0.8125rem', lineHeight: 1.5 }}>
              <ValueSentence text={p.words} />
            </p>
          ))}
          <span data-sheet-lessons-counted style={muted}>
            <ValueSentence text={lessonsCountedWords(answers.length)} />
          </span>
        </>
      )}
    </div>
  )
}
