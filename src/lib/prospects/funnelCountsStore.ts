/**
 * The funnels' counts, held once for the Prospects page (punch list #450). Overview reads them and so does the step
 * row over a funnel's tabs, so one read serves both and a step row never waits on a count Overview just read.
 *
 * A small store outside React: four parts, one for each door (`funnelOverviewIo.ts`), each read by itself. A part
 * keeps its last counts while it is read again, so a number never blinks away. The counts are one person's under
 * their own row policies, so a different signed-in person starts the store empty. Nothing here writes.
 */
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../offlineRecoveryState'
import type { OverviewCounts, OverviewPart } from './funnelOverview'
import { loadDeckCounts, loadHiringCounts, loadPermitBandCounts, loadPermitCounts, loadRollCounts } from './funnelOverviewIo'
import { ensurePermitSheet, getPermitSheet } from '../research/permitSheetStore'
import { todayYmdInAppTz } from '../../utils/dateUtils'

export type FunnelPartState = { reading: boolean; failure: OfflineRecoveryLastError | null }

export type FunnelCountsSnapshot = {
  counts: OverviewCounts
  parts: Record<OverviewPart, FunnelPartState>
  /** When each part last answered, in ms. Zero when it never has. */
  readAt: Record<OverviewPart, number>
}

export type FunnelReader = { userId: string; hideZz: boolean }

export const FUNNEL_PARTS: readonly OverviewPart[] = ['permits', 'deck', 'roll', 'hiring']

const idle: FunnelPartState = { reading: false, failure: null }
const empty = (): FunnelCountsSnapshot => ({
  counts: { permits: null, bands: null, deck: null, subs: null, week: null, roll: null, hiring: null },
  parts: { permits: idle, deck: idle, roll: idle, hiring: idle },
  readAt: { permits: 0, deck: 0, roll: 0, hiring: 0 },
})

let snapshot = empty()
let owner: string | null = null
const runs: Record<OverviewPart, number> = { permits: 0, deck: 0, roll: 0, hiring: 0 }
const listeners = new Set<() => void>()
/** The bands' own read: not a part, since only Overview asks for it and a step row never waits on it. */
let bandsRun = 0
let bandsReading = false

function set(next: FunnelCountsSnapshot): void {
  snapshot = next
  for (const listener of listeners) listener()
}

export function subscribeFunnelCounts(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const getFunnelCounts = (): FunnelCountsSnapshot => snapshot

/** Forget everything: a test's clean start, and a different person signing in. */
export function resetFunnelCounts(): void {
  owner = null
  for (const part of FUNNEL_PARTS) runs[part] += 1
  bandsRun += 1
  bandsReading = false
  set(empty())
}

/** True when a part is held: its counts are there to draw, read now or a moment ago. */
export function funnelPartHeld(s: FunnelCountsSnapshot, part: OverviewPart): boolean {
  return part === 'permits' ? s.counts.permits != null : part === 'deck' ? s.counts.deck != null : part === 'roll' ? s.counts.roll != null : s.counts.hiring != null
}

/** Read one part now. An answer that comes back after a newer read of the part began, or after a reset, is dropped. */
export async function readFunnelPart(part: OverviewPart, reader: FunnelReader): Promise<void> {
  if (owner !== reader.userId) {
    resetFunnelCounts()
    owner = reader.userId
  }
  const run = ++runs[part]
  set({ ...snapshot, parts: { ...snapshot.parts, [part]: { reading: true, failure: null } } })
  try {
    let patch: Partial<OverviewCounts>
    if (part === 'permits') patch = { permits: await loadPermitCounts() }
    else if (part === 'deck') patch = await loadDeckCounts({ hideZz: reader.hideZz, nowMs: Date.now() })
    else if (part === 'roll') patch = { roll: await loadRollCounts() }
    else patch = { hiring: await loadHiringCounts() }
    if (runs[part] !== run) return
    set({ counts: { ...snapshot.counts, ...patch }, parts: { ...snapshot.parts, [part]: idle }, readAt: { ...snapshot.readAt, [part]: Date.now() } })
  } catch (e) {
    if (runs[part] !== run) return
    set({ ...snapshot, parts: { ...snapshot.parts, [part]: { reading: false, failure: recoveryFailureFromError(e, 'This part of Prospects could not be read.') } } })
  }
}

/**
 * Read the skim's wait by band (punch list #464). It is the heaviest read on the page, the waiting rows of every
 * city, so it runs by itself after the counts and never twice at once. It fails soft: with no answer the Identify
 * box says the one count it always said. The last answer stays on screen while it is read again.
 */
export async function readFunnelBands(reader: FunnelReader): Promise<void> {
  if (owner !== reader.userId) {
    resetFunnelCounts()
    owner = reader.userId
  }
  if (bandsReading) return
  bandsReading = true
  const run = ++bandsRun
  try {
    // The sheet as the office has changed it. A sheet that cannot be read is today's rules.
    await ensurePermitSheet(reader.userId)
    const bands = await loadPermitBandCounts(todayYmdInAppTz(), getPermitSheet().sheet)
    if (bandsRun !== run) return
    set({ ...snapshot, counts: { ...snapshot.counts, bands } })
  } catch {
    if (bandsRun !== run) return
    set({ ...snapshot, counts: { ...snapshot.counts, bands: null } })
  } finally {
    if (bandsRun === run) bandsReading = false
  }
}

/** How long a step row trusts a part before it reads it again. Overview always reads. */
export const FUNNEL_COUNTS_FRESH_MS = 5 * 60_000

/** Read a part unless it answered a moment ago or is being read now. */
export function ensureFunnelPart(part: OverviewPart, reader: FunnelReader, nowMs: number = Date.now()): void {
  const mine = owner === reader.userId
  if (mine && snapshot.parts[part].reading) return
  if (mine && snapshot.readAt[part] > 0 && nowMs - snapshot.readAt[part] < FUNNEL_COUNTS_FRESH_MS) return
  void readFunnelPart(part, reader)
}

/**
 * The parts as a screen draws them: a part with nothing held yet and no failure reads as on its way, so no step
 * ever draws a count the store does not hold.
 */
export function shownFunnelParts(s: FunnelCountsSnapshot): Record<OverviewPart, FunnelPartState> {
  const out = { ...s.parts }
  for (const part of FUNNEL_PARTS) {
    if (funnelPartHeld(s, part)) out[part] = { reading: false, failure: s.parts[part].failure }
    else if (!out[part].failure) out[part] = { reading: true, failure: null }
  }
  return out
}
