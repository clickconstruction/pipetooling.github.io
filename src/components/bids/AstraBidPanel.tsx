import { AstraEstimatePanel } from './AstraEstimatePanel'
import { AstraVisibility } from './AstraVisibility'
import { RobotRfi } from './RobotRfi'
import { useState } from 'react'
import { astraActions, astraMessage, type AstraAction } from '../../lib/bids/astraBid'
import type { useAstraBid } from '../../hooks/useAstraBid'
import { BTN, BTN_PRIMARY } from './twinConsoleStyles'

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export function AstraBidPanel({ view, busy, problem, read, queueStatus, bidId, comparisonValue }: ReturnType<typeof useAstraBid> & { queueStatus?: string; comparisonValue?: number | null }) {
  const [answer, setAnswer] = useState('')
  if (!view) return null
  const result = view.result
  const actions = astraActions(view)
  const labels: Record<AstraAction, string> = {
    visibility: 'Save visibility',
    request: view.event ? 'Request a fresh bid' : 'Ask Astra to bid',
    answer: 'Answer and resume', approve: 'Approve internal draft', cancel: 'Cancel request',
  }
  return (
    <section aria-label="Astra fixture count" style={{ display: 'grid', gap: '0.75rem', fontSize: '0.875rem', overflowWrap: 'anywhere' }}>
      <strong>Astra · Plumbing bid</strong>
      <AstraVisibility view={view} busy={busy} choose={mode=>void read('visibility',view.event,mode)} />
      <div role="status">{view.state === 'queued' && queueStatus ? queueStatus : astraMessage(view)}</div>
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
      {result?.kind === 'draft' && result.estimate
        ? <AstraEstimatePanel estimate={result.estimate} value={comparisonValue} />
        : result?.kind === 'draft' ? (
        <>
          <strong>Fixture draft · Robot Default rates</strong>
          {result.lines.map((line, i) => (
            <div key={i} style={{ borderTop: '1px solid var(--border)', paddingTop: '0.5rem' }}>
              <b>{line.count} × {line.name}</b>
              <div>PDF page {line.page} · {line.source}</div>
              <div title={line.book ? 'Price book ' + line.book : undefined}>
                {line.rate != null && line.amount != null
                  ? dollars.format(line.rate) + ' each · ' + dollars.format(line.amount)
                  : 'Needs a rate · left unpriced'}
              </div>
            </div>
          ))}
          <div><b>Assumptions</b> {result.assumptions || 'None listed'}</div>
          <div><b>Excluded</b> {result.exclusions || 'None listed'}</div>
          <div><b>Check</b> {result.uncertainty || 'Verify each count against the sheets.'}</div>
        </>
      ) : null}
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
