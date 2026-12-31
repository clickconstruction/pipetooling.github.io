import { usePlanPriorities } from './AstraPriorities'
import { useContext, useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Bot, Check, CheckCircle2, Undo2 } from 'lucide-react'
import { useAstraBid } from '../../hooks/useAstraBid'
import { useAstraCounts } from '../../hooks/useAstraCounts'
import type { BidCountRow } from '../../types/bids'
import { planFindings, planRank, type AstraBid, type AstraLine } from '../../lib/bids/astraBid'
import { compareCounts } from '../../lib/bids/astraCounts'
import { AstraSurfaceContext, type AstraSurface } from './AstraSurface'
import { AstraVisibility } from './AstraVisibility'
import { AstraFixtureDraft } from './AstraFixtureDraft'
import { AstraCountSources } from './AstraCountSources'
import { AstraBidPanel } from './AstraBidPanel'
import './AstraCountsReview.css'

type Props = {
  bid: string
  version: string | null
  rows: BidCountRow[]
  reload: () => void
  openPage?: (page: number) => void
}

export function AstraCountsReview(props: Props) {
  const surface = useContext(AstraSurfaceContext)
  const row = surface?.row?.(props.bid)
  if (!surface || !row?.mine) return null
  return <AssignedCounts key={[surface.identity, props.bid, props.version].join('/')}
    {...props} surface={surface} state={row.state} />
}

function AssignedCounts({ surface, state, ...props }: Props & { surface: AstraSurface; state: AstraBid['state'] }) {
  const status = useAstraBid(props.bid, surface.refresh)
  const { read, view, problem, busy } = status
  const previous = useRef(state)
  useEffect(() => {
    if (state !== previous.current && state !== view?.state) void read()
    previous.current = state
  }, [state, view, read])
  const open = () => surface.open(props.bid)
  if (!view && !problem) return null
  if (!view || problem) return <div className="astra-counts"><div className="ac-band" role="alert">
    {problem}<button type="button" disabled={busy} onClick={() => void read()}>Refresh</button>
  </div></div>
  if (!view.visibility && (view.state === 'ready' || view.state === 'cancelled' || view.state === 'approved')) {
    return <div className="astra-counts ac-offer">
      {view.state === 'approved' && <button type="button" className="ac-link" onClick={open}>View approved draft</button>}
      {view.enabled && <button type="button" disabled={busy} onClick={() => void read('request', view.event)}>
        <Bot size={17} /> {view.event ? 'Request a fresh bid' : 'Ask Astra to bid'}
      </button>}
    </div>
  }
  if (!view.closed && view.state === 'review' && view.event && view.result?.kind === 'draft') {
    return <Compare key={view.event} {...props} event={view.event} lines={view.result.lines}
      status={view} visibilityBusy={busy} choose={mode => void read('visibility', view.event, mode)} open={open} refresh={() => void read()} />
  }
  const line = surface.line(props.bid)
  return <div className="astra-counts"><div className="ac-pad">
    <AstraBidPanel {...status} key={view.event} queueStatus={state === 'queued' && line ? line.head + ' · ' + (line.detail ?? line.line) : undefined} />
    {view.visibility === 'beside' && !view.training && !view.closed && view.step !== 'changed' &&
      ['held', 'waiting', 'queued', 'running'].includes(view.state) && view.checkpoint?.kind === 'draft' &&
      !view.checkpoint.estimate && <details>
        <summary>Saved counts and plan sources</summary>
        <AstraFixtureDraft bid={props.bid} result={view.checkpoint} />
      </details>}
    {view.state === 'stale' && <p>Earlier choices stay in Counts. Check them against the new set.</p>}
  </div></div>
}

