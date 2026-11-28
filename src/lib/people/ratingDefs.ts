/**
 * The three rating dimensions of a candidate's review and a team member's (`ratingDimensions.tsx` draws their
 * sliders). Their home is here, under `src/lib`, so the review kernels can read them without the component
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/prospects/ratingDimensions.tsx` exports them again.
 */

/** The three candidate rating dimensions (Edit modal sliders + card bars). */
export const RATING_DEFS = [
  { key: 'rating_ability', short: 'Ability', label: 'Evidence of Exceptional Ability (Talent / Problem-Solving)', color: 'var(--text-blue-500)' },
  { key: 'rating_drive', short: 'Drive', label: 'Drive / Work Ethic / Intrinsic Motivation', color: '#f59e0b' },
  { key: 'rating_integrity', short: 'Integrity', label: 'Trustworthiness / Goodness of Heart / Integrity', color: '#16a34a' },
] as const
export type RatingKey = (typeof RATING_DEFS)[number]['key']

export type RatingValues = Record<RatingKey, number | null>
