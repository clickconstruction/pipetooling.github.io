import { PlumbingHistoryContext } from '../../hooks/usePlumbingHistory'
import { SimilarPlumbingBids } from './SimilarPlumbingBids'
import { useContext, useState } from 'react'
import { plumbingShare, type PermitBasis } from '../../lib/research/bidPermitComparison'
import { Money } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import './BidPermitComparison.css'

type Props = { bidId?: string; basis?: PermitBasis | null; amount: number | null; label: 'Board' | 'Live pricing' | 'Letter' }

// Mounted with the bid id as key. The temporary amount belongs only to this editor.
export function BidPermitComparison({ bidId, basis: match, amount, label }: Props) {
  const [typed, setTyped] = useState('')
  const [expanded, setExpanded] = useState(false)
  const board = label === 'Board'
  const state = useContext(PlumbingHistoryContext)
  const reviewed = bidId ? state?.history?.profiles.get(bidId)?.reviewed : undefined
  const basis = reviewed ? { ...reviewed, stage: reviewed.source, confirmed: true, city: '', day: null } : match
  if (match === undefined || (board && !basis && !state)) return null
  const declared = basis?.declared ?? (/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(typed.trim()) ? Number(typed.replace(/,/g, '')) : 0)
  const result = plumbingShare(amount, declared)
  const line = result && <>
    {result.share ? <><WorkedOutValue>{result.share}</WorkedOutValue> of </> : null}
    {reviewed ? (reviewed.source === 'Issued' ? 'Permit' : reviewed.source) : basis?.stage === 'applied' ? 'Application' : 'Permit'} <Money amount={declared} />
    {basis && !basis.confirmed ? ' · Verify match' : null}
  </>
  const detail = result && <>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.85rem', marginBlock: '0.4rem', color: 'var(--text-strong)' }}>
      {result.references.map(({ rate, dollars }) => <span key={rate} style={{ fontWeight: rate === 4 ? 700 : 400 }}>{rate}% · <Money amount={dollars} /></span>)}
    </div>
    <div>{reviewed ? 'Reviewed · ' + reviewed.number : basis ? [basis.city, basis.number, basis.stage, basis.day, basis.confirmed ? 'Confirmed match' : 'Address and name match'].filter(Boolean).join(' · ') : 'Temporary value'} · Check scope. Reference only.</div>
    {bidId && (!board || expanded) && <SimilarPlumbingBids id={bidId} amount={amount} declared={declared} />}
  </>
  const input = <label>Declared value ($) <input type="text" inputMode="decimal" autoComplete="off" placeholder="500,000" value={typed} onChange={e => setTyped(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} style={{ width: '9rem', maxWidth: '100%', padding: '0.5rem', fontSize: '1rem' }} /></label>
  const temporary = <>{input}<div>{typed && !result ? 'Enter a positive dollar amount. ' : ''}For this view only.</div></>
  if (board) return <details className="bid-permit-comparison" onToggle={e => setExpanded(e.currentTarget.open)} onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
    <summary style={{ cursor: 'pointer', paddingBlock: '0.35rem' }}>{line ?? 'Compare similar bids'}</summary>
    {!basis && temporary}
    {detail}
  </details>
  return <div className="bid-permit-comparison" style={{ background: 'var(--bg-muted)', padding: '0.55rem 0.75rem', borderRadius: 8, marginBlock: '0.45rem' }}>
    {basis ? null : <details>
      <summary style={{ cursor: 'pointer', paddingBlock: '0.5rem' }}>Compare to a building permit</summary>
      {temporary}
    </details>}
    {result && <><div style={{ color: 'var(--text-strong)' }}>{result.share ? <>{label} <Money amount={amount} /> · </> : null}{line}</div>{detail}</>}
  </div>
}
