/**
 * The Pay calendar's label and field looks, shared by its window, its fields and the estimator's part of a job draft.
 * A field's height and type size are not here: `.payCalField` in `index.css` holds them, 36 px and 0.9rem at a desk
 * and 44 px and 16 px for a thumb (punch list #341), and an inline size would win over that rule.
 */
export const payCalendarLabelStyle = { display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-700)', margin: '0.8rem 0 4px' } as const
export const payCalendarFieldStyle = { padding: '0.45rem 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'inherit', fontWeight: 400 } as const
