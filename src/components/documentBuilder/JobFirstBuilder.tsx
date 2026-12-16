/**
 * The Sub NDA, open on the job (punch list #456, steps 1 and 2; card #457): **Which job?**, the first of three steps
 * in the order the work goes. The list is the jobs that name a GC, newest first. Each line leads with the job's
 * address and says whether secrecy is on for its site. The box finds a job by its address, and past the list it
 * looks through every job, so one with no GC or an older one can be picked too.
 *
 * Picking a job folds the list to that job's line, marked *Picked*, and opens its site under it (`JobFirstSite`):
 * secrecy for our own people, and the paper an outside company signs. The pick is the address's, so a reload lands
 * on the same job, named at the head of the card (finding 675). Nothing here writes: the site's panel and the send
 * window do.
 *
 * At the top, before any pick, the screen says when the Contract library holds no paper ticked **Secrecy
 * agreement**, with the press that mends it. At the foot, one quiet press opens the builder's standard words.
 *
 * Every rule is `lib/documentBuilder/jobFirst.ts` and `jobFirstStanding.ts`. This file draws.
 */
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useAuth } from '../../hooks/useAuth'
import type { BuilderChipTone } from '../../lib/documentBuilder/builders'
import { JOB_FIRST_FIND_MIN, JOB_FIRST_NO_PAPERS, JOB_FIRST_SITE_WORDS, JOB_FIRST_STEPS, JOB_FIRST_WORDS as W, jobFirstCountWords, jobFirstHead, jobFirstLine, jobsMatching, otherJobs, otherJobsWords, type JobFirstJob } from '../../lib/documentBuilder/jobFirst'
import { JOB_FIRST_LIMIT, supabaseJobFirstIo, type JobFirstIo, type JobFirstPaper } from '../../lib/documentBuilder/jobFirstIo'
import { jobSiteStanding, type JobSiteFacts, type JobSiteStanding } from '../../lib/documentBuilder/jobFirstStanding'
import type { SiteSecrecyIo } from '../../lib/addresses/siteSecrecyIo'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { AgreementsContractLibrary } from '../documents/AgreementsContractLibrary'
import { EmptyState } from '../EmptyState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { JobFirstSite } from './JobFirstSite'

type Props = {
  /** How long the typing rests before the box looks through every job. A smoke hands 0. */
  findAfterMs?: number
  /** Today in the company's zone, which gives a day in another year its year. A smoke hands its own, so its words do not turn with the calendar. */
  today?: string
  /** The bar over the screen: the way back to the list of builders, the builder's name and where it stands. */
  bar: ReactNode
  /** The picked job, from the address, or null. */
  pickedJobId: string | null
  /** A job picked, or let go with null. The tab writes it to the address. */
  onPickJob: (jobId: string | null) => void
  /** The quiet press at the foot. */
  onStandardWords: () => void
  io?: JobFirstIo
  /** The site block's own reads and presses. A smoke hands a fake. */
  secrecyIo?: SiteSecrecyIo
}

