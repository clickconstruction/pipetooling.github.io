/**
 * How a name pays (punch list #464, step 4): the research note's *How they pay* says the pace the
 * Collect desk keeps for the customers a name on a permit is, or works for: *They pay in about 41
 * days, over 3 payments.*
 *
 * - **The pace is kept by customer, and a permit holds a name.** A name's payers are our customers of
 *   the same keyed name, then the customers a person tied the name to on Builders (`answerBook`), the
 *   newest tie first.
 * - **Only a payer's own pace is a fact about them.** The Collect desk borrows a pace for a payer with
 *   no payment (`paceFor`: the GC pace, the segment's, the company's). The note does not: a name with
 *   no payment of its own is named under *Could not find*, and only when we know the name: it is a
 *   customer of ours, or we have a bid with it. A name we never dealt with says nothing of how it pays.
 * - **How all our payers pay** is said beside it, so the days can be read against something.
 *
 * Runs twice, as the note does: on the edge, where `permit-research` makes the reads, and in the
 * tests. Pure: no React, no Supabase, no browser.
 */
import { val } from '../valuesInPlace'
import type { PaySpeedData, PaySpeedStat } from '../jobs/billedExpectedPay'
import { answerBook, type AnswerBook, type CustomerGroup, type CustomerName } from './builderAnswers'
import type { NameAnswerRow } from './nameAnswers'

/** One payer behind a name: a customer of the name itself, or one a person tied it to. */
export type NamePayer = { name: string; sameName: boolean; days: number; payments: number }

/**
 * What the note reads *How they pay* from: the name's payers that have a pace of their own, how all our
 * payers pay, and whether the name is a customer of ours at all, by its own name or by a tie. A note
 * kept before v2.9542 has no `customer`.
 */
export type PayRead = { payers: NamePayer[]; everyone: PaySpeedStat | null; customer?: boolean }

/** How many payers a note names. */
export const PAYERS_SAID = 2

/** The ties a name's payers are read from: every answer on a name over every customer by name, as Builders folds them. */
export function payBook(answers: readonly NameAnswerRow[], customers: readonly CustomerName[]): AnswerBook {
  return answerBook(answers, customers)
}

/** A customer's own pace: of its rows, the one that stands on the most payments. Null with no payment. */
export function ownPace(group: Pick<CustomerGroup, 'ids'>, paySpeeds: PaySpeedData | null): PaySpeedStat | null {
  let best: PaySpeedStat | null = null
  for (const id of group.ids) {
    const stat = paySpeeds?.customers[id]
    if (stat && stat.samples > 0 && (!best || stat.samples > best.samples)) best = stat
  }
  return best
}

/**
 * The payers behind a name's keys that have a pace of their own: the customers of the same keyed name
 * first, then the ones the name is tied to, the newest tie first. A customer is said once.
 */
export function payRead(keys: readonly string[], book: Pick<AnswerBook, 'groups' | 'tied'>, paySpeeds: PaySpeedData | null): PayRead {
  const groups: Array<{ group: CustomerGroup; sameName: boolean }> = []
  const add = (group: CustomerGroup, sameName: boolean): void => {
    if (!groups.some((g) => g.group.key === group.key)) groups.push({ group, sameName })
  }
  for (const key of keys) for (const g of book.groups) if (g.key === key) add(g, true)
  for (const key of keys) for (const g of book.tied.get(key) ?? []) add(g, false)
  const payers: NamePayer[] = []
  for (const { group, sameName } of groups) {
    const pace = ownPace(group, paySpeeds)
    if (pace) payers.push({ name: group.name, sameName, days: pace.medianDays, payments: pace.samples })
  }
  return { payers, everyone: paySpeeds?.company && paySpeeds.company.samples > 0 ? paySpeeds.company : null, customer: groups.length > 0 }
}

const days = (n: number): string => (n === 1 ? 'day' : 'days')
const payments = (n: number): string => (n === 1 ? 'payment' : 'payments')

function payerWords(p: NamePayer, first: boolean): string {
  const pace = `in about ${val('days', String(p.days))} ${days(p.days)}, over ${val('payments', String(p.payments))} ${payments(p.payments)}.`
  if (p.sameName) return `They pay ${pace}`
  return `${first ? 'They work for' : 'They also work for'} ${val('payer', p.name)}, who pays ${pace}`
}

/** Where the pace comes from. */
export const PAY_SOURCE = 'the Collect desk'

/** What the note says under *Could not find* for a name with no payment of its own. */
export const PAY_NOT_FOUND = 'How they pay. No payment of theirs is on record.'

/**
 * *They pay in about 41 days, over 3 payments. All our payers together pay in about 30 days.* A name
 * tied to a customer of another name reads *They work for …, who pays in about …*. Null with no payer
 * that has a pace of its own.
 */
export function payWords(read: PayRead | null | undefined): string | null {
  if (!read || read.payers.length === 0) return null
  const said = read.payers.slice(0, PAYERS_SAID)
  const out = said.map((p, i) => payerWords(p, !said.slice(0, i).some((q) => !q.sameName)))
  if (read.everyone) out.push(`All our payers together pay in about ${val('everyone_days', String(read.everyone.medianDays))} ${days(read.everyone.medianDays)}.`)
  return out.join(' ')
}
