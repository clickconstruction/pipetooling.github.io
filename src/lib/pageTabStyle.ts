import type { CSSProperties } from 'react'
import { PHONE_PRESS_MIN_HEIGHT } from './phonePress'

/** Page tabs (Jobs / People pattern): the selected tab is a filled blue box with white bold
 * text; inactive tabs stay muted with no box (formerly pageUnderlineTabStyle's bottom accent).
 *
 * The clickable area is taller than the visible pill: part of the vertical padding lives in
 * a transparent border, and `backgroundClip: 'padding-box'` keeps the blue fill inside it —
 * so the hit target keeps the full 0.75rem-per-side height while the pill reads shorter.
 *
 * `phone` (finding 463): that height is 42 px with the page's type, two short of a thumb. A page that knows it is on
 * a phone passes it and the tab stands 44 px. At a desk nothing is added. */
export function pageTabStyle(active: boolean, phone = false): CSSProperties {
  return {
    ...(phone ? { minHeight: PHONE_PRESS_MIN_HEIGHT, boxSizing: 'border-box' as const } : null),
    // 6px border + 6px padding = the original 0.75rem (12px) per side, exactly.
    padding: '6px 1.5rem',
    borderTop: '6px solid transparent',
    borderBottom: '6px solid transparent',
    borderLeft: 'none',
    borderRight: 'none',
    // backgroundColor longhand, NOT the `background` shorthand: React re-applies only the
    // properties that changed on re-render, and setting the shorthand resets background-clip
    // to border-box — so the first tab click flooded the fill under the transparent borders
    // (full-height box) while the initially-rendered tab stayed a slim pill.
    backgroundColor: active ? '#2563eb' : 'transparent',
    backgroundClip: 'padding-box',
    borderRadius: 6,
    color: active ? 'white' : 'var(--text-muted)',
    fontWeight: active ? 700 : 400,
    cursor: 'pointer',
    flexShrink: 0,
  }
}

/** Second-row sub-tabs under a page tab (People, v2.2811): small pills. The selected pill is
 * filled with the strong text color and inverted; the others are outlined and muted. */
export function pageSubTabStyle(active: boolean): CSSProperties {
  return {
    font: 'inherit',
    fontSize: '0.8rem',
    fontWeight: active ? 700 : 500,
    lineHeight: 1.2,
    padding: '0.3rem 0.8rem',
    borderRadius: 999,
    border: `1px solid ${active ? 'var(--text-strong)' : 'var(--border-strong)'}`,
    backgroundColor: active ? 'var(--text-strong)' : 'transparent',
    color: active ? 'var(--surface)' : 'var(--text-700)',
    cursor: 'pointer',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  }
}

/**
 * The row a page's tabs stand in (finding 628). At a desk the row wraps, as it did. On a phone a wrapping row of
 * Documents' twelve tabs stood six rows deep, 290 points before the page's first press. There it is one row that
 * slides sideways, with no scrollbar drawn, and the page keeps its lit tab in view (`useLitPillInView`).
 */
export function pageTabRowStyle(phone: boolean): CSSProperties {
  return phone
    ? { display: 'flex', gap: '0.25rem', flexWrap: 'nowrap', overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', whiteSpace: 'nowrap' }
    : { display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }
}

/**
 * How much of the next tab stays in view beside the lit one in a sliding row of page tabs (finding 628's bench). A
 * page tab has 1.5rem of padding at each side, so the hook's usual 24 px showed only the neighbour's blank padding:
 * opened on a later tab, the row ended cleanly on the lit tab and nothing said more tabs lay to its right. This
 * shows the gap, the padding and about 36 px of the neighbour's name.
 */
export const PAGE_TAB_PEEK = 64
