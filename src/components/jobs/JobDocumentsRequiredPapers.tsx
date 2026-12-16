import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useConfirmDialog, usePromptDialog } from '../../contexts/ConfirmDialogContext'
import { useToastContext } from '../../contexts/ToastContext'
import { jobPapersChanged } from '../../hooks/useJobsClosedToMe'
import { batchOutcomeWords } from '../../lib/batchWords'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import {
  type BookPaperRow,
  type JobPaperPerson,
  type JobPapersRoster,
  type PickablePaper,
  ALL_PAPERS_ON_JOB,
  FROM_LIBRARY,
  FROM_LIBRARY_FORM,
  GC_OWN_FORM,
  NO_PAPERS_WORDS,
  OPEN_LIBRARY,
  PICK_FROM_LIBRARY,
  SITE_PAPER_WORDS,
  canBeGcOwn,
  cellFor,
  cellWords,
  copyLinksLabel,
  gcOwnToast,
  lockStageNote,
  noLinkReason,
  owedPapers,
  peopleWhoCannotSign,
  personRoleLabel,
  pickablePapers,
  requireButton,
  requireFoot,
  requiredToast,
  rosterSummary,
  signingLinksText,
} from '../../lib/jobs/jobPapers'
import type { JobPaperRemovedDeleteIo } from '../../lib/jobs/jobPaperRemovedDeleteIo'
import { supabaseJobPapersIo, type JobPapersIo } from '../../lib/jobs/jobPapersIo'
import { NO_FILE_WORDS, cannotSignWords, deskHrefForLogin } from '../../lib/jobs/jobPapersNoFile'
import { supabaseJobPaperProposalsIo, type JobPaperProposal, type JobPaperProposalsIo } from '../../lib/jobs/jobPaperProposalsIo'
import { supabaseJobPaperSettingsIo, type JobPaperSettingsIo, type JobSettingsPaper } from '../../lib/jobs/jobPaperSettingsIo'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { formatErrorMessage } from '../../utils/errorHandling'
import { EmptyState } from '../EmptyState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { documentsHeading, documentsQuietButton, documentsTd, documentsTh } from './jobDocumentsStyles'
import { JobPaperProposalCard } from './JobPaperProposalCard'
import { JobPaperSettingsWindow, type JobPaperSettingsTarget } from './JobPaperSettingsWindow'
import { JobBuildDoorWindow } from './JobBuildDoorWindow'
import { JOB_BUILD_DOOR_WORDS, jobBuildDoor, type JobBuildDoor } from '../../lib/jobs/jobBuildDoor'
import { canStartBuiltPaper } from '../../lib/contracts/levelsRoad'
import { JOB_PICK_WORDS, jobPaperPick, type JobPickGroupKey } from '../../lib/jobs/jobPaperPick'
import { SECRECY_TICK_WORDS } from '../../lib/contracts/secrecyTag'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { AgreementsContractLibrary } from '../documents/AgreementsContractLibrary'
import { JobPapersTakenOff } from './JobPapersTakenOff'

const muted: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }
const paperRow: CSSProperties = { display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', padding: '0.2rem 0.6rem', minHeight: 44, border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)' }
// A word that is a press takes a finger: 44 px tall, with room either side so two of them do not sit shoulder to shoulder.
const linkPress: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 44, border: 'none', background: 'transparent', padding: '0 0.5rem', cursor: 'pointer', font: 'inherit', color: 'var(--text-link)', fontWeight: 600, fontSize: '0.8125rem', whiteSpace: 'nowrap' }
const rowPresses: CSSProperties = { display: 'inline-flex', alignItems: 'center', marginLeft: 'auto' }
const bluePress: CSSProperties = { minHeight: 44, padding: '0.5rem 0.85rem', fontSize: '0.8125rem', fontWeight: 600, borderRadius: 7, cursor: 'pointer', border: '1px solid #2563eb', background: '#2563eb', color: '#fff' }
const deadPress: CSSProperties = { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, border: '1px solid transparent', cursor: 'not-allowed' }
const stateChip: CSSProperties = { display: 'inline-block', fontSize: '0.7rem', fontWeight: 600, padding: '0.05rem 0.5rem', borderRadius: 999, whiteSpace: 'nowrap' }
const note: CSSProperties = { ...muted, padding: '0.45rem 0.6rem', borderLeft: '3px solid var(--text-amber-800)', background: 'var(--bg-amber-tint)', color: 'var(--text-700)', borderRadius: '0 6px 6px 0' }

