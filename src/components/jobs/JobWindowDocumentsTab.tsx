import { Fragment, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import type { JobWithDetails } from '../../types/jobWithDetails'
import { formatAiaDate } from '../../lib/aiaG702G703Template'
import { formatAiaMoney } from '../../lib/aiaG702G703Preview'
import { type SavedPayApplication, carryMismatch } from '../../lib/aiaPayApplications'
import { PayApplicationNumberTaken, loadDeletedPayApplications, loadPayApplications, restorePayApplication } from '../../lib/aiaPayApplicationsIo'
import { changedAfterWentOut, changedAfterWords, isPayApplicationCopy, payApplicationDay, payApplicationDayTime, payApplicationDeletedWords, payApplicationFileName, payApplicationHistory, payApplicationRestoreTakenWords, payApplicationSavedWords } from '../../lib/aiaPayApplicationHistory'
import { jobDocumentFolderLinks } from '../../lib/jobs/jobDocumentsTab'
import { canMakeJobDriveFolders, driveFoldersMadeWords, jobDriveLinksPatch, type JobDriveFolders, type JobDriveLinksPatch } from '../../lib/jobs/jobDriveFolders'
import { makeJobDriveFolders } from '../../lib/jobs/jobDriveFoldersIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import { type SentCopy, canReadSentCopies } from '../../lib/sent/sentCopies'
import { loadSentCopiesForJob, openSentFile } from '../../lib/sent/sentCopiesIo'
import { onSentCopyFiled } from '../../lib/sent/sentCopyEvents'
import { useAuth } from '../../hooks/useAuth'
import { useTakenDown } from '../../hooks/useTakenDown'
import { isOfficeRole } from '../../lib/doorRoles'
import { useToastContext } from '../../contexts/ToastContext'
import AiaG702G703Modal from './AiaG702G703Modal'
import { JobDocumentsBills } from './JobDocumentsBills'
import { JobDocumentsContract } from './JobDocumentsContract'
import { JobDocumentsRequiredPapers } from './JobDocumentsRequiredPapers'
import { JobDocumentsSitePapers } from './JobDocumentsSitePapers'
import { SiteSecrecy } from './SiteSecrecy'
import { jobSecrecyDoor } from '../../lib/addresses/siteSecrecy'
import { normalizeAddressKey } from '../../lib/developments/notInIt'
import { paperSiteOfEntry } from '../../lib/addresses/paperSite'
import { readAddressReach } from '../../lib/addresses/addressReachIo'
import { SiteAskPress } from '../developments/SiteAskPress'
import { SigningCodePress } from '../contracts/SigningCodePress'
import { canActOnAgreements } from '../../lib/documents/agreementsLedger'
import { jobCodeSite } from '../../lib/contracts/signingCodeWindow'
import { JobDocumentsLienPaper } from './JobDocumentsLienPaper'
import { JobDocumentsSent } from './JobDocumentsSent'
import { JobDocumentsTestReports } from './JobDocumentsTestReports'
import { HoursStatementsSection } from './HoursStatementsSection'
import { PrintCodesSection } from '../contracts/PrintCodesSection'
import { StatementsOfChargesSection } from '../charges/StatementsOfChargesSection'
import { JobDocumentsChecklists } from './JobDocumentsChecklists'
import { JobDocumentsStartChecks } from './JobDocumentsStartChecks'
import { JobDocumentsPhotos } from './JobDocumentsPhotos'
import { JobDocumentsFolderFiles } from './JobDocumentsFolderFiles'
import { JobDocumentsIndexFolder } from './JobDocumentsIndexFolder'
import { JobPlansSection } from './JobPlansSection'
import { JobDocumentsPaintedMaps } from './JobDocumentsPaintedMaps'
import { jobBoxOffered } from '../../lib/messages/jobBox'
import { JobDocumentsAddFile } from './JobDocumentsAddFile'
import { EmptyState } from '../EmptyState'
import type { JobWindowTabKey } from '../../lib/jobs/jobHistoryTab'
import { MoneyText } from '../Money'

/**
 * The job window's Documents tab (v2.4491): the job's pay applications, each with the workbooks
 * that went out from it and who saved it (v2.4710), then its bills, contract, test reports and
 * lien paper (v2.4495, v2.4496), then everything else sent from the job, each with the copy as
 * it went (v2.4554, the office only), then the job's folders. A row opens the AIA G702-G703
 * window on that application; the window sits above the job window and the lists reload when
 * it closes. Since v2.6054 the folders section offers **Make the job’s Drive folders** to the office when the job
 * has no job folder, and since v2.6055 when it has one but no pictures or plans link: the app makes what is missing
 * under Jobs and the window patches its copy of the job with the links. Since v2.6097 (punch list #212, PR 2) the
 * **Hours statements** section sits after the lien paper: every signed hours statement on the job with its record id and
 * where it stands, and the press that opens the Hours statement window, for the payroll roles and assistants. Since
 * v2.6272 (punch list #232, PR 3) a **Photos** section after the folders reads the folder's count line as the door to the
 * strip's viewer, and says so on a job with no folder; every photo across every job is Documents → Photos. Since v2.6298
 * (punch list #239, PR 2) a **Plans** section before the folders names the set the job builds from, the older sets and our
 * as-builts, and adds a set or an as-built (`JobPlansSection`). Since v2.6328 (punch list #237, PR 1) a **Stage
 * checklists** section after the hours statements reads each stage's checklist with every answer's name and time,
 * and adds a check for this job inline (`JobDocumentsChecklists`).
 * Since v2.6299
 * an **In the folders** section between them lists what is in the job's five folders, read live from Drive each time
 * the tab opens, each file with where it came from (the app's own record, or a hand in Drive). Since v2.7393 (punch
 * list #345) a **Painted maps** section after the plans lists the job's painted maps and its development's, each a
 * door to the map as it is now (`JobDocumentsPaintedMaps`).
 */

/** One step above the job window's overlay (1010) and its form's nested overlays. */
const AIA_FROM_JOB_WINDOW_Z_INDEX = 1030
/** The signing code's window, over this job's own (punch list #458). */
const SIGNING_CODE_FROM_JOB_WINDOW_Z_INDEX = 1100

const th: CSSProperties = { textAlign: 'left', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', padding: '0.3rem 0.5rem', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }
const td: CSSProperties = { padding: '0.45rem 0.5rem', borderBottom: '1px solid var(--border)', fontSize: '0.875rem', verticalAlign: 'middle' }
const num: CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
const heading: CSSProperties = { margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-strong)' }
const quietButton: CSSProperties = { padding: '0.3rem 0.7rem', fontSize: '0.8125rem', borderRadius: 4, cursor: 'pointer', border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)' }

export function JobWindowDocumentsTab({
  job,
  onOverlayOpenChange,
  onRequestTab,
  onFoldersMade,
  onLeave,
}: {
  job: JobWithDetails
  onOverlayOpenChange?: (open: boolean) => void
  /** The window's own tab switch: an empty bills or folders list names the tab that fills it (punch list #184). */
  onRequestTab?: (tab: JobWindowTabKey) => void
  /** The links the Drive-folders press wrote (v2.6054), or the plans link a set switch mirrored (#239): the window patches the job it holds. */
  onFoldersMade?: (patch: JobDriveLinksPatch) => void
  /** Called before a door leaves the window for another page (the Plans section's site door, #239). */
  onLeave?: () => void
}) {
  const { role, profileName } = useAuth()
  const { showToast } = useToastContext()
  // Where this job's secrecy comes from: its development, read here with no press, or its own address, with the presses.
  const secrecyDoor = useMemo(() => jobSecrecyDoor({ development_id: job.development_id, job_address: job.job_address }), [job.development_id, job.job_address])
  // Raised when the site's secrecy is turned on or off, so the job's papers above read again.
  const [papersKey, setPapersKey] = useState(0)
  // The sites whose secrecy put a paper on this job, as the papers above read them (finding 45). Null until they read.
  const [sitePaperIds, setSitePaperIds] = useState<string[] | null>(null)
  // A lone job's site as a paper names it: its address under its cleaned key. Null for a job in a development, whose
  // page asks its companies, and for a job with no address.
  const loneSiteAddress = secrecyDoor?.mode === 'door' && 'address' in secrecyDoor.site ? secrecyDoor.site.address : ''
  const loneSite = useMemo(() => (loneSiteAddress ? paperSiteOfEntry({ key: normalizeAddressKey(loneSiteAddress), address: loneSiteAddress }) : null), [loneSiteAddress])
  const readLoneSiteReach = useCallback(() => readAddressReach(loneSiteAddress), [loneSiteAddress])
  // The site a signing code shown from this job names (punch list #458): the job's own address, in a development or not.
  const codeSite = useMemo(() => jobCodeSite({ job_address: job.job_address }), [job.job_address])
  // Raised when the ask window closes, so the site's papers read again with what it sent.
  const [sitePapersLook, setSitePapersLook] = useState(0)
  const [apps, setApps] = useState<SavedPayApplication[] | null>(null)
  // Everything sent from the job, read once: the pay application workbooks go under their applications, the rest to Sent from this job.
  const [sent, setSent] = useState<SentCopy[] | null>(null)
  // The applications taken off the job (v2.4715), listed after the live ones.
  const [deleted, setDeleted] = useState<SavedPayApplication[]>([])
  // null = closed; 'new' = a new application; a number = that saved application.
  const [aia, setAia] = useState<number | 'new' | null>(null)
  // The deleted application being put back (#92), while the write is in flight.
  const [restoringId, setRestoringId] = useState<string | null>(null)
  // Closing the pay application window and putting one back read again and keep nothing to stop that read: one that
  // lands after the tab is taken down sets nothing (v2.7771).
  const takenDown = useTakenDown()

  const reload = useCallback(() => {
    let cancelled = false
    void loadPayApplications(job.id)
      .catch(() => [] as SavedPayApplication[])
      .then((list) => {
        if (!cancelled && !takenDown()) setApps(list)
      })
    void loadSentCopiesForJob(job.id)
      .catch(() => [] as SentCopy[])
      .then((list) => {
        if (!cancelled && !takenDown()) setSent(list)
      })
    void loadDeletedPayApplications(job.id)
      .catch(() => [] as SavedPayApplication[])
      .then((list) => {
        if (!cancelled && !takenDown()) setDeleted(list)
      })
    return () => {
      cancelled = true
    }
  }, [job.id, takenDown])

  const history = payApplicationHistory(apps ?? [], sent ?? [], deleted)
  const otherSent = sent == null ? null : sent.filter((r) => !isPayApplicationCopy(r))
  const openFile = async (copy: SentCopy) => {
    if (!copy.copyPath) return
    if (!(await openSentFile(copy.copyPath))) showToast('Could not open the workbook.', 'error')
  }
  const fileButton: CSSProperties = { border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', font: 'inherit', fontSize: '0.875rem', color: 'var(--text-blue-700)', textDecoration: 'underline' }

  useEffect(() => reload(), [reload])

  // A copy filed about this job while the tab is open (a print or a send from the Lien window, a bill, a contract
  // that stands over it) is read into the lists at once, with no fresh open of the job (finding 1020). The filing
  // is the proof a row exists, so a read that answers none failed and the lists stand as they are.
  useEffect(
    () =>
      onSentCopyFiled((jobIds) => {
        if (!jobIds.includes(job.id)) return
        void loadSentCopiesForJob(job.id)
          .catch(() => [] as SentCopy[])
          .then((list) => {
            if (list.length > 0 && !takenDown()) setSent(list)
          })
      }),
    [job.id, takenDown],
  )

  /** Put a deleted application back on the job (#92); the table reads again. */
  const restore = async (app: SavedPayApplication) => {
    if (restoringId) return
    setRestoringId(app.id)
    try {
      await restorePayApplication(app)
      reload()
      showToast(`Application ${app.applicationNumber} is back on the job.`, 'success')
    } catch (e) {
      if (e instanceof PayApplicationNumberTaken) showToast(payApplicationRestoreTakenWords(e.applicationNumber), 'error')
      else {
        console.error(e)
        showToast('The application could not be put back.', 'error')
      }
    } finally {
      setRestoringId(null)
    }
  }

  const openAia = (which: number | 'new') => {
    setAia(which)
    onOverlayOpenChange?.(true)
  }
  const closeAia = () => {
    setAia(null)
    onOverlayOpenChange?.(false)
    reload()
  }

  const folders = jobDocumentFolderLinks(job)
  // The job's Drive folders, made by the app (v2.6054): offered to the office when any of the job's three links is
  // missing (v2.6055), since the press fills in what is missing inside a folder the job already has.
  const [makingFolders, setMakingFolders] = useState(false)
  const [madeFolders, setMadeFolders] = useState<JobDriveFolders | null>(null)
  const hasJobFolder = folders.some((f) => f.label === 'Job folder')
  const offerFolders = canMakeJobDriveFolders(role) && folders.length < 3
  const makeFolders = async () => {
    if (makingFolders) return
    setMakingFolders(true)
    try {
      const r = await makeJobDriveFolders(job.id)
      setMadeFolders(r)
      onFoldersMade?.(jobDriveLinksPatch(r))
      showToast(driveFoldersMadeWords(r).line, 'success')
    } catch (e) {
      showToast(formatErrorMessage(e, 'The folders were not made.'), 'error')
    } finally {
      setMakingFolders(false)
    }
  }
  const madeWords = madeFolders ? driveFoldersMadeWords(madeFolders) : null
  const held = apps && apps.length > 0 ? apps[apps.length - 1]!.retainageHeld : 0

  return (
    <div data-documents-phone="" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingTop: '0.5rem' }}>
      {/* Show a signing code, at the top too (finding 719, the owner's yes of 2026-12-01): the Signing code section stands
          about 1,770 px down this tab, beside the site's papers, which is a long scroll for a Leader standing at a table.
          One small press here opens the same window. The section stays where it is and says why on a job with no address,
          so no press is drawn here then. The office's four roles, as the section's own press. */}
      {canActOnAgreements(role) && !codeSite.dead ? (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }} data-testid="job-signing-code-top">
          <SigningCodePress role={role} site={codeSite.site} bare testId="job-signing-code-top-press" zIndex={SIGNING_CODE_FROM_JOB_WINDOW_Z_INDEX} onOpenChange={onOverlayOpenChange} onChanged={() => setSitePapersLook((n) => n + 1)} />
        </div>
      ) : null}

      {/* Plans first (v2.6791, the owner's ask on job 879): what a person opens most from this tab sat below the papers, off the screen on most jobs. */}
      <JobPlansSection job={job} onPlansLinkChanged={(link) => onFoldersMade?.({ job_plans_link: link })} onLeave={onLeave} />

      {/* The job's painted maps (punch list #345): each a door to the map as it is now. Nothing is stored here. */}
      <JobDocumentsPaintedMaps job={job} sentCopiesShown={canReadSentCopies(role)} mayText={jobBoxOffered(role)} />

      <section aria-labelledby="job-documents-pay-apps" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <FileSpreadsheet size={18} color="#16a34a" aria-hidden />
          <h3 id="job-documents-pay-apps" style={{ ...heading, flex: 1 }}>
            Pay applications
          </h3>
          <button type="button" onClick={() => openAia('new')} style={quietButton}>
            New application
          </button>
        </div>
        {apps == null ? (
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.875rem' }}>Loading…</p>
        ) : apps.length === 0 && deleted.length === 0 ? (
          <EmptyState compact main="No pay applications are saved on this job." next={{ label: 'New application', onPress: () => openAia('new') }} tail="makes one, or adds one you already sent." />
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                <thead>
                  <tr>
                    <th style={th}>No.</th>
                    <th style={th}>Period to</th>
                    <th style={{ ...th, textAlign: 'right' }}>Payment due</th>
                    <th style={th}>Went out</th>
                    <th style={th}>Saved</th>
                    <th style={th} />
                  </tr>
                </thead>
                <tbody>
                  {history.lines.map(({ app, wentOut, deleted: gone }) => {
                    if (gone) {
                      return (
                        <tr key={app.id} data-testid="job-documents-pay-app-deleted" style={{ color: 'var(--text-muted)' }}>
                          <td style={{ ...td, fontWeight: 700 }}>
                            {app.applicationNumber}
                            {app.name ? <span style={{ fontWeight: 400 }}> · {app.name}</span> : null}
                            <span style={{ fontWeight: 400 }}> · deleted</span>
                          </td>
                          <td style={td}>{formatAiaDate(app.periodTo) || '—'}</td>
                          <td style={{ ...td, ...num }}><MoneyText text={formatAiaMoney(app.currentPaymentDue)} /></td>
                          <td style={td}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                              {wentOut.map((copy) => (
                                <span key={copy.id} style={{ whiteSpace: 'nowrap' }}>
                                  {copy.copyPath ? (
                                    <button type="button" onClick={() => void openFile(copy)} style={fileButton} title="Download the workbook as it went out">
                                      {payApplicationFileName(copy) || 'the workbook'}
                                    </button>
                                  ) : (
                                    <span>copy not kept</span>
                                  )}
                                  <span style={{ fontSize: '0.8125rem' }}> · {payApplicationDayTime(copy.sentAt)}</span>
                                </span>
                              ))}
                              {wentOut.length === 0 ? <span>—</span> : null}
                            </div>
                          </td>
                          <td style={{ ...td, fontSize: '0.8125rem' }}>{payApplicationDeletedWords(app, payApplicationDay) || 'Deleted'}</td>
                          <td style={{ ...td, textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => void restore(app)}
                              disabled={restoringId != null}
                              style={{ ...quietButton, whiteSpace: 'nowrap', cursor: restoringId != null ? 'wait' : 'pointer' }}
                              aria-label={`Put application ${app.applicationNumber} back`}
                            >
                              {restoringId === app.id ? 'Putting back…' : 'Put it back'}
                            </button>
                          </td>
                        </tr>
                      )
                    }
                    const mismatch = carryMismatch({ values: app.fields, lines: app.lines }, app.applicationNumber, apps)
                    const saved = payApplicationSavedWords(app, payApplicationDay).replace(/^Saved /, '')
                    const changed = changedAfterWentOut(app, wentOut)
                    return (
                    <Fragment key={app.id}>
                    <tr data-testid="job-documents-pay-app">
                      <td style={{ ...td, fontWeight: 700 }}>
                        {app.applicationNumber}
                        {app.name ? <span data-testid="job-documents-pay-app-name" style={{ fontWeight: 400, color: 'var(--text-600)' }}> · {app.name}</span> : null}
                      </td>
                      <td style={td}>{formatAiaDate(app.periodTo) || '—'}</td>
                      <td style={{ ...td, ...num }}><MoneyText text={formatAiaMoney(app.currentPaymentDue)} /></td>
                      <td style={td}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                          {wentOut.map((copy) => (
                            <span key={copy.id} data-testid="job-documents-pay-app-workbook" style={{ whiteSpace: 'nowrap' }}>
                              {copy.copyPath ? (
                                <button type="button" onClick={() => void openFile(copy)} style={fileButton} title="Download the workbook as it went out">
                                  {payApplicationFileName(copy) || 'the workbook'}
                                </button>
                              ) : (
                                <span style={{ color: 'var(--text-amber-800)' }}>copy not kept</span>
                              )}
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}> · {payApplicationDayTime(copy.sentAt)}</span>
                            </span>
                          ))}
                          {app.link ? (
                            <a href={app.link} target="_blank" rel="noopener noreferrer">
                              Open the file
                            </a>
                          ) : null}
                          {wentOut.length === 0 && !app.link ? <span style={{ color: 'var(--text-muted)' }}>Not yet</span> : null}
                        </div>
                      </td>
                      <td style={{ ...td, fontSize: '0.8125rem', color: 'var(--text-600)' }}>{saved || '—'}</td>
                      <td style={{ ...td, textAlign: 'right' }}>
                        <button type="button" onClick={() => openAia(app.applicationNumber)} style={quietButton} aria-label={`Open application ${app.applicationNumber}`}>
                          Open
                        </button>
                      </td>
                    </tr>
                    {changed ? (
                      <tr data-testid="job-documents-pay-app-changed">
                        <td colSpan={6} style={{ ...td, paddingTop: 0, fontSize: '0.8125rem', color: 'var(--text-amber-800)' }}>
                          ⚠ {changedAfterWords(changed, payApplicationDay)}. The GC has the {payApplicationDay(changed.copy.sentAt)} workbook.
                        </td>
                      </tr>
                    ) : null}
                    {mismatch ? (
                      <tr data-testid="job-documents-pay-app-flag">
                        <td colSpan={6} style={{ ...td, paddingTop: 0, fontSize: '0.8125rem', color: 'var(--text-amber-800)' }}>
                          ⚠ No longer matches application {mismatch.previousNumber}.{' '}
                          {app.carryReason ? `Kept as it is: ${app.carryReason}` : 'No reason given yet.'}
                        </td>
                      </tr>
                    ) : null}
                    </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {history.unsaved.length > 0 ? (
              <p data-testid="job-documents-pay-app-unsaved" style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-600)' }}>
                Downloaded with no number typed, so saved on no application:{' '}
                {history.unsaved.map((copy, i) => (
                  <Fragment key={copy.id}>
                    {i > 0 ? ', ' : ''}
                    {copy.copyPath ? (
                      <button type="button" onClick={() => void openFile(copy)} style={{ ...fileButton, fontSize: '0.8125rem' }}>
                        {payApplicationFileName(copy) || 'the workbook'}
                      </button>
                    ) : (
                      'a copy that was not kept'
                    )}{' '}
                    {payApplicationDayTime(copy.sentAt)}
                  </Fragment>
                ))}
              </p>
            ) : null}
            {apps.length > 0 ? (
              <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                Retainage held as of application {apps[apps.length - 1]!.applicationNumber}: <MoneyText text={formatAiaMoney(held)} />
              </p>
            ) : null}
          </>
        )}
      </section>

      <JobDocumentsBills job={job} onOverlayOpenChange={onOverlayOpenChange} onOpenBill={onRequestTab ? () => onRequestTab('bill') : undefined} />

      <JobDocumentsContract job={job} onOverlayOpenChange={onOverlayOpenChange} />

      {/* Papers before this job opens (step 2 of seven): the papers everyone signs before the job opens to them. The office's to set.
          The role and the job's names are for the dev's fold of taken-off papers on a ZZ test job (punch list #443, row 10). */}
      {isOfficeRole(role) ? <JobDocumentsRequiredPapers job={job} role={role} onOverlayOpenChange={onOverlayOpenChange} reloadKey={papersKey} onSitePapers={setSitePaperIds} /> : null}

      {/* Secrecy on this site (punch list #439, piece 4): a lone job's site is its address, and this tab is its door. A job in a
          development reads the development's secrecy here and presses nothing. The papers above read again when it changes. */}
      {secrecyDoor ? (
        <SiteSecrecy
          site={secrecyDoor.site}
          mode={secrecyDoor.mode}
          role={role}
          boxed={false}
          // A lone job that already carries another site's paper, a development's that takes its address, is offered no
          // second site for the same place (finding 45). While its own address's secrecy is on, its paper is this site's.
          heldElsewhere={secrecyDoor.mode === 'door' && (sitePaperIds?.length ?? 0) > 0}
          onChanged={() => setPapersKey((n) => n + 1)}
          testId="job-site-secrecy"
        />
      ) : null}

      {/* Papers for this site (punch list #439): what outside companies were sent for the place this job is at. Drawn only when there is one. */}
      <JobDocumentsSitePapers key={`site-papers-${sitePapersLook}`} job={job} clientName={job.gcCustomer?.name ?? job.customer_name ?? null} clientId={job.gcCustomer?.id ?? job.customer_id ?? null} onOverlayOpenChange={onOverlayOpenChange} />

      {/* Ask every outside company on this site (punch list #439): a lone job's site is its address, and this tab is its door, as
          the development's page is for a job in one. The office's four roles. The site's jobs and bids are read when the window opens. */}
      {loneSite ? <SiteAskPress role={role} site={loneSite} readReach={readLoneSiteReach} boxed={false} testId="job-site-ask" onAsked={() => setSitePapersLook((n) => n + 1)} onOpenChange={onOverlayOpenChange} /> : null}

      {/* Show a signing code (punch list #458): one code for everyone at the table, for the job's own address. The office's four
          roles. A job with no address has a dead press that says why. The window stands above this job's own. */}
      <SigningCodePress role={role} site={codeSite.site} dead={codeSite.dead} boxed={false} testId="job-signing-code" zIndex={SIGNING_CODE_FROM_JOB_WINDOW_Z_INDEX} onOpenChange={onOverlayOpenChange} onChanged={() => setSitePapersLook((n) => n + 1)} />

      {/* Printed signing codes (punch list #458, step 8): a code to print and hang up, with the day it ends and its limit, and the ones
          that still work for this job's address, each with End. The same four roles. */}
      <PrintCodesSection role={role} site={codeSite.site} dead={codeSite.dead} boxed={false} testId="job-print-codes" zIndex={SIGNING_CODE_FROM_JOB_WINDOW_Z_INDEX} onOpenChange={onOverlayOpenChange} />

      <JobDocumentsTestReports job={job} />

      <JobDocumentsLienPaper job={job} onOverlayOpenChange={onOverlayOpenChange} onLeave={onLeave} />

      <HoursStatementsSection scope={{ kind: 'job', job }} onOverlayOpenChange={onOverlayOpenChange} zIndex={AIA_FROM_JOB_WINDOW_Z_INDEX} />
      <StatementsOfChargesSection job={job} onOverlayOpenChange={onOverlayOpenChange} zIndex={AIA_FROM_JOB_WINDOW_Z_INDEX} />

      {/* Before we start (punch list #382, PR 4): what must be true before each stage, beside the checklists at the stage. For the job's desk alone. */}
      <JobDocumentsStartChecks job={{ id: job.id, hcp_number: job.hcp_number, click_number: job.click_number, job_address: job.job_address, customer_name: job.customer_name, development_id: job.development_id, bid_id: job.bid_id, gcName: job.gcCustomer?.name ?? null, job_name: job.job_name, askCustomerId: job.gc_customer_id ?? job.customer_id ?? null, hasGc: !!job.gc_customer_id, sharesStageDates: job.gc_shares_stage_dates === true }} onRequestTab={onRequestTab} />

      {/* Stage checklists as documents (punch list #237, PR 1): each stage's standing and every answer with its stamp; the office adds a check for this job inline. */}
      <JobDocumentsChecklists job={{ id: job.id, job_plans_link: job.job_plans_link, hcp_number: job.hcp_number, click_number: job.click_number, job_name: job.job_name, customer_name: job.customer_name, job_address: job.job_address }} onRequestTab={onRequestTab} />

      {canReadSentCopies(role) ? <JobDocumentsSent job={job} rows={otherSent} /> : null}


      {/* Punch list #355 H (v2.7282): on a phone every section's press stands 40 px and a folder's row 44 px, so a thumb lands on them. */}
      <style>{`
        @media (max-width: 640px) {
          [data-documents-phone] section button { min-height: 40px; font-size: 0.875rem; }
          [data-documents-phone] section h3 { font-size: 1.0625rem; }
          [data-documents-phone] [data-documents-folder-row] { min-height: 44px; align-items: center; }
          [data-documents-phone] [data-documents-folder-row] > a { display: inline-flex; align-items: center; min-height: 40px; font-size: 0.9375rem; font-weight: 600; }
          [data-documents-phone] [data-empty-state] { min-height: 44px; }
        }
      `}</style>
      <section aria-labelledby="job-documents-folders" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        <h3 id="job-documents-folders" style={heading}>
          Job folders
        </h3>
        {folders.length === 0 ? (
          <EmptyState
            compact
            {...(offerFolders
              ? {
                  main: 'No folder links are on this job.',
                  next: { label: makingFolders ? 'Making the folders…' : 'Make the job’s Drive folders', onPress: () => void makeFolders() },
                  tail: onRequestTab ? 'makes them under Jobs, shared with the office,' : 'makes them under Jobs, shared with the office.',
                  ...(onRequestTab ? { orNext: { label: 'Edit', onPress: () => onRequestTab('edit') } } : {}),
                }
              : onRequestTab
                ? { main: 'No folder links are on this job.', next: { label: 'Edit', onPress: () => onRequestTab('edit') }, tail: 'is the tab that adds them.' }
                : { main: 'No folder links are on this job. Add them on the Edit tab.' })}
          />
        ) : (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            {folders.map((f) => (
              <li key={f.label} data-documents-folder-row="" style={{ fontSize: '0.875rem', display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.6rem' }}>
                <a href={f.url} target="_blank" rel="noopener noreferrer">
                  {f.label}
                </a>
                {/* Add a file from this computer into this folder, as the app (v2.6303); the office roles the folder press names. */}
                {canMakeJobDriveFolders(role) ? <JobDocumentsAddFile jobId={job.id} folder={f} byName={profileName ?? null} /> : null}
              </li>
            ))}
          </ul>
        )}
        {folders.length > 0 && offerFolders ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" style={quietButton} disabled={makingFolders} onClick={() => void makeFolders()}>
              {makingFolders ? 'Making the folders…' : 'Make the job’s Drive folders'}
            </button>
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{hasJobFolder ? 'fills in what is missing inside the job’s folder, and the links.' : 'makes the job’s folder under Jobs with Customer Pictures, Plans and Team only inside.'}</span>
          </div>
        ) : null}
        {madeWords ? (
          <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            {madeWords.line}
            {madeWords.hold ? <span style={{ display: 'block', color: 'var(--text-amber-800)', fontWeight: 600 }}>{madeWords.hold}</span> : null}
          </p>
        ) : null}
      </section>

      <JobDocumentsFolderFiles job={job} />

      {/* Index this job's files into our own search index (punch list #240, PR 1); the office roles the folder press names. */}
      {canMakeJobDriveFolders(role) ? <JobDocumentsIndexFolder job={job} /> : null}

      <JobDocumentsPhotos onOverlayOpenChange={onOverlayOpenChange} jobId={job.id} driveLink={job.google_drive_link} picturesLink={job.job_pictures_link} job={{ hcp_number: job.hcp_number, click_number: job.click_number, job_name: job.job_name, job_address: job.job_address }} />

      <AiaG702G703Modal
        open={aia != null}
        onClose={closeAia}
        job={job}
        hcpForFilename={job.hcp_number ?? ''}
        initialApplicationNumber={typeof aia === 'number' ? aia : null}
        startOn="new"
        zIndex={AIA_FROM_JOB_WINDOW_Z_INDEX}
      />
    </div>
  )
}

export default JobWindowDocumentsTab
