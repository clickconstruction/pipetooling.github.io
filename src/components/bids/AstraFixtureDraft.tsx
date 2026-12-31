import { usePlanPriorities } from './AstraPriorities'
import { planRank } from '../../lib/bids/astraBid'
import type { AstraBid } from '../../lib/bids/astraBid'
import { Money } from '../Money'
import { AstraNote } from './AstraSource'
import { AstraCountSources } from './AstraCountSources'

type Draft = Extract<AstraBid['result'], { kind: 'draft' }>

export function AstraFixtureDraft({ bid, result }: { bid?: string | null; result: Draft }) {
  const { controls, matches } = usePlanPriorities(result.lines)
  const note = (text: string) => <AstraNote bid={bid} digest={result.planDigest} text={text} lines={result.lines} />
  return <div className="astra-draft">
    <div className="ad-head"><b>Fixtures</b><span>Robot Default rates</span></div>
    {bid && result.planDigest && controls}
    {result.lines.map((line, i) => ({line, i})).filter(({line}) => matches(line))
      .sort((a,b) => planRank(a.line) - planRank(b.line)).map(({line, i}) => (
      <div className="ad-line" key={i}>
        <b>{line.count} × {line.name}</b>
        <div className="ad-references">
          {bid && result.planDigest
            ? <AstraCountSources bid={bid} line={line} digest={result.planDigest} />
            : <div>PDF page {line.page} · {line.source}</div>}
        </div>
        <div className="ad-price" title={line.book ? 'Price book ' + line.book : undefined}>
          {line.rate != null && line.amount != null
            ? <><b><Money amount={line.amount} /></b><small><Money amount={line.rate} /> each</small></>
            : <span>Needs a rate · left unpriced</span>}
        </div>
      </div>
    ))}
    {(result.assumptions || result.exclusions) && <details>
      <summary>Assumptions and exclusions</summary>
      {result.assumptions && <p><b>Assumptions</b> {note(result.assumptions)}</p>}
      {result.exclusions && <p><b>Excluded</b> {note(result.exclusions)}</p>}
    </details>}
    {result.uncertainty && <div className="ad-check"><b>Check</b> {note(result.uncertainty)}</div>}
  </div>
}
