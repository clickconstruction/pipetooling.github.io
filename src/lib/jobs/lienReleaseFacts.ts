/**
 * What a release of record keeps of its way out the door (punch list #435, piece 5): that it was printed for the
 * notary, the day it was notarized, and the day its stamped copies were sent. All three live in the `fields` the
 * release row already saves (`job_lien_filings`, kind `release_of_record`), beside its link to its affidavit and the
 * county's own instrument number (`lienReleaseOfRecord.ts`). The county's day stays the row's `filed_at`. No migration.
 *
 * It also says which act a release is on (`releaseRunStage`), so `lienPayoff.ts` can read it without a circle.
 *
 * Pure; tested beside it. The writes are `lienReleaseRunIo.ts`, the readers `lienReleaseRun.ts` and `lienPayoff.ts`.
 */
import { calendarYmdInAppTzFromIso, ymdAddDays } from '../../utils/dateUtils'

/** Who pressed, and when. */
export type ReleaseBy = { by: string; name: string; at: string }

export type ReleaseFacts = {
  /** The run printed it for the notary: who and when. Null when it has not. */
  printed: ReleaseBy | null
  /** The day it was signed before a notary, or ''. */
  notarizedYmd: string
  /** The day the stamped copies were sent, with who recorded it. Null when they have not been. */
  copies: (ReleaseBy & { ymd: string }) | null
  /** A check behind this release came back, as Accounts Receivable's case marked it. Null with no mark. */
  moneyBack: ReleaseMoneyBackMark | null
}

/**
 * The mark a returned-check case leaves on a release (punch list #435, the returned check's mark): the day the
 * check came back, its number as the bank read it ('' when it read none), the case, and who pressed. The desk reads
 * it once the payment is off the job and the bank's own answer is gone (`payoffReturned.ts`, `releaseMarkHolds`).
 */
export type ReleaseMoneyBackMark = { ymd: string; check: string; caseId: string; by: string; at: string }

export const RELEASE_FACT_KEYS = { printed: 'printedForNotary', notarized: 'notarizedYmd', copies: 'copiesSent', moneyBack: 'moneyCameBack' } as const

const isYmd = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const asObject = (fields: unknown): Record<string, unknown> => (fields && typeof fields === 'object' && !Array.isArray(fields) ? { ...(fields as Record<string, unknown>) } : {})

function readBy(raw: unknown): ReleaseBy | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const at = text(r.at)
  return at ? { by: text(r.by), name: text(r.name), at } : null
}

/** The paper's own facts on a release row: the nine its print draws. */
export const RELEASE_PAPER_KEYS = ['county', 'claimantCompany', 'claimantPersonName', 'recordingNumber', 'filedDate', 'legalDescription', 'propertyAddress', 'ownerName', 'paymentDate'] as const
export type ReleasePaperKey = (typeof RELEASE_PAPER_KEYS)[number]

/** Where a row keeps its paper as it stood at its last print (finding 812, v2.9238). */
export const RELEASE_PRINTED_PAPER_KEY = 'printedPaper'

const paperOf = (f: Record<string, unknown>): Record<ReleasePaperKey, string> => Object.fromEntries(RELEASE_PAPER_KEYS.map((k) => [k, text(f[k])])) as Record<ReleasePaperKey, string>

/** The paper as it stood at its last print, or null when the row keeps none: no print, or a print marked before v2.9238. */
export function releasePrintedPaper(fields: unknown): Record<ReleasePaperKey, string> | null {
  const kept = asObject(fields)[RELEASE_PRINTED_PAPER_KEY]
  return kept && typeof kept === 'object' && !Array.isArray(kept) ? paperOf(kept as Record<string, unknown>) : null
}

/**
 * The paper's facts that changed since its last print, in the paper's order. Empty when it was not printed, when the
 * row keeps no copy of the print, or when nothing changed. A paper signed before a notary must be the one on the row.
 */
export function releasePaperChangedSincePrint(fields: unknown): ReleasePaperKey[] {
  const printed = releasePrintedPaper(fields)
  if (!printed) return []
  const now = paperOf(asObject(fields))
  return RELEASE_PAPER_KEYS.filter((k) => now[k] !== printed[k])
}

