import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { UserRole } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import { recordNavClick } from '../../lib/navClickTelemetry'
import { SIGN_OUT_WORDS } from '../../lib/signOutReach'
import { GEAR_SECTION_LABELS } from '../../lib/gearMenuSections'
import {
  phoneDockPage,
  phoneDockPagesFor,
  suggestedDockPages,
  type ActivityMinutesRow,
  type PhoneDockPage,
  type PhoneDockPageKey,
} from '../../lib/phoneDock'
import { PhoneDockGlyph } from './PhoneDockGlyph'
import { todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'

export type PhoneDockModeRow = {
  key: string
  label: string
  on: boolean
  onToggle: () => void
  /** `show` for a switch that only shows or hides one thing (the pin bar, the wrench, the dark theme): listed under Show, apart from the modes. */
  group?: 'show'
  /** The icon of the thing a switch shows, drawn before its name. */
  icon?: ReactNode
}

export type PhoneDockMoreSheetProps = {
  open: boolean
  /** A slot index when opened by a long-press: tapping a page swaps it in instead of opening it. */
  swapIndex: number | null
  onClose: () => void
  role: UserRole | null
  userId: string | null
  slots: PhoneDockPageKey[]
  /** True when this device has its own four (the Reset row shows). */
  customized: boolean
  onSwap: (index: number, key: PhoneDockPageKey) => void
  onReset: () => void
  modes: PhoneDockModeRow[]
  /** Sign out everywhere: what the sheet's Sign out always did. */
  onSignOut: () => void | Promise<void>
  /** Sign out on this device alone (punch list #524). */
  onSignOutThisDevice: () => void | Promise<void>
  /** My logbook joins Settings, as in the gear menu this sheet replaces (v2.6502). Since v2.9669 the Layout shows it to every signed-in person: it holds their own places. */
  showMyLogbook?: boolean
}

const SUGGESTION_DAYS = 90

async function loadOwnMinutes(userId: string): Promise<ActivityMinutesRow[]> {
  const since = ymdAddDays(todayYmdInAppTz(), -SUGGESTION_DAYS)
  const { data, error } = await supabase
    .from('user_app_activity_page_daily')
    .select('page, active_seconds')
    .eq('user_id', userId)
    .gte('activity_date', since)
    .limit(5000)
  if (error || !data) return []
  return data as ActivityMinutesRow[]
}

const sectionLabel: CSSProperties = {
  fontSize: '0.6875rem',
  fontWeight: 700,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: 'var(--text-muted)',
  margin: '0.75rem 0 0.35rem',
}

const rowBtn: CSSProperties = {
  display: 'flex',
  width: '100%',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.5rem',
  padding: '0.7rem 0.25rem',
  background: 'none',
  border: 'none',
  borderBottom: '1px solid var(--border)',
  color: 'var(--text)',
  fontSize: '1rem',
  textAlign: 'left',
  cursor: 'pointer',
  boxSizing: 'border-box',
}

/**
 * The phone's one menu (punch list #30, PR 1): pages first, then modes, then the show-or-hide switches
 * (v2.8043: the pin bar, Tell the dev's wrench and the dark theme, under their own Show label), then help and
 * settings — under the gear menu's own four labels since v2.8059 (`gearMenuSections.ts`) —
 * the hamburger, the modes menu and the gear folded into a bottom sheet the thumb can
 * reach. Opened by the dock's More slot, or by a long-press on any slot (then it swaps).
 *
 * v2.4093 (Taunya's walk on her own iPhone): the four sit at the top of the sheet as *The dock*,
 * and a tap on one enters the same swap mode the long-press does — the hold was the only door,
 * its hint lived inside this sheet, and on her phone it did not open. `pickIndex` is that tap;
 * the parent's `swapIndex` (the hold) wins when both are set.
 */
export function PhoneDockMoreSheet(props: PhoneDockMoreSheetProps) {
  const { open, swapIndex, onClose, role, userId, slots, customized, onSwap, onReset, modes, onSignOut, onSignOutThisDevice, showMyLogbook = false } = props
  const navigate = useNavigate()
  const [rows, setRows] = useState<ActivityMinutesRow[] | null>(null)
  /** The slot a tap on *The dock* row chose to change; cleared whenever the sheet closes. */
  const [pickIndex, setPickIndex] = useState<number | null>(null)
  useEffect(() => {
    if (!open) setPickIndex(null)
  }, [open])

  useEffect(() => {
    if (!open || !userId) return
    let cancelled = false
    void loadOwnMinutes(userId).then((r) => {
      if (!cancelled) setRows(r)
    })
    return () => {
      cancelled = true
    }
  }, [open, userId])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const swapAt = swapIndex ?? pickIndex
  const swapping = swapAt != null
  const swapLabel = swapping ? phoneDockPage(slots[swapAt]!).label : null
  /** Entered by a tap in here (not the hold): the header offers a way back to More. */
  const pickedHere = swapIndex == null && pickIndex != null
  const pages = phoneDockPagesFor(role)
  const suggested = suggestedDockPages(rows ?? [], slots, role)

  const pick = (page: PhoneDockPage) => {
    if (swapAt != null) {
      onSwap(swapAt, page.key)
      onClose()
      return
    }
    recordNavClick(userId, role, 'more-sheet', page.to)
    onClose()
    navigate(page.to)
  }

  const go = (to: string) => {
    recordNavClick(userId, role, 'more-sheet', to)
    onClose()
    navigate(to)
  }

  const tile = (page: PhoneDockPage, minutes?: number) => {
    const onDock = slots.includes(page.key)
    return (
      <button
        key={page.key}
        type="button"
        onClick={() => pick(page)}
        aria-label={swapping ? `Put ${page.label} in the ${swapLabel} slot` : page.label}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 4,
          padding: '0.6rem 0.25rem',
          minHeight: 64,
          background: onDock ? 'var(--bg-blue-tint)' : 'var(--surface)',
          border: `1px solid ${onDock ? 'var(--border-blue)' : 'var(--border)'}`,
          borderRadius: 10,
          color: onDock ? 'var(--text-blue-700)' : 'var(--text)',
          cursor: 'pointer',
          fontSize: '0.75rem',
          fontWeight: 600,
          lineHeight: 1.15,
          textAlign: 'center',
          boxSizing: 'border-box',
        }}
      >
        <PhoneDockGlyph icon={page.icon} size={20} />
        <span>{page.label}</span>
        {minutes != null ? (
          <span style={{ fontSize: '0.6875rem', fontWeight: 400, color: 'var(--text-muted)' }}>
            {minutes >= 60 ? `${Math.round(minutes / 60)} h` : `${minutes} min`}
          </span>
        ) : onDock ? (
          <span style={{ fontSize: '0.6875rem', fontWeight: 400, color: 'var(--text-muted)' }}>on the dock</span>
        ) : null}
      </button>
    )
  }

  return (
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        zIndex: 1004,
        paddingTop: 'var(--app-top-chrome, 0px)',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="phone-dock-more-title"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--surface)',
          color: 'var(--text)',
          borderRadius: '14px 14px 0 0',
          width: '100%',
          maxWidth: 640,
          maxHeight: 'min(88vh, 100%)',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          padding: '0.6rem 0.85rem calc(0.85rem + env(safe-area-inset-bottom))',
          boxShadow: '0 -8px 30px rgba(0,0,0,0.25)',
          boxSizing: 'border-box',
        }}
      >
        <div aria-hidden="true" style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--border)', margin: '0 auto 0.5rem' }} />
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.5rem' }}>
          <h2 id="phone-dock-more-title" style={{ margin: 0, fontSize: '1.0625rem', color: 'var(--text-strong)' }}>
            {swapping ? `Swap ${swapLabel} for…` : 'More'}
          </h2>
          <button
            type="button"
            onClick={pickedHere ? () => setPickIndex(null) : onClose}
            aria-label={pickedHere ? 'Back to More' : 'Close'}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1rem', padding: '0.25rem 0.5rem', cursor: 'pointer' }}
          >
            {pickedHere ? '‹ Back' : 'Close'}
          </button>
        </div>
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: 2 }}>
          {swapping ? 'Tap a page to put it in that slot. A page already on the dock trades places.' : 'Tap one of the four to change it — or press and hold it on the bar.'}
        </div>

        {!swapping ? (
          <>
            <div style={sectionLabel}>The dock</div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))`, gap: 8 }} data-testid="phone-dock-slots">
              {slots.map((key, index) => {
                const page = phoneDockPage(key)
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPickIndex(index)}
                    aria-label={`Change the ${page.label} slot`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 4,
                      padding: '0.6rem 0.25rem',
                      minHeight: 64,
                      background: 'var(--bg-blue-tint)',
                      border: '1px solid var(--border-blue)',
                      borderRadius: 10,
                      color: 'var(--text-blue-700)',
                      cursor: 'pointer',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      lineHeight: 1.15,
                      textAlign: 'center',
                      boxSizing: 'border-box',
                    }}
                  >
                    <PhoneDockGlyph icon={page.icon} size={20} />
                    <span>{page.label}</span>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 400, color: 'var(--text-muted)' }}>change</span>
                  </button>
                )
              })}
            </div>
            {customized ? (
              <button
                type="button"
                onClick={() => {
                  onReset()
                  onClose()
                }}
                style={{ ...rowBtn, padding: '0.5rem 0.25rem', borderBottom: 'none', fontSize: '0.8125rem', color: 'var(--text-muted)' }}
              >
                <span>Reset to the role’s four</span>
              </button>
            ) : null}
          </>
        ) : null}

        {suggested.length > 0 ? (
          <>
            <div style={sectionLabel}>Suggested for you</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
              {suggested.map((s) => tile(s.page, s.minutes))}
            </div>
          </>
        ) : null}

        <div style={sectionLabel}>{GEAR_SECTION_LABELS.pages}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>{pages.map((p) => tile(p))}</div>

        {swapping ? (
          customized ? (
            <button
              type="button"
              onClick={() => {
                onReset()
                onClose()
              }}
              style={{ ...rowBtn, marginTop: '0.75rem', borderTop: '1px solid var(--border)', color: 'var(--text-muted)' }}
            >
              <span>Reset to the role’s four</span>
            </button>
          ) : null
        ) : (
          <>
            {(
              [
                { label: GEAR_SECTION_LABELS.modes, rows: modes.filter((m) => m.group !== 'show') },
                { label: GEAR_SECTION_LABELS.show, rows: modes.filter((m) => m.group === 'show') },
              ] as const
            ).map((section) =>
              section.rows.length > 0 ? (
                <Fragment key={section.label}>
                  <div style={sectionLabel}>{section.label}</div>
                  <div>
                    {section.rows.map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        role="switch"
                        aria-checked={m.on}
                        onClick={() => {
                          m.onToggle()
                          onClose()
                        }}
                        style={{ ...rowBtn, fontWeight: m.on ? 600 : 400 }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                          {m.icon ?? null}
                          {m.label}
                        </span>
                        <span
                          aria-hidden="true"
                          style={{
                            display: 'inline-flex',
                            width: 18,
                            height: 18,
                            borderRadius: 4,
                            border: '1px solid var(--border)',
                            background: m.on ? '#15803d' : 'var(--surface)',
                            color: '#fff',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.75rem',
                            flexShrink: 0,
                          }}
                        >
                          {m.on ? '✓' : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                </Fragment>
              ) : null,
            )}

            <div style={sectionLabel}>{GEAR_SECTION_LABELS.help}</div>
            <div>
              {showMyLogbook ? (
                <button type="button" onClick={() => go('/my-logbook')} style={rowBtn} data-testid="more-my-logbook">
                  <span>My logbook</span>
                </button>
              ) : null}
              <button type="button" onClick={() => go('/help')} style={rowBtn}>
                <span>Help</span>
              </button>
              <button type="button" onClick={() => go('/settings')} style={rowBtn}>
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  void onSignOutThisDevice()
                }}
                data-testid="more-sign-out-device"
                style={{ ...rowBtn, color: 'var(--text-red-700)' }}
              >
                <span>{SIGN_OUT_WORDS.device}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  void onSignOut()
                }}
                data-testid="more-sign-out-everywhere"
                style={{ ...rowBtn, borderBottom: 'none', color: 'var(--text-red-700)' }}
              >
                <span>{SIGN_OUT_WORDS.everywhere}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
