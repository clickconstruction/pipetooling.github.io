/**
 * A type `components/clock-sessions/AssignSessionJobPopover.tsx` draws from, at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */
import type { UnifiedSearchResult } from '../../utils/unifiedJobBidSearch'

/** After a successful assign or clear; `selection: null` means job/bid cleared. */
export type AssignSessionJobSavedPatch = {
  sessionId: string
  selection: UnifiedSearchResult | null
}