/** The three facts off a release row's `fields`. A broken one reads as not there. */
export function releaseFacts(fields: unknown): ReleaseFacts {
  const f = asObject(fields)
  const copiesBy = readBy(f[RELEASE_FACT_KEYS.copies])
  const copiesYmd = (f[RELEASE_FACT_KEYS.copies] as { ymd?: unknown } | null | undefined)?.ymd
  const notarized = f[RELEASE_FACT_KEYS.notarized]
  return {
    printed: readBy(f[RELEASE_FACT_KEYS.printed]),
    notarizedYmd: isYmd(notarized) ? notarized : '',
    copies: copiesBy && isYmd(copiesYmd) ? { ...copiesBy, ymd: copiesYmd } : null,
    moneyBack: readMark(f[RELEASE_FACT_KEYS.moneyBack]),
  }
}

function readMark(raw: unknown): ReleaseMoneyBackMark | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  return isYmd(r.ymd) ? { ymd: r.ymd, check: text(r.check), caseId: text(r.caseId), by: text(r.by), at: text(r.at) } : null
}

export type ReleaseFactsChange = {
  /** Null takes the print off. Left out, it is left alone. */
  printed?: ReleaseBy | null
  /** '' takes the day off. Left out, it is left alone. */
  notarizedYmd?: string
  /** Null takes the copies off. Left out, they are left alone. */
  copies?: (ReleaseBy & { ymd: string }) | null
  /** Null takes the mark off. Left out, it is left alone. */
  moneyBack?: ReleaseMoneyBackMark | null
}

/** The row's `fields` with the change in it and every other field kept: the paper's own fields are never touched. */
export function releaseFactsPatch(fields: unknown, change: ReleaseFactsChange): Record<string, unknown> {
  const out = asObject(fields)
  if (change.printed !== undefined) {
    // The print keeps the paper as it stood (v2.9238), for every screen that marks one: the tab, Payoffs and the run.
    if (change.printed) {
      out[RELEASE_FACT_KEYS.printed] = { by: change.printed.by, name: change.printed.name, at: change.printed.at }
      out[RELEASE_PRINTED_PAPER_KEY] = paperOf(out)
    } else {
      delete out[RELEASE_FACT_KEYS.printed]
      delete out[RELEASE_PRINTED_PAPER_KEY]
    }
  }
  if (change.notarizedYmd !== undefined) {
    const day = change.notarizedYmd.trim()
    if (isYmd(day)) out[RELEASE_FACT_KEYS.notarized] = day
    else delete out[RELEASE_FACT_KEYS.notarized]
  }
  if (change.copies !== undefined) {
    if (change.copies && isYmd(change.copies.ymd)) out[RELEASE_FACT_KEYS.copies] = { ymd: change.copies.ymd, by: change.copies.by, name: change.copies.name, at: change.copies.at }
    else delete out[RELEASE_FACT_KEYS.copies]
  }
  if (change.moneyBack !== undefined) {
    if (change.moneyBack && isYmd(change.moneyBack.ymd)) out[RELEASE_FACT_KEYS.moneyBack] = { ymd: change.moneyBack.ymd, check: change.moneyBack.check, caseId: change.moneyBack.caseId, by: change.moneyBack.by, at: change.moneyBack.at }
    else delete out[RELEASE_FACT_KEYS.moneyBack]
  }
  return out
}

/** The act a saved release is on: printed for the notary, notarized, recorded at the county, copies sent. */
export type ReleaseRunStage = 'print' | 'notary' | 'county' | 'copies'

/** How long after the county's day the copies are still asked for. */
export const RELEASE_COPIES_ASK_DAYS = 30

/**
 * The act a saved release is on, or null when nothing is left to do on it. A release the county recorded more than
 * thirty days ago with no copies on record is left alone: the fact is new, and an older release would otherwise
 * stand open for ever.
 */
export function releaseRunStage(release: { filed_at: string | null; fields: unknown }, todayYmd: string): ReleaseRunStage | null {
  const facts = releaseFacts(release.fields)
  if (release.filed_at) {
    if (facts.copies) return null
    return release.filed_at.slice(0, 10) >= ymdAddDays(todayYmd, -RELEASE_COPIES_ASK_DAYS) ? 'copies' : null
  }
  if (facts.notarizedYmd) return 'county'
  return facts.printed ? 'notary' : 'print'
}

/** A press as the row keeps it: who is signed in, and now. */
export function releaseByNow(who: { id: string; name: string }, atIso: string): ReleaseBy {
  return { by: who.id, name: who.name.trim(), at: atIso }
}

/** The company-calendar day a press was made. */
export function releaseByYmd(by: ReleaseBy): string {
  return calendarYmdInAppTzFromIso(by.at) || by.at.slice(0, 10)
}
