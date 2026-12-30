import { TeamQuestions } from './TeamQuestions'
import { useState } from 'react'
import { Activity, ChevronRight, Radio, RefreshCw } from 'lucide-react'
import {
  astraAge,
  astraAvailability,
  astraLine,
  checkerWords,
  needsAstra,
  type AstraFleet,
  type AstraRow,
} from '../../lib/bids/astraFleet'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { RobotLineBar } from './RobotLineView'
import { EmptyState } from '../EmptyState'
import { BTN, CARD, MUTED, TWIN_VIOLET } from './twinConsoleStyles'

const flex = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.65rem' } as const
type Props = {
  fleet: AstraFleet
  bids: ReadonlyMap<string, BidWithBuilder>
  names: ReadonlyMap<string, string>
  open: (id: string) => void
  refresh: () => void
  ops: boolean
}
export function AstraWorkload({ fleet: f, bids, names, open, refresh, ops }: Props) {
  const [filter, select] = useState('All')
  const status = astraAvailability(f)
  const counts = [
    ['Working', Number(f.busy)],
    ['Queued', f.queued],
    ['Blocked', f.blocked],
    ['Review', f.review],
    ['Recovery', f.recovery],
  ] as const
  const filters: Record<string, (row: AstraRow) => boolean> = {
    All: () => true,
    Working: (r) => r.state === 'running',
    Queued: (r) => r.state === 'queued',
    Blocked: (r) => r.state === 'waiting',
    Review: (r) => r.state === 'review',
    Recovery: (r) => ['stale', 'held', 'reassigned'].includes(r.state),
    'Needs you': (r) => r.mine && needsAstra(r),
    Ready: (r) => r.state === 'ready',
  }
  const rows = f.rows.filter((r) => filters[filter]?.(r))
  if (ops && f.checker === 'missing' && !f.rows.length) {
    return (
      <div style={{ ...CARD, ...flex }}>
        <strong>Astra · No dedicated seat</strong>
        <span style={MUTED}>Set up an estimator twin in Settings → Digital twins.</span>
        <button type="button" style={BTN} onClick={refresh}>
          Refresh
        </button>
      </div>
    )
  }
  return (
    <section aria-label="Astra workload" style={{ ...CARD, padding: 0, overflow: 'hidden' }}>
      <div style={{ padding: '1rem' }}>
        <div style={{ ...flex, justifyContent: 'space-between' }}>
          <div style={flex}>
            <Activity size={20} color={TWIN_VIOLET} />
            <b>Astra</b>
            <span style={MUTED}>Plumbing · Robot bids</span>
          </div>
          <button type="button" onClick={refresh} style={{ ...BTN, ...flex, minHeight: 36 }}>
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
        <div style={{ ...flex, marginTop: '.6rem', fontSize: '.86rem' }}>
          <strong style={{ color: status === 'Overdue' ? 'var(--text-red-700)' : undefined }}>
            Worker · {status}
          </strong>
          <span style={{ ...flex, ...MUTED }}>
            <Radio size={15} /> {checkerWords(f)}
          </span>
        </div>
        {ops && (
          <p style={MUTED}>
            {status === 'Overdue'
              ? 'No recent worker check. Confirm coverage with the operator before relying on pickup.'
              : f.busy
                ? 'The checker looks for another bid after this turn. Each bid reports its own progress.'
                : 'With scheduling on, the Mac checks once a minute while awake and idle. With scheduling off, run a check for each turn.'}
          </p>
        )}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit,minmax(85px,1fr))',
            gap: '.45rem',
            marginTop: '.9rem',
          }}
          aria-label="Fleet totals"
        >
          {counts.map(([key, count]) => (
            <button
              type="button"
              key={key}
              aria-pressed={filter === key}
              onClick={() => select(filter === key ? 'All' : key)}
              style={{
                ...BTN,
                padding: '.6rem',
                textAlign: 'left',
                background: filter === key ? 'var(--bg-violet-100)' : 'var(--bg-subtle)',
                borderColor: filter === key ? TWIN_VIOLET : 'var(--border)',
              }}
            >
              <strong style={{ display: 'block', fontSize: '1.25rem' }}>{count}</strong>
              {key}
            </button>
          ))}
        </div>
        <div style={{ ...flex, marginTop: '1rem' }}>
          {['All', 'Needs you', 'Ready'].map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={filter === key}
              onClick={() => select(key)}
              style={{ ...BTN, minHeight: 36, borderColor: filter === key ? TWIN_VIOLET : 'var(--border)' }}
            >
              {key}
            </button>
          ))}
          <span style={MUTED}>{ops ? 'Requests across the team' : 'Fleet totals above · Your bids below'}</span>
        </div>
      </div>
      <TeamQuestions fleet={f} bids={bids} />
      {rows.map((row) => {
        const bid = bids.get(row.id)
        const line = astraLine(f, row)
        const owner = row.mine ? 'You' : names.get(bid?.estimator_id ?? '') || 'Assigned estimator'
        const color =
          line.tone === 'amber'
            ? 'var(--text-amber-700)'
            : line.tone === 'green'
              ? 'var(--text-green-700)'
              : 'var(--text)'
        return (
          <button
            type="button"
            key={row.id}
            disabled={!bid}
            onClick={() => open(row.id)}
            style={{
              ...BTN,
              ...flex,
              border: 0,
              borderTop: '1px solid var(--border)',
              borderRadius: 0,
              width: '100%',
              padding: '.85rem 1rem',
              fontSize: '.86rem',
              textAlign: 'left',
              lineHeight: 1.45,
              overflowWrap: 'anywhere',
            }}
          >
            <span style={{ flex: '1.2 1 190px', minWidth: 0 }}>
              {bid ? 'b' + bid.bid_number + ' · ' + bid.project_name : 'Bid outside this view'}
              <span style={{ ...MUTED, display: 'block', fontWeight: 400 }}>
                {owner}
                {row.updated && !line.timeHint && !line.bar
                  ? ' · ' +
                    (row.queuedAt ? 'Queued ' : 'Updated ') +
                    astraAge(f, row.queuedAt || row.updated).toLowerCase()
                  : ''}
              </span>
            </span>
            <span title={line.timeHint} style={{ flex: '1 1 170px', minWidth: 0, color, display: 'grid', gap: 4 }}>
              <span>{line.head.replace('Astra · ', '')}
                {line.line && <span style={{ ...MUTED, marginLeft: 8, fontWeight: 400, fontVariantNumeric: 'tabular-nums' }}>{line.line}</span>}
              </span>
              {line.bar && <RobotLineBar parts={line.bar} />}
            </span>
            {bid && <ChevronRight size={16} />}
          </button>
        )
      })}
      {!rows.length && (
        <EmptyState
          compact
          main={filter === 'All' ? 'No bids in your view.' : 'No bids match this filter.'}
          next={filter === 'All' ? { label: 'Refresh', onPress: refresh } : { label: 'Show all', onPress: () => select('All') }}
        />
      )}
    </section>
  )
}
