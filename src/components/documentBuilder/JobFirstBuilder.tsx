/**
 * The Sub NDA, open on the job (punch list #456, step 1): **Which job?**, the first of the four steps in the order
 * the work goes. The list is the jobs that name a GC, newest first, with a box that finds among them. Picking a job
 * opens that job's own settings window (`JobPaperSettingsWindow`, punch list #389), which walks the levels, shows
 * the review and requires the paper. Nothing here writes: the window does.
 *
 * At the foot, one quiet press opens the builder's standard words, the screen this one replaced. Which of the two is
 * open, and the job whose window is open, are the address's: the tab hands them down and takes each press back.
 *
 * Every rule is `lib/documentBuilder/jobFirst.ts`. This file draws.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { JobBuildPaper } from '../../lib/jobs/jobBuildDoor'
import { supabaseJobPaperSettingsIo, type JobPaperSettingsIo } from '../../lib/jobs/jobPaperSettingsIo'
import { JOB_FIRST_STEPS, JOB_FIRST_WORDS as W, jobFirstCountWords, jobFirstDoor, jobFirstLine, jobFirstTargetOf, jobsMatching, type JobFirstDoor, type JobFirstJob, type JobFirstPick, type JobFirstTarget } from '../../lib/documentBuilder/jobFirst'
import { JOB_FIRST_LIMIT, supabaseJobFirstIo, type JobFirstIo } from '../../lib/documentBuilder/jobFirstIo'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { formatErrorMessage } from '../../utils/errorHandling'
import { EmptyState } from '../EmptyState'
import { JobBuildDoorWindow } from '../jobs/JobBuildDoorWindow'
import { JobPaperSettingsWindow } from '../jobs/JobPaperSettingsWindow'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

type Props = {
  /** The bar over the screen: the way back to the list of builders, the builder's name and where it stands. */
  bar: ReactNode
  /** The job whose window the address opens, or null. */
  pickedJobId: string | null
  /** A job picked, or its window closed with null. The tab writes it to the address. */
  onPickJob: (jobId: string | null) => void
  /** The quiet press at the foot. */
  onStandardWords: () => void
  io?: JobFirstIo
  /** The job's settings window's own reads and writes. A smoke hands its own in. */
  settingsIo?: JobPaperSettingsIo
}

