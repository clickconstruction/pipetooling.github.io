import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import { isPlausibleDate } from '../../lib/dateBoxEntry'
import { formatYmdMonthDay } from '../../lib/jobs/billedExpectedPay'
import { formatUsdNoCents } from '../../lib/jobs/jobFormatting'
import { retainageDeadlineFor } from '../../lib/jobs/lienDeadlines'
import { LIEN_CONTRACT_ENDED_HOW, parseContractEndedHow, parsePaymentBond, paymentBondWords, type LienContractEndedHow, type LienPaymentBond } from '../../lib/jobs/lienDeskRetainage'
import { FinishedDateInput } from '../FinishedDateInput'
import { JobFormFactRow } from './JobFormFactRow'
import { LienLastWorkDayLine } from './LienLastWorkDayLine'
import { useAuth } from '../../hooks/useAuth'
import { useJobRetainage } from '../../hooks/useJobRetainage'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { retainageReleaseDraft, retainageReleaseWords } from '../../lib/ar/retainageHeld'
import { retainageSuggestionWords } from '../../lib/ar/retainageSuggested'
import { draftRetainageReleaseBill } from '../../lib/ar/retainageHeldIo'
import { formatCurrency } from '../../lib/jobs/jobFormatting'
import { formatErrorMessage } from '../../utils/errorHandling'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { Money } from '../Money'

/**
 * Edit Job → *Our contract on this job* (v2.3753, punch list #33 PR 1): the
 * three lien facts the desk cannot derive — the day OUR contract on the job
 * was completed, terminated or abandoned (it starts the 30-day § 53.057
 * retainage clock; suggested from the last approved clock day, never
 * inferred), the retainage the GC holds back under the subcontract, and
 * whether a payment bond is on the project. Shown on jobs with a GC. Written
 * straight to the job as you pick, like the Share-this-bill tick — never
 * through the autosave slice. The date box hands over a finished date only
 * (`FinishedDateInput`), and saves queue one behind the other so the box stays
 * open while a save runs.
 */

type Loaded = {
  endedOn: string
  endedHow: LienContractEndedHow | null
  retainage: string
  bond: LienPaymentBond
  lastWorkDate: string | null
}

const seg = (on: boolean, disabled = false): CSSProperties => ({ padding: '3px 10px', border: '1px solid var(--border-strong)', background: on ? 'var(--bg-blue-tint)' : 'var(--surface)', color: on ? 'var(--text-blue-800)' : 'var(--text-700)', fontWeight: on ? 600 : 500, fontSize: '0.8125rem', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1 })
const segGroup: CSSProperties = { display: 'inline-flex', borderRadius: 6, overflow: 'hidden' }
const chip = (bg: string, fg: string): CSSProperties => ({ display: 'inline-block', padding: '0 6px', borderRadius: 5, fontSize: '0.68rem', fontWeight: 600, lineHeight: '18px', whiteSpace: 'nowrap', background: bg, color: fg, verticalAlign: 'middle', marginLeft: 6 })

