import { useState } from 'react'
import { matchesPriority, planPriorities, type AstraLine, type PlanPriority } from '../../lib/bids/astraBid'
import './AstraSource.css'

const labels = {
  resolve: 'Resolve before pricing',
  cost: 'Potential additional cost',
  talk: 'Supplier or customer talking point',
}

export function PriorityLabel({ priority }: { priority?: PlanPriority }) {
  return priority ? <strong className={'astra-priority ' + priority}>{labels[priority]}</strong> : null
}

// A line can have more than one priority. Keep all its findings and references together.
export function usePlanPriorities(lines: (AstraLine | undefined)[]) {
  const [selected, choose] = useState<PlanPriority | ''>('')
  const counts = planPriorities.map(p => lines.filter(line => matchesPriority(line, p)).length)
  const current = selected && counts[planPriorities.indexOf(selected)] ? selected : ''
  const controls = counts.some(Boolean) && <div className="astra-priorities" role="group" aria-label="Filter counts by priority">
    <button type="button" aria-pressed={!current} onClick={() => choose('')}>All priorities</button>
    {planPriorities.map((p, i) => <button type="button" className={'astra-priority ' + p} key={p}
      aria-pressed={current === p} disabled={!counts[i]} onClick={() => choose(current === p ? '' : p)}>
      {labels[p]} <b>{counts[i]}</b>
    </button>)}
    <small>Counts can have several priorities. Each matching count shows all its notes.</small>
  </div>
  return { controls, clearPriority: () => choose(''), matches: (line?: AstraLine) => matchesPriority(line, current) }
}
