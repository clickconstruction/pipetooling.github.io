import type { CSSProperties, ReactNode } from 'react'
import type { RailRow } from '../../lib/people/deskRailAttention'
import { MORE_SWIPE_GREY, SWIPE_ACTION_WIDTH, isTwinEmail, needsYouCount, personInitial, phoneRowNote } from '../../lib/people/usersTabPhone'
import { useSwipeRow } from './useSwipeRow'
import type { UsersTabRowItem } from './UsersTabRow'
import { hasSupervisionSwitch } from '../../lib/people/supervision'
import type { PersonDeskSectionId } from '../../lib/people/personDeskSections'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

/** The hours count as the row has drawn it since v2.3185: a slate pill, never amber. */
const HOURS_PILL: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 3, borderRadius: 999, padding: '0 0.45rem', fontSize: '0.6875rem', fontWeight: 700, lineHeight: 1.6, background: 'var(--bg-muted)', color: 'var(--text-700)', whiteSpace: 'nowrap' }
/** A press at the row's end: as tall as the row, so a thumb has the row's own 46 px, and it draws only what it holds. */
const END_PRESS: CSSProperties = { alignSelf: 'stretch', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0 0.2rem', border: 'none', borderRadius: 0, background: 'none', fontFamily: 'inherit', cursor: 'pointer' }

/**
 * One person on the phone directory (v2.3185, owner picked "C3" from the
 * Users Directory mock-up): initial avatar with a status ring · name (+ the
 * account note under it) · the hours count and a "Needs you N" pill · ⋯.
 * Tapping the row opens the desk. A left swipe slides the row over a strip of
 * actions: **Desk**, **Imitate** (dev only, one tap, no confirm — the September 4
 * decision) and **More**. Only one row is open at a time; the parent owns which.
 * Vertical touches scroll as usual.
 *
 * Since punch list #522 the swipe is no longer the only way in. The row ends in a
 * ⋯ that opens the row's sheet (`UsersTabPhoneRowSheet`, which the parent draws):
 * call and email, each need, the active projects and the row's menu. More opens the
 * same sheet. The hours count is a press that opens the approvals queue on this
 * person, as a desk's hours cell does, and the pill opens the sheet. A viewer with
 * no desk opens the sheet with a tap on the row, where the tap did nothing before.
 */
export function UsersTabPhoneRow({
  item,
  rail,
  openDesk,
  openHours,
  imitate,
  imitating,
  onOpenMore,
  swipeOpen,
  onSwipeChange,
  below,
}: {
  item: UsersTabRowItem
  rail: RailRow
  /** Opens the Person Desk, at a section when one is named; undefined when the viewer can't. */
  openDesk?: (section?: PersonDeskSectionId) => void
  /** The approvals queue pinned to this account, as the desk row's hours cell opens it. */
  openHours?: () => void
  /** One-tap imitate; undefined unless the viewer is a dev looking at an account row. */
  imitate?: () => void
  imitating: boolean
  /** Opens the row's sheet: contact, needs, projects and the row's other actions (invite, edit, link, combine, archive…). */
  onOpenMore?: () => void
  swipeOpen: boolean
  onSwipeChange: (open: boolean) => void
  below?: ReactNode
}) {
  const isAccount = item.source === 'user'
  const actions: Array<{ key: string; label: string; background: string; onClick: () => void; disabled?: boolean }> = []
  if (openDesk) actions.push({ key: 'desk', label: 'Desk', background: '#3b82f6', onClick: () => openDesk() })
  if (imitate) actions.push({ key: 'imitate', label: imitating ? '…' : 'Imitate', background: '#7c3aed', onClick: imitate, disabled: imitating })
  // A literal grey like its neighbours' blue and violet: the muted text token turned `#9ca3af` in dark, 2.54:1 under the white word (v2.6068).
  if (onOpenMore) actions.push({ key: 'more', label: 'More', background: MORE_SWIPE_GREY, onClick: onOpenMore })
  const actionsWidth = SWIPE_ACTION_WIDTH * actions.length

  const swipe = useSwipeRow({ actionsWidth, swipeOpen, onSwipeChange, enabled: actions.length > 0 })
  const suppressClick = swipe.suppressClick
  function onRowClick() {
    if (suppressClick.current) return
    if (swipeOpen) {
      onSwipeChange(false)
      return
    }
    if (openDesk) openDesk()
    else onOpenMore?.()
  }
  /** A press at the row's end: never the tail of a drag, and it shuts an open strip as it acts. */
  const endPress = (run: () => void) => () => {
    if (suppressClick.current) return
    if (swipeOpen) onSwipeChange(false)
    run()
  }

  const ring = rail.attention === 'red' ? '#dc2626' : rail.attention === 'amber' ? '#f59e0b' : '#22c55e'
  const twin = isTwinEmail(item.email)
  const note = isAccount ? phoneRowNote(item.notes) : null
  const hours = rail.rowNeeds?.hoursWaiting ?? 0
  const hoursDoor = openHours ?? (openDesk ? () => openDesk('hours') : undefined)
  const needs = needsYouCount(rail.rowNeeds)
  const needsTone = rail.attention === 'red' ? { background: 'var(--bg-red-tint)', color: 'var(--text-red-600)', border: '1px solid #dc2626' } : { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', border: '1px solid #f59e0b' }
  const isDoor = Boolean(openDesk || onOpenMore || actions.length > 0)

  const avatar: CSSProperties = {
    width: 30,
    height: 30,
    borderRadius: '50%',
    flex: 'none',
    display: 'grid',
    placeItems: 'center',
    fontSize: '0.8rem',
    fontWeight: 700,
    color: 'var(--text-700)',
    background: isAccount ? 'var(--bg-muted)' : 'transparent',
    border: isAccount ? 'none' : '1.5px dashed var(--border-strong)',
    boxShadow: isAccount ? `0 0 0 2px var(--surface), 0 0 0 4px ${ring}` : 'none',
  }
  const hoursPill = (
    <span title={rail.rowNeeds?.hoursLine ?? undefined} style={HOURS_PILL}>
      ⏱ {hours}
    </span>
  )
  const needsPill = (
    <span title={rail.reasons.join(' · ')} style={{ display: 'inline-flex', alignItems: 'center', borderRadius: 999, padding: '0 0.45rem', fontSize: '0.6875rem', fontWeight: 700, lineHeight: 1.6, whiteSpace: 'nowrap', ...needsTone }}>
      Needs you {needs}
    </span>
  )

  return (
    <li data-testid="users-tab-phone-row" style={{ borderTop: '1px solid var(--border)', listStyle: 'none' }}>
      {/* The strip and the sliding row share one clipped box, so the tags panel under the row stays clear of the strip. */}
      <div style={{ position: 'relative', overflow: 'clip' }}>
      {actions.length > 0 ? (
        <div aria-hidden={!swipeOpen} style={{ position: 'absolute', top: 0, bottom: 0, right: 0, display: 'flex', width: actionsWidth }}>
          {actions.map((a) => (
            <button
              key={a.key}
              type="button"
              tabIndex={swipeOpen ? 0 : -1}
              disabled={a.disabled}
              onClick={(e) => {
                e.stopPropagation()
                a.onClick()
                onSwipeChange(false)
              }}
              aria-label={`${a.label} — ${item.name}`}
              style={{ width: SWIPE_ACTION_WIDTH, border: 'none', background: a.background, color: '#fff', fontWeight: 700, fontSize: '0.72rem', cursor: a.disabled ? 'wait' : 'pointer', fontFamily: 'inherit' }}
            >
              {a.label}
            </button>
          ))}
        </div>
      ) : null}
      {/* The slider takes the drag. The door and the presses at its end are side by side in it, so no press sits inside another. */}
      <div
        {...swipe.handlers}
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'stretch',
          gap: '0.35rem',
          padding: '0 0.3rem 0 0.75rem',
          minHeight: 46,
          boxSizing: 'border-box',
          background: 'var(--surface)',
          transform: `translateX(${swipe.offset}px)`,
          transition: swipe.dragging ? 'none' : 'transform 160ms ease-out',
          touchAction: 'pan-y',
          userSelect: 'none',
        }}
      >
        <div
          role={isDoor ? 'button' : undefined}
          tabIndex={isDoor ? 0 : undefined}
          aria-label={`${item.name}${actions.length > 0 ? ' — swipe left for actions' : ''}`}
          onClick={onRowClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onRowClick()
            } else if (e.key === 'ArrowLeft' && actions.length > 0) onSwipeChange(true)
            else if (e.key === 'ArrowRight') onSwipeChange(false)
          }}
          style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.5rem 0', cursor: openDesk || onOpenMore ? 'pointer' : 'default' }}
        >
          <span aria-hidden title={rail.reasons.join(' · ') || (isAccount ? 'Nothing needs you' : 'A roster row with no app account')} style={avatar}>
            {twin ? '🤖' : personInitial(item.name)}
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
            {note ? <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{note}</span> : null}
            {!isAccount ? <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)' }}>no login</span> : null}
            {isAccount && hasSupervisionSwitch(item.role) ? (
              <span style={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, color: item.needs_supervision === false ? 'var(--text-green-800)' : 'var(--text-amber-800)' }}>
                {item.needs_supervision === false ? 'can run a job' : 'needs supervision'}
              </span>
            ) : null}
          </span>
        </div>
        {hours > 0 ? (
          hoursDoor ? (
            <button type="button" data-users-phone-hours onClick={endPress(hoursDoor)} aria-label={`${item.name}: ${rail.rowNeeds?.hoursLine ?? `${hours} waiting for approval`}`} style={END_PRESS}>
              {hoursPill}
            </button>
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', flex: 'none' }}>{hoursPill}</span>
          )
        ) : null}
        {needs > 0 ? (
          onOpenMore ? (
            <button type="button" data-users-phone-needs onClick={endPress(onOpenMore)} aria-label={`Needs you ${needs}: ${item.name}`} style={END_PRESS}>
              {needsPill}
            </button>
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', flex: 'none' }}>{needsPill}</span>
          )
        ) : null}
        {onOpenMore ? (
          <button type="button" aria-haspopup="dialog" aria-label={`Actions for ${item.name}`} onClick={endPress(onOpenMore)} style={{ ...END_PRESS, minWidth: PHONE_PRESS_MIN_HEIGHT, color: 'var(--text-muted)', fontSize: '1.25rem', fontWeight: 700, lineHeight: 1 }}>
            ⋯
          </button>
        ) : (
          <span aria-hidden style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--text-muted)', padding: '0 0.45rem 0 2px' }}>›</span>
        )}
      </div>
      </div>
      {below}
    </li>
  )
}
