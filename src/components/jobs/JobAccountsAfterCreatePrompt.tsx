/**
 * The job accounts question on a new job (Job accounts at the counter, PR 5 —
 * v2.3440): the moment a hand-made job saves and the contract question is
 * answered, the office says which houses the job will buy from — Ferguson,
 * Reece, Moore — so the ask is filed the day the job is made, not the morning
 * of the first parts run. When another job at the same address already has an
 * open account at a house, the app offers to reuse it instead of asking Curly
 * twice. Office roles and estimators (v2.3451 — the estimator who won the bid
 * gets the same question, with the houses that quoted the bid first and an
 * "Ask {rep} by email" lane); jobs with no expecting house never see it.
 * *None needed* asks why before it writes: a one-tap reason or the office's own
 * words, kept as each row's note, as every other not-needed door keeps it.
 * Mounted once by JobFormModalProvider, chained after JobContractAfterCreatePrompt,
 * and reopened from a won bid's Job block (openJobAccountsPrompt).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { useToastContext } from '../../contexts/ToastContext'
import { isAssistantLike } from '../../lib/subcontractorLikeRole'
import { orderHousesForBid } from '../../lib/jobs/jobAccountRepEmail'
import { JobAccountRepEmailSheet } from './JobAccountRepEmailSheet'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { newJobQuestionLabel, type NewJobTrade } from '../../lib/newJobQuestionJob'
import { readNewJobTrade } from '../../lib/newJobQuestionJobIo'
import { normalizeAddressForMatch } from '../../lib/jobs/lienProperty'
import { groupJobAccountStrip, type JobAccountStripEntry, type JobAccountStripRow } from '../../lib/jobs/jobAccountStrip'
import { submitOpenJobAccountRequest } from '../../lib/jobs/openJobAccountDispatchRequest'
import { countedLabel } from '../../lib/batchWords'
import {
  NEW_JOB_NOT_NEEDED_REASONS,
  buildNewJobAccountsPlan,
  newJobNotNeededRows,
  reuseNote,
  samePropertyOffers,
  type NewJobAccountsChoice,
  type SamePropertyJob,
} from '../../lib/jobs/jobAccountsNewJob'
import ResponsiveModalShell from '../ResponsiveModalShell'
import { formatErrorMessage } from '../../utils/errorHandling'

const TEAL = '#0f766e'
const TEAL_SOFT = '#ccfbf1'

const chip = (on: boolean, tone: 'blue' | 'teal' = 'blue'): React.CSSProperties => ({
  padding: '0.35rem 0.8rem',
  borderRadius: 999,
  border: `1px solid ${on ? (tone === 'teal' ? TEAL : 'var(--text-link)') : 'var(--border-strong)'}`,
  background: on ? (tone === 'teal' ? TEAL_SOFT : 'var(--bg-blue-tint)') : 'var(--surface)',
  color: on ? (tone === 'teal' ? TEAL : 'var(--text-blue-700)') : 'var(--text-700)',
  font: 'inherit',
  fontSize: '0.85rem',
  fontWeight: on ? 600 : 500,
  cursor: 'pointer',
})
const quiet: React.CSSProperties = { background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: '0.8rem', color: 'var(--text-muted)', cursor: 'pointer', textDecoration: 'underline dotted' }
const primary: React.CSSProperties = { padding: '0.5rem 1rem', borderRadius: 8, border: 'none', background: '#2563eb', color: 'white', font: 'inherit', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }

function promptEligibleRole(role: string | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician' || isAssistantLike(role) || role === 'estimator'
}

/** What the question needs of the job — through job_account_job_identity, which an estimator may call (v2.3451). */
type PromptJob = { id: string; hcp_number: string | null; click_number: string | null; job_name: string | null; job_address: string | null; bid_id: string | null }

/** Another job at the same property, read off its own row, so its trade comes with it. */
type SamePropertyCandidate = { id: string; hcp_number: string | null; click_number: string | null; job_name: string | null; job_address: string | null; service_type_id: string | null }

