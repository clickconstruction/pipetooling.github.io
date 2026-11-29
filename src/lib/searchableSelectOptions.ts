import type { CSSProperties, ReactNode } from 'react'

/**
 * The rows a `SearchableSelect` lists, and the two questions asked of one.
 *
 * Their home is here, under `src/lib`, so a kernel that builds a list of options can name them without reading
 * the component (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/SearchableSelect.tsx` exports them again, so a component or a page may read them from either.
 */

/** Selectable row (value/label). */
export type SearchableSelectSelectableOption = {
  value: string
  /** Plain text for search filtering and accessible name; required even when `labelContent` is set. */
  label: string
  /** When set, shown in the list and closed trigger instead of `label` (search still uses `label`). */
  labelContent?: ReactNode
  /**
   * When set, the closed trigger shows this instead of `labelContent` (v2.3383) — for
   * list rows too tall for the trigger (e.g. the AR billed-line two-line row).
   */
  triggerContent?: ReactNode
  /** Extra styles for this option's list row; the highlighted row keeps its own background. */
  optionStyle?: CSSProperties
}

/** Non-interactive divider between option groups (e.g. Schedule assignee sections). */
export type SearchableSelectSeparatorOption = { kind: 'separator'; id: string; label?: string }

export type SearchableSelectOption = SearchableSelectSelectableOption | SearchableSelectSeparatorOption

export function isSelectableOption(o: SearchableSelectOption): o is SearchableSelectSelectableOption {
  return 'value' in o && 'label' in o
}

export function isSeparatorOption(o: SearchableSelectOption): o is SearchableSelectSeparatorOption {
  return 'kind' in o && o.kind === 'separator'
}
