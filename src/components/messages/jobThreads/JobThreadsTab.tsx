import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { newestAsk } from '../../../lib/newestAsk'
import { useJobDetailModal } from '../../../contexts/JobDetailModalContext'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../../lib/offlineRecoveryState'
import { readJobUpdatesLook, writeJobUpdatesLook } from '../../../lib/phoneLayout/jobUpdatesNewest'
import { myJobRowSaid, newCountWords } from '../../../lib/jobMode/myJobs'
import {
  EVERY_JOB_LIMIT,
  JOB_THREADS_COPY,
  JOB_THREADS_SORTS,
  crewJobsWords,
  everyJobThreads,
  groupByCrew,
  jobThreadsTabCount,
  myJobThreads,
  quietPressLabel,
  quietPressSaid,
  readJobThreadsQuiet,
  searchJobThreads,
  toggleJobThreadsQuiet,
  writeJobThreadsQuiet,
  type JobThreadRow,
  type JobThreadsSort,
} from '../../../lib/messages/jobThreads'
import { defaultJobThreadsIo, type JobThreadsIo, type JobThreadsRead } from '../../../lib/messages/jobThreadsIo'
import { todayYmdInAppTz } from '../../../utils/dateUtils'
import { EmptyState } from '../../EmptyState'
import OfflineRetryPanel from '../../OfflineRetryPanel'

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

