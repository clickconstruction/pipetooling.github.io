import type { CSSProperties, ReactNode } from 'react'
import { deskSectionDomId, type PersonDeskSectionId } from '../../lib/people/personDeskSections'
import { PERSON_DESK_LINK_PRESS_MARK } from '../../lib/people/personDeskPhone'

/** Spread on a link drawn as a button (`BTN` and its kin), so a phone stands it a fingertip tall (finding 583). */
export const DESK_LINK_PRESS = { [PERSON_DESK_LINK_PRESS_MARK]: '' } as const

/**
 * A pick box in a sheet's row never stands wider than its column (finding 662). A pick is as wide as its longest
 * choice, and as a flex item it will not shrink under that by itself, so at 375 px a long packet name pushed
 * **Add a packet…** 9 px past the row. With these the box takes the column's width and cuts the name inside itself.
 */
export const DESK_PICK_FITS: CSSProperties = { maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }

/** Shared chrome for Person Desk sections (v2.2701): one row grammar so every section reads the same. */

export const DESK_Z = 760
/** Editors opened from the Desk sit one rung above the drawer; confirms (1300) and popovers (1250) keep their rungs. */
export const DESK_EDITOR_Z = 1100

export const BTN: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  padding: '0.2rem 0.55rem',
  fontSize: '0.78125rem',
  fontWeight: 600,
  borderRadius: 4,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  border: '1px solid var(--border-strong)',
  background: 'var(--surface)',
  color: 'var(--text-700)',
  fontFamily: 'inherit',
}
export const BTN_BLUE: CSSProperties = { ...BTN, border: '1px solid #2563eb', background: '#2563eb', color: '#fff' }
export const BTN_GREEN: CSSProperties = { ...BTN, border: '1px solid #22c55e', background: 'var(--bg-green-tint)', color: 'var(--text-green-800)' }
export const BTN_AMBER: CSSProperties = { ...BTN, border: '1px solid #f59e0b', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' }
export const BTN_RED: CSSProperties = { ...BTN, border: '1px solid #dc2626', background: 'var(--bg-red-tint)', color: 'var(--text-red-600)' }
export const BTN_QUIET: CSSProperties = { ...BTN, border: '1px solid var(--border)', color: 'var(--text-muted)', fontWeight: 500 }

export function deskBtn(style: CSSProperties, disabled?: boolean): CSSProperties {
  return disabled ? { ...style, opacity: 0.55, cursor: 'not-allowed' } : style
}

const CHIP_BASE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.25rem',
  borderRadius: 999,
  padding: '0 0.5rem',
  fontSize: '0.71875rem',
  fontWeight: 700,
  lineHeight: 1.6,
  whiteSpace: 'nowrap',
  border: '1px solid transparent',
}
const CHIP_STYLES: Record<'amber' | 'green' | 'red' | 'gray' | 'blue' | 'purple', CSSProperties> = {
  amber: { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', borderColor: '#f59e0b' },
  green: { background: 'var(--bg-green-tint)', color: 'var(--text-green-800)', borderColor: '#22c55e' },
  red: { background: 'var(--bg-red-tint)', color: 'var(--text-red-600)', borderColor: '#dc2626' },
  gray: { background: 'var(--bg-muted)', color: 'var(--text-700)', borderColor: 'var(--border)' },
  blue: { background: 'var(--bg-blue-tint)', color: 'var(--text-blue-800)', borderColor: '#93c5fd' },
  purple: { background: '#f5f3ff', color: 'var(--text-violet-800)', borderColor: 'var(--border-violet)' },
}

/** A chip that holds words of any length, a paper's name say: it wraps inside its column and never widens it. */
const CHIP_WRAP: CSSProperties = { whiteSpace: 'normal', overflowWrap: 'anywhere', maxWidth: '100%', minWidth: 0, borderRadius: 10, textAlign: 'left' }

export function Chip({
  tone,
  children,
  title,
  wrap = false,
}: {
  tone: keyof typeof CHIP_STYLES
  children: ReactNode
  title?: string
  /** For words whose length the app does not set (finding 583: one long paper name slid a phone's whole sheet sideways). */
  wrap?: boolean
}) {
  return (
    <span style={{ ...CHIP_BASE, ...CHIP_STYLES[tone], ...(wrap ? CHIP_WRAP : {}) }} title={title} data-chip-wraps={wrap || undefined}>
      {children}
    </span>
  )
}

/** "dev only" / "pay roles" tag on a row the viewer cannot edit — visible so a controller sees the state and knows who to ask. */
export function LockTag({ label = 'dev only', title }: { label?: string; title?: string }) {
  return (
    <span
      title={title ?? `Only a ${label.replace(' only', '')} can change this. The value is shown so you know where it stands.`}
      style={{
        fontSize: '0.65625rem',
        fontWeight: 700,
        color: 'var(--text-muted)',
        border: '1px dashed var(--border-strong)',
        borderRadius: 3,
        padding: '0 0.35rem',
        whiteSpace: 'nowrap',
        lineHeight: 1.6,
      }}
    >
      {label}
    </span>
  )
}

export function DeskSection({
  title,
  who,
  whoTone = 'muted',
  children,
  wide,
  id,
}: {
  title: string
  who?: string
  whoTone?: 'muted' | 'dev'
  children: ReactNode
  wide?: boolean
  /** v2.2810: the section's anchor — doors and deep links scroll the Desk to it. */
  id?: PersonDeskSectionId
}) {
  return (
    <section
      id={id ? deskSectionDomId(id) : undefined}
      data-desk-section={id}
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 6,
        display: 'flex',
        flexDirection: 'column',
        gridColumn: wide ? '1 / -1' : undefined,
        minWidth: 0,
        scrollMarginTop: '0.5rem',
        transition: 'box-shadow 300ms',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.5rem 0.7rem',
          borderBottom: '1px solid var(--border)',
          fontWeight: 700,
          color: 'var(--text-strong)',
          fontSize: '0.8125rem',
        }}
      >
        {title}
        {who ? (
          <span style={{ marginLeft: 'auto', fontWeight: 500, fontSize: '0.6875rem', color: whoTone === 'dev' ? 'var(--text-red-600)' : 'var(--text-muted)' }}>{who}</span>
        ) : null}
      </div>
      {children}
    </section>
  )
}

