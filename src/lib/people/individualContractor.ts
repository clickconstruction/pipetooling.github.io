/**
 * **Individual contractor**, the tick on a sub's People file (punch list #457, call A, Taunya's pick of 2026-12-01:
 * *one tick on a sub's People file, off by default*).
 *
 * Nothing kept whether a sub is one person working for themselves or a worker of a sub that is a company. The tick
 * keeps it, as `people.individual_contractor`. Nothing reads it yet: the secrecy gate asks as it did, and reading the
 * tick there is its own change.
 *
 * A save names the column only when the tick changed. So a save of any other People file, and a save that leaves the
 * tick alone, writes what it always wrote.
 */

export const INDIVIDUAL_CONTRACTOR_WORDS = {
  label: 'Individual contractor',
  /** Under the tick: what it means, in one sentence. */
  hint: 'Tick this when the sub is one person working for themselves, not a worker of a company.',
} as const

/** The tick is offered on a sub's People file and on no other. */
export function canBeIndividualContractor(kind: string | null | undefined): boolean {
  return kind === 'sub'
}

/** What a People file holds of it: true only where the column says so. */
export function isIndividualContractor(person: { kind?: string | null; individual_contractor?: boolean | null } | null | undefined): boolean {
  return canBeIndividualContractor(person?.kind) && person?.individual_contractor === true
}

/**
 * What a save writes of the tick: the column when it changed, and nothing when it did not. A file that is not a
 * sub's never holds the tick, so one that held it loses it.
 */
export function individualContractorPatch(kind: string | null | undefined, ticked: boolean, before: boolean | null | undefined): { individual_contractor?: boolean } {
  const next = canBeIndividualContractor(kind) && ticked
  return next === (before === true) ? {} : { individual_contractor: next }
}
