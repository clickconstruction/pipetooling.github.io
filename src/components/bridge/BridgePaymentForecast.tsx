import { BridgePeriod } from './BridgePeriod'
import { useState } from 'react'
import type { OwedPanel } from '../../lib/bridge/owedPanel'
import { Money } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

export function BridgePaymentForecast({ panel }: { panel: OwedPanel }) {
  const [rolling, setRolling] = useState(false)
  const { forecast, sectors } = panel
  const periods = rolling ? forecast.rolling : forecast.weeks
  const rows = sectors.rows
  const other = periods.some((p) => p.amounts.other !== 0)
  const displayed = other ? [...rows, { id: 'other' as const, name: 'Other' }] : rows

  return (
    <article className="bridge-forecast">
      <div className="forecast-heading">
        <h3>Payment forecast</h3>
        <div role="group" aria-label="Forecast period">
          <button type="button" aria-pressed={!rolling} onClick={() => setRolling(false)}>
            Pay weeks
          </button>
          <button type="button" aria-pressed={rolling} onClick={() => setRolling(true)}>
            14 days
          </button>
        </div>
      </div>
      <div style={{ margin: '0.3rem 0' }}>
        <BridgePeriod label={rolling ? 'Next 14 days' : 'Pay weeks'} dates={rolling ? forecast.rollingDates : forecast.weekDates} />
      </div>
      <table aria-label="Payment forecast by sector" data-testid="bridge-forecast">
        <thead>
          <tr>
            <th scope="col">Sector</th>
            {periods.map((p) => (
              <th key={p.label} scope="col">
                {p.label}
                <span>{p.dates}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {displayed.map((row) => (
            <tr key={row.id} data-sector={row.id}>
              <th scope="row">
                <i aria-hidden="true" data-sector={row.id} />
                {row.name}
              </th>
              {periods.map((p) => (
                <td key={p.label}>
                  <Money amount={p.amounts[row.id]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            {periods.map((p) => (
              <td key={p.label}>
                <WorkedOutValue>
                  <Money amount={p.total} />
                </WorkedOutValue>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      {rolling && (
        <div className="owed-line">
          Total for 14 days
          <WorkedOutValue>
            <Money amount={panel.totals.twoWeeks} />
          </WorkedOutValue>
        </div>
      )}
      {forecast.reserved.length > 0 && (
        <details className="forecast-undated">
          <summary>
            Reserved today · included above <b><Money amount={forecast.reservedTotal} /></b>
          </summary>
          {forecast.reserved.map((bill) => (
            <div key={bill.label} className="owed-line">
              <span>{bill.label}</span>
              <Money amount={bill.usd} />
            </div>
          ))}
          <div className="forecast-note">These amounts reduce the forecast. Your bank balance stays the same.</div>
        </details>
      )}
      <div className="forecast-note">
        Fridays estimate future work only. The first covers tomorrow through Friday.
        {forecast.subDate && (
          <>
            {' '}
            {sectors.estimatedDates ? 'No weekly subcontractor pay day set. Next estimated payment' : 'Next subcontractor payment'} <b>{forecast.subDate}</b>.
          </>
        )}
        {sectors.subPayUnavailable && <div role="status">Subcontractor forecast unavailable. Refresh to try again.</div>}
      </div>
      {sectors.undatedTotal > 0 && (
        <details className="forecast-undated">
          <summary>
            Subcontractors without a pay date <b><Money amount={sectors.undatedTotal} /></b>
          </summary>
          {sectors.undated.map(([reason, amount]) => (
            <div key={reason} className="owed-line">
              <span>{reason}</span>
              <Money amount={amount} />
            </div>
          ))}
          <a href="/jobs?tab=subs&view=pay">Review in Jobs ›</a>
        </details>
      )}
    </article>
  )
}
