/**
 * Step 3 of the Sub NDA, job first, when the GC went first (punch list #456, step 4 of the plan): the card that reads
 * one job's GC levels and draws their review (`GcLevelsReview`). It reads three things: the job's newest picks with
 * the answer that stands, the builder as published now, and the Contract library paper the levels go on.
 *
 * A job no GC sent levels for draws nothing: the card is for the job's line that waits. A read that fails draws the
 * retry panel, and reads again by itself once the signal is back.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import type { PaperDef } from '../../lib/documentBuilder/documentBuilder'
import type { JobGcLevels } from '../../lib/documentBuilder/gcLevels'
import { supabaseGcLevelsIo, type GcLevelsIo } from '../../lib/documentBuilder/gcLevelsIo'
import type { BookSettingsPaper } from '../../lib/jobs/jobPaperSettingsIo'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { GcLevelsReview } from './GcLevelsReview'

type Props = {
  jobId: string
  /** The builder the GC walked, by its key. */
  builderKey: string
  /** The Contract library paper a job's levels go on. Null when the library has none built from settings. */
  bookDocumentId: string | null
  io?: GcLevelsIo
  /** Whether this reader may keep or decline. False draws the levels in bold, with no press. */
  canDecide?: boolean
  /** An answer landed: the list reads again. */
  onDecided?: (answer: 'kept' | 'declined') => void
}

type Read = { levels: JobGcLevels | null; builder: { def: PaperDef; revision: number } | null; book: BookSettingsPaper | null }

const CARD: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', display: 'grid', gap: 10, minWidth: 0 }
const CARD_TITLE: CSSProperties = { margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-strong)', lineHeight: 1.25 }
const MUTED: CSSProperties = { margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }
const NUMBER: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: 999, fontSize: '0.78rem', fontWeight: 700, flex: '0 0 auto', background: '#2563eb', color: 'white' }

export const GC_LEVELS_CARD_WORDS = {
  step: 'Review the paper',
  reading: "Reading the GC's levels",
  readFailed: "The GC's levels did not read.",
  notPublished: 'The builder is not published. Its levels cannot be named.',
} as const

export function GcLevelsReviewCard({ jobId, builderKey, bookDocumentId, io = supabaseGcLevelsIo, canDecide = true, onDecided }: Props) {
  const [read, setRead] = useState<Read | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [reading, setReading] = useState(true)
  const [tries, setTries] = useState(0)
  const live = useRef(true)

  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    setReading(true)
    void Promise.all([io.readByJob(builderKey, jobId), io.readBuilder(builderKey), bookDocumentId ? io.readBookPaper(bookDocumentId) : Promise.resolve(null)])
      .then(([byJob, builder, book]) => {
        if (cancelled) return
        setRead({ levels: byJob.get(jobId) ?? null, builder, book })
        setFailure(null)
      })
      .catch((e: unknown) => {
        if (!cancelled) setFailure(recoveryFailureFromError(e, GC_LEVELS_CARD_WORDS.readFailed))
      })
      .finally(() => {
        if (!cancelled) setReading(false)
      })
    return () => {
      cancelled = true
    }
  }, [io, builderKey, jobId, bookDocumentId, tries])

  const decided = useCallback(
    (answer: 'kept' | 'declined') => {
      // The card reads again, so it shows the answer as the database holds it, and the list is told.
      if (live.current) setTries((n) => n + 1)
      onDecided?.(answer)
    },
    [onDecided],
  )

  // A job no GC sent levels for has nothing to review.
  if (read && !read.levels && !failure) return null

  return (
    <div style={CARD} data-gc-levels-card={jobId}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={NUMBER} aria-hidden="true">
          3
        </span>
        <h2 style={CARD_TITLE}>{GC_LEVELS_CARD_WORDS.step}</h2>
      </div>
      {failure ? (
        <OfflineRetryPanel failure={failure} onRetry={() => setTries((n) => n + 1)} surface="documents-builder-gc-levels" idempotent busy={reading} />
      ) : !read ? (
        <p style={MUTED}>{`${GC_LEVELS_CARD_WORDS.reading}…`}</p>
      ) : !read.builder ? (
        <p style={MUTED}>{GC_LEVELS_CARD_WORDS.notPublished}</p>
      ) : read.levels ? (
        <GcLevelsReview levels={read.levels} builder={read.builder.def} revision={read.builder.revision} book={read.book} io={io} canDecide={canDecide} onDecided={decided} />
      ) : null}
    </div>
  )
}

export default GcLevelsReviewCard
