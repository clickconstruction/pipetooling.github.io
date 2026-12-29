import { useState } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { legalStageLabel } from '../../../lib/legal/legalMatters'
import { canOfferPreservation, type PreservationAccount } from '../../../lib/legal/matterArchive'
import { planPreservation } from '../../../lib/legal/matterArchiveIo'
import { btn, btnPrimary, sheetInput } from './legalDeskShared'

type Job = { id: string; hcp_number?: string | null; click_number?: number | string | null; job_address?: string | null; job_name?: string | null }
export type Setup = { payer: string; matter?: PreservationAccount; jobs: Job[]; reload: () => Promise<void> }

export function PrivateArchiveSetup(props: Setup) {
  const { role, user, loading, archivedCaller, readOnly } = useAuth()
  const { matter, payer, jobs } = props
  if (loading || !user?.id || role !== 'dev' || archivedCaller || readOnly || !jobs.length ||
    (matter && (matter.payer_key !== payer || !canOfferPreservation(matter)))) return null
  const key = JSON.stringify([user.id, payer, matter?.id, matter?.stage, jobs.map(j => j.id)])
  return <SetupForm key={key} {...props} owner={user.id} />
}

function SetupForm({ owner, payer, jobs, matter, reload }: Setup & { owner: string }) {
  const onlyJob = jobs.length === 1 ? jobs[0] : undefined
  const [jobId, setJobId] = useState(onlyJob?.id ?? '')
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof planPreservation>> | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const job = jobs.find(j => j.id === jobId)
  const label = (j: Job) => [j.hcp_number || j.click_number, j.job_name, j.job_address].filter(Boolean).join(' · ') || j.id
  async function preview() {
    if (!job || busy) return
    setBusy(true)
    setMessage('')
    try {
      setPlan(await planPreservation(owner, payer, job.id, matter))
    } catch {
      setMessage('Setup unavailable. Check the job, current access and whether an archive already exists. No change was made.')
    } finally {
      setBusy(false)
    }
  }
  async function apply() {
    if (!plan || busy || submitted) return
    setBusy(true)
    setSubmitted(true)
    setPlan(null)
    try {
      await plan.apply()
      await reload()
      setMessage('Private archive created. Reopen Communications to review source access.')
    } catch {
      setMessage('Refresh the account and verify the archive before trying again. Setup could not be confirmed.')
    } finally {
      setBusy(false)
    }
  }
  return <section aria-label="Start private preservation" style={{ marginBlock: 12, overflowWrap: 'anywhere' }}>
    <strong>Start a private archive</strong>
    <p>Preserve correspondence separately from case handling. Only the archive owner with current source access can read it.</p>
    {!submitted && !plan && <>
      {onlyJob ? <p>{label(onlyJob)}</p> : <label>First job
        <select style={{ ...sheetInput, maxWidth: '100%' }} value={jobId} disabled={busy}
          onChange={e => { setJobId(e.target.value); setMessage('') }}>
          <option value="">Choose one job</option>
          {jobs.map(j => <option key={j.id} value={j.id}>{label(j)}</option>)}
        </select>
      </label>}
      <button type="button" style={btn} disabled={!job || busy} onClick={() => void preview()}>Preview private setup</button>
    </>}
    {plan && job && <>
      <p><strong>{plan.payerName}</strong> · {label(job)}</p>
      <p>{matter ? 'Keep the existing account at ' + legalStageLabel(plan.stage) + '. Firm access stays unchanged.' :
        'Create an Under review account visible to Legal Desk staff. No firm receives access.'}</p>
      <p>You will own a private archive for this job alone. No mailboxes, messages or other jobs will be added. No alerts will be sent.</p>
      <button type="button" style={btnPrimary} disabled={busy} onClick={() => void apply()}>Create private archive</button>{' '}
      <button type="button" style={btn} disabled={busy} onClick={() => setPlan(null)}>Cancel</button>
    </>}
    {message && <p role="status">{message}</p>}
  </section>
}
