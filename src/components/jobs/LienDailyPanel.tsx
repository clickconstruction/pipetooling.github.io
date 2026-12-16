import { useMemo } from 'react'
import { lienDuty, lienEvidence, lienThroughDay, type LienDailyPlan } from '../../lib/jobs/lienDaily'
import { lienDeskJobLabel } from '../../lib/jobs/lienJobLabel'
import type { LienDeskData } from '../../lib/jobs/lienDeskData'
import type { LienNextUpRow } from '../../lib/jobs/lienNextUp'
import { Money, MoneyText } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

const button = { minHeight: 44, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', cursor: 'pointer', fontWeight: 600 }
const line = { padding: '9px 0', borderTop: '1px solid var(--border)', overflowWrap: 'anywhere' as const }
type Props = {
  data: LienDeskData | null
  today: string
  deskEnd: string
  through: string
  select: (ymd: string) => void
  plan: LienDailyPlan | null
  missing: string[]
  pending: boolean
  refresh: () => void
  leader?: (id: string | null) => string
  download: { busy: boolean; start: () => void; report: string[] }
  open: (row: LienNextUpRow) => void
  proof: (jobId: string, label: string) => void
}

export default function LienDailyPanel({ data, deskEnd, today, through, select, plan, missing, pending, refresh, leader, download, open, proof }: Props) {
  const evidence = useMemo(() => data ? lienEvidence(data, through) : [], [data, through])
  const gaps = evidence.filter((f) => f.gaps.length)
  const done = evidence.filter((f) => f.day)
  const tasks = plan?.tasks ?? []
  const count = plan?.eligible.length ?? 0
  const excluded = tasks.filter((t) => t.excluded)
  const waiting = tasks.filter((t) => !t.row.button || t.row.action === 'await_bank')
  const label = (id: string) => lienDeskJobLabel(data?.jobsById[id], id)
  const max = lienThroughDay(today, 30)
  return <section data-lien-period aria-label="Clear through" style={{ padding: '10px 14px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', fontSize: '0.875rem', lineHeight: 1.5 }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
      <label><strong>Clear through </strong><input type="date" style={{ ...button, fontSize: '1rem', color: 'var(--text-strong)' }} value={through > max ? '' : through} max={max} min={today} onChange={(e) => { if (e.target.validity.valid && e.target.value) select(e.target.value) }} /></label>
      <button type="button" aria-pressed={through === deskEnd} style={button} onClick={() => select('')}>Whole desk</button>
      {['Today', 'Tomorrow', '7 days', '30 days'].map((word, i) => {
        const day = lienThroughDay(today, [0, 1, 7, 30][i]!)
        return <button type="button" style={{ ...button, background: day === through ? 'var(--bg-blue-tint)' : 'var(--surface)' }} key={word} aria-pressed={day === through} onClick={() => select(day)}>{word}</button>
      })}
      <button type="button" style={{ ...button, marginLeft: 'auto' }} disabled={download.busy || pending || !!missing.length || !count} onClick={download.start}>
        {download.busy ? 'Rechecking packets…' : 'Download ' + count + (count === 1 ? ' packet' : ' packets')}
      </button>
    </div>
    <div style={{ color: 'var(--text-muted)', marginBlock: 5 }}>Through <strong>{through}</strong> including overdue, waiting and undated work. Whole desk adds started papers beyond 30 days. Pick a date within 30 days. Downloads use the full period and leave records unchanged.</div>
    {pending ? <div role="status">Checking deadlines, holds and printed copies…</div> : null}
    {missing.length ? <div role="alert">Incomplete data · {missing.join(', ')}. Counts may be partial. <button type="button" style={button} onClick={refresh}>Refresh</button></div> : null}
    {download.report.map((m, i) => <div key={i} role="status">{m}</div>)}
    <details>
      <summary style={{ cursor: 'pointer', paddingBlock: 10 }}>
        <strong>End of day</strong> · <WorkedOutValue>{String(tasks.length)}</WorkedOutValue> tasks including <b>{waiting.length}</b> waiting · <b>{gaps.length}</b> proof gaps · <b>{excluded.length}</b> tasks outside download
      </summary>
      <div>One printable HTML file includes eligible notices, retainage notices and affidavits. Review drafts stay separate.</div>
      <h4>Outstanding work and download exclusions</h4>
      {tasks.map(({ row, excluded: reason }) => {
        const j = row.jobId ? data?.jobsById[row.jobId] : null
        const owner = lienDuty(row, leader?.(j?.master_user_id ?? null))
        return <div key={row.key} style={line}>
          <strong>{row.title}</strong> · {row.kind} · <b>{row.dueOn || 'Undated'}</b>{row.dueOn && row.dueOn < today ? ' · overdue' : ''}
          <div>{owner} · <MoneyText text={row.sub} /> {row.button ? <button type="button" aria-label={row.title + " · " + row.button} style={button} onClick={() => open(row)}>{row.button}</button> : null}</div>
          {j?.lien_retainage_held ? <div>Retained balance <Money amount={j.lien_retainage_held} /></div> : null}
          <div>{reason ? reason === row.sub ? 'Excluded from download' : <>Excluded · <MoneyText text={reason} /></> : 'Eligible for recheck'}</div>
        </div>
      })}
      {!tasks.length ? <div>{pending || missing.length ? 'Outstanding work is unknown.' : 'Nothing listed for this period. Check proof below.'}</div> : null}
      <h4>Missing proof · lien office</h4>
      {gaps.map((f) => <div key={f.id} style={line}><strong>{label(f.jobId)}</strong> · {f.label} · {f.day || 'Undated'} · {f.gaps.join(' · ')} <button type="button" style={button} onClick={() => proof(f.jobId, f.label)}>Review proof</button></div>)}
      <details><summary style={{ cursor: 'pointer', paddingBlock: 10 }}>Completed steps on desk records · {done.length}</summary>
        {done.map((f) => <div key={f.id} style={line}><b>{label(f.jobId)}</b> · {f.label} recorded {f.day}{f.gaps.length ? ' · proof outstanding' : ''}</div>)}
      </details>
      <button type="button" style={button} onClick={refresh}>Refresh checks</button>
    </details>
  </section>
}
