/**
 * Whole, then seen (punch list #499, PR 3, picks 499-R and 499-S): the office's words for a company's application.
 * The rule itself is in `vetting.ts` (`applicationParts`, `waitsOnApplication`) and the read that leaves a company out
 * is `officeCompanies` in `boardRows.ts`. Pure.
 */
import type { Partner } from './types'
import { shortDate } from './words'

/** The mark on a company that came through the site's door. */
export const APPLIED_FROM_SITE = 'applied from the site'

/** The mark's hover: the day it applied. */
export function appliedFromSiteTitle(on: string): string {
  return `They applied on our site ${shortDate(on)}. Nobody on our team added them.`
}

/** The company window's line for where a company came from. */
export function appliedFromSiteLine(on: string): string {
  return `applied on our site ${shortDate(on)}`
}

/** The insurance certificate's line in the office's box: waiting for a look, on file, or not in. */
export function certificateLine(partner: Pick<Partner, 'coiReceived' | 'coiExpires'>): string {
  if (partner.coiReceived) return `Came in ${shortDate(partner.coiReceived.sentOn)}. Open their window to look at it.`
  if (partner.coiExpires) return `On file, good to ${shortDate(partner.coiExpires)}`
  return 'Not in yet'
}

/** A developer's line on Trade partners: how many site applicants the office does not see yet, and why. */
export function applicationsWaitingWords(n: number): string {
  return n === 1
    ? 'For a developer: 1 company applied on the site and is not whole yet. It shows here once its license, its certificate and its two references are in.'
    : `For a developer: ${n} companies applied on the site and are not whole yet. Each shows here once its license, its certificate and its two references are in.`
}

/** The company window's Vetting line for a company new to us: its form whole, in part, or not in. */
export function notVettedLine(form: { state: 'in' | 'part' | 'none'; count: number }): string {
  if (form.state === 'in') return 'not vetted yet. Their form is in.'
  if (form.state === 'part') return `not vetted yet. Their form is ${form.count} of 3 in.`
  return 'not vetted yet. Their form is not in yet.'
}
