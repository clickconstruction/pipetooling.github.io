/** What is typed in the plan tools' box and which of their folds are open (`BidPlanTools`). */
export type PlanToolsPlace = { q: string; index: boolean; schedules: boolean; notes: boolean }

export const emptyPlanToolsPlace: PlanToolsPlace = { q: '', index: false, schedules: false, notes: false }
