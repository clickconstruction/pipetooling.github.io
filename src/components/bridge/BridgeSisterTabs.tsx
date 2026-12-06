import { Fragment, type CSSProperties } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import type { UserRole } from '../../hooks/useAuth'
import { useIsMobile } from '../../hooks/useIsMobile'
import { SISTER_TABS_NAME, sisterTabsFor } from '../../lib/bridge/sisterPages'
import { pageTabStyle } from '../../lib/pageTabStyle'

/** A phone's side room on a tab, the drawing's: the page tabs' own 1.5rem would not leave room for the tabs still to come. */
const PHONE_SIDE_PAD = '0.7rem'

/** The row sits at the page's left edge, above everything the page draws itself. One line at every width: it never wraps and never slides. */
const row: CSSProperties = { display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'nowrap', minWidth: 0, margin: '0 0 0.6rem' }

/** The open tab is the page's one heading. It takes the row's type, so it draws as a tab and reads as the page's name. */
const heading: CSSProperties = { display: 'flex', margin: 0, fontSize: 'inherit', fontWeight: 'inherit', lineHeight: 'inherit', flexShrink: 0 }

/**
 * Every tab holds the width of its lit form (finding 905). The lit tab's words are heavier, so they are wider, and a
 * tab that grew when lit pushed the tabs after it a few points sideways on every press. Each tab carries its own
 * words again, heavy, unseen and with no height, and that copy is what sets its width.
 */
export const HOLD_WIDTH_CSS = `[data-sister-tab]::after { content: attr(data-sister-tab); display: block; height: 0; overflow: hidden; visibility: hidden; font-weight: 700; }`

/**
 * A tab is a link, where the app's other page tabs are buttons. A button takes the stylesheet's smaller type and a
 * link takes the page's, so the type is named here and the row reads as Jobs' and People's rows do.
 */
function tabStyle(lit: boolean, phone: boolean): CSSProperties {
  return {
    ...pageTabStyle(lit, phone),
    // The shorthand again, never a side alone: React warns when a longhand and its shorthand change apart.
    ...(phone ? { padding: `6px ${PHONE_SIDE_PAD}` } : null),
    // A column, so the unseen heavy copy of the words (`HOLD_WIDTH_CSS`) sits under them and sets the tab's width.
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: 'inherit',
    fontSize: '0.875rem',
    lineHeight: 1.25,
    textDecoration: 'none',
    whiteSpace: 'nowrap',
  }
}

/**
 * The Bridge and its sister pages as one row of tabs (punch list #463, step 1), the first thing each of them draws.
 *
 * Each tab is a link to a page with its own address, so a modified click opens it in a new browser tab and Back
 * returns to the tab before. The open tab is the page's name: the pages under the row no longer say theirs, and the
 * one heading a screen reader finds is the open tab's own words. On a phone the tabs drop *The* and each stands a
 * fingertip tall. `sisterTabsFor` decides which tabs a login is shown, by each page's own door.
 */
export function BridgeSisterTabs({ role }: { role: UserRole | null | undefined }) {
  const { pathname } = useLocation()
  const phone = useIsMobile()
  const tabs = sisterTabsFor({ role, pathname, phone })
  if (tabs.length === 0) return null
  return (
    <nav aria-label={SISTER_TABS_NAME} data-testid="bridge-sister-tabs" style={row}>
      <style>{HOLD_WIDTH_CSS}</style>
      {tabs.map((t) => {
        const link = (
          <NavLink to={t.path} aria-label={t.name} data-testid={`bridge-sister-tab-${t.key}`} data-sister-tab={t.label} style={tabStyle(t.lit, phone)}>
            {t.label}
          </NavLink>
        )
        return t.lit ? (
          <h1 key={t.key} style={heading}>
            {link}
          </h1>
        ) : (
          <Fragment key={t.key}>{link}</Fragment>
        )
      })}
    </nav>
  )
}
