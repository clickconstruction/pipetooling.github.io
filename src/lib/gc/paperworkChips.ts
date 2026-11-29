/**
 * GC mode: the insurance chip beside a company, in words (punch list #416). A certificate is good for about a year,
 * so its last day is nearly always in another year, and the chip names that year (`dayWithItsYear`).
 *
 * Pure: no React, no supabase, no clock.
 */
import { dayWithItsYear } from '../dayWithItsYear'
import type { Partner } from './types'
import { daysUntil } from './words'

export type InsuranceChip = { tone: 'green' | 'red'; words: string }

/** Green while the certificate on file is good today, its last day included. Red once it has run out, or with none on file. */
export function insuranceChip(partner: Pick<Partner, 'coiExpires'>, today: string): InsuranceChip {
  if (!partner.coiExpires) return { tone: 'red', words: 'No insurance on file' }
  const day = dayWithItsYear(partner.coiExpires, today)
  return daysUntil(partner.coiExpires, today) >= 0 ? { tone: 'green', words: `Insured to ${day}` } : { tone: 'red', words: `Insurance expired ${day}` }
}