export function DeskRow({
  label,
  children,
  actions,
  tone,
  stack = false,
}: {
  label: ReactNode
  children: ReactNode
  actions?: ReactNode
  tone?: 'gap' | 'locked'
  /** A row whose value is a block with a field of its own (Working hours): on a phone the label sits above it and the value takes the row's whole width. */
  stack?: boolean
}) {
  // v2.7015: label | (value, presses). The value and its presses share one wrapping line, so a row with
  // three presses drops them under the value instead of squeezing the value to one word a line.
  return (
    <div
      style={{
        display: 'grid',
        // A stacking row takes its columns from `.person-desk-row--stack`, which a phone width turns into one.
        ...(stack ? {} : { gridTemplateColumns: 'minmax(84px, 128px) minmax(0, 1fr)' }),
        gap: '0.4rem 0.7rem',
        alignItems: 'baseline',
        padding: '0.45rem 0.7rem',
        borderBottom: '1px solid var(--border)',
        fontSize: '0.8125rem',
        background: tone === 'gap' ? 'var(--bg-amber-tint)' : 'transparent',
      }}
      className={stack ? 'person-desk-row person-desk-row--stack' : 'person-desk-row'}
    >
      <span style={{ color: tone === 'gap' ? 'var(--text-amber-800)' : 'var(--text-muted)', fontWeight: tone === 'gap' ? 600 : 400 }}>{label}</span>
      <span className="person-desk-row-body">
        <span className="person-desk-row-value" style={{ color: tone === 'locked' ? 'var(--text-muted)' : 'var(--text-base)' }}>
          {children}
        </span>
        {actions ? <span className="person-desk-row-actions">{actions}</span> : null}
      </span>
    </div>
  )
}

/** `inset`: inside a section body that already pads its sides (the bio card), so the line sits on the same edge. */
export function DeskEmpty({ children, inset = false }: { children: ReactNode; inset?: boolean }) {
  return <div style={{ padding: inset ? '0.25rem 0' : '0.5rem 0.7rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{children}</div>
}

export function fmtDay(ymd: string): string {
  return new Date(`${ymd}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' }).replace(',', '')
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const a = parts[0]?.[0] ?? '?'
  const b = parts.length > 1 ? parts[parts.length - 1]![0] ?? '' : parts[0]?.[1] ?? ''
  return (a + b).toUpperCase()
}
