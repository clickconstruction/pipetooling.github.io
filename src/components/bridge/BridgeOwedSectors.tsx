import { useState } from 'react'
import type { OwedPanel } from '../../lib/bridge/owedPanel'
import type { Payee } from '../../lib/bridge/owedSectors'
import { formatWorkDateYmdFriendly as dateLabel } from '../../utils/dateUtils'
import { Money } from '../Money'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

function PayeeDetails({ group, supply }: { group: Payee; supply: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="owed-payee" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span className="owed-line">
          <b>{group.name}</b>
          <Money amount={group.balance} />
        </span>
        <span className="owed-facts">
          <span>
            {group.entries.length} {supply ? 'bill' : 'sheet'}
            {group.entries.length === 1 ? '' : 's'}
          </span>
          {group.oldest && <span>Oldest invoice {dateLabel(group.oldest)}</span>}
          {group.overdue > 0 && <span style={{ color: 'var(--text-amber-800)' }}>{group.overdue} overdue</span>}
          {group.next && <span>Next due {dateLabel(group.next)}</span>}
          {group.missingDue > 0 && <span>{group.missingDue} without a due date</span>}
        </span>
      </summary>
      {open &&
        group.entries.map((entry) => (
          <div className="owed-entry" key={entry.key}>
            <div className="owed-line">
              <span>{entry.name}</span>
              <Money amount={entry.amount} />
            </div>
            <span className="owed-facts">
              <span>
                {supply ? 'Issued' : 'Created'} {entry.date ? dateLabel(entry.date) : '—'}
              </span>
              {entry.reason && <span>{entry.reason}{entry.due ? (entry.estimated ? ' · Estimated ' : ' · Pay run ') + dateLabel(entry.due) : ''}</span>}
              {supply && entry.amount > 0 && <span>{entry.due ? 'Due ' + dateLabel(entry.due) : 'Due date unknown'}</span>}
            </span>
          </div>
        ))}
    </details>
  )
}

export function BridgeOwedSectors({ sectors, shortK }: { sectors: OwedPanel['sectors']; shortK: (amount: number) => string }) {
  const [expanded, setExpanded] = useState<string | null>(null)
  return (
    <article className="owed-sectors">
      <h3>Owed by you</h3>
      <div className="owed-headline">
        <WorkedOutValue>{shortK(sectors.total)}</WorkedOutValue> by sector
      </div>
      {sectors.showShares && (
        <div className="owed-split" aria-hidden="true">
          {sectors.rows.map((row) => row.amount > 0 && <span key={row.id} data-sector={row.id} style={{ flexGrow: row.amount }} />)}
        </div>
      )}
      {sectors.rows.map((row) => {
        const open = row.id === expanded
        return (
          <div className="owed-sector" key={row.id}>
            <button type="button" aria-expanded={open} data-testid={'bridge-sector-' + row.id} onClick={() => setExpanded(open ? null : row.id)}>
              <span data-sector={row.id} aria-hidden="true" />
              <span>
                {row.name} {row.id === 'payroll' && sectors.estimated > 0 && <small>Includes estimates</small>}
              </span>
              <WorkedOutValue>{shortK(row.amount)}</WorkedOutValue>
              {row.percent != null && <span className="owed-share">{row.percent.toFixed(1)}%</span>}
              <span aria-hidden="true">{open ? '▴' : '▾'}</span>
            </button>
            {open && (
              <div className="owed-detail">
                <div className="owed-line">
                  <b>Balance</b>
                  <WorkedOutValue>
                    <Money amount={row.amount} />
                  </WorkedOutValue>
                </div>
                {row.id === 'payroll' ? (
                  <>
                    <div className="owed-line">
                      Unpaid pay reports <Money amount={sectors.confirmed} />
                    </div>
                    <div className="owed-line">
                      Estimated for work already done <Money amount={sectors.estimated} />
                    </div>
                    <div className="owed-line">
                      Hours awaiting approval <b>{sectors.pendingHours.toLocaleString('en-US', { maximumFractionDigits: 2 })} h</b>
                    </div>
                  </>
                ) : (
                  <>
                    {row.id === 'supply' && <div>Open amounts include partial payments and credits.</div>}
                    {row.groups.length === 0 && <div>{row.amount === 0 ? 'All balances are clear.' : 'Details unavailable.'}</div>}
                    {row.groups.map((group) => (
                      <PayeeDetails key={group.key} group={group} supply={row.id === 'supply'} />
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        )
      })}
    </article>
  )
}
