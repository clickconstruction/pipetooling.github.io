import { useEffect, useRef, useState, type CSSProperties } from 'react'
import ResponsiveModalShell from '../../ResponsiveModalShell'
import { formatErrorMessage } from '../../../utils/errorHandling'
import { claimChoices, matchesReview, type ClaimListing, type ClaimRole, type Roles } from '../../../lib/legal/claimJobs'
import { findClaimJobs, readClaimJobs, reviewClaimJobs } from '../../../lib/legal/claimJobsIo'
import { formatLegalMoney as money } from '../../../lib/legal/legalPacket'
import { legalStageLabel } from '../../../lib/legal/legalMatters'
import { btn, btnPrimary, sheetInput } from './legalDeskShared'

const labels = { claim: 'Include in claim', evidence: 'Evidence only', exclude: 'Exclude' }
const line: CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'space-between' }
const muted: CSSProperties = { fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5 }
const row: CSSProperties = { ...line, padding: '12px 0', borderTop: '1px solid var(--border)', width: '100%', textAlign: 'left', overflowWrap: 'anywhere' }
const field: CSSProperties = { ...sheetInput, width: '100%', minHeight: 39 }
const inline: CSSProperties = { ...btn, minHeight: 36 }
const cell: CSSProperties = { flex: '1 1 200px', minWidth: 0 }
type Props = { start: string; onClose: () => void; onSaved: (payer: string) => void }
type Preview = Awaited<ReturnType<typeof reviewClaimJobs>>

