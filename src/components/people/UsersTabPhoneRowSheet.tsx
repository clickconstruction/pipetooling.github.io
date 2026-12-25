import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PhoneSheet } from '../PhoneSheet'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { telHrefFor } from '../../lib/phoneContact'
import type { PersonDeskSectionId } from '../../lib/people/personDeskSections'
import type { RowNeeds } from '../../lib/people/rowNeeds'
import { emptyWords } from '../../lib/emptyWords'
import { EmptyState } from '../EmptyState'
import { SubjectIcon } from './UsersTabStatusColumn'
import type { UsersTabRowMenuAction } from './UsersTabRow'

/** Under the windows a press here opens (the workday window is 1100), like the Pay lens's sheet. */
const Z_ROW_SHEET = 1050

const HEAD: CSSProperties = { margin: '0.9rem 0 0.15rem', fontSize: '0.72rem', letterSpacing: '0.06em', textTransform: 'uppercase', fontWeight: 700, color: 'var(--text-muted)' }
/** One line of the sheet that is a press from edge to edge: a call, an email, a project, an action. */
const LINE_PRESS: CSSProperties = { display: 'flex', alignItems: 'center', gap: '0.6rem', width: '100%', minHeight: PHONE_PRESS_MIN_HEIGHT, boxSizing: 'border-box', padding: '0.35rem 0', border: 'none', borderTop: '1px solid var(--border)', borderRadius: 0, background: 'none', color: 'var(--text-base)', fontFamily: 'inherit', fontSize: '0.9375rem', textAlign: 'left', textDecoration: 'none', cursor: 'pointer' }
const LABEL: CSSProperties = { flex: 'none', width: '3.5rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }
const VALUE: CSSProperties = { flex: 1, minWidth: 0, fontWeight: 600, color: 'var(--text-link)', overflowWrap: 'anywhere' }
const DOOR: CSSProperties = { flex: 'none', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0 0.75rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-link)', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }
const CHEVRON = (
  <span aria-hidden style={{ flex: 'none', color: 'var(--text-muted)', fontSize: '1.1rem', lineHeight: 1 }}>
    ›
  </span>
)

function NeedLine({ icon, children, door }: { icon: ReactNode; children: ReactNode; door?: { label: string; onPress: () => void } }) {
  return (
    <div data-users-row-sheet-need style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0.25rem 0', borderTop: '1px solid var(--border)' }}>
      <span style={{ flex: 'none', display: 'inline-flex' }}>{icon}</span>
      <span style={{ flex: 1, minWidth: 0, fontSize: '0.875rem' }}>{children}</span>
      {door ? (
        <button type="button" onClick={door.onPress} style={DOOR}>
          {door.label} ›
        </button>
      ) : null}
    </div>
  )
}

/**
 * What a phone's row on People → Users holds behind its ⋯ (punch list #522): the lines a desk's row draws beside
 * the name and a phone's row has no room for. From the top: call and email, the hours waiting and each need with
 * the press that clears it, the person's active projects, then the row's own menu, Imitate with it for a dev. The
 * swipe's More opens the same sheet. Every press closes the sheet before it acts, so the window it opens stands alone.
 * The Away rows use it for their three presses alone.
 */
export function UsersTabPhoneRowSheet({
  name,
  email,
  phone,
  rowNeeds,
  openHours,
  openDesk,
  activeProjects = [],
  actions,
  createdBy,
  onClose,
}: {
  name: string
  email?: string | null
  phone?: string | null
  rowNeeds?: RowNeeds
  /** The approvals queue pinned to this person; without it the hours line opens the desk's Hours. */
  openHours?: () => void
  /** Opens the Person Desk at a section; undefined when the viewer cannot open the desk. */
  openDesk?: (section: PersonDeskSectionId) => void
  activeProjects?: ReadonlyArray<{ id: string; name: string }>
  actions: readonly UsersTabRowMenuAction[]
  /** "Created by Malachi" for a roster row someone else owns. */
  createdBy?: string | null
  onClose: () => void
}) {
  const act = (run: () => void) => () => {
    onClose()
    run()
  }
  const hoursWaiting = rowNeeds?.hoursWaiting ?? 0
  const hoursDoor = openHours ? { label: 'Approve', onPress: act(openHours) } : openDesk ? { label: 'Open hours', onPress: act(() => openDesk('hours')) } : undefined
  const needs = rowNeeds ? [...rowNeeds.needs.filter((n) => n.tone !== 'fact'), ...rowNeeds.needs.filter((n) => n.tone === 'fact')] : []
  const bare = !phone && !email && hoursWaiting === 0 && needs.length === 0 && activeProjects.length === 0 && actions.length === 0
  return (
    <PhoneSheet label={`More for ${name}`} title={name} zIndex={Z_ROW_SHEET} dataAttrs={{ 'data-users-row-sheet': name }} onClose={onClose}>
      <div style={{ overflowY: 'auto', padding: '0 1rem 1.25rem' }}>
        {bare ? <EmptyState compact main={emptyWords({ kind: 'waiting', who: name }).main} /> : null}
        {phone || email ? (
          <div data-users-row-sheet-contact style={{ borderBottom: '1px solid var(--border)' }}>
            {phone ? (
              <a href={telHrefFor(phone)} style={{ ...LINE_PRESS, borderTop: 'none' }}>
                <span style={LABEL}>Call</span>
                <span style={VALUE}>{phone}</span>
              </a>
            ) : null}
            {email ? (
              <a href={`mailto:${email}`} style={phone ? LINE_PRESS : { ...LINE_PRESS, borderTop: 'none' }}>
                <span style={LABEL}>Email</span>
                <span style={VALUE}>{email}</span>
              </a>
            ) : null}
          </div>
        ) : null}

        {hoursWaiting > 0 || needs.length > 0 ? (
          <section aria-label={`What needs you for ${name}`}>
            <h3 style={HEAD}>Needs you</h3>
            {hoursWaiting > 0 ? (
              <NeedLine icon={<span style={{ display: 'inline-flex', color: 'var(--text-700)' }}><SubjectIcon subject="hours" /></span>} door={hoursDoor}>
                <strong style={{ color: 'var(--text-strong)' }}>Hours</strong>
                <span style={{ color: 'var(--text-muted)' }}> — {rowNeeds?.hoursLine ?? `${hoursWaiting} waiting for approval`}</span>
              </NeedLine>
            ) : null}
            {needs.map((n) => (
              <NeedLine
                key={n.key}
                icon={
                  <span style={{ display: 'inline-flex', color: n.tone === 'red' ? 'var(--text-red-600)' : n.tone === 'amber' ? 'var(--text-amber-800)' : 'var(--text-muted)' }}>
                    <SubjectIcon subject={n.key === 'training' ? 'training' : n.subject} />
                  </span>
                }
                door={openDesk ? { label: n.verb, onPress: act(() => openDesk(n.door)) } : undefined}
              >
                <strong style={{ color: 'var(--text-strong)' }}>{n.subject === 'paperwork' ? 'Paperwork' : 'Account'}</strong>
                <span style={{ color: 'var(--text-muted)' }}> — {n.long}</span>
              </NeedLine>
            ))}
          </section>
        ) : null}

        {activeProjects.length > 0 ? (
          <section aria-label={`Active projects for ${name}`}>
            <h3 style={HEAD}>Active projects</h3>
            {activeProjects.map((p) => (
              <Link key={p.id} to={`/workflows/${p.id}`} onClick={onClose} style={LINE_PRESS}>
                <span style={{ ...VALUE, fontWeight: 500 }}>{p.name}</span>
                {CHEVRON}
              </Link>
            ))}
          </section>
        ) : null}

        {actions.length > 0 ? (
          <div role="menu" aria-label={`Actions for ${name}`} style={{ marginTop: '0.9rem', borderBottom: '1px solid var(--border)' }}>
            {actions.map((m) => (
              <button key={m.key} type="button" role="menuitem" disabled={m.disabled} onClick={act(m.onClick)} style={{ ...LINE_PRESS, color: m.danger ? 'var(--text-red-700)' : 'var(--text-base)', opacity: m.disabled ? 0.55 : 1, cursor: m.disabled ? 'not-allowed' : 'pointer' }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600 }}>{m.label}</span>
                  {/* A desk reads these words on a hover, and a phone has none. */}
                  {m.title ? <span style={{ display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{m.title}</span> : null}
                </span>
              </button>
            ))}
          </div>
        ) : null}
        {createdBy ? <p style={{ margin: '0.6rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Created by {createdBy}</p> : null}
      </div>
    </PhoneSheet>
  )
}
