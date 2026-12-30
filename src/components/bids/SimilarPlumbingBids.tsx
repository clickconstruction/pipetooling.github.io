import { useContext, useState } from 'react'
import { PlumbingHistoryContext } from '../../hooks/usePlumbingHistory'
import { peerStats, projectTypes, workTypes } from '../../lib/research/plumbingHistory'
import { Money } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

export function SimilarPlumbingBids({ id, amount, declared }: { id: string; amount: number | null; declared: number }) {
  const state = useContext(PlumbingHistoryContext)
  const [type, setType] = useState<string>()
  const [scope, setScope] = useState<string>()
  const [issued, setIssued] = useState(false)
  const [skipGC, setSkipGC] = useState(false)
  if (!state) return null
  const { history } = state
  const profile = history?.profiles.get(id)
  if (!history || !profile) return <div className="similar-bids">{state.failed
    ? <>Bid history could not load. <button type="button" onClick={state.retry}>Retry</button></>
    : 'Waiting for bid and permit records. Reload if this persists.'}</div>
  const category = type ?? profile.category
  const work = scope ?? profile.work
  const { wins, losses, counts } = peerStats(history.samples, id, profile.key, category, work, issued, skipGC)
  const current = amount != null && amount > 0 && Number.isFinite(amount) ? amount / declared * 100 : null
  const rate = (p: number) => p < 0.005 ? '<0.01%' : p.toFixed(2) + '%'
  const total = wins.count + losses.count
  function card(label: string, group: typeof wins) {
    const { count, median } = group
    const gap = current != null && median != null ? current - median : null
    return <div className="similar-bids-card">
      <div>{label} · {count} {count === 1 ? 'bid' : 'bids'}</div>
      {median == null ? <span>Try a wider group</span> : <>
        <strong><WorkedOutValue>{rate(median)}</WorkedOutValue></strong>
        <div><Money amount={declared * median / 100} /> here</div>
        {gap != null && <div>{Math.abs(gap) < 0.005 ? 'At median' : 'Ours ' + Math.abs(gap).toFixed(2) + ' pts ' + (gap > 0 ? 'above' : 'below')}</div>}
      </>}
    </div>
  }
  return <div className="similar-bids">
    <div className="similar-bids-head"><b>Similar plumbing bids</b>
      {(category || work || issued || skipGC) && <button type="button" onClick={() => { setType(''); setScope(''); setIssued(false); setSkipGC(false) }}>Show all</button>}
      {(type != null || scope != null || issued || skipGC) && <button type="button" onClick={() => { setType(undefined); setScope(undefined); setIssued(false); setSkipGC(false) }}>Reset</button>}
    </div>
    <div className="similar-bids-grid">
      <label>Project type<select value={category} onChange={e => setType(e.target.value)}>
        <option value="">All project types</option>
        {projectTypes.map(t => <option key={t}>{t}</option>)}
      </select></label>
      <label>Work<select value={work} onChange={e => setScope(e.target.value)}>
        <option value="">All work</option>
        {workTypes.map(t => <option key={t} value={t}>{t === 'New' ? 'New construction' : t}</option>)}
      </select></label>
    </div>
    <div className="similar-bids-checks">
      <label><input type="checkbox" checked={issued} onChange={e => setIssued(e.target.checked)} /> Issued permits only</label>
      <label><input type="checkbox" checked={skipGC} onChange={e => setSkipGC(e.target.checked)} /> Skip GC losses</label>
    </div>
    <div aria-live="polite">
      <div className="similar-bids-grid">{card('Won', wins)}{card('Lost', losses)}</div>
      <p>Median shares · {counts[0]} issued · {counts[1]} applications · {counts[2]} state estimates · {wins.count+losses.count-counts.reduce((a,b)=>a+b,0)} owner estimates</p>
      {total === 0 ? <p>Change the filters to look for comparable bids.</p> : <>
        {(wins.count < 5 || losses.count < 5) && <p>Small sample. At least one group has fewer than five bids.</p>}
        {current != null && wins.upper != null && current > wins.upper &&
          <p><b>Check scope.</b> Your share exceeds the 75th percentile for wins ({rate(wins.upper)}).</p>}
      </>}
      {current != null && current > 100 && <p><b>Check the project value.</b> The bid exceeds it.</p>}
    </div>
    <details>
      <summary>How we compare</summary>
      <p>Check the suggested type and work. We use reviewed project values and confirmed matches from the bids you can see. This bid and unknown outcomes stay out.</p>
      <p>Won includes jobs started or completed. A loss may have another cause. Each card applies the middle share to this job. A point is one percentage point.</p>
      <p>At five or more wins we flag shares above the 75th percentile. Check what the filing covers before changing a price.</p>
    </details>
  </div>
}
