import { useState } from 'react'
import { countForItem, type AstraLine, type AstraEstimate } from '../../lib/bids/astraBid'
import { AstraNote, AstraSource } from './AstraSource'
import { AstraCountSources } from './AstraCountSources'
import './AstraEstimatePanel.css'

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const money = (n: number) => currency.format(n)
const sections = {
  fixture: 'Fixtures', pipe: 'Pipe & runs', fitting: 'Fittings', equipment: 'Equipment',
  demolition: 'Demolition', other: 'Other scope',
} as const

export function AstraEstimatePanel({ estimate: e, value, bid, digest, counts, estimator='Astra' }: {
  estimator?: 'Astra' | 'Fable'
  counts?: AstraLine[]
  estimate: AstraEstimate; value?: number | null; bid?: string | null; digest?: string | null
}) {
  const evidence = (x: AstraEstimate['items'][number]) => ({
    page: x.page, name: x.item, count: x.qty, unit: x.unit, source: x.source,
  })
  const sources = (item: AstraEstimate['items'][number]) => {
    if (!bid || !digest) return <div>PDF {item.page} · <span>{item.source}</span></div>
    const line = countForItem(item, counts)
    if (!line) return <AstraSource bid={bid} line={evidence(item)} digest={digest} />
    return <>
      {item.source !== line.source && <small>{item.source}</small>}
      <AstraCountSources bid={bid} digest={digest} line={line} />
    </>
  }
  const note = (text: string) => <AstraNote bid={bid} digest={digest} text={text} lines={e.items.map(evidence)} />
  const [entry, setEntry] = useState('')
  const amount = entry.trim() ? Number(entry.replace(/[$,]/g, '')) : value
  const delta = amount && amount > 0 && Number.isFinite(amount) ? Math.round((e.total - amount) * 100) / 100 : null
  const check = e.items.filter(x => x.match === 'proxy' || x.method === 'modeled' || x.method === 'allowance')
  return <section className="astra-estimate" aria-label={estimator+' bid comparison'}>
    <div className="ae-hero">
      <div>Robot bid · Internal comparison</div>
      <strong>{money(e.total)}</strong>
      <div>{money(e.building)} building + {money(e.travel)} travel</div>
      <label>Compare with your total
        <input inputMode="decimal" value={entry} onChange={ev => setEntry(ev.target.value)}
          placeholder={value ? money(value) : '$0.00'} />
      </label>
      <div role="status">{delta === null ? 'Enter a total to see the difference. Nothing is saved.'
        : delta === 0 ? 'Your totals match.' : estimator + ' is ' + money(Math.abs(delta)) + (delta > 0 ? ' higher.' : ' lower.')}</div>
    </div>
    <h4>Takeoff & pricing</h4>
    <div>{e.items.length} priced lines · {e.sheets.length} {e.sheets.length === 1 ? 'sheet' : 'sheets'}</div>
    {check.length > 0 && <p className="ae-warn">Check {check.length} {check.length === 1 ? 'line' : 'lines'} with modeled quantities, allowances or substitute rates.</p>}
    {(Object.keys(sections) as Array<keyof typeof sections>).map(key => {
      const items = e.items.filter(x => x.section === key)
      if (!items.length) return null
      return <details key={key}>
        <summary><span>{sections[key]} ({items.length})</span><b>{money(items.reduce((sum, x) => sum + x.amount, 0))}</b></summary>
        {items.map((x, index) => <div key={index} className="ae-row">
          <b>{x.item}</b>
          <div>{x.qty} {x.unit} × {money(x.rate)} = <b>{money(x.amount)}</b></div>
          <div>{x.match === 'proxy' ? 'Substitute rate · ' : 'Robot Default · '}{x.entry}</div>
          <small>{x.method} · {x.hours} labor hr</small>
          {sources(x)}
        </div>)}
      </details>
    })}
    <details>
      <summary>Labor & travel <b>{money(e.travel)}</b></summary>
      <p>{e.hours} labor hours · crew of {e.crew} · {e.days} {e.scheduled ? 'scheduled' : 'estimated'} days</p>
      <p>Labor is included in the installed rates. {e.scheduled ? '' : 'Crew days round up at eight hours per person.'}</p>
      <p>{e.miles} miles × {e.days} days × {money(e.travelRate)} = {money(e.travel)}</p>
      <p>{note(e.basis)}</p>
    </details>
    <details>
      <summary>Sheets checked</summary>
      {e.sheets.map((sheet, i) => bid && digest
        ? <AstraSource key={i} bid={bid} digest={digest} line={{ page: i + 1, name: sheet, source: sheet }} />
        : <p key={i}><b>PDF {i + 1}</b> · {sheet}</p>)}
    </details>
    <details>
      <summary>Scope and exclusions</summary>
      {e.noExtras && <p>{note(e.noExtras)}</p>}
      <p><b>Assumptions</b> {note(e.assumptions || 'None listed')}</p>
      <p><b>Excluded</b> {note(e.exclusions || 'None listed')}</p>
    </details>
    <p><b>Verify</b> {note(e.uncertainty || 'Check quantities and pricing against the drawings.')}</p>
  </section>
}
