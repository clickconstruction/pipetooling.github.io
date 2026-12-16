/**
 * The job's pair beside the bid's on the Bid Board (punch list #306, PR 6; the owner, 2026-11-10: keep the bid's and
 * the job's icons apart, lettered B and J, and let estimators see the job's photos). Once a bid has a job the Links
 * column draws a J camera and a J folder after the bid's own B pair. Until then the two slots stand empty, so every
 * icon keeps its place down the column.
 *
 * The job's four facts come from `bid_board_job_doors` (migration 20261129052954), which answers only for a bid the
 * caller reads. An estimator and a primary read no job row, so the board's older job index does not serve them.
 *
 * The job is named by the number the app prints for it: its HCP number, or its Click number when it has none
 * (`effectiveJobLedgerNumber`, as the won block's own read does). Findings 501 and 502, a walk of 2026-11-29: a job
 * numbered by Click read *the job* in both titles, and a bid with two jobs drew one pair that did not say whose. The
 * function answers `click_number` since migration 20261129155812. A database from before it leaves the column out,
 * and the title falls back as it did.
 *
 * Pure. The read is `bidBoardJobDoorsIo.ts`.
 */
import { effectiveJobLedgerNumber } from '../ledgerDisplayPrefixes'

/** The job a bid became, as the board needs it. */
export interface BidJobDoor {
  jobId: string
  /** The job's number as the app prints it: HCP, else Click. '' when it has neither. */
  hcpNumber: string
  /** The job's Drive folder, or null when it has none yet. */
  driveLink: string | null
  /** How many photos the app holds for the job. */
  photoCount: number
}

/** A row of `bid_board_job_doors`. */
export interface BidJobDoorRow {
  bid_id: string | null
  job_id: string | null
  hcp_number: string | null
  drive_link: string | null
  photo_count: number | null
  /** The job's Click number. Absent on a read from before migration 20261129155812. */
  click_number?: string | null
}

/** The doors by the bid they belong to. A row with no bid or no job is left out. */
export function indexJobDoors(rows: ReadonlyArray<BidJobDoorRow>): Map<string, BidJobDoor> {
  const out = new Map<string, BidJobDoor>()
  for (const r of rows) {
    if (!r.bid_id || !r.job_id) continue
    const link = (r.drive_link ?? '').trim()
    out.set(r.bid_id, { jobId: r.job_id, hcpNumber: effectiveJobLedgerNumber(r.hcp_number, r.click_number ?? null), driveLink: link || null, photoCount: Math.max(0, Math.trunc(Number(r.photo_count ?? 0)) || 0) })
  }
  return out
}

/** The letters the two pairs wear. */
export const BID_PAIR_LETTER = 'B'
export const JOB_PAIR_LETTER = 'J'

/** How many slots the job's pair takes in the Links column: its camera and its folder. */
export const JOB_PAIR_SLOTS = 2

/** The job as people read it in a title: *job J1234*, or *the job* with no number. */
export function jobDoorName(hcpNumber: string): string {
  const raw = hcpNumber.trim().replace(/^[jJ]\s*/, '')
  return raw ? `job J${raw}` : 'the job'
}

/** The J camera: blue with its count when the job has photos, grey when it has none. Both open the job's photos. */
export interface JobCameraSlot {
  state: 'blue' | 'grey'
  /** The count beside the camera, or null at none. */
  count: string | null
  title: string
}

export function jobCameraSlot(door: BidJobDoor): JobCameraSlot {
  const n = door.photoCount
  const name = jobDoorName(door.hcpNumber)
  if (n <= 0) return { state: 'grey', count: null, title: `Job photos: none yet on ${name}` }
  return { state: 'blue', count: String(n), title: `Job photos: ${n} ${n === 1 ? 'photo' : 'photos'} on ${name}` }
}

/** The J folder: a link out when the job has a Drive folder, and a grey mark that says so when it has none. */
export interface JobFolderSlot {
  href: string | null
  title: string
}

export function jobFolderSlot(door: BidJobDoor): JobFolderSlot {
  const name = jobDoorName(door.hcpNumber)
  return door.driveLink ? { href: door.driveLink, title: `Job folder: ${name}` } : { href: null, title: `Job folder: ${name} has no Drive folder yet` }
}

/**
 * Whether a press that landed from the phone's queue is a job's photos (finding 1071): the board then reads the doors
 * again, so the J camera counts the photos an Add press kept with no signal. Any job's photos count, since the read is
 * one call for the page.
 */
export function landedJobPhotos(detail: { kind?: unknown } | null | undefined): boolean {
  return detail?.kind === 'job-photos'
}
