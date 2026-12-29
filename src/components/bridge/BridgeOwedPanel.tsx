import { BridgePaymentForecast } from './BridgePaymentForecast'
import { BridgeOwedSectors } from './BridgeOwedSectors'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import './BridgeOwedPanel.css'
import { useState, type CSSProperties } from 'react'
import { chartPanelFrame } from '../../lib/bridge/chartPanelFrame'
import { useIsMobile } from '../../hooks/useIsMobile'
import { BridgePanelSources } from './BridgePanelSources'
import type { OwedPanel } from '../../lib/bridge/owedPanel'

/**
 * The Money owed panel (link PR 10): owed to you by how late beside owed by
 * you by sector, the separate payment forecast, the balance as a waterfall, the sources table, the net
 * position line.
 */

const label: CSSProperties = {
  fontSize: '0.68rem',
  fontWeight: 700,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  color: 'var(--text-muted)',
}
const det: CSSProperties = { fontSize: '0.78rem', color: 'var(--text-muted)' }
const shortK = (n: number): string =>
  `${n < 0 ? '−' : ''}$${Math.abs(n) >= 1000 ? `${(Math.abs(n) / 1000).toFixed(Math.abs(n) >= 100_000 ? 0 : 1)}k` : Math.round(Math.abs(n)).toLocaleString('en-US')}`
const FILL: Record<OwedPanel['aging'][number]['fill'], string> = { blue: '#93c5fd', amber: '#fcd34d', red: '#f87171', grey: 'var(--border)' }

function Bars({ rows, testId }: { rows: OwedPanel['aging']; testId: string }) {
  return (
    <div
      style={{ display: 'grid', gridTemplateColumns: '5rem minmax(0, 1fr) auto', gap: '0.35rem 0.5rem', alignItems: 'center' }}
      data-testid={testId}
    >
      {rows.map((r) => (
        <span key={r.label} style={{ display: 'contents' }}>
          <span style={det}>{r.label}</span>
          <span aria-hidden style={{ height: 11, borderRadius: 3, background: FILL[r.fill], width: `${r.usd > 0 ? Math.max(1, r.w) : 0}%` }} />
          <span style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
            <WorkedOutValue>{shortK(r.usd)}</WorkedOutValue>
            {r.count != null && (
              <span style={det}>
                {' '}
                · {r.count} {r.count === 1 ? 'invoice' : 'invoices'}
              </span>
            )}
          </span>
        </span>
      ))}
    </div>
  )
}

