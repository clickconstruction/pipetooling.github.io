import { Fragment, useEffect, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import type { UserRole } from '../../hooks/useAuth'
import { useIsMobile } from '../../hooks/useIsMobile'
import { SISTER_TABS_NAME, sisterTabsFor } from '../../lib/bridge/sisterPages'
import { pageTabStyle } from '../../lib/pageTabStyle'
import { canOpenScoreboard } from '../../lib/scoreboard/scoreboardAccess'
import { monthOfDay, monthsBefore, tabPill, tabPillName, type ScoreboardPill, type ScoreMonth } from '../../lib/scoreboard/scoreboardMonths'
import { loadNewestScoreMonth, newestScoreMonthKnown } from '../../lib/scoreboard/scoreboardMonthsIo'
import { startOfYmdInAppTzMs, todayYmdInAppTz } from '../../utils/dateUtils'

/** On narrow phones reserve room for all three labels and a dated rank before sharing the spare width among six sides. */
const PHONE_SIDE_PAD = 'clamp(3px, (100cqi - 20rem) / 6, 0.7rem)'

/** The row sits at the page's left edge, above everything the page draws itself. One line at every width: it never wraps and never slides. */
const row: CSSProperties = { containerType: 'inline-size', display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'nowrap', minWidth: 0, margin: '0 0 0.6rem' }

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
    fontSize: phone ? 'clamp(0.75rem, 3.9cqi, 0.875rem)' : '0.875rem',
    lineHeight: 1.25,
    textDecoration: 'none',
    whiteSpace: 'nowrap',
  }
}

/** A tab's words beside its small value. The words hold their own heavy width (`HOLD_WIDTH_CSS`), so the tab is as wide unlit as lit with a value on it too. */
const withPill: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6 }
const pillWords: CSSProperties = { display: 'inline-flex', flexDirection: 'column', alignItems: 'center' }

/** The small value on a tab, our place on The Scoreboard: green on the row, white on the open tab's blue. */
function pillStyle(lit: boolean): CSSProperties {
  return {
    fontSize: '0.72rem',
    fontWeight: 700,
    lineHeight: 1.35,
    borderRadius: 999,
    padding: '0 clamp(3px, 5cqi - 0.8rem, 6px)',
    fontVariantNumeric: 'tabular-nums',
    border: `1px solid ${lit ? 'white' : 'var(--text-green-700)'}`,
    color: lit ? 'white' : 'var(--text-green-700)',
  }
}

const companyMonth = () => monthOfDay(todayYmdInAppTz())
const noMonthWatch = () => () => undefined

/** A sleeping tab may miss midnight. Recheck the clock on resume and schedule from the actual company month. */
function watchCompanyMonth(notify: () => void) {
  let timer: number
  function schedule() {
    window.clearTimeout(timer)
    const nextMonth = monthsBefore(companyMonth(), -1)
    const delay = startOfYmdInAppTzMs(nextMonth) - Date.now()
    // A browser timeout can hold only about 24.8 days. Wake once along the way for longer waits.
    timer = window.setTimeout(refresh, Math.min(delay, 2_147_483_647))
  }
  function refresh() {
    schedule()
    notify()
  }
  schedule()
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('focus', refresh)
  window.addEventListener('pageshow', refresh)
  return () => {
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', refresh)
    window.removeEventListener('focus', refresh)
    window.removeEventListener('pageshow', refresh)
  }
}

/**
 * Our place for The Scoreboard's tab (punch list #466, step 4): the newest row the morning pull kept, read once a
 * session and only for a login that may open the page. A page drawn later in the session starts with it.
 */
function useScoreboardPill(role: UserRole | null | undefined): ScoreboardPill | null {
  const may = canOpenScoreboard(role)
  const [newest, setNewest] = useState<ScoreMonth | null | undefined>(() => newestScoreMonthKnown())
  useEffect(() => {
    if (!may) return
    let live = true
    void loadNewestScoreMonth().then((row) => {
      if (live) setNewest(row)
    })
    return () => {
      live = false
    }
  }, [may])
  const watch = may && newest?.place != null ? watchCompanyMonth : noMonthWatch
  const month = useSyncExternalStore(watch, companyMonth, companyMonth)
  return may ? tabPill(newest, month) : null
}

/**
 * The Bridge and its sister pages as one row of tabs (punch list #463, step 1), the first thing each of them draws.
 *
 * Each tab is a link to a page with its own address, so a modified click opens it in a new browser tab and Back
 * returns to the tab before. The open tab is the page's name: the pages under the row no longer say theirs, and the
 * one heading a screen reader finds is the open tab's own words. On a phone the tabs drop *The* and each stands a
 * fingertip tall. `sisterTabsFor` decides which tabs a login is shown, by each page's own door.
 */
export function BridgeSisterTabs({ role, compact = false }: { role: UserRole | null | undefined; compact?: boolean }) {
  const { pathname } = useLocation()
  const phone = useIsMobile()
  const scoreboardPill = useScoreboardPill(role)
  const tabs = sisterTabsFor({ role, pathname, phone, scoreboardPill })
  if (tabs.length === 0) return null
  return (
    <nav aria-label={SISTER_TABS_NAME} data-testid="bridge-sister-tabs" style={compact ? { ...row, margin: 0 } : row}>
      <style>{HOLD_WIDTH_CSS}</style>
      {tabs.map((t) => {
        const link = (
          <NavLink to={t.path} aria-label={t.pill ? tabPillName(t.name, t.pill) : t.name} data-testid={`bridge-sister-tab-${t.key}`} data-sister-tab={t.label} style={tabStyle(t.lit, phone)}>
            {t.pill ? (
              <span style={withPill}>
                <span data-sister-tab={t.label} style={pillWords}>
                  {t.label}
                </span>
                <span data-testid={`bridge-sister-pill-${t.key}`} style={pillStyle(t.lit)}>
                  {t.pill.text}
                </span>
              </span>
            ) : (
              t.label
            )}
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