function Compare({ bid, version, rows, reload, event, status, lines, open, openPage, refresh, visibilityBusy, choose }: Props & {
  visibilityBusy: boolean; choose: (mode: string) => void
  event: string; status: AstraBid; lines: AstraLine[]; open: () => void; refresh: () => void
}) {
  const [onlyFlags, filterFlags] = useState(false)
  const [folded, fold] = useState(false)
  const { snapshot, busy, problem, run } = useAstraCounts(bid, event, version, reload)
  useEffect(() => { void run() }, [run, rows, status])
  const digest = status.result?.kind === 'draft' ? status.result.planDigest : null
  const ready = snapshot?.outcome === 'ready' && Array.isArray(snapshot.lines) && snapshot.lines.length === lines.length
  const items = ready ? compareCounts(lines, snapshot.lines, rows) : []
  const { controls, matches: byPriority } = usePlanPriorities(lines)
  const flagged = items.filter(i => planFindings(i.line).length > 0)
  const different = items.filter(i => i.group === 'difference').length
  const matches = items.filter(i => i.group === 'match').length
  const pending = different + matches
  const summary = !ready ? 'Fixture draft' : !pending ? 'Reviewed in Counts' : folded ? pending + ' to check'
    : pending + (pending === 1 ? ' suggested count to check' : ' suggested counts to check') + ' · ' + different + ' different · ' + matches + (matches === 1 ? ' match' : ' matches')
  return <section className="astra-counts" aria-label="Compare Astra counts">
    {status.result?.kind === 'draft' && status.result.estimate && <div className="ac-band">
      <button className="ac-link" type="button" onClick={open}>Compare full robot bid</button>
    </div>}
    {status.visibility && <div className="ac-pad"><AstraVisibility view={status} busy={busy || visibilityBusy}
      choose={choose} /></div>}
    <div className="ac-band ac-head">
      <span className="ac-flex"><b className="ac-flex"><Bot size={18} /> Astra</b><span role="status">{summary}
        {flagged.length > 0 && <> · Plan flags on {flagged.length} {flagged.length === 1 ? 'count' : 'counts'}</>}</span></span>
      <button type="button" className="ac-link" onClick={() => fold(!folded)} aria-expanded={!folded}>
        {folded ? 'Show review' : 'Hide review'}</button>
    </div>
    {problem && <div className="ac-band" role="alert">{problem}
      <button type="button" disabled={busy} onClick={() => { reload(); refresh() }}>Refresh</button></div>}
    {!folded && <>
      {!ready && !problem && <div className="ac-band">{snapshot?.outcome === 'version'
        ? 'Open the selected, unlocked base version for this draft.' : snapshot
          ? 'The draft changed. Open the full draft to check its fixtures.' : 'Checking the worksheet…'}</div>}
      {flagged.length > 0 && <div className="ac-band">
        <label><input type="checkbox" checked={onlyFlags} onChange={e => filterFlags(e.target.checked)} /> Plan flags only</label>
        <small>Verify before pricing. Flags add no charges.</small>
      </div>}
      {ready && digest && controls}
      {(onlyFlags && flagged.length ? flagged : items).filter(item => byPriority(item.line))
        .sort((a,b) => planRank(a.line) - planRank(b.line)).map(({ line, slot, index, warning, group, reload: outOfSync }) => {
        const page = digest ? <AstraCountSources bid={bid} line={line} digest={digest} /> : openPage ? <button type="button" className="ac-link" onClick={() => openPage(line.page)}>
          PDF page {line.page} <ArrowUpRight size={14} /></button> : 'PDF page ' + line.page
        const keep = () => void run('keep', index, slot.stamp)
        if (group === 'done') return <div className="ac-band" key={index}>
          <span className="ac-flex"><CheckCircle2 size={16} /><b>{line.name} · {slot.row ? slot.have + ' in Counts' : 'Skipped'}</b>
            {slot.decision === 'apply' ? 'Applied' : slot.row ? 'Kept your entry' : ''} {page}</span>
          {slot.decision === 'apply'
            ? <button type="button" className="ac-link" disabled={busy} onClick={() => void run('undo', index, slot.stamp)}><Undo2 size={14} /> Undo</button>
            : <button type="button" className="ac-link" disabled={busy} onClick={() => void run('recheck', index, slot.stamp)}>Recheck</button>}
        </div>
        return <div className="ac-band" key={index}>
          <div className="ac-info">
            <div className="ac-flex">{group === 'match' && <Check size={16} />}<b>{line.name}</b>
              {group === 'match' && <span>Both counted {line.count}</span>}</div>
            <div className="ac-flex ac-source">{page}{!digest && <span>{line.source}</span>}</div>
            {(warning || slot.changed) && <div className="ac-alert">{warning || 'Edited since the request. Your latest value is shown.'}</div>}
          </div>
          {warning ? <div className="ac-flex"><b>Suggested {line.count}</b>
            {outOfSync && <button type="button" onClick={reload}>Refresh</button>}</div>
            : group === 'match' ? <button type="button" className="ac-link" disabled={busy} onClick={keep}>Confirm match</button>
            : <>
              <div className="ac-flex ac-qty"><span>Your count<b>{slot.have ?? 'No entry'}</b></span>
                <ArrowRight size={16} /><span>Astra<b>{line.count}</b></span></div>
              <div className="ac-flex">
                <button type="button" disabled={busy} onClick={keep}>{slot.row ? 'Keep my ' + slot.have : 'Skip this suggestion'}</button>
                <button type="button" className="ac-apply" disabled={busy} onClick={() => void run('apply', index, slot.stamp)}>
                  Use {line.count} · {line.name}</button>
              </div>
            </>}
        </div>
      })}
      <div className="ac-band ac-source"><span>Only quantities go into Counts. Check totals after changes.</span>
        <button type="button" className="ac-link" disabled={busy} onClick={open}>View full draft</button></div>
    </>}
  </section>
}