const CARD: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', display: 'grid', gap: 10, minWidth: 0 }
const CARD_TITLE: CSSProperties = { margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-strong)', lineHeight: 1.25 }
const MUTED: CSSProperties = { margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }
const REFUSAL: CSSProperties = { margin: 0, fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-red-700)' }
const NUMBER: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: 999, fontSize: '0.78rem', fontWeight: 700, flex: '0 0 auto' }
const FIND: CSSProperties = { minHeight: 44, padding: '0 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '1rem', width: '100%', boxSizing: 'border-box' }
// A job's line is one whole press, a finger tall, and its words wrap inside it on a phone.
const JOB_PRESS: CSSProperties = { display: 'grid', gap: 2, width: '100%', minHeight: 44, padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer', minWidth: 0 }
const QUIET_PRESS: CSSProperties = { border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', borderRadius: 8, padding: '6px 12px', fontFamily: 'inherit', fontSize: '0.85rem', fontWeight: 600, minHeight: 44, cursor: 'pointer' }
const DOOR_LINK: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 44, color: 'var(--text-link)', fontWeight: 600, fontSize: '0.85rem' }

/** What was read for the picked job, and what its pick does. */
type Opened = { jobId: string; pick: JobFirstPick; door: JobFirstDoor }

export function JobFirstBuilder({ bar, pickedJobId, onPickJob, onStandardWords, io = supabaseJobFirstIo, settingsIo = supabaseJobPaperSettingsIo }: Props) {
  const [jobs, setJobs] = useState<JobFirstJob[] | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [reading, setReading] = useState(true)
  const [tries, setTries] = useState(0)
  const [typed, setTyped] = useState('')
  const [opened, setOpened] = useState<Opened | null>(null)
  const [openFailed, setOpenFailed] = useState<{ jobId: string; words: string } | null>(null)
  /** The paper picked from *Which paper?*, for the job whose window is open. */
  const [chosen, setChosen] = useState<{ jobId: string; target: JobFirstTarget } | null>(null)

  useEffect(() => {
    let cancelled = false
    setReading(true)
    void io
      .readJobs()
      .then((got) => {
        if (cancelled) return
        setJobs(got)
        setFailure(null)
      })
      .catch((e: unknown) => {
        if (!cancelled) setFailure(recoveryFailureFromError(e, W.readFailed))
      })
      .finally(() => {
        if (!cancelled) setReading(false)
      })
    return () => {
      cancelled = true
    }
  }, [io, tries])

  // The picked job is the address's. Its papers are read each time one is picked, so a paper required a moment ago
  // opens to be changed and never to be required twice.
  useEffect(() => {
    setOpened(null)
    setChosen(null)
    setOpenFailed(null)
    if (!pickedJobId) return
    let cancelled = false
    void io
      .readPick(pickedJobId)
      .then((pick) => {
        if (!cancelled) setOpened({ jobId: pickedJobId, pick, door: jobFirstDoor(pick) })
      })
      .catch((e: unknown) => {
        if (!cancelled) setOpenFailed({ jobId: pickedJobId, words: formatErrorMessage(e, W.openFailed) })
      })
    return () => {
      cancelled = true
    }
  }, [io, pickedJobId])

  const close = () => onPickJob(null)
  const door = opened && opened.jobId === pickedJobId ? opened.door : null
  const target: JobFirstTarget | null = door?.kind === 'window' ? door.target : chosen && chosen.jobId === pickedJobId ? chosen.target : null
  const shown = jobs ? jobsMatching(jobs, typed) : []
  const opening = pickedJobId != null && door == null && openFailed == null

  return (
    <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
      {bar}
      <div style={CARD} data-job-first="">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ ...NUMBER, background: '#2563eb', color: 'white' }} aria-hidden="true">
            1
          </span>
          <h2 style={CARD_TITLE}>{W.step}</h2>
        </div>
        <p style={MUTED}>{W.lead}</p>

        {failure ? (
          <OfflineRetryPanel failure={failure} onRetry={() => setTries((n) => n + 1)} surface="documents-builder-jobs" idempotent busy={reading} />
        ) : jobs == null ? (
          <p style={MUTED}>{`${W.reading}…`}</p>
        ) : jobs.length === 0 ? (
          <EmptyState compact finger main={W.none} next={{ label: W.noneNext, to: W.noneTo }} tail={W.noneTail} />
        ) : (
          <>
            <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={W.find} aria-label={W.findHint} style={FIND} />
            <p style={MUTED} data-job-first-count="">
              <ValueSentence text={jobFirstCountWords(shown.length, jobs.length, JOB_FIRST_LIMIT, typed)} />
            </p>
            {shown.length === 0 ? (
              <EmptyState compact finger {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: W.noun, query: typed }), { onPress: () => setTyped('') })} />
            ) : (
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }}>
                {shown.map((job) => {
                  const picked = job.id === pickedJobId
                  return (
                    <li key={job.id} style={{ display: 'grid', gap: 4, minWidth: 0 }}>
                      <button type="button" data-job-first-job={job.id} aria-current={picked ? 'true' : undefined} onClick={() => onPickJob(job.id)} style={{ ...JOB_PRESS, borderColor: picked ? 'var(--text-link)' : 'var(--border)' }}>
                        <b style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-strong)', overflowWrap: 'anywhere' }}>{job.name || W.noName}</b>
                        <span style={{ ...MUTED, overflowWrap: 'anywhere' }}>{picked && opening ? W.opening : jobFirstLine(job)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}

        {openFailed && openFailed.jobId === pickedJobId ? (
          <p role="alert" style={REFUSAL}>
            {openFailed.words}
          </p>
        ) : null}
        {door?.kind === 'held' ? (
          <div role="status" data-job-first-held="" style={{ display: 'grid', gap: 4, padding: '8px 10px', borderLeft: '3px solid var(--text-amber-800)', background: 'var(--bg-amber-tint)', borderRadius: '0 6px 6px 0' }}>
            {door.lines.map((line) => (
              <p key={line} style={{ ...MUTED, color: 'var(--text-700)' }}>
                {line}
              </p>
            ))}
            {door.door ? (
              <div>
                <Link to={door.door.to} style={DOOR_LINK}>
                  {door.door.label}
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* The other three steps are the picked job's window. They are named here so the order is plain before a pick. */}
      <div style={{ ...CARD, gap: 8 }} data-job-first-steps="">
        <p style={{ ...MUTED, fontWeight: 600, color: 'var(--text-700)' }}>{W.after}</p>
        <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }}>
          {JOB_FIRST_STEPS.filter((s) => s.n > 1).map((s) => (
            <li key={s.n} style={{ display: 'flex', gap: 8, alignItems: 'baseline', minWidth: 0 }}>
              <span style={{ ...NUMBER, background: 'var(--bg-muted)', color: 'var(--text-700)', alignSelf: 'center' }} aria-hidden="true">
                {s.n}
              </span>
              <span style={{ minWidth: 0, fontSize: '0.85rem', color: 'var(--text-base)' }}>
                <b style={{ fontWeight: 700, color: 'var(--text-strong)' }}>{s.name}</b> <span style={{ color: 'var(--text-muted)' }}>{s.says}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div style={{ display: 'grid', gap: 6, justifyItems: 'start', padding: '2px 2px 0' }} data-job-first-foot="">
        <p style={MUTED}>{W.standardLead}</p>
        <button type="button" style={QUIET_PRESS} onClick={onStandardWords}>
          {W.standardPress}
        </button>
      </div>

      {pickedJobId && door?.kind === 'choose' && !target ? (
        <JobBuildDoorWindow door={door} onClose={close} onPick={(paper: JobBuildPaper) => opened && setChosen({ jobId: pickedJobId, target: jobFirstTargetOf(opened.pick, paper) })} />
      ) : null}
      {pickedJobId && target ? (
        <JobPaperSettingsWindow
          job={{ id: pickedJobId }}
          target={target}
          io={settingsIo}
          onClose={close}
          onDone={() => {
            close()
            // The job's papers changed: the list reads again, so what it says of each job is as the database now holds it.
            setTries((n) => n + 1)
          }}
        />
      ) : null}
    </div>
  )
}

export default JobFirstBuilder
