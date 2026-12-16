/**
 * The look of a box with its label on the two pages of one signing (the owner's pick of 2026-12-01): the label
 * stands over its box on the left, and what the box is for is said in small words under the label. The page a signing
 * code opens and the signing page's name box share it, so a signer reads the two as one road.
 */
import type { CSSProperties } from 'react'

/** A box's label and its box, stacked, the label on the left. */
export const SIGNER_FIELD: CSSProperties = { display: 'grid', gap: '0.25rem', fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-strong)', textAlign: 'left' }
/** The box itself: a fingertip tall, typed at 16 px so a phone does not zoom. */
export const SIGNER_BOX: CSSProperties = { width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '0.5rem 0.65rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-base)', fontFamily: 'inherit', fontSize: '1rem', fontWeight: 400, textAlign: 'left' }
/** The small words that say what a box is for. */
export const SIGNER_HINT: CSSProperties = { margin: 0, fontSize: '0.8125rem', fontWeight: 400, color: 'var(--text-muted)' }
/** The press that turns a signer's page to the other language: a fingertip tall and wide, at the top right of the box. */
export const SIGNER_LANG_PRESS: CSSProperties = { minHeight: 44, minWidth: 44, padding: '0 0.75rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-link)', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer' }