const deviceStorage = (): StorageLike | null => {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

const sortStyle = (on: boolean): CSSProperties => ({
  fontFamily: 'inherit',
  fontSize: '0.9rem',
  minHeight: 44,
  padding: '0.3rem 0.9rem',
  borderRadius: 999,
  border: `1px solid ${on ? 'var(--text-blue-500)' : 'var(--border-strong)'}`,
  background: on ? 'var(--bg-blue-tint)' : 'var(--surface)',
  color: on ? 'var(--text-blue-500)' : 'var(--text-600)',
  fontWeight: on ? 600 : 400,
  cursor: 'pointer',
})

const searchBox: CSSProperties = {
  padding: '0.55rem 0.8rem',
  minHeight: 44,
  borderRadius: 10,
  border: '1px solid var(--border-strong)',
  background: 'var(--surface)',
  color: 'var(--text-strong)',
  fontFamily: 'inherit',
  fontSize: '0.95rem',
  maxWidth: 560,
  width: '100%',
  boxSizing: 'border-box',
}

const rowStyle: CSSProperties = {
  flex: '1 1 auto',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'stretch',
  gap: '0.15rem',
  minWidth: 0,
  minHeight: 44,
  padding: '0.5rem 0.7rem',
  textAlign: 'left',
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  color: 'var(--text-strong)',
  fontFamily: 'inherit',
  cursor: 'pointer',
}

const quietPressStyle: CSSProperties = {
  flex: '0 0 auto',
  alignSelf: 'stretch',
  minHeight: 44,
  minWidth: 44,
  padding: '0.3rem 0.7rem',
  borderRadius: 10,
  border: '1px solid var(--border-strong)',
  background: 'var(--surface)',
  color: 'var(--text-600)',
  fontFamily: 'inherit',
  fontSize: '0.82rem',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
}

const newChipStyle: CSSProperties = {
  flex: '0 0 auto',
  padding: '0.05rem 0.45rem',
  borderRadius: 999,
  background: '#2563eb',
  color: '#fff',
  fontSize: '0.72rem',
  fontWeight: 700,
  whiteSpace: 'nowrap',
}

const quietChipStyle: CSSProperties = {
  flex: '0 0 auto',
  padding: '0.05rem 0.45rem',
  borderRadius: 999,
  border: '1px solid var(--border-strong)',
  color: 'var(--text-muted)',
  fontSize: '0.72rem',
  fontWeight: 600,
  whiteSpace: 'nowrap',
}

const listStyle: CSSProperties = { margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.45rem' }
const mutedLine: CSSProperties = { fontSize: '0.85rem', color: 'var(--text-muted)' }

function ThreadRow({ row, idPrefix, onOpen, onQuiet }: { row: JobThreadRow; idPrefix: string; onOpen: (row: JobThreadRow) => void; onQuiet: (row: JobThreadRow) => void }) {
  const count = newCountWords(row.newCount)
  return (
    <li style={{ listStyle: 'none', display: 'flex', gap: '0.4rem', alignItems: 'stretch', minWidth: 0 }} data-quiet={row.quiet ? '' : undefined}>
      <button type="button" data-testid={`${idPrefix}job-thread-${row.jobId}`} aria-label={myJobRowSaid(row)} onClick={() => onOpen(row)} style={{ ...rowStyle, opacity: row.quiet ? 0.75 : 1 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
          <span style={{ flex: '1 1 auto', minWidth: 0, fontSize: '0.95rem', fontWeight: 700, overflowWrap: 'anywhere' }}>{row.title}</span>
          {count ? (
            <span data-testid={`${idPrefix}job-thread-new-${row.jobId}`} style={newChipStyle}>
              {count}
            </span>
          ) : null}
          {row.quiet ? <span style={quietChipStyle}>{JOB_THREADS_COPY.quietChip}</span> : null}
        </span>
        {row.where ? <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{row.where}</span> : null}
        <span style={{ fontSize: '0.88rem', color: row.newCount > 0 ? 'var(--text-strong)' : 'var(--text-muted)', overflowWrap: 'anywhere' }}>{row.line}</span>
      </button>
      <button type="button" data-testid={`${idPrefix}job-thread-quiet-${row.jobId}`} aria-pressed={row.quiet} aria-label={quietPressSaid(row)} onClick={() => onQuiet(row)} style={quietPressStyle}>
        {quietPressLabel(row.quiet)}
      </button>
    </li>
  )
}

export type JobThreadsTabProps = {
  userId: string
  /** The reader's own name, for a note drawn before the app has its row. */
  userName?: string | null
  /** The open sort, kept in the address by the page. */
  sort: JobThreadsSort
  onSort: (sort: JobThreadsSort) => void
  /** A count for the current day, or null when yesterday’s list expires. */
  onCount?: (count: number | null) => void
  /** The reads. A test hands fakes. */
  io?: JobThreadsIo
  /** Where the looks and the quiet jobs are kept. A test hands its own. */
  storage?: StorageLike | null
  /** Today, by the app's calendar. A test hands a fixed day. */
  todayYmd?: string
  /** Opens a job. Left out, the job's window opens. */
  onOpenJob?: (jobId: string) => void
}

/**
 * Messages → **Job threads** (punch list #498, PR 3): every job's notes by job, sorted three ways. A press on a row
 * opens the job's window and keeps the look, the same look the phone's Inbox keeps, so the two agree. The press
 * beside a row makes the job quiet for this person on this device. It changes nothing about who may read a note.
 */
export default function JobThreadsTab({ userId, userName = null, sort, onSort, onCount, io = defaultJobThreadsIo, storage, todayYmd, onOpenJob }: JobThreadsTabProps) {
  const jobDetailModal = useJobDetailModal()
  const store = storage === undefined ? deviceStorage() : storage
  // A previous read may settle after midnight while the page is hidden.
  // Hold its day until the tab is visible, so it cannot start a hidden refresh.
  const calendarDay = todayYmd ?? todayYmdInAppTz()
  const lastVisibleDay = useRef(calendarDay)
  const today = todayYmd === undefined && typeof document !== 'undefined' && document.visibilityState === 'hidden' ? lastVisibleDay.current : calendarDay
  const [loaded, setLoaded] = useState<{ day: string; read: JobThreadsRead } | null>(null)
  const read = loaded?.day === today ? loaded.read : null
  const [error, setError] = useState<OfflineRecoveryLastError | null>(null)
  const [busy, setBusy] = useState(true)
  const [quiet, setQuiet] = useState<Set<string>>(() => readJobThreadsQuiet(store, userId))
  const [q, setQ] = useState('')
  /** Goes up on a press, so the rows read the looks again. */
  const [lookRev, setLookRev] = useState(0)

  const asks = useRef(newestAsk()).current
  const activeLoad = useRef<(() => Promise<void>) | null>(null)
  const load = useCallback(async function loadThreads() {
    // A job window can close after this tab unmounts or moves to another day.
    if (activeLoad.current !== loadThreads) return
    const stillNewest = asks.next()
    setBusy(true)
    try {
      const next = await io.load({ userId, todayYmd: today })
      if (!stillNewest()) return
      // Each accepted refresh must report a count, even when the IO reuses its result.
      setLoaded({ day: today, read: { ...next } })
      setError(null)
    } catch (e) {
      if (stillNewest()) setError(recoveryFailureFromError(e, JOB_THREADS_COPY.loadFailed))
    } finally {
      if (stillNewest()) setBusy(false)
    }
  }, [asks, io, userId, today])

  useEffect(() => {
    lastVisibleDay.current = today
    activeLoad.current = load
    void load()
    return () => {
      activeLoad.current = null
      asks.next()
    }
  }, [asks, load, today])

  const lists = useMemo(() => {
    if (!read) return null
    const viewer = { userId, name: userName }
    const looks: Record<string, string | null> = {}
    for (const id of new Set([...read.mine.blockJobIds, ...read.mine.notes.map((n) => n.jobId), ...read.everyNotes.map((n) => n.jobId)])) looks[id] = readJobUpdatesLook(store, userId, id)
    const shared = { viewer, looks, quiet, todayYmd: today }
    return {
      mine: myJobThreads({ notes: read.mine.notes, blockJobIds: read.mine.blockJobIds, labels: read.labels, ...shared }),
      every: everyJobThreads({ notes: read.everyNotes, labels: read.labels, ...shared }),
    }
    // lookRev: a press wrote a look, and the rows read it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read, store, userId, userName, today, quiet, lookRev])

  const tabCount = lists ? jobThreadsTabCount(lists.mine) : null
  useEffect(() => {
    // The tab can be the first component to render after midnight, even before the header.
    if (loaded) onCount?.(tabCount)
  }, [loaded, tabCount, onCount])

  const open = useCallback(
    (row: JobThreadRow) => {
      writeJobUpdatesLook(store, userId, row.jobId, new Date().toISOString())
      setLookRev((n) => n + 1)
      if (onOpenJob) onOpenJob(row.jobId)
      else jobDetailModal?.openJobDetail({ jobId: row.jobId, onClosed: () => void load() })
    },
    [store, userId, onOpenJob, jobDetailModal, load],
  )

  const flipQuiet = useCallback(
    (row: JobThreadRow) => {
      setQuiet((prev) => {
        const next = toggleJobThreadsQuiet(prev, row.jobId)
        writeJobThreadsQuiet(store, userId, next)
        return next
      })
    },
    [store, userId],
  )

  const all = lists ? (sort === 'mine' ? lists.mine : lists.every) : []
  const rows = searchJobThreads(all, q)
  const crews = sort === 'crew' && lists ? groupByCrew(rows, read?.people ?? {}) : []
  const anyQuiet = rows.some((r) => r.quiet)
  const cut = sort !== 'mine' && !!read && (read.cut || all.length >= EVERY_JOB_LIMIT)

  return (
    <section aria-label={JOB_THREADS_COPY.tab} data-testid="job-threads-tab" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', minWidth: 0 }}>
      <div role="radiogroup" aria-label={JOB_THREADS_COPY.sorts} style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
        {JOB_THREADS_SORTS.map((s) => {
          const on = sort === s.key
          return (
            <button key={s.key} type="button" role="radio" aria-checked={on} data-testid={`job-threads-sort-${s.key}`} onClick={() => !on && onSort(s.key)} style={sortStyle(on)}>
              {s.label}
            </button>
          )
        })}
      </div>
      <div style={mutedLine}>{JOB_THREADS_COPY.lead[sort]}</div>
      {!read && busy ? (
        <div style={mutedLine}>{JOB_THREADS_COPY.loading}</div>
      ) : error ? (
        <OfflineRetryPanel failure={error} onRetry={load} surface="job-threads" idempotent busy={busy} />
      ) : all.length === 0 ? (
        <EmptyState main={JOB_THREADS_COPY.empty[sort].main} tail={JOB_THREADS_COPY.empty[sort].tail} />
      ) : (
        <>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={JOB_THREADS_COPY.search} placeholder={JOB_THREADS_COPY.search} data-testid="job-threads-search" style={searchBox} />
          {rows.length === 0 ? (
            <div style={mutedLine} data-testid="job-threads-none">
              {JOB_THREADS_COPY.searchNone}
            </div>
          ) : sort === 'crew' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              {crews.map((crew) => {
                const count = newCountWords(crew.newCount)
                return (
                  <section key={crew.key || 'nobody'} aria-label={crew.title} data-testid={`job-threads-crew-${crew.key || 'nobody'}`} style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-strong)' }}>{crew.title}</h3>
                      <span style={mutedLine}>{crewJobsWords(crew.rows.length)}</span>
                      {count ? <span style={newChipStyle}>{count}</span> : null}
                    </div>
                    <ul style={listStyle}>
                      {crew.rows.map((row) => (
                        <ThreadRow key={row.jobId} row={row} idPrefix={`${crew.key || 'nobody'}-`} onOpen={open} onQuiet={flipQuiet} />
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          ) : (
            <ul style={listStyle}>
              {rows.map((row) => (
                <ThreadRow key={row.jobId} row={row} idPrefix="" onOpen={open} onQuiet={flipQuiet} />
              ))}
            </ul>
          )}
          {cut ? (
            <div style={mutedLine} data-testid="job-threads-cut">
              {JOB_THREADS_COPY.cut}
            </div>
          ) : null}
          {anyQuiet ? <div style={mutedLine}>{JOB_THREADS_COPY.quietNote}</div> : null}
        </>
      )}
    </section>
  )
}
