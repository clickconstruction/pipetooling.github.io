/**
 * Types `components/schedule/ScheduleDispatchGrid.tsx` draws from, at home under `src/lib` so a hook can name them without
 * reading a component (punch list #434). The component exports them again.
 */

export type ScheduleDispatchCardPlacementVariant = 'linked' | 'unlinked' | 'move'

export type ScheduleDispatchCardPlacementMode = { sourceBlockId: string; variant: ScheduleDispatchCardPlacementVariant }