type Busy = 'save' | `remove:${string}` | `links:${string}` | `own:${string}` | null

/** The tick that says a form is the GC's own (#389 step 7). A control of its own beside the form's line, a finger tall. */
function OwnTick({ paperName, checked, disabled, onChange }: { paperName: string; checked: boolean; disabled: boolean; onChange: (next: boolean) => void }) {
  return (
    <label data-job-paper-own-tick="" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', minHeight: 44, padding: '0 0.4rem', fontSize: '0.8125rem', color: 'var(--text-700)', cursor: disabled ? 'not-allowed' : 'pointer' }}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={`${paperName}: ${GC_OWN_FORM.tick}`} style={{ width: 18, height: 18, margin: 0 }} />
      {GC_OWN_FORM.tick}
    </label>
  )
}

/**
 * Papers before this job opens (step 2 of seven): on the job window's Documents tab the office picks papers from
 * the Contract library and saves, and everyone signs each one, the office too. The save button names its count and the
 * line under it says how many people it reaches. Below, the roster: each person against each paper, with a press
 * that copies their signing links to text them. Whoever saves owes the papers too: the job's prompt asks them at once
 * (`JobPapersGateModal`). Taking a paper off keeps every signature. Office only: the caller draws it for an office role.
 *
 * A form can be the GC's own (#389 step 7): a tick beside the form's line in the picker picks it marked, the unsaved
 * row keeps the tick, and a required form's row saves it in place. The mark changes what the GC's page says and no form.
 *
 * Under the papers a dev on a ZZ test job reads **Taken-off papers**, a folded line with **Delete…** (punch list #443,
 * row 10, `JobPapersTakenOff`). It needs the viewer's role and the job's names, so a caller that hands neither draws none.
 */
