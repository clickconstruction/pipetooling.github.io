import { isBidsTabKey, type BidsTabKey } from './bidsTabAccess'

export const BID_CLICK = 'bid_button'
const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const ACTION = /^[A-Za-z0-9_-]{1,64}\/[a-z0-9-]{1,60}$/

export type BidClickScope = { tab: BidsTabKey; bidId?: string | null }

/** Only source tags. Never fall back to rendered words, form values, links or the location. */
export function bidPress(target: EventTarget | null, scope: BidClickScope) {
  if (!(target instanceof Element) || target.closest('[data-skip-bid-clicks]')) return null
  const control = target.closest('[data-bid-action],[data-tabkey],button,a,input,textarea,select,[role="button"]')
  if (!control || control.matches(':disabled,[aria-disabled="true"]')) return null
  const tab = control.getAttribute('data-tabkey')
  const action = isBidsTabKey(tab) ? 'Tabs/' + tab : control.getAttribute('data-bid-action')
  if (!action || !ACTION.test(action) || !isBidsTabKey(scope.tab)) return null
  const id = control.closest('[data-click-bid]')?.getAttribute('data-click-bid') ?? scope.bidId
  return { target: scope.tab + '/' + action, bidId: id && UUID.test(id) ? id : '-' }
}

// The existing Usage aggregate groups by target. Keep all per-visit details out of that
// public-to-the-owner summary. Only the dev-only raw row has this synthetic path.
export function bidClickPrefix(bidId: string) {
  return '/bids?bidId=' + bidId + '&visit='
}

export function newBidVisit(visit: string) {
  let sequence = 0
  return (press: NonNullable<ReturnType<typeof bidPress>>, at: number) => ({
    control: BID_CLICK,
    target: press.target,
    from_path: bidClickPrefix(press.bidId) + visit + '&step=' + (++sequence) + '&ms=' + at,
  })
}

export type ClickRow = { from_path: string | null; user_id: string; role: string | null; target: string }

export function bidVisits(rows: ClickRow[], bidId: string) {
  type Step = { step: number; at: number; tab: string; source: string; action: string }
  const visits = new Map<string, { user: string; role: string | null; steps: Step[] }>()
  const prefix = bidClickPrefix(bidId)
  for (const row of rows) {
    if (!row.from_path?.startsWith(prefix)) continue
    const match = /^([a-f\d-]{36})&step=([1-9]\d{0,8})&ms=(\d{13})$/i.exec(row.from_path.slice(prefix.length))
    const [tab, source, action] = row.target.split('/')
    if (!match || !UUID.test(match[1]!) || !isBidsTabKey(tab) || !ACTION.test(row.target.slice(tab.length + 1))) continue
    const key = row.user_id + '/' + match[1]
    const visit = visits.get(key) ?? { user: row.user_id, role: row.role, steps: [] as Step[] }
    visit.steps.push({ step: Number(match[2]), at: Number(match[3]), tab, source: source!, action: action! })
    visits.set(key, visit)
  }
  for (const v of visits.values()) v.steps.sort((a, b) => a.step - b.step)
  return [...visits.values()].sort((a, b) => a.steps[0]!.at - b.steps[0]!.at)
}
