import { useEffect, useRef, useState } from 'react'
import { areas, clearSkim, isNarrowed, kinds, matchesSkim, projectLocation, projectWork, roughPlumbing, type SkimFilters } from '../../lib/research/permitSkimFilters'
import { rowLens, rowsAboveFloor, VALUE_FLOORS, type ResearchPermitRow, type ValueFloor } from '../../lib/research/permitResearch'
import { Money } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import './PermitSkimFilters.css'

export type SkimChoices = { filters: SkimFilters; apply: (filters: SkimFilters, floor: ValueFloor) => void }
type Props = SkimChoices & {
  floor: ValueFloor
  rows: readonly ResearchPermitRow[]
  done: ReadonlySet<string>
  current?: ResearchPermitRow
  count: number
  total: number
  review: () => void
  busy: boolean
}

export function PermitSkimFilters(props: Props) {
  const [open, setOpen] = useState<'filters' | 'estimate' | null>(null)
  const { filters, count, total, current, busy } = props
  const amount = current && roughPlumbing(current, filters.rate)
  return <div className="skim-tools">
    <button type="button" disabled={busy} onClick={() => setOpen('filters')}>Filters{isNarrowed(filters) ? ' · ' + count + '/' + total : ''}</button>
    <button type="button" disabled={busy} onClick={() => setOpen('estimate')}>
      {filters.rate ? <>{filters.rate}% · {amount != null ? <Money amount={amount} cents={false} /> : 'Unsized'}</> : 'Size plumbing'}
    </button>
    <button type="button" disabled={busy} onClick={props.review}>Review</button>
    {open && <SkimOptions {...props} estimate={open === 'estimate'} close={() => setOpen(null)} />}
  </div>
}

