import type { CSSProperties } from 'react'

/**
 * People → Pay → Overhead: the look of an amount that opens its breakdown, in the day table. It reads as a link.
 * On a phone it is a thumb's press, 44 px wide as well as 44 px tall: a short amount such as $0.00 stood 33 px
 * wide (punch list #520). A computer's keeps the size of its words.
 */
const DESK: CSSProperties = {
  border: 'none',
  background: 'none',
  cursor: 'pointer',
  color: 'var(--text-link)',
  textDecoration: 'underline',
  padding: 0,
  font: 'inherit',
  textAlign: 'center',
}

const PHONE: CSSProperties = { ...DESK, minWidth: 44, minHeight: 44 }

export function overheadValuePressStyle(narrow: boolean): CSSProperties {
  return narrow ? PHONE : DESK
}
