import type { SubPay } from './subPay'
import type { FinancialItem } from '../dashboardFinancials'
import type { DashboardApBill } from '../dashboardFinancialsLoad'

export type OwedBalances = {
  total: number
  supplyTotal: number
  payrollTotal: number
  upcomingTotal: number
  subLaborTotal: number
  subPay?: SubPay | null
  items?: readonly Pick<FinancialItem, 'key' | 'label' | 'amount' | 'dateYmd' | 'sublabel' | 'address'>[]
}
export type BillDates = Readonly<Record<string, Pick<DashboardApBill, 'houseId' | 'invoiceNumber' | 'dueDateYmd'>>>
type Entry = { key: string; name: string; amount: number; date: string | null; due: string | null; reason?: string; estimated?: boolean }
export type Payee = {
  key: string
  name: string
  balance: number
  entries: Entry[]
  oldest: string | null
  next: string | null
  overdue: number
  missingDue: number
}

const earlier = (a: string | null, b: string | null) => (a && b ? (a < b ? a : b) : (a ?? b))

/** Group the same open amounts used by the dashboard, including partial bills and unused credits.
 * Sub labor records carry an assignee name and a creation day, never a contractual due date.
 * Keep pay stubs and estimates out of the returned detail entirely. */
export function owedSectors(ap: OwedBalances, bills: BillDates, today: string, pendingHours: number) {
  const houses = new Map<string, Payee>()
  const subs = new Map<string, Payee>()
  const undated = new Map<string, number>()
  for (const item of ap.items ?? []) {
    const supply = item.key.startsWith('supply:')
    if (!supply && !item.key.startsWith('sublabor:')) continue
    const bill = supply ? bills[item.key] : undefined
    const groups = supply ? houses : subs
    const key = bill?.houseId ?? item.label
    const group: Payee = groups.get(key) ?? {
      key,
      name: item.label,
      balance: 0,
      entries: [],
      oldest: null,
      next: null,
      overdue: 0,
      missingDue: 0,
    }
    const pay = ap.subPay?.[item.key]
    const due = bill?.dueDateYmd ?? pay?.ymd ?? null
    if (!supply && pay && !due) undated.set(pay.reason, (undated.get(pay.reason) ?? 0) + item.amount)
    const kind = item.amount < 0 ? 'Credit' : 'Invoice'
    const name = supply
      ? [kind, bill?.invoiceNumber].filter(Boolean).join(' ')
      : [item.sublabel, item.address].filter(Boolean).join(' · ') || 'Labor sheet'
    group.balance += item.amount
    group.entries.push({ key: item.key, amount: item.amount, name, date: item.dateYmd, due, reason: pay?.reason, estimated: pay?.estimated })
    if (supply && item.amount > 0) {
      group.oldest = earlier(group.oldest, item.dateYmd)
      if (!due) group.missingDue++
      else if (due < today) group.overdue++
      else group.next = earlier(group.next, due)
    }
    groups.set(key, group)
  }
  const ranked = (groups: Map<string, Payee>) => [...groups.values()].sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name))
  const sectors = [
    { id: 'supply', name: 'Supply houses', amount: ap.supplyTotal, groups: ranked(houses) },
    { id: 'payroll', name: 'Payroll', amount: ap.payrollTotal + ap.upcomingTotal, groups: [] },
    { id: 'subs', name: 'Subcontractors', amount: ap.subLaborTotal, groups: ranked(subs) },
  ] as const
  // A credit balance is meaningful in dollars, but cannot be a slice of a 100% bar.
  const showShares = ap.total > 0 && sectors.every((s) => s.amount >= 0)
  return {
    total: ap.total,
    estimatedDates: Object.values(ap.subPay ?? {}).some((pay) => pay.estimated),
    subPayUnavailable: ap.subPay === null,
    undated: [...undated].sort((a, b) => b[1] - a[1]),
    undatedTotal: [...undated.values()].reduce((sum, amount) => sum + amount, 0),
    confirmed: ap.payrollTotal,
    estimated: ap.upcomingTotal,
    pendingHours,
    showShares,
    rows: sectors.map((s) => ({ ...s, percent: showShares ? (100 * s.amount) / ap.total : null })),
  }
}
