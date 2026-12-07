/**
 * What a permit of kind plumbing is, by the city's own type. The one home of the rule: the browser reads it through
 * `src/lib/research/bidSite.ts`, and `permit-pull` reads it here for the Scoreboard's row of the month
 * (`scoreboardMonth.ts`, punch list #466 step 4). No I/O.
 */

export type PlumbingType = 'general' | 'gas' | 'irrigation' | 'sewer' | 'other'

/**
 * A feed files irrigation, gas and sewer under plumbing. Only a general plumbing permit says a
 * plumber has the building's work. San Antonio names each type ("Plumbing General Permit");
 * the other cities have one plumbing type with no qualifier ("Plumbing Permit", "Plumbing",
 * "Commercial Plumbing"), and their pull already leaves the irrigation and fire-line ones out:
 * a plumbing type with no qualifier is the building's plumbing.
 *
 * The skim, the ledger, Builders and Market read by the same rule in SQL: `permit_is_building_plumbing`
 * (migration `20261122230500`, v2.8295) is true exactly where this answers 'general'. The two are copies.
 * `bidSite.test.ts` and the bed `permit-skim` hold the same list of types, so change both together.
 */
export function plumbingTypeOf(permitType: string | null | undefined): PlumbingType | null {
  const t = (permitType ?? '').toLowerCase()
  if (!/\bplumbing\b/.test(t)) return null
  if (t.includes('irrigation')) return 'irrigation'
  if (t.includes('gas')) return 'gas'
  if (t.includes('sewer')) return 'sewer'
  if (t.includes('general')) return 'general'
  const qualifiers = (t.match(/[a-z]+/g) ?? []).filter((w) => !['plumbing', 'permit', 'commercial', 'residential'].includes(w))
  return qualifiers.length === 0 ? 'general' : 'other'
}