export function ManageClaimJobs({ start, onClose, onSaved }: Props) {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Awaited<ReturnType<typeof findClaimJobs>> | null>(null)
  const [job, setJob] = useState(start)
  const [list, setList] = useState<ClaimListing | null>(null)
  const [roles, setRoles] = useState<Roles>({})
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const title = useRef<HTMLDivElement>(null)
  const picked = list && claimChoices(list, roles)
  const reviewing = !!preview
  useEffect(() => {
    let current = true
    setList(null)
    setRoles({})
    setPreview(null)
    setError('')
    if (!job) return
    setBusy(true)
    void readClaimJobs(job).then(value => { if (current) setList(value) })
      .catch(e => { if (current) setError(formatErrorMessage(e)) })
      .finally(() => { if (current) setBusy(false) })
    return () => { current = false }
  }, [job, retry])
  useEffect(() => {
    if (list) title.current?.focus()
  }, [list, reviewing])
  async function search() {
    if (busy || !query.trim()) return
    setBusy(true)
    setError('')
    setHits(null)
    try { setHits(await findClaimJobs(query.trim())) }
    catch (e) { setError(formatErrorMessage(e)) }
    finally { setBusy(false) }
  }
  async function proceed() {
    if (!list || !picked?.claim.length || busy) return
    setBusy(true)
    setError('')
    try {
      if (preview) {
        await preview.apply(list.payer_key)
        onSaved(list.payer_key)
      } else {
        const result = await reviewClaimJobs(job, picked.input)
        if (!matchesReview(picked, result.plan)) throw new Error('The preview differs from your choices. Reload the jobs.')
        setPreview(result)
      }
    } catch (e) {
      setPreview(null)
      setError(formatErrorMessage(e))
    } finally { setBusy(false) }
  }
  function close() { if (!busy || !preview) onClose() }
  return <ResponsiveModalShell title={reviewing ? 'Review job changes' : 'Manage jobs'} maxWidthDesktop={730}
    onRequestClose={close} footer={<div style={{ ...line, width: '100%' }}>
      <button type="button" style={inline} disabled={busy && reviewing} onClick={reviewing ? () => setPreview(null) : close}>{reviewing ? 'Edit selection' : 'Cancel'}</button>
      {picked && <button type="button" style={{ ...btnPrimary, minHeight: 38 }} disabled={busy || !picked.claim.length || (!!list?.manual && !picked.changed.length)}
        onClick={() => void proceed()}>{busy ? 'Working…' : reviewing ? 'Apply to claim' : 'Review changes'}</button>}
    </div>}>
    <div style={{ display: 'grid', gap: 14, minWidth: 0, lineHeight: 1.45 }}>
      {!job && <>
        <div>Find a job to see the other jobs for its payer. You can start a case without moving a job to Collections.</div>
        <form style={line} onSubmit={event => { event.preventDefault(); void search() }}>
          <input type="search" aria-label="Find a job" placeholder="Job number, name or address" value={query} disabled={busy}
            onChange={e => { setQuery(e.target.value); setHits(null) }} style={{ ...field, flex: '1 1 180px', minWidth: 0 }} />
          <button style={inline} disabled={busy || !query.trim()}>Search</button>
        </form>
        {hits?.length === 0 && <div role="status">Try another job number, name or address.</div>}
        <div>{hits?.map(hit => <button type="button" key={hit.id} style={{ ...row, background: 'transparent', color: 'inherit', cursor: 'pointer', borderInline: 0, borderBottom: 0 }} onClick={() => setJob(hit.id)}>
          <span style={cell}><b>{hit.click_number || hit.hcp_number} · {hit.job_name}</b><br/><span style={muted}>{hit.job_address}</span></span>
          <span>Choose ›</span>
        </button>)}</div>
      </>}
      {job && !start && !reviewing && <button type="button" style={{ ...inline, justifySelf: 'start' }} disabled={busy} onClick={() => setJob('')}>← Find another job</button>}
      {busy && !list && <span role="status">Checking jobs…</span>}
      {error && <div role="alert" style={line}>{error}{job && <button type="button" style={inline} onClick={() => setRetry(n => n + 1)}>Reload jobs</button>}</div>}
      {list && picked && <>
        <div tabIndex={-1} ref={title} style={{ ...line, outline: 'none' }}>
          <div style={cell}><b>{list.payer_name}</b><div style={muted}>{list.matter_id ? legalStageLabel(list.stage) : 'New case · Under review'}</div></div>
          <div><div style={muted}>Open balance · {picked.claim.length} selected</div>
            <b>{money(picked.before)} → {money(picked.after)}</b></div>
        </div>
        {!preview ? <div style={muted}>
          <b>Include in claim</b> counts the job’s balance and adds its records to the case. <b>Evidence only</b> adds the job to private history without counting its balance.
          {' '}<b>Exclude</b> leaves the job out of the claim. Prior archive links and copies stay private.
        </div> : <div style={muted}>
          <b>{picked.claim.length} in claim · {picked.evidence.length} evidence only · {picked.jobs.length - picked.claim.length - picked.evidence.length} excluded</b>
          <div>{list.start_archive ? 'You will own the private archive.' : 'The archive keeps its current owner.'} Jobs added to private history · {preview.plan.added_ids.length}.</div>
          <div>Office staff can see the claim jobs. Existing case notes, documents and additional claim amounts stay on the case. Check them before any firm release.</div>
        </div>}
        <div style={{ ...muted, padding: 12, background: 'var(--bg-blue-tint)', borderRadius: 8 }}>
          Saving fixes the job list until you edit it again. Collections and billing stay unchanged. No firm release, notices, mailbox access or email import. Use Communications to preserve messages separately.
        </div>
        {picked.claim.some(j => j.status !== 'billed') && <div style={muted}>The balance may include unbilled work. Check the invoices before you include these jobs.</div>}
        {!picked.claim.length && <span role="status">Choose at least one job to include in the claim.</span>}
        <div>{picked.jobs.map(j => {
          const name = [j.number, j.name].filter(Boolean).join(' · ') || j.address || 'Job'
          return <div key={j.id} style={row}>
            <div style={cell}>
              <b>{name}</b><div style={muted}>{j.address}</div>
              <div style={muted}>{j.given_up ? 'Given up on · Restore before including' : j.collections ? 'In Collections' : j.status}{j.preserved ? ' · Already in private history' : ''}
                {preview?.plan.added_ids.includes(j.id) && ' · Add to private history'}</div>
            </div>
            <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}><div style={muted}>Open balance</div><b>{money(j.balance)}</b></div>
            {preview ? <div style={{ flex: '0 1 170px' }}>{j.choice !== j.role && <div style={muted}>{labels[j.role]} →</div>}<b>{labels[j.choice]}</b></div> :
              <select aria-label={'Role for ' + name} style={{ ...field, flex: '0 1 170px' }} disabled={busy} value={j.choice}
                onChange={e => setRoles({ ...roles, [j.id]: e.target.value as ClaimRole })}>
                {Object.entries(labels).map(([value, label]) => <option key={value} value={value} disabled={j.given_up && value === 'claim'}>{label}</option>)}
              </select>}
          </div>
        })}</div>
      </>}
    </div>
  </ResponsiveModalShell>
}