function SkimOptions({ filters, floor, apply, rows, done, current, estimate, close }: Props & { estimate: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<SkimFilters>(estimate && !filters.rate ? { ...filters, rate: 4 } : filters)
  const [limit, setLimit] = useState(floor)
  const [sample, setSample] = useState('')
  useEffect(() => {
    const box = dialog.current
    box?.showModal()
    return () => box?.close()
  }, [])
  const patch = (change: Partial<SkimFilters>) => setDraft({ ...draft, ...change })
  const matches = rowsAboveFloor(rows, limit).filter(r => !done.has(r.id) && rowLens(r) === 'waiting' && matchesSkim(r, draft))
  const sized = matches.filter(r => roughPlumbing(r, draft.rate || 4) != null).length
  const useExample = sample.trim() !== ''
  const example = useExample ? roughPlumbing({ declared_value: Number(sample), work_type: null }, draft.rate) : current && roughPlumbing(current, draft.rate)
  const sizing = <section>
    <label><input type="checkbox" checked={!!draft.rate} onChange={e => patch({ rate: e.target.checked ? 4 : 0, minimum: 0, keepUnknown: false })} /> Size plumbing</label>
    {draft.rate > 0 && <>
      <div className="skim-quote">
        <strong>{draft.rate}% · {example != null ? <Money amount={example} /> : 'Unsized'}</strong>
        <div>{useExample ? 'Example only' : current && example != null ? <>Current permit · <Money amount={current.declared_value} /></> : 'A positive non-site value is needed'}</div>
        <input aria-label="Plumbing percentage" aria-valuetext={draft.rate + ' percent'} type="range" min={2} max={6} step={0.5} value={draft.rate} onChange={e => patch({ rate: Number(e.target.value) })} />
        <div className="skim-choices">{[2,3,4,5,6].map(rate => <button key={rate} type="button" aria-pressed={draft.rate === rate} onClick={() => patch({ rate })}>{rate}%</button>)}</div>
      </div>
      <small>Rough share of declared value. Check scope before bidding.</small>
      <details><summary>Try another value</summary><label>Example only ($)<input type="number" min="1" inputMode="numeric" value={sample} onChange={e => setSample(e.target.value)} /></label></details>
      <label>Minimum plumbing ($)<input type="number" min="0" inputMode="numeric" value={draft.minimum || ''} placeholder="Any" onChange={e => patch({ minimum: Math.max(0, Number(e.target.value)) })} /></label>
      {draft.minimum > 0 && <>
        <small>Look for <Money amount={Math.ceil(100 * draft.minimum / draft.rate)} cents={false} /> or more declared. Site work drops out.</small>
        <label><input type="checkbox" checked={draft.keepUnknown} onChange={e => patch({ keepUnknown: e.target.checked })} /> Keep unpriced projects</label>
      </>}
    </>}
  </section>
  return <dialog ref={dialog} role="dialog" aria-label="Skim options" className="skim-options" onCancel={e => { e.preventDefault(); close() }}>
    <header><strong>{estimate ? 'Size plumbing' : 'Filter permits'}</strong><button type="button" onClick={close}>Cancel</button></header>
    <div className="skim-scroll">
      {estimate && sizing}
      <section>
        <strong>Work</strong>
        <div className="skim-choices">{kinds.map(k => <button type="button" key={k} aria-pressed={draft.work.includes(k)} onClick={() => patch({ work: draft.work.includes(k) ? draft.work.filter(w => w !== k) : [...draft.work, k] })}>{k}</button>)}</div>
        <label><input type="checkbox" checked={draft.hideSite} onChange={e => patch({ hideSite: e.target.checked })} /> Hide site work</label>
        <label><input type="checkbox" checked={draft.complex} onChange={e => patch({ complex: e.target.checked })} /> “Complex Plans” titles only</label>
        <small>Uses the city’s title prefix. Other plans have unknown complexity.</small>
      </section>
      <section>
        <label>Declared value · all lists<select value={limit} onChange={e => setLimit(Number(e.target.value) as ValueFloor)}>{VALUE_FLOORS.map(v => <option key={v} value={v}>{v ? '$' + (v / 1000) + 'k and up' : 'Any value'}</option>)}</select></label>
        <small>The minimum keeps missing values. Pick Any value to include $0.</small>
        <label>Skim values<select value={draft.value} onChange={e => patch({ value: e.target.value as SkimFilters['value'] })}><option value="all">Keep unknowns</option><option value="known">Positive only</option><option value="missing">Missing or $0 only</option></select></label>
        <label>Area<select value={draft.area} onChange={e => patch({ area: e.target.value as SkimFilters['area'] })}><option value="">Any area</option>{areas.map(a => <option key={a}>{a}</option>)}</select></label>
        <label>Within<select value={draft.miles} onChange={e => patch({ miles: Number(e.target.value) })}>{[0,5,10,15,25,50,75,100].map(m => <option key={m} value={m}>{m ? m + ' miles' : 'Any distance'}</option>)}</select></label>
        <small>Project location from central San Antonio, straight line. Central covers two miles. A radius requires a map point.</small>
      </section>
      {!estimate && sizing}
      <details><summary>Contractor information</summary>Home state and years in business are unverified. Nationwide lien records have not been checked. These filters are unavailable.</details>
    </div>
    <footer>
      <small aria-live="polite">{matches.length} in all bands · {sized} with usable value · {matches.length - sized} unsized</small>
      <div className="skim-choices"><button type="button" onClick={() => { setDraft(clearSkim); setLimit(0); setSample('') }}>Clear all</button>
      <button type="button" className="skim-apply" onClick={() => { apply(draft, limit); close() }}>Show {matches.length} {matches.length === 1 ? 'permit' : 'permits'}</button></div>
    </footer>
  </dialog>
}

export function SkimLocation({ row }: { row: ResearchPermitRow }) {
  const loc = projectLocation(row)
  return <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
    {loc.miles != null ? <>{loc.area} · <WorkedOutValue>{loc.miles.toFixed(1)} mi</WorkedOutValue> from central San Antonio</> : 'Location unknown'}
    {projectWork(row) === 'Site work' ? ' · Site work' : null}
  </div>
}