const CARD: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', display: 'grid', gap: 10, minWidth: 0 }
const CARD_TITLE: CSSProperties = { margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-strong)', lineHeight: 1.25 }
const MUTED: CSSProperties = { margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }
const NUMBER: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: 999, fontSize: '0.78rem', fontWeight: 700, flex: '0 0 auto' }
const FIND: CSSProperties = { minHeight: 44, padding: '0 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '1rem', width: '100%', boxSizing: 'border-box' }
// A job's line is one whole press, a finger tall, and its words wrap inside it on a phone.
const JOB_PRESS: CSSProperties = { display: 'grid', gap: 2, width: '100%', minHeight: 44, padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer', minWidth: 0 }
const QUIET_PRESS: CSSProperties = { border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', borderRadius: 8, padding: '6px 12px', fontFamily: 'inherit', fontSize: '0.85rem', fontWeight: 600, minHeight: 44, cursor: 'pointer' }
const CHIP: CSSProperties = { display: 'inline-flex', alignItems: 'center', borderRadius: 999, padding: '1px 8px', fontSize: '0.72rem', fontWeight: 600, flex: '0 0 auto' }
const CHIP_TONES: Record<BuilderChipTone, CSSProperties> = {
  ok: { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' },
  wait: { background: 'var(--bg-muted)', color: 'var(--text-700)' },
  warn: { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' },
}
const LIST: CSSProperties = { margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }

/** The words of a job's line: its address and chips, then its name, number, GC and its site's fact. */
function JobLineWords({ job, standing, picked = false }: { job: JobFirstJob; standing: JobSiteStanding | null; picked?: boolean }) {
  return (
    <>
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 8px', alignItems: 'center', minWidth: 0 }}>
        <b style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-strong)', overflowWrap: 'anywhere', minWidth: 0 }}>{jobFirstHead(job)}</b>
        {picked ? <span style={{ ...CHIP, background: 'var(--bg-blue-tint)', color: 'var(--text-link)' }}>{W.picked}</span> : null}
        {standing ? <span style={{ ...CHIP, ...CHIP_TONES[standing.tone] }}>{standing.chip}</span> : null}
      </span>
      <span style={{ ...MUTED, overflowWrap: 'anywhere' }}>
        <ValueSentence text={jobFirstLine(job, standing?.says)} />
      </span>
    </>
  )
}

/** One job's line, a whole press. On a phone the chip drops under the address, and nothing runs off the side. */
function JobLine({ job, facts, today, onPick }: { job: JobFirstJob; facts: JobSiteFacts | undefined; today: string; onPick: () => void }) {
  const standing = facts ? jobSiteStanding(facts, today) : null
  return (
    <li style={{ display: 'grid', gap: 4, minWidth: 0 }}>
      <button type="button" data-job-first-job={job.id} data-standing={standing?.kind} onClick={onPick} style={JOB_PRESS}>
        <JobLineWords job={job} standing={standing} />
      </button>
    </li>
  )
}

export function JobFirstBuilder({ findAfterMs = 300, today = todayYmdInAppTz(), bar, pickedJobId, onPickJob, onStandardWords, io = supabaseJobFirstIo, secrecyIo }: Props) {
  const { role } = useAuth()
  const [jobs, setJobs] = useState<JobFirstJob[] | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [reading, setReading] = useState(true)
  const [tries, setTries] = useState(0)
  const [typed, setTyped] = useState('')
  /** Whether secrecy is on for each job's site, by job, and why that did not read. */
  const [facts, setFacts] = useState<ReadonlyMap<string, JobSiteFacts>>(new Map())
  const [standingFailed, setStandingFailed] = useState<string | null>(null)
  /** Counts what changed on a site from here: secrecy turned on or off, a paper sent, the library closed. Each reads the lines and the papers again. */
  const [changes, setChanges] = useState(0)
  /** What the box found through every job, for the words it was typed with, and why that did not read. */
  const [found, setFound] = useState<{ typed: string; jobs: JobFirstJob[] } | null>(null)
  const [findFailed, setFindFailed] = useState<string | null>(null)
  /** The papers ticked **Secrecy agreement**. Null before they are read, and when that read fails. */
  const [papers, setPapers] = useState<JobFirstPaper[] | null>(null)
  const [papersFailed, setPapersFailed] = useState<string | null>(null)
  /** The picked job, read by itself when neither the list nor the find holds it: a reload on an older job. */
  const [extra, setExtra] = useState<JobFirstJob | null>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const changed = useCallback(() => setChanges((n) => n + 1), [])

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

  // The papers a site can ask for. With none ticked, the screen says so at its top before any pick.
  useEffect(() => {
    let cancelled = false
    void io
      .readSecrecyPapers()
      .then((got) => {
        if (cancelled) return
        setPapers(got)
        setPapersFailed(null)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setPapers(null)
        setPapersFailed(formatErrorMessage(e, JOB_FIRST_SITE_WORDS.readFailed))
      })
    return () => {
      cancelled = true
    }
  }, [io, tries, changes])

  // Whether secrecy is on for each listed job's site: read after the list, so the list draws first and the chips follow.
  useEffect(() => {
    if (!jobs || jobs.length === 0) return
    let cancelled = false
    void io
      .readStandings(jobs)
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
  }, [io, jobs, changes])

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
          const more = await io.readStandings(got).catch(() => null)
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
  }, [io, term, findAfterMs])

  // The picked job is the address's. A job neither the list nor the find holds is read by itself, with its site.
  const listed = pickedJobId ? (jobs?.find((j) => j.id === pickedJobId) ?? found?.jobs.find((j) => j.id === pickedJobId) ?? null) : null
  const pickedJob = listed ?? (extra && extra.id === pickedJobId ? extra : null)
  const [pickGone, setPickGone] = useState(false)
  useEffect(() => {
    setPickGone(false)
    if (!pickedJobId || !jobs || listed) return
    let cancelled = false
    void io
      .readJob(pickedJobId)
      .then((got) => {
        if (cancelled) return
        if (got) setExtra(got)
        else setPickGone(true)
      })
      .catch(() => {
        if (!cancelled) setPickGone(true)
      })
    return () => {
      cancelled = true
    }
  }, [io, pickedJobId, jobs, listed])
  // The picked job's own site reads again with each change, whether or not the list holds the job.
  useEffect(() => {
    if (!pickedJob) return
    let cancelled = false
    void io
      .readStandings([pickedJob])
      .then((got) => {
        if (!cancelled) setFacts((was) => new Map([...was, ...got]))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [io, pickedJob, changes])

  const shown = useMemo(() => (jobs ? jobsMatching(jobs, typed) : []), [jobs, typed])
  const others = useMemo(() => (jobs && found && found.typed === term ? otherJobs(found.jobs, jobs) : []), [jobs, found, term])
  const finding = term.length >= JOB_FIRST_FIND_MIN && found?.typed !== term && findFailed == null
  const noPapers = papers != null && papers.length === 0
  const pickedFacts = pickedJob ? facts.get(pickedJob.id) : undefined
  // A pick whose job is gone lets go by itself, so the list is not hidden behind a job nobody can read.
  const folded = pickedJobId != null && !pickGone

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
        {noPapers ? (
          <div role="status" data-job-first-no-papers="top" style={{ display: 'grid', gap: 4, justifyItems: 'start', padding: '8px 10px', borderLeft: '3px solid var(--text-amber-800)', background: 'var(--bg-amber-tint)', borderRadius: '0 6px 6px 0' }}>
            <p style={{ ...MUTED, fontWeight: 700, color: 'var(--text-strong)' }}>{JOB_FIRST_NO_PAPERS.main}</p>
            <p style={{ ...MUTED, color: 'var(--text-700)' }}>{JOB_FIRST_NO_PAPERS.how}</p>
            <button type="button" style={QUIET_PRESS} onClick={() => setLibraryOpen(true)}>
              {JOB_FIRST_NO_PAPERS.press}
            </button>
          </div>
        ) : null}

        {failure ? (
          <OfflineRetryPanel failure={failure} onRetry={() => setTries((n) => n + 1)} surface="documents-builder-jobs" idempotent busy={reading} />
        ) : jobs == null ? (
          <p style={MUTED}>{`${W.reading}…`}</p>
        ) : folded ? (
          // The job is picked and its site is open under the card: the list folds to the one line, with the way back.
          <>
            {pickedJob ? (
              <div data-job-first-picked={pickedJob.id} style={{ ...JOB_PRESS, cursor: 'default', borderColor: 'var(--text-link)' }}>
                <JobLineWords job={pickedJob} standing={pickedFacts ? jobSiteStanding(pickedFacts, today) : null} picked />
              </div>
            ) : (
              <p style={MUTED}>{W.pickedReading}</p>
            )}
            <div>
              <button type="button" style={QUIET_PRESS} onClick={() => onPickJob(null)}>
                {W.pickAnother}
              </button>
            </div>
          </>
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
                  <JobLine key={job.id} job={job} facts={facts.get(job.id)} today={today} onPick={() => onPickJob(job.id)} />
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
                    <JobLine key={job.id} job={job} facts={facts.get(job.id)} today={today} onPick={() => onPickJob(job.id)} />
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
      </div>

      {folded && pickedJob ? (
        <JobFirstSite key={pickedJob.id} job={pickedJob} role={role} papers={papers} papersFailed={papersFailed} onChanged={changed} secrecyIo={secrecyIo} />
      ) : (
        // The steps that open under a picked job, named here so the order is plain before a pick.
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
      )}

      <div style={{ display: 'grid', gap: 6, justifyItems: 'start', padding: '2px 2px 0' }} data-job-first-foot="">
        <p style={MUTED}>{W.standardLead}</p>
        <button type="button" style={QUIET_PRESS} onClick={onStandardWords}>
          {W.standardPress}
        </button>
      </div>

      {/* The Contract library, in place, from the note at the top. The papers read again when it closes. */}
      <AgreementsContractLibrary
        open={libraryOpen}
        onClose={() => {
          setLibraryOpen(false)
          changed()
        }}
        onChanged={changed}
      />
    </div>
  )
}

export default JobFirstBuilder