export function JobFormLienContractRow({ jobId, gcName, expanded, onToggle, flash, anchorRef, onSaved }: {
  jobId: string | null
  gcName: string
  expanded: boolean
  onToggle: () => void
  flash: boolean
  anchorRef?: React.Ref<HTMLDivElement>
  /** Finding 879: the row writes straight to the job, so it tells Edit Job of each save that landed, as every other row's save does. */
  onSaved?: () => void
}) {
  const onSavedRef = useRef(onSaved)
  onSavedRef.current = onSaved
  const { showToast } = useToastContext()
  const { user: authUser } = useAuth()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  // The last day of work set by hand (v2.4676): re-read after the line saves.
  const [lastWorkTick, setLastWorkTick] = useState(0)
  const [lastWork, setLastWork] = useState<{ lien_last_work_on: string | null; lien_last_work_note: string | null; lien_last_work_set_at: string | null; lien_last_work_set_by: string | null; created_at: string | null } | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [retainageDraft, setRetainageDraft] = useState('')
  const [dateDraft, setDateDraft] = useState('')
  // What is on the job as of the last save queued, and the queue itself: the date box is not disabled while a save runs.
  const loadedRef = useRef<Loaded | null>(null)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  // A saved fact changes the job's retainage line (the figure, the clock): the line is read again after each save (punch list #165, PR 4).
  const reloadRetainageRef = useRef<() => void>(() => {})
  const applyLoaded = (next: Loaded) => {
    loadedRef.current = next
    setLoaded(next)
  }

  useEffect(() => {
    if (!jobId) return
    let cancelled = false
    void (async () => {
      const { data, error } = await supabase.from('jobs_ledger').select('last_work_date, lien_contract_ended_on, lien_contract_ended_how, lien_retainage_held, lien_payment_bond').eq('id', jobId).maybeSingle()
      if (cancelled) return
      if (error || !data) {
        setUnavailable(true)
        return
      }
      const r = data as unknown as { last_work_date: string | null; lien_contract_ended_on: string | null; lien_contract_ended_how: string | null; lien_retainage_held: number | string | null; lien_payment_bond: string | null }
      const next: Loaded = {
        endedOn: r.lien_contract_ended_on ?? '',
        endedHow: parseContractEndedHow(r.lien_contract_ended_how),
        retainage: r.lien_retainage_held == null ? '' : String(Number(r.lien_retainage_held)),
        bond: parsePaymentBond(r.lien_payment_bond),
        lastWorkDate: r.last_work_date ? String(r.last_work_date).slice(0, 10) : null,
      }
      loadedRef.current = next
      setLoaded(next)
      setRetainageDraft(next.retainage)
      setDateDraft(next.endedOn || next.lastWorkDate || '')
      // The last day of work (v2.4676), best-effort: the line waits until its columns are on prod.
      const lwRes = await supabase.from('jobs_ledger').select('created_at, lien_last_work_on, lien_last_work_note, lien_last_work_set_at, lien_last_work_set_by').eq('id', jobId).maybeSingle()
      if (cancelled) return
      const lw = (lwRes.error ? null : lwRes.data) as { lien_last_work_on?: string | null; lien_last_work_note?: string | null; lien_last_work_set_at?: string | null; lien_last_work_set_by?: string | null; created_at?: string | null } | null
      setLastWork(lw ? { lien_last_work_on: lw.lien_last_work_on ?? null, lien_last_work_note: lw.lien_last_work_note ?? null, lien_last_work_set_at: lw.lien_last_work_set_at ?? null, lien_last_work_set_by: lw.lien_last_work_set_by ?? null, created_at: lw.created_at ?? null } : null)
    })()
    return () => {
      cancelled = true
    }
  }, [jobId, lastWorkTick])

  function save(patch: Record<string, unknown>, apply: (l: Loaded) => Loaded, what: string): Promise<void> {
    const run = async () => {
      const before = loadedRef.current
      if (!jobId || !before) return
      applyLoaded(apply(before))
      setBusy(true)
      const { error } = await supabase.from('jobs_ledger').update(patch as never).eq('id', jobId)
      setBusy(false)
      if (error) {
        applyLoaded(before)
        showToast(`Could not save ${what}: ${error.message}`, 'error')
        return
      }
      reloadRetainageRef.current()
      onSavedRef.current?.()
    }
    const next = saveQueue.current.then(run)
    saveQueue.current = next
    return next
  }
  const setEnded = (how: LienContractEndedHow | null) => {
    if (!loaded) return
    if (how == null) {
      void save({ lien_contract_ended_on: null, lien_contract_ended_how: null, lien_contract_ended_set_by: null, lien_contract_ended_set_at: null }, (l) => ({ ...l, endedOn: '', endedHow: null }), 'the contract state')
      return
    }
    const day = (dateDraft || loaded.lastWorkDate || '').slice(0, 10)
    if (!isPlausibleDate(day)) {
      showToast('Pick the day our contract ended first.', 'error')
      return
    }
    void save({ lien_contract_ended_on: day, lien_contract_ended_how: how, lien_contract_ended_set_at: new Date().toISOString() }, (l) => ({ ...l, endedOn: day, endedHow: how }), 'the contract state')
  }
  /** The date box's finished date ('' for an emptied box). Still open: it waits for a state to be picked. */
  const setDate = (day: string) => {
    setDateDraft(day)
    if (!loaded?.endedHow || !isPlausibleDate(day)) return
    void save({ lien_contract_ended_on: day, lien_contract_ended_set_at: new Date().toISOString() }, (l) => ({ ...l, endedOn: day }), 'the day our contract ended')
  }
  const commitRetainage = () => {
    if (!loaded) return
    const t = retainageDraft.replace(/[$,\s]/g, '')
    if (t === '') {
      if (loaded.retainage !== '') void save({ lien_retainage_held: null }, (l) => ({ ...l, retainage: '' }), 'the retainage')
      return
    }
    const n = Number(t)
    if (!Number.isFinite(n) || n < 0) {
      showToast('Retainage is a dollar figure, 0 or more.', 'error')
      setRetainageDraft(loaded.retainage)
      return
    }
    if (String(n) === loaded.retainage) return
    void save({ lien_retainage_held: n }, (l) => ({ ...l, retainage: String(n) }), 'the retainage')
  }
  const setBond = (bond: LienPaymentBond) => void save({ lien_payment_bond: bond }, (l) => ({ ...l, bond }), 'the payment bond')

  const deadline = loaded?.endedOn ? retainageDeadlineFor(loaded.endedOn) : ''
  // Punch list #165, PR 3 (release C): once our contract has ended, a job with no pay application and retainage still held offers the release bill here.
  const { retainage, reload: reloadRetainage } = useJobRetainage(jobId)
  reloadRetainageRef.current = reloadRetainage
  const confirmDialog = useConfirmDialog()
  const [draftingRelease, setDraftingRelease] = useState(false)
  const releaseDraft = retainage?.line && loaded?.endedHow ? retainageReleaseDraft(retainage.line) : null
  // PR 4 (source C): where a pay application exists, its figure is the retainage, shown here and mirrored into the typed column for the Lien desk's readers.
  const appFigure = retainage?.figure?.source === 'pay_application' ? retainage.figure : null
  const saveRef = useRef(save)
  saveRef.current = save
  useEffect(() => {
    if (!appFigure || !loaded) return
    if (String(appFigure.amount) === loaded.retainage) return
    void saveRef.current({ lien_retainage_held: appFigure.amount }, (l) => ({ ...l, retainage: String(appFigure.amount) }), 'the retainage')
  }, [appFigure, loaded])
  const releaseWords = retainage?.line && loaded?.endedHow && retainage.line.release.state !== 'none' ? retainageReleaseWords(retainage.line.release) : ''
  // Fix A of the retainage clock check (2026-11-16): on a job with no answer, bills paid at exactly 90% or 95% offer the figure they left behind.
  const suggested = !appFigure && loaded?.retainage === '' ? (retainage?.suggested ?? null) : null
  const useSuggested = () => {
    if (!suggested) return
    setRetainageDraft(String(suggested.held))
    void save({ lien_retainage_held: suggested.held }, (l) => ({ ...l, retainage: String(suggested.held) }), 'the retainage')
  }
  const draftRelease = async () => {
    if (!jobId || !releaseDraft || !retainage) return
    const ok = await confirmDialog({
      title: 'Draft the release bill?',
      message: `A bill for $${formatCurrency(releaseDraft.amount)} is drafted on this job for the retainage ${gcName || 'the GC'} held back. Nothing goes out until you send it from the Bill tab.`,
      confirmLabel: 'Draft the bill',
    })
    if (!ok) return
    setDraftingRelease(true)
    try {
      const { ensureFailure } = await draftRetainageReleaseBill({ jobId, amount: releaseDraft.amount, billCount: retainage.facts?.billCount ?? 0, jobStatus: retainage.jobStatus })
      if (ensureFailure) showToast(`Release bill drafted, but the remainder draft did not re-sync: ${ensureFailure}`, 'error')
      else showToast(`Release bill drafted for $${formatCurrency(releaseDraft.amount)}. Send it from the Bill tab.`, 'success')
      reloadRetainage()
    } catch (e) {
      showToast(formatErrorMessage(e, 'The release bill could not be drafted.'), 'error')
    } finally {
      setDraftingRelease(false)
    }
  }
  const retainageN = loaded && loaded.retainage !== '' ? Number(loaded.retainage) : null
  const value = unavailable ? (
    <span style={{ color: 'var(--text-muted)' }}>available after the next update lands</span>
  ) : !loaded ? (
    '…'
  ) : (
    <span>
      {loaded.endedHow ? (
        <>
          <span style={{ textTransform: 'capitalize' }}>{loaded.endedHow}</span> · {formatYmdMonthDay(loaded.endedOn)}
          {deadline ? <span style={{ color: 'var(--text-muted)' }}> · § 53.057 by {formatYmdMonthDay(deadline)}</span> : null}
        </>
      ) : (
        <span style={{ color: 'var(--text-muted)' }}>Still open</span>
      )}
      {retainageN != null && retainageN > 0 ? <span style={chip('var(--bg-amber-tint)', 'var(--text-amber-800)')}>retainage {formatUsdNoCents(retainageN)}</span> : retainageN === 0 ? <span style={chip('var(--bg-subtle)', 'var(--text-muted)')}>no retainage</span> : null}
      {loaded.bond !== 'unknown' ? <span style={chip('var(--bg-subtle)', 'var(--text-muted)')}>{paymentBondWords(loaded.bond)}</span> : null}
    </span>
  )

  return (
    <>
      {anchorRef ? <div ref={anchorRef} data-fact-row-anchor="lien-contract" /> : null}
      <div style={{ borderRadius: 6, boxShadow: flash ? '0 0 0 2px var(--surface), 0 0 0 4px var(--text-link)' : 'none', transition: 'box-shadow 0.4s ease' }} data-fact-row-ring={flash ? 'yes' : 'no'} data-testid="lien-contract-row">
        <JobFormFactRow label="Our contract on this job" value={value} expanded={expanded} onToggle={onToggle}>
          <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500, fontSize: '0.875rem' }}>Our contract on this job (feeds the lien clock — the § 53.057 retainage notice is due 30 days after it ends)</label>
          {unavailable || !loaded ? (
            <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{unavailable ? 'These facts arrive with the next database update.' : 'Loading…'}</p>
          ) : (
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 0.9rem', alignItems: 'center' }}>
                {/* Not disabled while a save runs: a click that leaves the date box saves the date, and must still land here. */}
                <span role="group" aria-label="Contract state" style={segGroup}>
                  <button type="button" onClick={() => setEnded(null)} style={seg(loaded.endedHow == null)} aria-pressed={loaded.endedHow == null}>Still open</button>
                  {LIEN_CONTRACT_ENDED_HOW.map((h) => (
                    <button key={h.key} type="button" onClick={() => setEnded(h.key)} style={seg(loaded.endedHow === h.key)} aria-pressed={loaded.endedHow === h.key}>{h.label}</button>
                  ))}
                </span>
                <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: '0.8125rem' }}>
                  Date
                  <FinishedDateInput aria-label="Day our contract ended" value={dateDraft} onCommit={(day) => setDate(day ?? '')} style={{ padding: '0.3rem 0.4rem', fontSize: '0.8125rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                </label>
              </div>
              <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {loaded.endedHow && deadline ? (
                  <>Starts the 30-day § 53.057 retainage clock: <strong style={{ color: 'var(--text-700)' }}>mail by {formatYmdMonthDay(deadline)}</strong>. </>
                ) : (
                  <>The day our work on this job is done — or the day we treat the subcontract as terminated or abandoned — starts the 30-day clock. Do not wait for {gcName || 'the GC'} to declare completion. </>
                )}
                {loaded.lastWorkDate ? <>Suggested from the last approved clock day, {formatYmdMonthDay(loaded.lastWorkDate)} — confirm or change it.</> : 'No approved clock day on this job to suggest from.'}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1.2rem', alignItems: 'flex-end' }}>
                {appFigure ? (
                  <div data-testid="lien-retainage-from-application" style={{ display: 'grid', gap: 3, fontSize: '0.8125rem' }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Retainage {gcName || 'the GC'} holds back, still unpaid</span>
                    <span>
                      <strong><Money amount={appFigure.amount} /></strong> <span style={{ color: 'var(--text-muted)' }}>· read from pay application {appFigure.applicationNumber}</span>
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>The latest saved pay application is the source. Change it in the AIA window.</span>
                  </div>
                ) : (
                <label style={{ display: 'grid', gap: 3, fontSize: '0.8125rem' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Retainage {gcName || 'the GC'} holds back, still unpaid</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span>$</span>
                    <input aria-label="Retainage the GC holds" value={retainageDraft} onChange={(e) => setRetainageDraft(e.target.value)} onBlur={commitRetainage} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} placeholder="not recorded" disabled={busy} style={{ width: '9rem', padding: '0.3rem 0.4rem', fontSize: '0.8125rem', border: '1px solid var(--border-strong)', borderRadius: 4, textAlign: 'right' }} />
                  </span>
                </label>
                )}
                <label style={{ display: 'grid', gap: 3, fontSize: '0.8125rem' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Payment bond on this project</span>
                  <span role="group" aria-label="Payment bond" style={segGroup}>
                    {(['yes', 'no', 'unknown'] as const).map((b) => (
                      <button key={b} type="button" onClick={() => setBond(b)} disabled={busy} style={seg(loaded.bond === b, busy)} aria-pressed={loaded.bond === b}>{b === 'yes' ? 'Yes' : b === 'no' ? 'No' : 'Unknown'}</button>
                    ))}
                  </span>
                </label>
              </div>
              {suggested ? (
                <div data-testid="lien-retainage-suggested" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem 0.6rem', padding: '0.5rem 0.6rem', borderRadius: 4, fontSize: '0.8125rem', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', border: '1px solid var(--border)' }}>
                  <span style={{ flex: '1 1 14rem' }}>
                    The payments on this job look like {gcName || 'the GC'} holds back <Money amount={suggested.held} />: {retainageSuggestionWords(suggested)}. No retainage is recorded yet.
                  </span>
                  <button type="button" disabled={busy} onClick={useSuggested} style={{ padding: '0.25rem 0.7rem', fontSize: '0.8125rem', fontWeight: 600, borderRadius: 4, cursor: busy ? 'default' : 'pointer', border: '1px solid currentColor', background: 'none', color: 'inherit', opacity: busy ? 0.6 : 1 }}>
                    Use <Money amount={suggested.held} />
                  </button>
                </div>
              ) : null}
              {releaseDraft ? (
                <div data-testid="lien-retainage-release-offer" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem 0.6rem', padding: '0.5rem 0.6rem', borderRadius: 4, fontSize: '0.8125rem', background: 'var(--bg-green-tint)', color: 'var(--text-green-800)', border: '1px solid var(--border-green)' }}>
                  <span style={{ flex: '1 1 14rem' }}>
                    Our contract has ended and {gcName || 'the GC'} still holds <Money amount={releaseDraft.amount} />. A release bill asks for it.
                  </span>
                  <button type="button" disabled={draftingRelease} onClick={() => void draftRelease()} style={{ padding: '0.25rem 0.7rem', fontSize: '0.8125rem', fontWeight: 600, borderRadius: 4, cursor: draftingRelease ? 'default' : 'pointer', border: '1px solid currentColor', background: 'none', color: 'inherit', opacity: draftingRelease ? 0.6 : 1 }}>
                    {draftingRelease ? 'Drafting…' : 'Draft the release bill…'}
                  </button>
                </div>
              ) : releaseWords ? (
                <p data-testid="lien-retainage-release-state" style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>Retainage release: {releaseWords}.</p>
              ) : null}
              {jobId && lastWork ? (
                <LienLastWorkDayLine jobId={jobId} job={{ ...lastWork, last_work_date: loaded.lastWorkDate }} todayYmd={todayYmdInAppTz()} canEdit userId={authUser?.id ?? null} onSaved={() => { setLastWorkTick((t) => t + 1); onSavedRef.current?.() }} />
              ) : null}
              <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>The retainage is named inside every § 53.056 notice the desk sends on this job, and is what the § 53.057 form claims. Counsel: check each job for a bond before telling an owner to hold 10 percent. Saved on the job as you pick.</p>
            </div>
          )}
        </JobFormFactRow>
      </div>
    </>
  )
}
