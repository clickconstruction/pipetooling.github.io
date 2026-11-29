/**
 * A billed job as the lien clock reads it, and what is on record for its clock: the property kind, the filing, the release and the notices.
 * Their home is here, under `src/lib`, so the lowest layer can name them without reading the hook
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/hooks/useBilledLienClocks.ts` exports them again.
 */

export type BilledLienClockJob = {
  id: string
  customer_address_id: string | null
  /** A GC on the job — the runway then asks whether the § 53.056 notice is recorded (v2.4096). */
  gc_customer_id: string | null
}

export type BilledLienClock = {
  /** '' | 'residential' | 'non_residential' from the linked property record; '' when none is linked. */
  propertyKind: string
  /** The live affidavit's filed date; null when none is on file. */
  filedYmd: string | null
  /** The day a copy of that affidavit was served on the owner and the GC (v2.7047); null while it is not, or when none is on file. */
  servedYmd?: string | null
  /** The last day to serve that copy as the filing holds it (§ 53.055); null when the filing has none written. */
  serveDueYmd?: string | null
  /** A live release of record; null when none. */
  releasedYmd: string | null
  /** 'YYYY-MM' months the job's live § 53.056 notices say they cover (sub jobs; empty otherwise). */
  noticedMonths: string[]
  /** A live § 53.056 notice exists on the job, whatever months it lists. */
  noticeOnFile: boolean
  /** 'YYYY-MM' months on a § 53.056 notice printed and in the mail whose mailing is not recorded yet (v2.5522): the desk's In the mail pile. */
  mailedMonths: string[]
  /** 'YYYY-MM' months with approved hours on a sub job (v2.4308) — a notice is owed for each; [] on a direct job; null when the read failed (the runway then counts the last month alone). */
  workMonths: string[] | null
}
