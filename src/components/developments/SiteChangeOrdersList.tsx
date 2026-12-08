import { Money } from '../Money'
import { ContractChangeOrdersCard } from '../changeOrders/ContractChangeOrdersCard'
import type { ChangeOrderPress, ContractChangeOrderLine } from '../../lib/changeOrders/contractChangeOrders'
import { siteSumLines, type SiteChangeOrders } from '../../lib/developments/siteChangeOrders'

type SiteChangeOrdersListProps = {
  site: SiteChangeOrders
  /** Amounts show only to a person who reads the site's money. */
  showMoney: boolean
  /** The row's one next press. */
  onPress: (line: ContractChangeOrderLine, press: ChangeOrderPress) => void
  /** A press on the row's name: open the change order. */
  onOpen: (line: ContractChangeOrderLine) => void
  busyKey?: string | null
}

/**
 * The change orders on a site, in one list (punch list #491, PR 5): the list on Bids, drawn across every contract
 * on the site. A site has no one contract price, so the sum above the rows is the site's own, one fact a line with
 * the values in a column, and the amber line is the one to watch. Each row leads with the job it is on. The place
 * that draws it gives the frame and the heading.
 */
export function SiteChangeOrdersList({ site, showMoney, onPress, onOpen, busyKey = null }: SiteChangeOrdersListProps) {
  return (
    <>
      {showMoney ? (
        <div data-testid="co-site-sum" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '2px 14px', padding: '9px 12px', fontSize: '0.84rem' }}>
          {siteSumLines(site.counts).map((l) => [
            <span key={`${l.label}-label`} style={{ color: l.quiet ? 'var(--text-muted)' : undefined }}>
              {l.label}
            </span>,
            <span
              key={`${l.label}-value`}
              data-warn={l.warn ? '1' : undefined}
              style={{ textAlign: 'right', fontWeight: l.quiet ? 500 : 700, color: l.warn ? 'var(--text-amber-800)' : l.quiet ? 'var(--text-muted)' : 'var(--text-strong)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
            >
              <Money amount={l.cents === null ? null : l.cents / 100} sign={l.signed ? 'both' : 'loss'} />
            </span>,
          ])}
        </div>
      ) : null}
      <ContractChangeOrdersCard
        bare
        sum={false}
        title="Change orders on this site"
        list={site.list}
        showMoney={showMoney}
        leadFor={(line) => site.places.get(line.key)?.lead ?? null}
        onPress={onPress}
        onOpen={onOpen}
        busyKey={busyKey}
      />
    </>
  )
}
