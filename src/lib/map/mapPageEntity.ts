import type { SubmissionSectionKey } from '../bids/submissionSections'
import type { BidBoardMapDueTone, JobsMapSection } from './mapPageSections'

/**
 * One job, bid or estimate as the Map page places and lists it.
 * Its home is here, under `src/lib`, so the lowest layer can name it without reading the hook
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/hooks/useMapPageData.ts` exports it again.
 */

export type MapPageEntity = {
  kind: 'job' | 'bid' | 'estimate'
  id: string
  addressKey: string
  addressLabel: string
  lat: number | null
  lng: number | null
  tableLabel: string
  sublabel: string
  linkTo: string
  meta: string
  /** The Pipeline section (jobs only, v2.4802); null for a status off the pipeline. */
  jobSection?: JobsMapSection | null
  /** Billed and flagged for Collections (jobs only, v2.4802) — the pin wears the red ring. */
  inCollections?: boolean
  /** Bid Board section this bid falls in (bids only); same kernel as the board's buckets. */
  bidSection?: SubmissionSectionKey
  /** The Bid Board's due ring for an unsent bid (bids only, v2.4802). */
  bidDueTone?: BidBoardMapDueTone | null
  /** The bid's GC/Builder customer id (bids only) — drives /map?builder= focus (v2.1162). */
  bidCustomerId?: string
  /**
   * Bids by GC (v2.2164): per-GC section for bids sent to more than one GC — customer id → that GC's
   * packet outcome as a board section. Builder focus reads this first, then `bidSection`.
   */
  bidGcSections?: Record<string, SubmissionSectionKey>
}
