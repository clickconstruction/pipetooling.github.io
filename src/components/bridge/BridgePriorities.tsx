import type { receiptWindow } from '../../lib/bridge/cashConfidence'
import type { SoftNumber } from '../../lib/bridge/softNumbers'
import { SoftAction, SoftImpact, type SoftActions } from './BridgeSoftNumbers'
import { BridgePeriod } from './BridgePeriod'
import './BridgePriorities.css'

const usd = (amount: number) => '$' + Math.round(amount).toLocaleString('en-US')

export function BridgePriorities({ report, dates, dayLabel, rows, actions, onAll, onReceipts }: {
  report: ReturnType<typeof receiptWindow>
  dates: { start: string; end: string }
  dayLabel: (ymd: string) => string
  rows: SoftNumber[]
  actions: SoftActions
  onAll: () => void
  onReceipts: () => void
}) {
  const { confidence, peak, warn } = report
  const first = rows[0]
  if (!warn && !first) return null
  return (
    <div className="bridge-priorities">
      {warn && (
        <section data-testid="bridge-receipt-risk" className="bridge-receipt-risk" aria-label="Receipt risk">
          <div>
            <strong>Receipt risk</strong> <BridgePeriod label="Next 8 weeks" dates={dates} />
            <div>
              <b>{usd(confidence.promisedUsd)} promised</b> of {usd(confidence.totalUsd)} expected.
              {peak && <> <b>{Math.round(peak.share * 100)}%</b> ({usd(peak.receiptsUsd)}) expected on <b>{dayLabel(peak.ymd)}</b>.</>}
            </div>
          </div>
          <button type="button" onClick={onReceipts}>Review receipts ›</button>
        </section>
      )}
      {first && (
        <section data-testid="bridge-top-soft" aria-label="Top soft number">
          <div>
            <button type="button" onClick={onAll}>Soft numbers ({rows.length}) ›</button> <SoftImpact row={first} compact />
            <div>{first.name}</div>
          </div>
          <SoftAction row={first} actions={actions} />
        </section>
      )}
    </div>
  )
}
