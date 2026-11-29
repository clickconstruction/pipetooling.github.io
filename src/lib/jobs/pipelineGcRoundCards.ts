/**
 * A type `components/jobs/PipelineMoneyOpportunities.tsx` draws from, at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */

export type PipelineGcRoundCards = {
  held: { count: number; total: number } | null
  /** `late` = how many of them broke a pay-by promise. */
  ready: { count: number; total: number; late?: number } | null
} | null
