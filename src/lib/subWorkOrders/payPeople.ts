/**
 * Jobs → Subs → Pay: every person with a sheet, owed or not (punch list #518, step 2).
 *
 * The pay run (`subLaborPayRun.ts`) lists the people with money open. A person who was paid up fell off the
 * view: a search for their name answered *All contractors are paid up.*, and a sheet paid past its total showed
 * nowhere on Pay. This reads the same sheets into one row a person, whatever they are owed, so Pay can list the
 * people who are overpaid and the people who are paid up under the ones we owe, each with what was paid and when
 * the last payment went out.
 *
 * Pure. A crew pay sheet runs through payroll and is left out, as the Ledger's *We owe* leaves it out. A payment
 * drawn from a kept credit moved no money, so it is not counted as paid and is never the last payment.
 */
import { paymentDay } from './subPaymentsLedger'
import { SUB_PAY_FROM_CREDIT, subPayMethodLabel } from './subPaymentWindow'

export type PayPeopleSheet = {
  /** The Pay view's key for whose sheet this is (`sheetParties().key`). */
  key: string
  name: string
  /** A crew pay sheet: paid through payroll, never in a person's balance. */
  crew: boolean
  /** `subLaborJobBalance(sheet)`: what was agreed and what is still open, below zero when paid past the total. */
  agreed: number
  balance: number
  payments: ReadonlyArray<{ amount: number | string; payment_date?: string | null; created_at?: string | null; method?: string | null }>
}

export type PayPersonLast = {
  ymd: string
  /** True when the day is the day the row was recorded, not a Date sent. */
  recorded: boolean
  /** Everything sent to them on that day, across their sheets. */
  amount: number
  /** `Zelle` when every payment of that day went the same way, else ''. */
  how: string
}

export type PayPerson = {
  key: string
  name: string
  sheets: number
  agreed: number
  /** Money sent, back-charges and payments from a credit left out. */
  paid: number
  backcharged: number
  /** Still open on their sheets, summed. */
  owed: number
  /** Paid past a sheet's total, summed. It is not taken off `owed`: nothing moves it to another sheet. */
  over: number
  last: PayPersonLast | null
}

const cents = (n: number): number => Math.round(n * 100) / 100

/** One row a person, in the order their first sheet came. */
export function buildPayPeople(sheets: readonly PayPeopleSheet[]): PayPerson[] {
  const by = new Map<string, PayPerson>()
  const sentByDay = new Map<string, Map<string, { amount: number; recorded: boolean; hows: Set<string> }>>()
  for (const s of sheets) {
    if (s.crew || !s.key) continue
    let p = by.get(s.key)
    if (!p) {
      p = { key: s.key, name: s.name, sheets: 0, agreed: 0, paid: 0, backcharged: 0, owed: 0, over: 0, last: null }
      by.set(s.key, p)
      sentByDay.set(s.key, new Map())
    }
    p.sheets += 1
    p.agreed = cents(p.agreed + s.agreed)
    if (s.balance > 0) p.owed = cents(p.owed + s.balance)
    else if (s.balance < 0) p.over = cents(p.over - s.balance)
    const days = sentByDay.get(s.key)!
    for (const pay of s.payments) {
      const amount = Number(pay.amount)
      if (!Number.isFinite(amount) || amount === 0) continue
      if (amount < 0) {
        p.backcharged = cents(p.backcharged - amount)
        continue
      }
      if (pay.method === SUB_PAY_FROM_CREDIT) continue
      p.paid = cents(p.paid + amount)
      const day = paymentDay(pay)
      if (!day) continue
      const at = days.get(day.ymd) ?? { amount: 0, recorded: true, hows: new Set<string>() }
      at.amount = cents(at.amount + amount)
      // The day is a Date sent as soon as one payment of that day carries one.
      at.recorded = at.recorded && day.recorded
      at.hows.add(subPayMethodLabel(pay.method))
      days.set(day.ymd, at)
    }
  }
  for (const p of by.values()) {
    const days = sentByDay.get(p.key)!
    const lastYmd = [...days.keys()].sort().pop()
    if (!lastYmd) continue
    const at = days.get(lastYmd)!
    const hows = [...at.hows]
    p.last = { ymd: lastYmd, recorded: at.recorded, amount: at.amount, how: hows.length === 1 ? hows[0]! : '' }
  }
  return [...by.values()]
}

export type PayPeopleSections = {
  /** A sheet of theirs was paid past its total, the biggest first. They may be owed on another sheet too. */
  overpaid: PayPerson[]
  /** Nothing open and nothing over, the most lately paid first. */
  paidUp: PayPerson[]
}

export function payPeopleSections(people: readonly PayPerson[]): PayPeopleSections {
  const byName = (a: PayPerson, b: PayPerson) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
  return {
    overpaid: people.filter((p) => p.over > 0).sort((a, b) => b.over - a.over || byName(a, b)),
    paidUp: people
      .filter((p) => p.owed === 0 && p.over === 0)
      .sort((a, b) => (b.last?.ymd ?? '').localeCompare(a.last?.ymd ?? '') || byName(a, b)),
  }
}

/** How many paid-up people Pay lists before **Show all**. A search lists every one it finds. */
export const PAID_UP_FIRST = 5

/** `38 sheets` · `1 sheet`. */
export function payPersonSheetsWords(p: Pick<PayPerson, 'sheets'>): string {
  return `${p.sheets} sheet${p.sheets === 1 ? '' : 's'}`
}

/** `by Zelle` · '': how the last payment went, when every payment of that day went the same way. */
export function payPersonLastHow(last: Pick<PayPersonLast, 'how'>): string {
  return last.how ? `by ${last.how}` : ''
}

/**
 * What Pay says above the list when a search finds people and none of them is owed: `Nothing is owed to Marek
 * Dvorak.` for one person, the count for more. Null when the search finds nobody.
 */
export function nothingOwedWords(people: readonly Pick<PayPerson, 'name'>[]): string | null {
  if (people.length === 0) return null
  if (people.length === 1) return `Nothing is owed to ${people[0]!.name.trim() || 'this person'}.`
  return `Nothing is owed to the ${people.length} people this search finds.`
}
