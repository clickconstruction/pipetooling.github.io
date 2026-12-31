export type BoardView = 'classic' | 'consolidated'

export function boardView(eligible: boolean, saved: string | null): BoardView {
  // New visitors and former Team board users share the Consolidated default.
  return !eligible || saved === 'classic' ? 'classic' : 'consolidated'
}
