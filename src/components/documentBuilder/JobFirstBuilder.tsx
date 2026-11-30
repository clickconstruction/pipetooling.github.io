/**
 * The Sub NDA, open on the job (punch list #456, step 1): **Which job?**, the first of the four steps in the order
 * the work goes. The list is the jobs that name a GC, newest first, with a box that finds among them. Picking a job
 * opens that job's own settings window (`JobPaperSettingsWindow`, punch list #389), which walks the levels, shows
 * the review and requires the paper. Nothing here writes: the window does.
 *
 * Each line leads with the job's address and says how far its paper has come (step 2): a chip and the fact beside
 * it, from `jobFirstStanding.ts`. A job whose GC waits on the reader is first. The box finds a job by its address,
 * and past the list it looks through every job, so one with no GC or an older one can be picked too.
 *
 * At the foot, one quiet press opens the builder's standard words, the screen this one replaced. Which of the two is
 * open, and the job whose window is open, are the address's: the tab hands them down and takes each press back.
 *
 * Every rule is `lib/documentBuilder/jobFirst.ts`. This file draws.
 */
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { JobBuildPaper } from '../../lib/jobs/jobBuildDoor'
import { supabaseJobPaperSettingsIo, type JobPaperSettingsIo } from '../../lib/jobs/jobPaperSettingsIo'
import type { BuilderChipTone } from '../../lib/documentBuilder/builders'
import { JOB_FIRST_FIND_MIN, JOB_FIRST_NO_LIBRARY, JOB_FIRST_STEPS, JOB_FIRST_WORDS as W, sameHeld, jobFirstCountWords, jobFirstDoor, jobFirstHead, jobFirstLine, jobFirstTargetOf, jobsMatching, otherJobs, otherJobsWords, type JobFirstDoor, type JobFirstHeld, type JobFirstJob, type JobFirstPick, type JobFirstTarget } from '../../lib/documentBuilder/jobFirst'
import { jobPaperStanding, jobsWaitingFirst, type JobPaperFacts } from '../../lib/documentBuilder/jobFirstStanding'
import { JOB_FIRST_LIMIT, supabaseJobFirstIo, type JobFirstIo } from '../../lib/documentBuilder/jobFirstIo'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { EmptyState } from '../EmptyState'
import { JobBuildDoorWindow } from '../jobs/JobBuildDoorWindow'
import { JobPaperSettingsWindow } from '../jobs/JobPaperSettingsWindow'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