function Waterfall({ bars }: { bars: OwedPanel['waterfall'] }) {
  let run = 0
  const points = bars.map((b) => {
    const from = b.kind === 'total' ? 0 : run
    const to = b.kind === 'total' ? b.usd : run + b.usd
    run = to
    return { ...b, from, to }
  })
  const vals = points.flatMap((p) => [p.from, p.to])
  const yMax = Math.max(1, ...vals)
  const yMin = Math.min(0, ...vals)
  const py = (v: number) => 16 + ((yMax - v) / (yMax - yMin)) * 160
  const n = points.length
  return (
    <svg
      viewBox="0 0 520 200"
      role="img"
      aria-label="Waterfall from cash through owed to you and owed by you to net position, then the unbilled work"
      style={{ width: '100%', height: 'auto', display: 'block' }}
      data-testid="bridge-owed-waterfall"
    >
      <line x1="10" x2="510" y1={py(0)} y2={py(0)} stroke="var(--text-muted)" strokeWidth="1" />
      {points.map((p, i) => {
        const cxp = 10 + (500 / n) * i + 500 / (2 * n)
        const top = Math.min(py(p.from), py(p.to))
        const bot = Math.max(py(p.from), py(p.to))
        const fill = p.kind === 'total' ? '#93c5fd' : p.usd >= 0 ? '#86efac' : 'var(--border)'
        const color = p.kind === 'total' ? '#1d4ed8' : p.usd >= 0 ? 'var(--text-green-700)' : 'var(--text-muted)'
        return (
          <g key={p.label}>
            <rect x={cxp - 24} y={top} width={48} height={Math.max(1.5, bot - top)} fill={fill} rx="2" />
            <text x={cxp} y={top - 4} fontSize="10" fontWeight="700" fill={color} textAnchor="middle">
              {p.usd < 0 ? '−' : ''}
              {shortK(Math.abs(p.usd))}
            </text>
            <text x={cxp} y="194" fontSize="9" fill="var(--text-muted)" textAnchor="middle">
              {p.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export function BridgeOwedPanel({ panel, onClose }: { panel: OwedPanel; onClose: () => void }) {
  const frame = chartPanelFrame(useIsMobile())
  const [explain, setExplain] = useState(false)
  const t = panel.totals
  return (
    <section className="bridge-owed" data-testid="bridge-owed-panel">
      <div className="owed-top">
        <span style={label}>Money owed</span>
        <button type="button" aria-expanded={explain} onClick={() => setExplain(!explain)}>
          How it’s calculated {explain ? '▴' : '▾'}
        </button>
        <button type="button" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      <div className="owed-columns">
        <article>
          <h3>Owed to you</h3>
          <div className="owed-headline">
            <WorkedOutValue>{shortK(t.receivable)}</WorkedOutValue> by invoice age
          </div>
          <Bars rows={panel.aging} testId="bridge-owed-aging" />
        </article>
        <BridgeOwedSectors sectors={panel.sectors} shortK={shortK} />
        <BridgePaymentForecast panel={panel} />
      </div>
      <div className="owed-summary">
        <span>
          In the bank <WorkedOutValue>{t.cash == null ? '—' : shortK(t.cash)}</WorkedOutValue>
        </span>
        <span>
          Late invoices <WorkedOutValue>{shortK(t.late)}</WorkedOutValue>
        </span>
        <span>
          Unbilled work <WorkedOutValue>{shortK(t.unbilled)}</WorkedOutValue>
        </span>
        <span>
          Net position <WorkedOutValue tone={t.net < 0 ? 'red' : undefined}>{t.cash == null ? '—' : shortK(t.net)}</WorkedOutValue>
        </span>
        <span>
          Once billed <WorkedOutValue>{t.cash == null ? '—' : shortK(t.onceBilled)}</WorkedOutValue>
        </span>
      </div>
      {explain && (
        <div className="owed-explanation" style={{ gridTemplateColumns: frame.foot }}>
          <div>
            <div style={label}>Where the money sits</div>
            <div className="owed-headline">
              <WorkedOutValue>{shortK(t.twoWeeks)}</WorkedOutValue> in the next 14 days
            </div>
            <Bars rows={panel.due} testId="bridge-owed-due" />
            <div data-testid="bridge-owed-late">{panel.lateLine}</div>
            <p>
              This week runs from today through Saturday. Next week starts on Sunday. The 14 day view begins today.
              Today includes overdue supply bills, bills without dates and all unpaid payroll. Future supply bills keep their due dates.
              Ready sheets count on the next subcontractor pay run. Queued sheets count on the first run on or after their payable date.
              Without a weekly pay day, the forecast uses today for ready sheets and the payable date for queued sheets.
              All open balances count in Owed by you, including sheets on hold or waiting.
            </p>
            {t.cash == null ? (
              <div>Cash is unavailable. Refresh to check the net position.</div>
            ) : (
              <>
                <div>{panel.netLine}</div>
                <Waterfall bars={panel.waterfall} />
                <div style={{ color: 'var(--text-amber-800)' }}>{panel.closing}</div>
              </>
            )}
          </div>
          <div>
            <div style={label}>Where each number comes from, and what can make it wrong</div>
            <BridgePanelSources rows={panel.sources} frame={frame} testId="bridge-owed-sources" />
          </div>
        </div>
      )}
    </section>
  )
}
