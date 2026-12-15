import { AstraEstimatePanel } from './AstraEstimatePanel'
import { AstraVisibility } from './AstraVisibility'
import { RobotRfi } from './RobotRfi'
import { useState } from 'react'
import { astraActions, astraMessage, type AstraAction } from '../../lib/bids/astraBid'
import type { useAstraBid } from '../../hooks/useAstraBid'
import { BTN, BTN_PRIMARY } from './twinConsoleStyles'
import { AstraFixtureDraft } from './AstraFixtureDraft'

export function AstraBidPanel({ view, busy, problem, read, queueStatus, bidId, comparisonValue, collapseEstimate }: ReturnType<typeof useAstraBid> & { collapseEstimate?: boolean; queueStatus?: string; comparisonValue?: number | null }) {
  const [answer, setAnswer] = useState('')
  if (!view) return null
  const result = view.result
  const folded = collapseEstimate && result?.kind === 'draft' && !!result.estimate
  const actions = astraActions(view).filter(action => !folded || action !== 'approve')
  const labels: Record<AstraAction, string> = {
    visibility: 'Save visibility',
    request: view.event ? 'Request a fresh bid' : 'Ask Astra to bid',
    answer: 'Answer and resume', approve: 'Approve internal draft', cancel: 'Cancel request',
  }
  const visibility = <AstraVisibility view={view} busy={busy} choose={mode=>void read('visibility',view.event,mode)} />
  const reviewSettings = collapseEstimate !== undefined && view.state === 'review'
    && !!view.visibility && !view.closed && !view.training
  return (
    <section aria-label="Astra fixture count" style={{ display: 'grid', gap: '0.75rem', fontSize: '0.875rem', overflowWrap: 'anywhere' }}>
      {!reviewSettings && result?.kind !== 'draft' && <strong>Astra · Plumbing bid</strong>}
      {reviewSettings ? <details>
        <summary style={{ fontSize: '0.8rem', cursor: 'pointer', color: 'var(--text-muted)', paddingBlock: 6 }}>
          Visibility · {view.visibility === 'beside' ? 'Bid beside me' : view.visibility === 'end' ? 'Show me at the end' : 'Choose later'}
        </summary>
        {visibility}
      </details> : visibility}
      {!reviewSettings && !(view.state === 'review' && !view.closed && result?.kind === 'draft') &&
        <div role="status">{view.state === 'queued' && queueStatus ? queueStatus : astraMessage(view)}</div>}
      {view.closed && result?.kind==='question' && <p>{result.question}</p>}
      {!view.closed && result?.kind === 'question' ? (
        <label>
          {result.question}
          <textarea value={answer} maxLength={2000} rows={3} disabled={busy} onChange={e => setAnswer(e.target.value)}
            style={{ display: 'block', width: '100%', marginTop: '0.4rem', font: 'inherit', boxSizing: 'border-box' }} />
        </label>
      ) : null}
      {!view.closed && result?.kind === 'question' && <small>Your answer moves this bid to the front. Astra finishes its current bid first.</small>}
      {view.state === 'waiting' && result?.kind === 'question' && view.event && bidId && (
        <RobotRfi kind="astra" bidId={bidId} source={view.event} question={result.question} onUse={setAnswer} />
      )}
      {result?.kind === 'draft' && (result.estimate
        ? <AstraEstimatePanel collapsed={collapseEstimate} bid={bidId} digest={result.planDigest} estimate={result.estimate} value={comparisonValue} />
        : <AstraFixtureDraft bid={bidId} result={result} />)}
      {!folded && view.state === 'review' && !view.closed && result?.kind === 'draft' &&
        <small role="status">{astraMessage(view)}</small>}
      {problem ? <div role="alert">{problem}</div> : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
        {actions.map(action => (
          <button type="button" key={action} style={action === 'cancel' ? BTN : BTN_PRIMARY}
            disabled={busy || (action === 'answer' && !answer.trim())}
            onClick={() => void read(action, view.event, action === 'answer' ? answer.trim() : undefined)}>
            {labels[action]}
          </button>
        ))}
        <button type="button" style={BTN} disabled={busy} onClick={() => void read()}>Refresh</button>
      </div>
    </section>
  )
}