type Props = {
  /** The builder whose sends say a job's GC was asked: `sub-nda`. */
  builderKey: string
  /** How long the typing rests before the box looks through every job. A smoke hands 0. */
  findAfterMs?: number
  /** Today in the company's zone, which gives a day in another year its year. A smoke hands its own, so its words do not turn with the calendar. */
  today?: string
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
const CHIP: CSSProperties = { display: 'inline-flex', alignItems: 'center', borderRadius: 999, padding: '1px 8px', fontSize: '0.72rem', fontWeight: 600, flex: '0 0 auto' }
const CHIP_TONES: Record<BuilderChipTone, CSSProperties> = {
  ok: { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' },
  wait: { background: 'var(--bg-muted)', color: 'var(--text-700)' },
  warn: { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' },
}
const LIST: CSSProperties = { margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }

/** Why nothing opens, in amber, with the page that mends it. */
function HeldNote({ held, mark }: { held: JobFirstHeld; mark: 'library' | 'pick' }) {
  return (
    <div role="status" data-job-first-held={mark} style={{ display: 'grid', gap: 4, padding: '8px 10px', borderLeft: '3px solid var(--text-amber-800)', background: 'var(--bg-amber-tint)', borderRadius: '0 6px 6px 0' }}>
      {held.lines.map((line) => (
        <p key={line} style={{ ...MUTED, color: 'var(--text-700)' }}>
          {line}
        </p>
      ))}
      {held.door ? (
        <div>
          <Link to={held.door.to} style={DOOR_LINK}>
            {held.door.label}
          </Link>
        </div>
      ) : null}
    </div>
  )
}

/**
 * One job's line: its address first, then its name, number and GC, how far its paper has come, and the chip. The
 * whole line is one press. On a phone the chip drops under the address, and nothing runs off the side.
 */
function JobLine({ job, facts, today, picked, opening, onPick }: { job: JobFirstJob; facts: JobPaperFacts | undefined; today: string; picked: boolean; opening: boolean; onPick: () => void }) {
  const standing = facts ? jobPaperStanding(facts, today) : null
  return (
    <li style={{ display: 'grid', gap: 4, minWidth: 0 }}>
      <button type="button" data-job-first-job={job.id} data-standing={standing?.kind} aria-current={picked ? 'true' : undefined} onClick={onPick} style={{ ...JOB_PRESS, borderColor: picked ? 'var(--text-link)' : standing?.kind === 'gc-waits' ? 'var(--text-amber-700)' : 'var(--border)' }}>
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 8px', alignItems: 'center', minWidth: 0 }}>
          <b style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-strong)', overflowWrap: 'anywhere', minWidth: 0 }}>{jobFirstHead(job)}</b>
          {standing ? <span style={{ ...CHIP, ...CHIP_TONES[standing.tone] }}>{standing.chip}</span> : null}
        </span>
        <span style={{ ...MUTED, overflowWrap: 'anywhere' }}>{picked && opening ? W.opening : <ValueSentence text={jobFirstLine(job, standing?.says)} />}</span>
      </button>
    </li>
  )
}

/** What was read for the picked job, and what its pick does. */
type Opened = { jobId: string; pick: JobFirstPick; door: JobFirstDoor }

export function JobFirstBuilder({ builderKey, findAfterMs = 300, today = todayYmdInAppTz(), bar, pickedJobId, onPickJob, onStandardWords, io = supabaseJobFirstIo, settingsIo = supabaseJobPaperSettingsIo }: Props) {
  const [jobs, setJobs] = useState<JobFirstJob[] | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [reading, setReading] = useState(true)
  const [tries, setTries] = useState(0)
  const [typed, setTyped] = useState('')
  const [opened, setOpened] = useState<Opened | null>(null)
  const [openFailed, setOpenFailed] = useState<{ jobId: string; words: string } | null>(null)
  /** The paper picked from *Which paper?*, for the job whose window is open. */
  const [chosen, setChosen] = useState<{ jobId: string; target: JobFirstTarget } | null>(null)
  /** How far each job's paper has come, by job, and why that did not read. */
  const [facts, setFacts] = useState<ReadonlyMap<string, JobPaperFacts>>(new Map())
  const [standingFailed, setStandingFailed] = useState<string | null>(null)
  /** What the box found through every job, for the words it was typed with, and why that did not read. */
  const [found, setFound] = useState<{ typed: string; jobs: JobFirstJob[] } | null>(null)
  const [findFailed, setFindFailed] = useState<string | null>(null)
  /** False once the library is read and holds nothing to build from. Null before, and when that read fails. */
  const [builds, setBuilds] = useState<boolean | null>(null)

  // With nothing in the library to build from, no pick opens a window. The screen says so once, before any pick.
  useEffect(() => {
    let cancelled = false
    void io
      .readLibraryBuilds()
      .then((got) => {
        if (!cancelled) setBuilds(got)
      })
      .catch(() => {
        // The pick itself says why nothing opens, so a failed read here says nothing.
        if (!cancelled) setBuilds(null)
      })
    return () => {
      cancelled = true
    }
  }, [io, tries])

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

  // How far each listed job's paper has come: read after the list, so the list draws first and the chips follow.
  useEffect(() => {
    if (!jobs || jobs.length === 0) return
    let cancelled = false
    void io
      .readStandings(builderKey, jobs)
      .then((got) => {
        if (cancelled) return
        setFacts((was) => new Map([...was, ...got]))
        setStandingFailed(null)
      })
      .catch((e: unknown) => {
        if (!cancelled) setStandingFailed(formatErrorMessage(e, W.standingFailed))
      })
    return () => {
      cancelled = true
    }
  }, [io, builderKey, jobs])

  // Past the list, the box looks through every job, a moment after the typing rests. What it adds gets its chips too.
  const term = typed.trim()
  useEffect(() => {
    setFindFailed(null)
    if (term.length < JOB_FIRST_FIND_MIN) {
      setFound(null)
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      void io
        .findJobs(term)
        .then(async (got) => {
          if (cancelled) return
          setFound({ typed: term, jobs: got })
          const more = await io.readStandings(builderKey, got).catch(() => null)
          if (!cancelled && more) setFacts((was) => new Map([...was, ...more]))
        })
        .catch((e: unknown) => {
          if (!cancelled) setFindFailed(formatErrorMessage(e, W.findFailed))
        })
    }, findAfterMs)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [io, builderKey, term, findAfterMs])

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
  // What waits on the reader is first, then newest first.
  const shown = useMemo(() => (jobs ? jobsWaitingFirst(jobsMatching(jobs, typed), facts) : []), [jobs, typed, facts])
  const others = useMemo(() => (jobs && found && found.typed === term ? jobsWaitingFirst(otherJobs(found.jobs, jobs), facts) : []), [jobs, found, term, facts])
  const finding = term.length >= JOB_FIRST_FIND_MIN && found?.typed !== term && findFailed == null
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
        {builds === false ? <HeldNote held={JOB_FIRST_NO_LIBRARY} mark="library" /> : null}

        {failure ? (
          <OfflineRetryPanel failure={failure} onRetry={() => setTries((n) => n + 1)} surface="documents-builder-jobs" idempotent busy={reading} />
        ) : jobs == null ? (
          <p style={MUTED}>{`${W.reading}…`}</p>
        ) : (
          <>
            <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={W.find} aria-label={W.findHint} style={FIND} />
            {jobs.length === 0 && !term ? (
              <EmptyState compact finger main={W.none} next={{ label: W.noneNext, to: W.noneTo }} tail={W.noneTail} />
            ) : (
              <p style={MUTED} data-job-first-count="">
                <ValueSentence text={jobFirstCountWords(shown.length, jobs.length, JOB_FIRST_LIMIT, typed)} />
              </p>
            )}
            {standingFailed ? (
              <p role="status" style={MUTED} data-job-first-standing-failed="">
                {standingFailed}
              </p>
            ) : null}
            {shown.length > 0 ? (
              <ul style={LIST}>
                {shown.map((job) => (
                  <JobLine key={job.id} job={job} facts={facts.get(job.id)} today={today} picked={job.id === pickedJobId} opening={opening} onPick={() => onPickJob(job.id)} />
                ))}
              </ul>
            ) : null}
            {others.length > 0 ? (
              <>
                <p style={MUTED} data-job-first-others="">
                  <ValueSentence text={otherJobsWords(others.length)} />
                </p>
                <ul style={LIST}>
                  {others.map((job) => (
                    <JobLine key={job.id} job={job} facts={facts.get(job.id)} today={today} picked={job.id === pickedJobId} opening={opening} onPick={() => onPickJob(job.id)} />
                  ))}
                </ul>
              </>
            ) : null}
            {finding ? <p style={MUTED}>{W.finding}</p> : null}
            {findFailed ? (
              <p role="status" style={MUTED} data-job-first-find-failed="">
                {findFailed}
              </p>
            ) : null}
            {term && shown.length === 0 && others.length === 0 && !finding ? <EmptyState compact finger {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: W.noun, query: typed }), { onPress: () => setTyped('') })} /> : null}
          </>
        )}

        {openFailed && openFailed.jobId === pickedJobId ? (
          <p role="alert" style={REFUSAL}>
            {openFailed.words}
          </p>
        ) : null}
        {/* A pick's own note. The library's note is at the top already, so it is not said twice. */}
        {door?.kind === 'held' && !(builds === false && sameHeld(door, JOB_FIRST_NO_LIBRARY)) ? <HeldNote held={door} mark="pick" /> : null}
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
