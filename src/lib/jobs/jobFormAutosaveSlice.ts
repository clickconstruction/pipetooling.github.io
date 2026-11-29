/**
 * The types of the job form's autosave slice (`src/hooks/useJobFormAutosaveSlice.ts`), at home under `src/lib` so
 * any hook can name them (punch list #434). The hook exports them again.
 */
import type { CloseFlushOutcome } from './jobFormCloseFlush'

export type AutosaveSliceStatus = 'idle' | 'saving' | 'saved' | 'error'

export interface JobFormAutosaveSlice {
  status: AutosaveSliceStatus
  /** True when the slice JSON differs from the last persisted baseline. */
  isDirty: () => boolean
  /** True while a save is in flight. */
  isRunning: () => boolean
  /**
   * Dirty AND currently allowed to save. A dirty-but-disabled slice (e.g.
   * identity with a required field blank) is deliberately NOT flushed — an
   * invalid state must never persist; those edits drop on close, exactly as
   * every pre-autosave close discarded them.
   */
  needsFlush: () => boolean
  /** Cancel any pending debounce and, if dirty and enabled, save NOW. */
  flush: () => Promise<void>
  /**
   * Close-guard flush: wait out any in-flight run, then save-and-recheck
   * until clean or failed. Caller wraps in withOperationTimeout.
   */
  flushForClose: () => Promise<CloseFlushOutcome>
  /**
   * Refresh the baseline after an external write persisted this slice, and
   * drop the debounce those rows started — what is on screen is what is saved.
   */
  markSavedNow: () => void
  /** Drop the baseline — job deleted or closing without saving. */
  clearBaseline: () => void
  /** Cancel a pending debounce without saving (an explicit full save supersedes it). */
  cancelPending: () => void
}
