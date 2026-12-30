export type BoardView = 'classic' | 'team' | 'consolidated'

export function boardView(eligible: boolean, saved: string | null): BoardView {
  if (!eligible) return 'classic'
  return saved === 'classic' || saved === 'consolidated' ? saved : 'team'
}
