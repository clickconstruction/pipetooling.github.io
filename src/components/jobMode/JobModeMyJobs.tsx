import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useJobDetailModal } from '../../contexts/JobDetailModalContext'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { readJobUpdatesLook, writeJobUpdatesLook } from '../../lib/phoneLayout/jobUpdatesNewest'
import { MY_JOBS_COPY, buildMyJobs, jobsWithNew, myJobRowSaid, newCountWords, type MyJobRow } from '../../lib/jobMode/myJobs'
import { defaultMyJobsIo, type MyJobsIo, type MyJobsRead } from '../../lib/jobMode/myJobsIo'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { EmptyState } from '../EmptyState'
import OfflineRetryPanel from '../OfflineRetryPanel'

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

const deviceStorage = (): StorageLike | null => {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

const cardStyle: CSSProperties = {
  scrollMarginTop: 'calc(var(--app-top-chrome, 0px) + 8px)',
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 12,
  padding: '0.75rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.6rem',
}

const rowStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'stretch',
  gap: '0.15rem',
  width: '100%',
  minHeight: 44,
  padding: '0.5rem 0.6rem',
  textAlign: 'left',
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  color: 'var(--text-strong)',
  fontFamily: 'inherit',
  cursor: 'pointer',
  minWidth: 0,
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

function JobRow({ row, onOpen }: { row: MyJobRow; onOpen: (row: MyJobRow) => void }) {
  const count = newCountWords(row.newCount)
  return (
    <li style={{ listStyle: 'none', minWidth: 0 }}>
      <button type="button" data-testid={`my-job-${row.jobId}`} aria-label={myJobRowSaid(row)} onClick={() => onOpen(row)} style={rowStyle}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
          <span style={{ flex: '1 1 auto', minWidth: 0, fontSize: '0.92rem', fontWeight: 700, overflowWrap: 'anywhere' }}>{row.title}</span>
          {count ? (
            <span data-testid={`my-job-new-${row.jobId}`} style={newChipStyle}>
              {count}
            </span>
          ) : null}
        </span>
        {row.where ? <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{row.where}</span> : null}
        <span style={{ fontSize: '0.85rem', color: row.newCount > 0 ? 'var(--text-strong)' : 'var(--text-muted)', overflowWrap: 'anywhere' }}>{row.line}</span>
      </button>
    </li>
  )
}

export type JobModeMyJobsProps = {
  userId: string
  /** The reader's own name, for a note drawn before the app has its row. */
  userName?: string | null
  /** A helper or a sub: the database already answers only their jobs' notes. */
  fieldSeat: boolean
  /** The reads. A test hands fakes. */
  io?: MyJobsIo
  /** Where the looks are kept. A test hands its own. */
  storage?: StorageLike | null
  /** Today, by the app's calendar. A test hands a fixed day. */
  todayYmd?: string
  /** Opens a job. Left out, the job's window opens. */
  onOpenJob?: (jobId: string) => void
}

/**
 * Job Mode → Inbox → **My jobs** (punch list #498, PR 2): every job the person is on, with its newest note and how
 * many are new since they last looked. A press opens the job's window and keeps the look, the same look the Job
 * Mode card's Job updates row keeps. It changes nothing about who may read a note.
 */
export default function JobModeMyJobs({ userId, userName = null, fieldSeat, io = defaultMyJobsIo, storage, todayYmd, onOpenJob }: JobModeMyJobsProps) {
  const jobDetailModal = useJobDetailModal()
  const store = storage === undefined ? deviceStorage() : storage
  const today = todayYmd ?? todayYmdInAppTz()
  const [read, setRead] = useState<MyJobsRead | null>(null)
  const [error, setError] = useState<OfflineRecoveryLastError | null>(null)
  const [busy, setBusy] = useState(true)
  /** Goes up on a press, so the rows read the looks again. */
  const [lookRev, setLookRev] = useState(0)

  const load = useCallback(async () => {
    setBusy(true)
    try {
      const next = await io.load({ userId, fieldSeat, todayYmd: today })
      setRead(next)
      setError(null)
    } catch (e) {
      setError(recoveryFailureFromError(e, MY_JOBS_COPY.loadFailed))
    } finally {
      setBusy(false)
    }
  }, [io, userId, fieldSeat, today])

  useEffect(() => {
    void load()
  }, [load])

  const rows = useMemo(() => {
    if (!read) return []
    const looks: Record<string, string | null> = {}
    for (const id of new Set([...read.blockJobIds, ...read.notes.map((n) => n.jobId)])) looks[id] = readJobUpdatesLook(store, userId, id)
    return buildMyJobs({ notes: read.notes, blockJobIds: read.blockJobIds, labels: read.labels, viewer: { userId, name: userName }, looks, todayYmd: today })
    // lookRev: a press wrote a look, and the rows read it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read, store, userId, userName, today, lookRev])

  const open = useCallback(
    (row: MyJobRow) => {
      writeJobUpdatesLook(store, userId, row.jobId, new Date().toISOString())
      setLookRev((n) => n + 1)
      if (onOpenJob) onOpenJob(row.jobId)
      else jobDetailModal?.openJobDetail({ jobId: row.jobId, onClosed: () => void load() })
    },
    [store, userId, onOpenJob, jobDetailModal, load],
  )

  const withNew = jobsWithNew(rows)

  return (
    <section id="inbox-jobs" tabIndex={-1} aria-label={MY_JOBS_COPY.heading} data-testid="job-mode-my-jobs" style={cardStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <h2 style={{ margin: 0, flex: '1 1 auto', fontSize: '1rem', color: 'var(--text-strong)' }}>{MY_JOBS_COPY.heading}</h2>
        {withNew > 0 ? (
          <span data-testid="my-jobs-new-count" style={newChipStyle}>
            {newCountWords(withNew)}
          </span>
        ) : null}
      </div>
      {!read && busy ? (
        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{MY_JOBS_COPY.loading}</div>
      ) : error ? (
        <OfflineRetryPanel failure={error} onRetry={load} surface="my-jobs" idempotent busy={busy} />
      ) : rows.length === 0 ? (
        <EmptyState main={MY_JOBS_COPY.emptyMain} tail={MY_JOBS_COPY.emptyTail} compact />
      ) : (
        <>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{MY_JOBS_COPY.lead}</div>
          <ul style={{ margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {rows.map((row) => (
              <JobRow key={row.jobId} row={row} onOpen={open} />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
