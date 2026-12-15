import { useState } from 'react'
import { formatErrorMessage } from '../../utils/errorHandling'
import { checkPaper, recordReview } from '../../lib/jobs/lienPaperReviewIo'
import { comparePaper, potentialDays, type PaperFacts } from '../../lib/jobs/lienPaperReview'
import type { LienAffidavitFields } from '../../lib/jobsDocuments/lienAffidavitFieldsType'

type Props = { jobId: string; fields: LienAffidavitFields; months: readonly string[]; today: string; propertyKind: string }

export function LienPaperReview(props: Props) {
  return <Review key={JSON.stringify(props)} {...props} />
}

function Review({ jobId, fields, months, today, propertyKind }: Props) {
  const [facts, setFacts] = useState<PaperFacts | null>(null)
  const [scope, setScope] = useState('')
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const read = async (save: boolean) => {
    setBusy(true)
    setMessage('')
    try {
      if (save && facts) await recordReview(jobId, fields, facts.token, scope, reason.trim())
      setFacts(await checkPaper(jobId, fields))
      setReason('')
      setScope('')
    } catch (err) {
      setMessage(formatErrorMessage(err, 'Refresh and compare the paper again.'))
    } finally {
      setBusy(false)
    }
  }
  const check = facts && comparePaper(facts, fields, months, today)
  const excluded = (scope === 'separate' || scope === 'repair') && (!facts?.hand || !!facts.last && facts.hand >= facts.last)
  return <section data-lien-paper-review style={{ display: 'grid', gap: 6, padding: 10, marginBlock: 8, minWidth: 0, overflowWrap: 'anywhere', fontSize: '0.82rem', border: '1px solid var(--border-strong)', borderRadius: 6 }}>
    <strong>Before approval, signing or a new print</strong>
    <button type="button" disabled={busy} onClick={() => void read(false)}>{facts ? 'Refresh comparison' : 'Compare work dates and mailed copies'}</button>
    {message && <span role="alert">{message}</span>}
    {facts && check && <>
      <div>Proposed · ${fields.unpaidAmount} · {fields.workStart} – {fields.workEnd} · {months.join(', ')}</div>
      <div>Owner · {fields.ownerName} · {fields.ownerAddress}</div>
      {facts.sub && <div>Contractor · {fields.originalContractorName} · {fields.originalContractorAddress}</div>}
      <div>Clock · {facts.first || 'unknown'} – {facts.last || 'unknown'} · Last day set by hand · {facts.hand || 'none'} {facts.note}</div>
      <strong>{potentialDays(facts.first, facts.last, propertyKind, facts.sub)}</strong>
      <div>Payments on job · ${facts.paid} · Balance after corrections · ${facts.amount}</div>
      {check.rows.map(({ n, files, sends, flags }) => <div key={n.id} style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}>
        <strong>Notice · this job ${n.amount}</strong> · {n.packet ? 'combined ' : ''}printed ${n.printed ?? n.amount} · {n.months.join(', ')}
        {sends.map((s, i) => <div key={i}>{s.recipient.replace('_', ' ')} · {s.sent_on || 'date missing'} · {s.method} · {s.tracking || 'number missing'} {s.destination}
          {s.receipt_url && /^https?:\/\//i.test(s.receipt_url) && <> · <a href={s.receipt_url} target="_blank" rel="noreferrer">Receipt</a></>}
        </div>)}
        {files.map((url, i) => <div key={url}><a href={url} target="_blank" rel="noreferrer">Open mailed copy {i + 1}</a></div>)}
        {flags.map((flag, i) => <div key={i} style={{ color: 'var(--text-amber-800)' }}>{flag}</div>)}
      </div>)}
      {check.review.map(line => <div key={line}>{line}</div>)}
      {check.stop.map(line => <strong role="alert" key={line}>{line}</strong>)}
      {facts.review && <div>{facts.current ? 'Review current' : 'Review out of date'} · {facts.review.scope} · {facts.review.reason}</div>}
      {!facts.current && !check.stop.length && <>
        <label>Latest visit <select value={scope} onChange={e => setScope(e.target.value)} style={{ maxWidth: '100%' }}>
          <option value="">Unresolved · keep under review</option>
          <option value="original">Original scope</option>
          <option value="additional">Additional work under this contract</option>
          <option value="separate">Separate scope</option>
          <option value="repair">Warranty or repair</option>
        </select></label>
        {excluded && <strong>Set the last day of the original work on the job. Check any separate obligation independently.</strong>}
        <label>Identify field records and actual dates. Check each mailed page, recipient, month and job share. Document differences, payments and counsel’s direction where needed.
          <textarea rows={4} value={reason} onChange={e => setReason(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', display: 'block' }} />
        </label>
        <button type="button" disabled={busy || !scope || excluded || reason.trim().length < 20} onClick={() => void read(true)}>Record verified evidence and resolution</button>
      </>}
    </>}
  </section>
}
