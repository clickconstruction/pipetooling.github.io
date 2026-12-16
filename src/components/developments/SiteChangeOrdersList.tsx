import { Money } from '../Money'
import { ContractChangeOrdersCard } from '../changeOrders/ContractChangeOrdersCard'
import { GcDeskChangeOrderRows } from '../changeOrders/GcDeskChangeOrderRows'
import type { ChangeOrderPress, ContractChangeOrderLine } from '../../lib/changeOrders/contractChangeOrders'
import type { GcDeskChangeOrderLine } from '../../lib/changeOrders/gcDeskChangeOrders'
import { siteSumLines, type SiteChangeOrders } from '../../lib/developments/siteChangeOrders'

type SiteChangeOrdersListProps = {
  site: SiteChangeOrders
  onRetryBilling?: () => void
  /** Amounts show only to a person who reads the site's money. */
  showMoney: boolean
  /** The row's one next press. */
  onPress: (line: ContractChangeOrderLine, press: ChangeOrderPress) => void
  /** A press on the row's name: open the change order. */
  onOpen: (line: ContractChangeOrderLine) => void
  busyKey?: string | null
  /** The GC desk's change orders on the site's jobs (PR 6), read only, with the job that leads each. Absent or empty, no group. */
  gcDesk?: { lines: ReadonlyArray<GcDeskChangeOrderLine>; leads: ReadonlyMap<string, string> } | null
  /** A press on a GC desk row: open the GC desk at its address. */
  onOpenGcDesk?: (href: string) => void
}

/**
 * The change orders on a site, in one list (punch list #491, PR 5): the list on Bids, drawn across every contract
 * on the site. A site has no one contract price, so the sum above the rows is the site's own, one fact a line with
 * the values in a column, and the amber line is the one to watch: signed, and on no bill sent yet. Each row leads with the job it is on. The place
 * that draws it gives the frame and the heading. The GC desk's change orders on the site's jobs follow as a
 * group of their own, read only, each a door to the GC desk. They are another contract, so they stay out of the sum.
 */
export function SiteChangeOrdersList({ site, showMoney, onRetryBilling, onPress, onOpen, busyKey = null, gcDesk = null, onOpenGcDesk }: SiteChangeOrdersListProps) {
  const own = site.counts.total > 0
  return (
    <>
      {showMoney && own ? (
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
      {own ? (
        <ContractChangeOrdersCard
          bare
          sum={false}
          title="Change orders on this site"
          list={site.list}
          onRetryBilling={site.counts.billingUnavailable ? onRetryBilling : undefined}
          showMoney={showMoney}
          leadFor={(line) => site.places.get(line.key)?.lead ?? null}
          onPress={onPress}
          onOpen={onOpen}
          busyKey={busyKey}
        />
      ) : null}
      {gcDesk && gcDesk.lines.length > 0 ? <GcDeskChangeOrderRows lines={gcDesk.lines} leadFor={(line) => gcDesk.leads.get(line.key) ?? null} onOpen={(href) => onOpenGcDesk?.(href)} /> : null}
    </>
  )
}