export function JobDocumentsRequiredPapers({
  job,
  role,
  io = supabaseJobPapersIo,
  settingsIo = supabaseJobPaperSettingsIo,
  proposalsIo = supabaseJobPaperProposalsIo,
  removedIo,
  onOverlayOpenChange,
  reloadKey = 0,
  onSitePapers,
}: {
  /** The job's names say whether it is a ZZ test job. A caller that knows only the id hands only the id. */
  job: { id: string; job_name?: string | null; customer_name?: string | null }
  /** The viewer's role, for the dev's fold of taken-off papers and the dev's press to the builder. Left out, neither is drawn. */
  role?: string | null
  /** The read and the delete of a test job's taken-off papers. */
  removedIo?: JobPaperRemovedDeleteIo
  io?: JobPapersIo
  /** The reads and writes of a paper built from settings (#389 step 4). */
  settingsIo?: JobPaperSettingsIo
  proposalsIo?: JobPaperProposalsIo
  onOverlayOpenChange?: (open: boolean) => void
  /** A number the tab raises when a neighbour changed the job's papers: the site's secrecy turned on or off. */
  reloadKey?: number
  /** Told the sites whose secrecy put a paper on this job, each time the roster reads (punch list #439, finding 45). */
  onSitePapers?: (siteSecrecyIds: string[]) => void
}) {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const promptDialog = usePromptDialog()
  const [roster, setRoster] = useState<JobPapersRoster | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [loading, setLoading] = useState(false)
  const [book, setBook] = useState<BookPaperRow[] | null>(null)
  const [bookFailure, setBookFailure] = useState<OfflineRecoveryLastError | null>(null)
  // The two doors under the list (punch list #439): the library in place, and the builder.
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [buildDoor, setBuildDoor] = useState<Exclude<JobBuildDoor, { kind: 'open' }> | null>(null)
  const [adding, setAdding] = useState(false)
  // Finding a paper in a long list (punch list #439): what is typed, and the groups whose Show press was used.
  const [findTyped, setFindTyped] = useState('')
  const [openedGroups, setOpenedGroups] = useState<JobPickGroupKey[]>([])
  const [pending, setPending] = useState<PickablePaper[]>([])
  // The unsaved forms ticked as the GC's own, by Book entry, and the required forms that carry the mark. Null: not read.
  const [pendingOwn, setPendingOwn] = useState<string[]>([])
  const [ownIds, setOwnIds] = useState<string[] | null>([])
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)
  const [held, setHeld] = useState<{ head: string; lines: string[] } | null>(null)
  // Papers built from settings (#389 step 4): what this job set on each, and the window that sets them.
  const [settingsPapers, setSettingsPapers] = useState<JobSettingsPaper[]>([])
  // What the job's GC proposed and the office has not answered (step 6). At most one a paper.
  const [proposals, setProposals] = useState<JobPaperProposal[]>([])
  const [settingsTarget, setSettingsTarget] = useState<JobPaperSettingsTarget | null>(null)
  // Counts the reads of the job's papers that landed. The dev's fold of taken-off papers reads again on each.
  const [reads, setReads] = useState(0)
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const next = await io.readRoster(job.id)
      if (!live.current) return
      setRoster(next)
      setFailure(null)
      setReads((n) => n + 1)
      // Only a job with papers can hold one built from settings, so a job with none takes no second read.
      const built = next.papers.length > 0 ? await settingsIo.readSettingsPapers(job.id) : []
      if (live.current) setSettingsPapers(built)
      // Only a paper built from settings takes a proposal. A read of them that fails shows none, and the rest still draws.
      const waiting = built.length > 0 ? await proposalsIo.readWaiting(job.id).catch(() => []) : []
      if (live.current) setProposals(waiting)
      // Only a form can be the GC's own. A read that fails draws no tick on a required row, never a wrong one.
      const own = next.papers.some((p) => p.isForm) ? await io.readGcOwn(job.id).catch(() => null) : []
      if (live.current) setOwnIds(own)
    } catch (e) {
      if (live.current) setFailure(recoveryFailureFromError(e, 'Couldn’t read this job’s papers'))
    } finally {
      if (live.current) setLoading(false)
    }
  }, [io, settingsIo, proposalsIo, job.id])

  useEffect(() => {
    void reload()
  }, [reload, reloadKey])

  // The sites whose secrecy put a paper here, told to the tab each time the roster reads (finding 45).
  const tellSitePapers = useRef(onSitePapers)
  tellSitePapers.current = onSitePapers
  useEffect(() => {
    if (roster) tellSitePapers.current?.([...new Set(roster.papers.map((p) => p.siteSecrecyId).filter((id): id is string => !!id))])
  }, [roster])

  const openSettings = (target: JobPaperSettingsTarget) => {
    setError(null)
    setSettingsTarget(target)
    onOverlayOpenChange?.(true)
  }
  const closeSettings = () => {
    setSettingsTarget(null)
    onOverlayOpenChange?.(false)
  }

  // A paper signed in another tab shows when the office comes back to this one.
  const hasPapers = (roster?.papers.length ?? 0) > 0
  useEffect(() => {
    if (!hasPapers) return
    const onShow = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [hasPapers, reload])

  const loadBook = useCallback(async () => {
    try {
      const rows = await io.readBook()
      if (!live.current) return
      setBook(rows)
      setBookFailure(null)
    } catch (e) {
      if (live.current) setBookFailure(recoveryFailureFromError(e, 'Couldn’t read the Contract library'))
    }
  }, [io])

  const openPicker = () => {
    setAdding(true)
    setError(null)
    if (book == null) void loadBook()
  }

  const pickable = useMemo(() => (book && roster ? pickablePapers(book, roster.papers, pending.map((p) => p.bookDocumentId)) : []), [book, roster, pending])
  const pick = useMemo(() => jobPaperPick({ pickable, book: book ?? [], typed: findTyped, opened: openedGroups }), [pickable, book, findTyped, openedGroups])
  const summary = useMemo(() => (roster && roster.papers.length > 0 ? rosterSummary(roster) : null), [roster])
  // The people who owe a paper and cannot sign it yet, said over the table by name.
  const stuckWords = useMemo(() => (roster && roster.papers.length > 0 ? cannotSignWords(peopleWhoCannotSign(roster).map((p) => p.name)) : null), [roster])

  const told = () => jobPapersChanged(job.id)

  const save = async () => {
    if (pending.length === 0 || busy) return
    setBusy('save')
    setError(null)
    try {
      const own = pending.filter((p) => pendingOwn.includes(p.bookDocumentId))
      const added = await io.requirePapers(job.id, pending.map((p) => p.bookDocumentId))
      if (!live.current) return
      // A form is required first and marked second. A mark that fails leaves the form required, and is named below.
      const unmarked: string[] = []
      if (own.length > 0) {
        const next = await io.readRoster(job.id).catch(() => null)
        for (const p of own) {
          const row = next?.papers.find((x) => x.bookDocumentId === p.bookDocumentId)
          try {
            if (!row) throw new Error('the form was not found on the job.')
            await io.setGcOwn(row.id, true)
          } catch (e) {
            unmarked.push(`${p.paperName}: ${formatErrorMessage(e, 'the mark was not saved.')}`)
          }
        }
        if (!live.current) return
      }
      setPending([])
      setPendingOwn([])
      setAdding(false)
      showToast(requiredToast(added), 'success')
      setHeld(unmarked.length > 0 ? { head: GC_OWN_FORM.notMarked, lines: unmarked } : null)
      told()
      await reload()
    } catch (e) {
      if (live.current) setError(formatErrorMessage(e, 'The papers were not saved.'))
    } finally {
      if (live.current) setBusy(null)
    }
  }

  const remove = async (paper: { id: string; paperName: string }) => {
    if (busy) return
    onOverlayOpenChange?.(true)
    const ok = await confirmDialog({
      title: `Take ${paper.paperName} off this job?`,
      message: 'Nobody will be asked to sign it for this job any more. Every signature already on file is kept.',
      confirmLabel: 'Take the paper off',
    })
    onOverlayOpenChange?.(false)
    if (!ok || !live.current) return
    setBusy(`remove:${paper.id}`)
    setError(null)
    try {
      await io.removePaper(paper.id)
      if (!live.current) return
      showToast(`${paper.paperName} is off this job. Its signatures are kept.`, 'success')
      told()
      await reload()
    } catch (e) {
      if (live.current) setError(formatErrorMessage(e, 'The paper was not taken off.'))
    } finally {
      if (live.current) setBusy(null)
    }
  }

  /** The tick on a required form's row, saved in place. It marks the GC's page and no form, so it asks nothing first. */
  const markOwn = async (paper: { id: string; paperName: string }, own: boolean) => {
    if (busy) return
    setBusy(`own:${paper.id}`)
    setError(null)
    try {
      await io.setGcOwn(paper.id, own)
      if (!live.current) return
      showToast(gcOwnToast(paper.paperName, own), 'success')
      await reload()
    } catch (e) {
      if (live.current) setError(formatErrorMessage(e, 'The mark was not saved.'))
    } finally {
      if (live.current) setBusy(null)
    }
  }

  /** One link per paper the person owes, onto the clipboard. A paper that fails is named and the rest still copy. */
  const copyLinks = async (person: JobPaperPerson) => {
    if (busy || !roster || !person.personId) return
    const owed = owedPapers(person, roster.papers)
    if (owed.length === 0) return
    setBusy(`links:${person.key}`)
    setError(null)
    setHeld(null)
    const links: { paperName: string; url: string }[] = []
    const failed: string[] = []
    for (const paper of owed) {
      try {
        links.push({ paperName: paper.paperName, url: await io.signingLink(paper.id, person.personId) })
      } catch (e) {
        failed.push(`${paper.paperName}: ${formatErrorMessage(e, 'the link could not be made.')}`)
      }
    }
    if (!live.current) return
    if (links.length > 0) {
      const body = signingLinksText(links)
      try {
        await navigator.clipboard.writeText(body)
      } catch {
        // The clipboard is closed to the app here: the links show in a window to copy by hand.
        onOverlayOpenChange?.(true)
        await promptDialog({ title: copyLinksLabel(links.length), message: 'The app could not reach the clipboard. Select the text below and copy it.', defaultValue: body, confirmLabel: 'I copied it' })
        onOverlayOpenChange?.(false)
      }
    }
    if (!live.current) return
    const outcome = batchOutcomeWords({ verb: 'copy', past: 'copied', done: links.length, failed: failed.length, noun: ['signing link', 'signing links'] })
    showToast(links.length > 0 && failed.length === 0 ? `${outcome.line} Text ${links.length === 1 ? 'it' : 'them'} to ${person.name}.` : outcome.line, outcome.tone)
    if (outcome.head) setHeld({ head: outcome.head, lines: failed })
    setBusy(null)
    await reload()
  }

  const stage = lockStageNote()
  const button = requireButton(pending.length)
  const papers = roster?.papers ?? []
  const nothingYet = papers.length === 0 && pending.length === 0 && !adding

  return (
    <section aria-labelledby="job-documents-required-papers" data-job-required-papers="" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
        <h3 id="job-documents-required-papers" style={{ ...documentsHeading, flex: 1 }}>
          Papers before this job opens
        </h3>
        {pending.length > 0 ? <span style={muted}>not saved yet</span> : summary ? <span style={muted} data-testid="job-papers-summary">{summary.words}</span> : null}
      </div>

      {failure ? (
        <OfflineRetryPanel failure={failure} onRetry={() => void reload()} surface="job-documents-required-papers" idempotent busy={loading} />
      ) : roster == null ? (
        <p style={muted}>Loading…</p>
      ) : (
        <>
          {stage && !nothingYet ? (
            <p style={note} data-testid="job-papers-stage-note">
              {stage}
            </p>
          ) : null}

          {nothingYet ? (
            <EmptyState compact finger main={NO_PAPERS_WORDS.main} next={{ label: NO_PAPERS_WORDS.next, onPress: openPicker }} tail={NO_PAPERS_WORDS.tail} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {papers.map((p) => {
                const set = settingsPapers.find((x) => x.requiredPaperId === p.id)
                const proposal = set ? proposals.find((x) => x.requiredPaperId === p.id) : undefined
                const own = ownIds?.includes(p.id) ?? false
                return (
                <Fragment key={p.id}>
                <div style={paperRow} data-job-paper="live">
                  <b style={{ color: 'var(--text-strong)', fontWeight: 600, fontSize: '0.875rem' }}>{p.paperName}</b>
                  <span style={muted} data-job-paper-from="">{set ? 'Built from this job’s settings' : own ? GC_OWN_FORM.from : p.isForm ? FROM_LIBRARY_FORM : FROM_LIBRARY}</span>
                  {/* The row's presses wrap together on a narrow screen, never one alone on a line of its own. */}
                  <span style={rowPresses}>
                    {ownIds && !set && p.isForm ? <OwnTick paperName={p.paperName} checked={own} disabled={busy != null} onChange={(next) => void markOwn(p, next)} /> : null}
                    {set ? (
                      <button type="button" style={linkPress} disabled={busy != null} onClick={() => openSettings({ kind: 'change', paper: set, paperName: p.paperName })} aria-label={`Settings of ${p.paperName}`}>
                        Settings
                      </button>
                    ) : null}
                    {p.siteSecrecyId ? (
                      // A site's paper is on every job of the site: it comes off with the site, so this row has no press.
                      <span style={muted} data-job-paper-site="">
                        {SITE_PAPER_WORDS}
                      </span>
                    ) : (
                      <button type="button" style={{ ...linkPress, color: 'var(--text-muted)', fontWeight: 500 }} disabled={busy != null} onClick={() => void remove(p)} aria-label={`Take ${p.paperName} off`}>
                        {busy === `remove:${p.id}` ? 'Taking off…' : 'Take off'}
                      </button>
                    )}
                  </span>
                </div>
                {set && proposal ? (
                  <JobPaperProposalCard
                    proposal={proposal}
                    paper={set}
                    paperName={p.paperName}
                    io={proposalsIo}
                    settingsIo={settingsIo}
                    disabled={busy != null}
                    onOverlayOpenChange={onOverlayOpenChange}
                    onDecided={async () => {
                      told()
                      await reload()
                    }}
                  />
                ) : null}
                </Fragment>
                )
              })}
              {pending.map((p) => (
                <div key={p.bookDocumentId} style={{ ...paperRow, borderStyle: 'dashed' }} data-job-paper="pending">
                  <b style={{ color: 'var(--text-strong)', fontWeight: 600, fontSize: '0.875rem' }}>{p.paperName}</b>
                  <span style={muted}>{pendingOwn.includes(p.bookDocumentId) ? GC_OWN_FORM.from : p.from}</span>
                  <span style={rowPresses}>
                    {canBeGcOwn(p) ? (
                      <OwnTick
                        paperName={p.paperName}
                        checked={pendingOwn.includes(p.bookDocumentId)}
                        disabled={busy != null}
                        onChange={(next) => setPendingOwn((cur) => (next ? [...cur.filter((x) => x !== p.bookDocumentId), p.bookDocumentId] : cur.filter((x) => x !== p.bookDocumentId)))}
                      />
                    ) : null}
                    <button
                      type="button"
                      style={{ ...linkPress, color: 'var(--text-muted)', fontWeight: 500 }}
                      disabled={busy != null}
                      onClick={() => {
                        setPending((cur) => cur.filter((x) => x.bookDocumentId !== p.bookDocumentId))
                        setPendingOwn((cur) => cur.filter((x) => x !== p.bookDocumentId))
                      }}
                      aria-label={`Take ${p.paperName} off`}
                    >
                      Take off
                    </button>
                  </span>
                </div>
              ))}

              {adding ? (
                <div data-job-paper-picker="" style={{ border: '1px solid var(--border-strong)', borderRadius: 7, padding: '0.5rem 0.6rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', background: 'var(--bg-subtle)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ ...muted, flex: 1, fontWeight: 600, color: 'var(--text-700)' }}>{PICK_FROM_LIBRARY}</span>
                    <button
                      type="button"
                      style={linkPress}
                      onClick={() => {
                        setAdding(false)
                        setFindTyped('')
                        setOpenedGroups([])
                      }}
                    >
                      Close the list
                    </button>
                  </div>
                  {bookFailure ? (
                    <OfflineRetryPanel failure={bookFailure} onRetry={() => void loadBook()} surface="job-documents-required-papers-book" idempotent />
                  ) : book == null ? (
                    <p style={muted}>Loading…</p>
                  ) : pickable.length === 0 ? (
                    <EmptyState compact finger main={ALL_PAPERS_ON_JOB} next={{ label: OPEN_LIBRARY, to: '/people?tab=contracts' }} tail="to write a new one." />
                  ) : (
                    <>
                    {pick.findBox ? (
                      <input
                        type="search"
                        value={findTyped}
                        onChange={(e) => setFindTyped(e.target.value)}
                        placeholder={JOB_PICK_WORDS.findShort}
                        aria-label={JOB_PICK_WORDS.find}
                        data-job-paper-find=""
                        style={{ minHeight: 44, padding: '0 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '1rem', width: '100%', boxSizing: 'border-box' }}
                      />
                    ) : null}
                    {pick.groups.length === 0 ? (
                      <EmptyState compact finger {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'papers', query: findTyped }), { onPress: () => setFindTyped('') })} />
                    ) : null}
                    {pick.groups.map((g) => (
                      <div key={g.key} data-job-paper-group={g.key} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        {pick.heads ? (
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginTop: '0.3rem' }}>
                            <b style={{ fontSize: '0.75rem', letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-700)' }}>{g.title}</b>
                            <span style={muted}>{g.total}</span>
                          </div>
                        ) : null}
                        {g.rows.length > 0 ? (
                          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            {g.rows.map(({ paper: p, facts, tone, secrecy }) => (
                              // A line is one whole press, so a form's tick sits beside it and never inside it.
                              <li key={p.bookDocumentId} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.1rem 0.4rem' }}>
                                <button
                                  type="button"
                                  disabled={!p.hasWords}
                                  onClick={() => (p.built ? openSettings({ kind: 'first', bookDocumentId: p.bookDocumentId, paperName: p.paperName }) : setPending((cur) => [...cur, p]))}
                                  style={{ ...paperRow, flex: '1 1 14rem', textAlign: 'left', cursor: p.hasWords ? 'pointer' : 'not-allowed', font: 'inherit', ...(p.hasWords ? {} : { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT }) }}
                                >
                                  <b style={{ color: p.hasWords ? 'var(--text-strong)' : DEAD_PRESS_TEXT, fontWeight: 600, fontSize: '0.875rem' }}>{p.paperName}</b>
                                  {secrecy ? <span style={{ ...stateChip, background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }}>{SECRECY_TICK_WORDS.chip}</span> : null}
                                  <span data-job-paper-facts={tone ?? ''} style={{ ...muted, ...(p.hasWords && tone ? { color: tone === 'read' ? 'var(--text-green-700)' : 'var(--text-amber-800)' } : {}) }}>
                                    {facts}
                                  </span>
                                </button>
                                {canBeGcOwn(p) ? (
                                  <OwnTick
                                    paperName={p.paperName}
                                    checked={false}
                                    disabled={busy != null}
                                    onChange={() => {
                                      // The tick picks the form already marked: it moves up to the unsaved rows with its tick on.
                                      setPending((cur) => [...cur, p])
                                      setPendingOwn((cur) => [...cur.filter((x) => x !== p.bookDocumentId), p.bookDocumentId])
                                    }}
                                  />
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        {g.more ? (
                          <p style={{ ...muted, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 0.4rem' }}>
                            <button type="button" style={linkPress} onClick={() => setOpenedGroups((cur) => [...cur, g.key])}>
                              {g.more}
                            </button>
                            {g.key === 'forms' ? <span>{JOB_PICK_WORDS.formsHint}</span> : null}
                          </p>
                        ) : null}
                      </div>
                    ))}
                    {pick.groups.some((g) => g.rows.some((r) => canBeGcOwn(r.paper))) ? <p style={muted}>{GC_OWN_FORM.fine}</p> : null}
                    </>
                  )}
                  {/* The paper may not be written yet, or may be one to build: the library opens in place, and the builder has its own press. */}
                  {book != null && !bookFailure ? (
                    <p style={{ ...muted, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 0.6rem' }} data-job-paper-doors="">
                      <span>{JOB_BUILD_DOOR_WORDS.notHere}</span>
                      <button type="button" style={{ ...linkPress, minHeight: 44 }} onClick={() => setLibraryOpen(true)}>
                        {OPEN_LIBRARY}
                      </button>
                      {/* The builder is a dev's alone: the office's secrecy papers are the library's three (punch list #457, step 9). */}
                      {canStartBuiltPaper(role) ? (
                        <button
                          type="button"
                          style={{ ...linkPress, minHeight: 44 }}
                          onClick={() => {
                            const door = jobBuildDoor(book, pickable)
                            if (door.kind === 'open') openSettings({ kind: 'first', bookDocumentId: door.paper.bookDocumentId, paperName: door.paper.paperName })
                            else setBuildDoor(door)
                          }}
                        >
                          {JOB_BUILD_DOOR_WORDS.open}
                        </button>
                      ) : null}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div>
                  <button type="button" style={{ ...documentsQuietButton, minHeight: 44 }} onClick={openPicker} disabled={busy != null}>
                    Add a paper
                  </button>
                </div>
              )}

              {pending.length > 0 ? (
                <>
                  <div>
                    <button type="button" style={{ ...bluePress, ...(button.dead || busy != null ? deadPress : {}) }} disabled={button.dead || busy != null} onClick={() => void save()}>
                      {busy === 'save' ? 'Saving…' : button.label}
                    </button>
                  </div>
                  <p style={muted} data-testid="job-papers-foot">
                    {requireFoot(roster.people.length)}
                  </p>
                </>
              ) : null}
            </div>
          )}

          {/* A dev on a ZZ test job alone: the papers taken off this job, each with Delete… (punch list #443, row 10). */}
          <JobPapersTakenOff role={role} job={job} io={removedIo} readAgain={reads} onOverlayOpenChange={onOverlayOpenChange} />

          {error ? (
            <p style={{ ...muted, color: 'var(--text-red-700)' }} role="alert">
              {error}
            </p>
          ) : null}
          {/* The Contract library, in place: the window People and Documents open. The list reads again after a save and when it closes. */}
          <AgreementsContractLibrary
            open={libraryOpen}
            onClose={() => {
              setLibraryOpen(false)
              void loadBook()
            }}
            onChanged={() => void loadBook()}
          />
          {buildDoor ? (
            <JobBuildDoorWindow
              door={buildDoor}
              onClose={() => setBuildDoor(null)}
              onPick={(paper) => {
                setBuildDoor(null)
                openSettings({ kind: 'first', bookDocumentId: paper.bookDocumentId, paperName: paper.paperName })
              }}
            />
          ) : null}
          {settingsTarget ? (
            <JobPaperSettingsWindow
              job={job}
              target={settingsTarget}
              io={settingsIo}
              onClose={closeSettings}
              onDone={() => {
                closeSettings()
                setAdding(false)
                told()
                void reload()
              }}
            />
          ) : null}
          {held ? (
            <div role="alert" style={{ ...muted, color: 'var(--text-red-700)' }}>
              <p style={{ margin: 0 }}>{held.head}</p>
              <ul style={{ margin: '0.2rem 0 0', paddingLeft: '1rem' }}>
                {held.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {papers.length > 0 ? (
            <>
              {/* Who cannot sign yet, said to the office before anybody calls from a locked job (punch list #439). */}
              {stuckWords ? (
                <p role="status" data-job-papers-cannot-sign="" style={{ ...muted, color: 'var(--text-amber-800)', margin: '0 0 0.35rem' }}>
                  {stuckWords}
                </p>
              ) : null}
              <style>{`@media (max-width: 600px) {
  [data-job-papers-roster] thead { display: none; }
  [data-job-papers-roster], [data-job-papers-roster] tbody, [data-job-papers-roster] tr, [data-job-papers-roster] td { display: block; }
  [data-job-papers-roster] tr { padding: 0.45rem 0; border-bottom: 1px solid var(--border); }
  [data-job-papers-roster] td { border: 0 !important; padding: 0.1rem 0 !important; }
  [data-job-papers-roster] td[data-label]::before { content: attr(data-label) ": "; color: var(--text-muted); font-size: 0.75rem; }
}`}</style>
              <table data-job-papers-roster="" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={documentsTh}>Person</th>
                    {papers.map((p) => (
                      <th key={p.id} style={{ ...documentsTh, whiteSpace: 'normal' }}>
                        {p.paperName}
                      </th>
                    ))}
                    <th style={documentsTh} aria-label="Signing links" />
                  </tr>
                </thead>
                <tbody>
                  {roster.people.map((person) => {
                    const owed = owedPapers(person, papers)
                    const why = owed.length > 0 ? noLinkReason(person) : null
                    return (
                      <tr key={person.key} data-job-papers-person={person.key}>
                        <td style={documentsTd}>
                          <b style={{ display: 'block', color: 'var(--text-strong)', fontWeight: 600, whiteSpace: 'nowrap' }}>{person.name}</b>
                          <small style={{ color: 'var(--text-muted)' }}>{personRoleLabel(person)}</small>
                        </td>
                        {papers.map((p) => {
                          const cell = cellFor(person, p.id)
                          const words = cellWords(cell)
                          // Signed is green and owed is amber. A person who is not asked owes nothing, so their chip is plain.
                          const tone = words.signed ? { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' } : cell.asked === false ? { background: 'transparent', color: 'var(--text-muted)', border: '1px solid var(--border)' } : { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' }
                          return (
                            <td key={p.id} style={documentsTd} data-label={p.paperName}>
                              <span style={{ ...stateChip, ...tone }}>{words.label}</span>
                              {words.day ? <span style={{ ...muted, marginLeft: '0.35rem', fontVariantNumeric: 'tabular-nums' }}>{words.day}</span> : null}
                            </td>
                          )
                        })}
                        <td style={{ ...documentsTd, textAlign: 'right' }}>
                          {owed.length === 0 ? null : why ? (
                            <span style={muted}>
                              {why}
                              {/* The door: their desk on People, in a new tab so this roster stays. It reads again when the office comes back. */}
                              {deskHrefForLogin(person.userId) ? (
                                <Link to={deskHrefForLogin(person.userId)!} target="_blank" rel="noopener noreferrer" style={{ ...linkPress, textDecoration: 'none' }} data-job-papers-desk-door="">
                                  {NO_FILE_WORDS.openTheirDesk}
                                </Link>
                              ) : null}
                            </span>
                          ) : (
                            <button type="button" style={linkPress} disabled={busy != null} onClick={() => void copyLinks(person)}>
                              {busy === `links:${person.key}` ? 'Copying…' : copyLinksLabel(owed.length)}
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </>
          ) : null}
        </>
      )}
    </section>
  )
}

export default JobDocumentsRequiredPapers
