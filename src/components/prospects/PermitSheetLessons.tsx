import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import type { FitSheet } from '../../lib/research/permitBand'
import type { SheetNumberKey } from '../../lib/research/permitSheet'
import { LESSON_DAYS, lessonPatterns, lessonsAgreeWords, lessonsCountedWords, lessonsHeading, sheetDisagreements, type SheetAnswer } from '../../lib/research/sheetLessons'
import { loadSheetAnswers } from '../../lib/research/sheetLessonsIo'
import { readLeftOffers, rememberLeftOffer } from '../../lib/research/sheetOfferMemory'
import { OFFER_LEFT_WORDS, isOfferLeft, sheetOffer, tooFewWords, type LeftOffers, type SheetOffer } from '../../lib/research/sheetOffers'
import { formatErrorMessage } from '../../utils/errorHandling'

/**
 * Permits, the answers teach the sheet (punch list #464, step 5): the mock-up's section 5, its count and
 * its patterns. Under the sheet, how many times in the last 30 days a person and the sheet disagreed, and
 * one paragraph a pattern with its count and what its permits had in common.
 *
 * The answers are read once when the sheet opens. They are read against the sheet as it stands, so a
 * number kept on the sheet above is counted here at once, with no second read. Every value is worked out,
 * so none is a press.
 *
 * Past a handful that agree, a pattern offers the one number that would have agreed with them, as a
 * press named for the change beside *Leave it* (`sheetOffers.ts`). The press keeps the number as the
 * sheet's own field does, so the panel's *Kept* line and its Undo follow. *Leave it* is kept on the device.
 */
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.8125rem' }
const offerPress: CSSProperties = { background: '#2563eb', color: '#ffffff', border: '1px solid #2563eb', borderRadius: 8, padding: '6px 12px', fontSize: '0.8125rem', fontWeight: 600, minHeight: 34, cursor: 'pointer', fontFamily: 'inherit' }
const smallPress: CSSProperties = { background: 'var(--surface)', color: 'var(--text-base)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', minHeight: 34, cursor: 'pointer', fontFamily: 'inherit' }

type Read = { state: 'reading' } | { state: 'held'; answers: SheetAnswer[] } | { state: 'absent' } | { state: 'failed'; why: string }

export function PermitSheetLessons({
  sheet,
  todayYmd,
  isMobile,
  onKeep,
  preview,
}: {
  sheet: FitSheet
  todayYmd: string
  isMobile: boolean
  /** Keep an offered number on the sheet, as the sheet's own field does. Absent, no change is offered. */
  onKeep?: (key: SheetNumberKey, value: number) => Promise<void>
  /** What an offered number would move on the skim, said before the press. */
  preview?: (key: SheetNumberKey, value: number) => ReactNode
}) {
  const [read, setRead] = useState<Read>({ state: 'reading' })
  const [asked, setAsked] = useState(0)
  const [left, setLeft] = useState<LeftOffers>(() => readLeftOffers())
  const [keeping, setKeeping] = useState<string | null>(null)
  const [refused, setRefused] = useState<{ patternKey: string; why: string } | null>(null)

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

  const take = async (offer: SheetOffer) => {
    if (!onKeep) return
    setKeeping(offer.patternKey)
    setRefused(null)
    try {
      await onKeep(offer.key, offer.value)
    } catch (e) {
      setRefused({ patternKey: offer.patternKey, why: formatErrorMessage(e) })
    } finally {
      setKeeping(null)
    }
  }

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
          {patterns.map((p) => {
            const offer = onKeep ? sheetOffer(p, disagreements, sheet) : null
            const isLeft = offer != null && isOfferLeft(left, offer, p.count)
            const few = onKeep ? tooFewWords(p) : ''
            return (
              <div key={p.key} data-sheet-lesson={p.key} style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.8125rem', lineHeight: 1.5 }}>
                <p data-sheet-lesson-words style={{ margin: 0 }}>
                  <ValueSentence text={p.words} />
                  {few ? (
                    <>
                      {' '}
                      <span style={{ color: 'var(--text-muted)' }}>
                        <ValueSentence text={few} />
                      </span>
                    </>
                  ) : null}
                </p>
                {offer && !isLeft && (
                  <div data-sheet-offer={offer.key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span>
                      <ValueSentence text={offer.words} />
                      {preview ? <> {preview(offer.key, offer.value)}</> : null}
                    </span>
                    <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button type="button" disabled={keeping != null} onClick={() => void take(offer)} style={{ ...offerPress, minHeight: isMobile ? 44 : 34, opacity: keeping != null ? 0.7 : 1 }}>
                        {keeping === offer.patternKey ? 'Keeping…' : offer.label}
                      </button>
                      <button type="button" disabled={keeping != null} onClick={() => setLeft(rememberLeftOffer(offer, p.count))} style={{ ...smallPress, minHeight: isMobile ? 44 : 34 }}>
                        Leave it
                      </button>
                    </span>
                    {refused?.patternKey === offer.patternKey && (
                      <span role="alert" style={{ color: 'var(--text-red-700)' }}>
                        {refused.why}
                      </span>
                    )}
                  </div>
                )}
                {offer && isLeft && (
                  <span data-sheet-offer-left style={muted}>
                    {OFFER_LEFT_WORDS}
                  </span>
                )}
              </div>
            )
          })}
          <span data-sheet-lessons-counted style={muted}>
            <ValueSentence text={lessonsCountedWords(answers.length)} />
          </span>
        </>
      )}
    </div>
  )
}