export default function JobAccountsAfterCreatePrompt({ jobId, onClose }: { jobId: string | null; onClose: () => void }) {
  const { role, user: authUser } = useAuth()
  const { showToast } = useToastContext()
  const eligible = promptEligibleRole(role)
  const prefixes = useLedgerPrefixMap()
  const prefixesRef = useRef(prefixes)
  prefixesRef.current = prefixes
  const [job, setJob] = useState<PromptJob | null>(null)
  // The job's trade, for the letters on its number: its own row's read, `undefined` when that read is refused.
  const [trade, setTrade] = useState<NewJobTrade>(undefined)
  const [entries, setEntries] = useState<JobAccountStripEntry[] | null>(null)
  const [quotedHouseIds, setQuotedHouseIds] = useState<Set<string>>(() => new Set())
  const [emailOpen, setEmailOpen] = useState(false)
  const [others, setOthers] = useState<SamePropertyJob[]>([])
  const [picks, setPicks] = useState<Map<string, NewJobAccountsChoice>>(() => new Map())
  const [busy, setBusy] = useState(false)
  /** *None needed* opens the reason step; nothing is written until a reason is given. */
  const [whyOpen, setWhyOpen] = useState(false)
  const [reason, setReason] = useState('')
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    setJob(null)
    setEntries(null)
    setOthers([])
    setPicks(new Map())
    setQuotedHouseIds(new Set())
    setEmailOpen(false)
    setWhyOpen(false)
    setReason('')
    if (!jobId) return
    if (!eligible) {
      onCloseRef.current()
      return
    }
    let cancelled = false
    void (async () => {
      const { data: idRows } = await supabase.rpc('job_account_job_identity', { p_job_id: jobId })
      if (cancelled) return
      const j = ((idRows ?? []) as PromptJob[])[0] ?? null
      if (!j) {
        onCloseRef.current()
        return
      }
      const { data: rows, error } = await supabase.rpc('list_job_account_strip', { p_job_ids: [jobId] })
      if (cancelled) return
      let mine = error ? [] : (groupJobAccountStrip((rows ?? []) as JobAccountStripRow[]).get(jobId) ?? [])
      if (mine.filter((e) => e.state === 'none').length === 0) {
        onCloseRef.current()
        return
      }
      // From a bid (v2.3451): the houses that quoted it come first and start picked.
      let quoted = new Set<string>()
      if (j.bid_id) {
        const { data: rfqs } = await supabase.from('bid_rfqs').select('supply_house_id').eq('bid_id', j.bid_id)
        if (cancelled) return
        quoted = new Set(((rfqs ?? []) as Array<{ supply_house_id: string | null }>).map((r) => r.supply_house_id).filter((id): id is string => !!id))
        const ordered = orderHousesForBid(mine, quoted)
        mine = ordered.entries
        if (ordered.preselected.size > 0) setPicks(new Map([...ordered.preselected].map((id) => [id, 'ask' as NewJobAccountsChoice])))
      }
      setQuotedHouseIds(quoted)
      // Same property: other jobs whose address starts with this one's street line.
      const street = normalizeAddressForMatch(j.job_address ?? '').split(',')[0]?.trim() ?? ''
      let sameJobs: SamePropertyJob[] = []
      if (street) {
        const { data: cands } = await supabase
          .from('jobs_ledger')
          .select('id, hcp_number, click_number, job_name, job_address, service_type_id')
          .ilike('job_address', `${street}%`)
          .neq('id', jobId)
          .limit(12)
        if (cancelled) return
        const list = (cands ?? []) as SamePropertyCandidate[]
        if (list.length > 0) {
          const { data: otherRows } = await supabase.rpc('list_job_account_strip', { p_job_ids: list.map((c) => c.id) })
          if (cancelled) return
          const byJob = groupJobAccountStrip((otherRows ?? []) as JobAccountStripRow[])
          sameJobs = list.map((c) => ({ id: c.id, label: newJobQuestionLabel(c, c.service_type_id, prefixesRef.current), address: c.job_address, entries: byJob.get(c.id) ?? [] }))
        }
      }
      const jobTrade = await readNewJobTrade(jobId)
      if (cancelled) return
      setJob(j)
      setTrade(jobTrade)
      setEntries(mine)
      setOthers(sameJobs)
    })()
    return () => {
      cancelled = true
    }
  }, [jobId, eligible])

  const offers = useMemo(() => (job && entries ? samePropertyOffers(job.job_address, entries, others) : []), [job, entries, others])
  // Default: reuse every offer; ask nothing until picked.
  useEffect(() => {
    if (offers.length === 0) return
    setPicks((prev) => {
      const next = new Map(prev)
      for (const o of offers) if (!next.has(o.houseId)) next.set(o.houseId, 'reuse')
      return next
    })
  }, [offers])

  if (!jobId || !job || !entries) return null

  const label = newJobQuestionLabel(job, trade, prefixes)
  const askable = entries.filter((e) => e.state === 'none')
  const plan = buildNewJobAccountsPlan(entries, offers, picks)
  const nothingPicked = plan.ask.length === 0 && plan.reuse.length === 0
  const notNeededRows = newJobNotNeededRows(job.id, askable, reason)

  const toggle = (houseId: string, choice: NewJobAccountsChoice) =>
    setPicks((prev) => {
      const next = new Map(prev)
      if (next.get(houseId) === choice) next.set(houseId, 'skip')
      else next.set(houseId, choice)
      return next
    })

  async function save() {
    if (busy || nothingPicked) return
    setBusy(true)
    try {
      if (plan.reuse.length > 0) {
        const { error } = await supabase.from('job_supply_house_accounts').upsert(
          plan.reuse.map((o) => ({
            job_id: job!.id,
            supply_house_id: o.houseId,
            status: 'open',
            account_ref: o.accountRef,
            opened_via: o.openedVia,
            rep_contact_id: o.repContactId,
            note: reuseNote(o.fromJobLabel),
          })),
          { onConflict: 'job_id,supply_house_id', ignoreDuplicates: true },
        )
        if (error) throw error
      }
      if (plan.ask.length > 0) {
        const res = await submitOpenJobAccountRequest(authUser?.id, showToast, {
          jobId: job!.id,
          jobLabel: label,
          jobAddress: job!.job_address,
          houses: plan.ask.map((e) => ({ id: e.houseId, name: e.houseName, repName: e.rep?.name ?? null, repPhone: e.rep?.phone ?? null, repContactId: e.rep?.id ?? null })),
          fromCounter: false,
          note: 'New job — open before the first parts run',
        })
        if (!res) return
      }
      if (plan.reuse.length > 0) {
        showToast(`${plan.reuse.map((o) => o.houseName).join(', ')} account${plan.reuse.length === 1 ? '' : 's'} carried over from ${plan.reuse[0]!.fromJobLabel}.`, 'success')
      }
      onClose()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not save that.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function noneNeeded() {
    if (busy || notNeededRows.length === 0) return
    setBusy(true)
    try {
      const { error } = await supabase.from('job_supply_house_accounts').upsert(notNeededRows, { onConflict: 'job_id,supply_house_id', ignoreDuplicates: true })
      if (error) throw error
      showToast(`Marked not needed: ${notNeededRows[0]!.note}. No job account signals for this job.`, 'success')
      onClose()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not save that.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ResponsiveModalShell title={`Job accounts for ${label}?`} onRequestClose={onClose} maxWidthDesktop={520}>
      <div style={{ display: 'grid', gap: '0.7rem', fontSize: '0.85rem' }} data-job-accounts-new-job-prompt={job.id}>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
          Which houses will this job buy from? The ask goes to Dispatch today, so the account is open before the first parts run.
          {job.job_address ? <> · <span style={{ color: 'var(--text-strong)' }}>{job.job_address}</span></> : null}
        </div>
        {offers.length > 0 ? (
          <div style={{ display: 'grid', gap: '0.4rem', padding: '0.55rem 0.7rem', borderRadius: 8, background: TEAL_SOFT, border: `1px solid ${TEAL}55` }}>
            <div style={{ fontSize: '0.8rem', color: TEAL }}>
              <b>Same property.</b> {offers[0]!.fromJobLabel} already has an account here — carry it over instead of asking twice.
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {offers.map((o) => {
                const on = picks.get(o.houseId) === 'reuse'
                return (
                  <button key={o.houseId} type="button" aria-pressed={on} onClick={() => toggle(o.houseId, 'reuse')} style={chip(on, 'teal')} title={o.accountRef ? `ref ${o.accountRef}` : 'the house keys it on the address'}>
                    Same {o.houseName} account{o.accountRef ? ` · ${o.accountRef}` : ''}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}
        <div style={{ display: 'grid', gap: '0.4rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Ask Dispatch to open</div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }} role="group" aria-label="Supply houses to ask">
            {askable.map((e) => {
              const reused = picks.get(e.houseId) === 'reuse' && offers.some((o) => o.houseId === e.houseId)
              const on = picks.get(e.houseId) === 'ask'
              return (
                <button key={e.houseId} type="button" aria-pressed={on} disabled={reused} onClick={() => toggle(e.houseId, 'ask')} style={{ ...chip(on), opacity: reused ? 0.45 : 1, cursor: reused ? 'not-allowed' : 'pointer' }} title={reused ? 'Carried over from the same property' : quotedHouseIds.has(e.houseId) ? `${e.houseName} quoted the bid${e.rep ? ` — ${e.rep.name} opens job accounts` : ''}` : e.rep ? `${e.rep.name} opens them` : undefined}>
                  {e.houseName}{quotedHouseIds.has(e.houseId) ? <span style={{ fontWeight: 400, opacity: 0.75 }}> · quoted</span> : null}
                </button>
              )
            })}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.2rem' }}>
          <span style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
            <button type="button" disabled={busy || askable.length === 0} onClick={() => setEmailOpen(true)} style={{ ...quiet, color: '#0f766e', textDecoration: 'underline dotted' }} data-testid="job-accounts-prompt-email" title="A draft to the house's job-accounts rep from your own inbox, composed from the bid">Ask the rep by email…</button>
            <button type="button" disabled={busy} aria-expanded={whyOpen} onClick={() => setWhyOpen((v) => !v)} style={quiet} data-testid="job-accounts-prompt-none">None needed…</button>
            <button type="button" disabled={busy} onClick={onClose} style={{ ...quiet, textDecoration: 'none' }}>Later</button>
          </span>
          <button type="button" disabled={busy || nothingPicked} onClick={() => void save()} style={{ ...primary, opacity: nothingPicked ? 0.5 : 1, cursor: nothingPicked ? 'not-allowed' : 'pointer' }} data-testid="job-accounts-prompt-save">
            {busy ? 'Saving…' : plan.ask.length > 0 && plan.reuse.length > 0 ? 'Carry over and ask' : plan.reuse.length > 0 ? 'Carry over' : 'Send to Dispatch'}
          </button>
        </div>
      </div>
      {whyOpen ? (
        <div style={{ display: 'grid', gap: '0.45rem', marginTop: '0.7rem', padding: '0.6rem 0.7rem', borderRadius: 8, background: 'var(--bg-muted)', border: '1px solid var(--border)', fontSize: '0.85rem' }} data-job-accounts-prompt-why>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Why no job account?</div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }} role="group" aria-label="Why no job account">
            {NEW_JOB_NOT_NEEDED_REASONS.map((r) => (
              <button key={r} type="button" aria-pressed={reason.trim() === r} disabled={busy} onClick={() => setReason(r)} style={chip(reason.trim() === r)}>
                {r}
              </button>
            ))}
          </div>
          <input
            value={reason}
            disabled={busy}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Or say it in your own words"
            aria-label="Why this job needs no job account"
            data-testid="job-accounts-prompt-why-input"
            style={{ width: '100%', padding: '0.45rem 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 7, font: 'inherit', fontSize: '0.85rem', background: 'var(--surface)', color: 'var(--text-strong)' }}
          />
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>The reason shows on the job’s Job accounts line.</span>
            <button
              type="button"
              disabled={busy || notNeededRows.length === 0}
              onClick={() => void noneNeeded()}
              style={{ ...primary, opacity: notNeededRows.length === 0 ? 0.5 : 1, cursor: notNeededRows.length === 0 ? 'not-allowed' : 'pointer' }}
              data-testid="job-accounts-prompt-none-save"
            >
              {busy ? 'Saving…' : `${countedLabel('Mark', askable.length, 'house')} not needed`}
            </button>
          </div>
        </div>
      ) : null}
      {emailOpen ? (
        <JobAccountRepEmailSheet
          jobId={job.id}
          jobLabel={label}
          jobAddress={job.job_address}
          bidId={job.bid_id}
          houses={askable}
          onClose={() => setEmailOpen(false)}
          onLogged={() => {
            setEmailOpen(false)
            onClose()
          }}
        />
      ) : null}
    </ResponsiveModalShell>
  )
}
