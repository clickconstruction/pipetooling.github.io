import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { PersonDeskPushSection } from './sections/PersonDeskPushSection'
import { deskSectionDomId } from '../../lib/people/personDeskSections'
import { PERSON_DESK_MARK, personDeskThumbCss } from '../../lib/people/personDeskPhone'
import { startDeskSectionAim } from '../../lib/people/deskSectionAim'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { useIsMobile } from '../../hooks/useIsMobile'
import { usePeopleAccess } from '../../hooks/usePeopleAccess'
import { usePersonDesk } from '../../hooks/usePersonDesk'
import type { PersonDeskOpenArgs } from '../../contexts/PersonDeskContext'
import { canArchiveAccount, type PersonDeskViewer } from '../../lib/people/personDeskGates'
import { PersonDeskHeader } from './PersonDeskHeader'
import { PersonDeskAccessSection } from './sections/PersonDeskAccessSection'
import { PersonDeskHoursSection } from './sections/PersonDeskHoursSection'
import { PersonDeskPortalSection } from './sections/PersonDeskPortalSection'
import { PersonDeskWorkOrdersSection } from './sections/PersonDeskWorkOrdersSection'
import { PersonDeskPaySection } from './sections/PersonDeskPaySection'
import { PersonDeskFieldSection } from './sections/PersonDeskFieldSection'
import { PersonDeskWeekSection } from './sections/PersonDeskWeekSection'
import { PersonDeskDashboardViewSection } from './sections/PersonDeskDashboardViewSection'
import { PersonDeskBioSection } from './sections/PersonDeskBioSection'
import { PersonDeskPaperworkSection } from './sections/PersonDeskPaperworkSection'
import { PersonDeskRecordsSection } from './sections/PersonDeskRecordsSection'
import { PersonDeskScheduleSection } from './sections/PersonDeskScheduleSection'
import { PersonDeskLifecycleModal } from './PersonDeskLifecycleModal'
import { PersonDeskBringBackModal } from './PersonDeskBringBackModal'

const DESK_MARK = { [PERSON_DESK_MARK]: '' } as const
const DESK_THUMB_CSS = personDeskThumbCss()

/**
 * The Person Desk body (PR 3): header + the section registry + the lifecycle
 * flows, rendered the same by the drawer (one column) and the People → Person
 * tab (two columns when wide). The registry order is the reading order:
 * what needs you now, then money, then the person's things, then records.
 */
export function PersonDeskBody({
  payload,
  changeKey,
  onChanged,
  onClose,
  variant,
}: {
  payload: PersonDeskOpenArgs
  changeKey: number
  onChanged: () => void
  onClose: () => void
  variant: 'drawer' | 'page'
}) {
  const { user: authUser, role, readOnly } = useAuth()
  const access = usePeopleAccess(authUser?.id)
  // A viewer with no pay access reads no pay rows, so the header draws no pay gap for them (finding 1029).
  const { key, user, person, loading, error } = usePersonDesk(payload, changeKey, access.canAccessPay)
  const [serviceTypeNames, setServiceTypeNames] = useState<Map<string, string>>(() => new Map())
  const [flow, setFlow] = useState<'start' | 'end' | 'bring_back' | null>(null)
  // A phone's drawer has one scrolling box for the head and the sections, with the name's row pinned over it
  // (punch list #365). At a desk, and on the People page, the head stands above the sections as it did.
  const isMobile = useIsMobile()
  const pinName = variant === 'drawer' && isMobile

  const viewer: PersonDeskViewer = useMemo(
    () => ({
      role,
      isDev: access.isDev,
      canAccessPay: access.canAccessPay,
      canAccessHours: access.canAccessHours,
      canAccessVehicles: access.canAccessVehicles,
      canAccessLicenses: access.canAccessLicenses,
      canAccessContracts: access.canAccessContracts,
      readOnly,
    }),
    [role, access.isDev, access.canAccessPay, access.canAccessHours, access.canAccessVehicles, access.canAccessLicenses, access.canAccessContracts, readOnly],
  )

  useEffect(() => {
    if (serviceTypeNames.size > 0) return
    void (async () => {
      // In the app's own trade order, so the Trades… checklist reads like everywhere else.
      const { data } = await supabase.from('service_types').select('id, name').eq('billing_only', false).order('sequence_order', { ascending: true })
      const m = new Map<string, string>()
      for (const r of (data ?? []) as Array<{ id: string; name: string }>) m.set(r.id, r.name)
      setServiceTypeNames(m)
    })()
  }, [serviceTypeNames.size])

  const displayName = key?.displayName ?? payload.displayName ?? 'Loading…'
  const viewerUserId = authUser?.id ?? null

  // Bring back (v2.6523, punch list #256): offered on an archived desk whose employment ended, to the people who
  // may archive. Users → Archived opens the desk with the window already up (`payload.flow`), once per open.
  const bringBackOffered = canArchiveAccount(viewer) && Boolean(person?.end_date) && (Boolean(user?.archived_at) || Boolean(person?.archived_at))
  const openedFlowFor = useRef<string | null>(null)
  useEffect(() => {
    if (payload.flow !== 'bring_back' || !bringBackOffered || !key) return
    const token = `${key.userId ?? ''}:${key.personId ?? ''}`
    if (openedFlowFor.current === token) return
    openedFlowFor.current = token
    setFlow('bring_back')
  }, [payload.flow, bringBackOffered, key])

  // v2.2810: a door that named a section scrolls the Desk there, with a short ring so the eye lands on it. The aim is
  // held while the sections above it settle and waits for a section that draws late (punch list #365).
  const keyUserId = key?.userId ?? null
  const keyPersonId = key?.personId ?? null
  useEffect(() => {
    if (!payload.section || (!keyUserId && !keyPersonId)) return
    return startDeskSectionAim(deskSectionDomId(payload.section))
  }, [payload.section, keyUserId, keyPersonId])

  return (
    <>
      {readOnly ? (
        <div role="status" style={{ padding: '0.35rem 1rem', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', fontSize: '0.75rem', fontWeight: 600, borderBottom: '1px solid #f59e0b' }}>
          Training mode: you can look, but every change is blocked for your account.
        </div>
      ) : null}
      <DeskScroll on={pinName}>
      {/* Finding 583: the sheet's presses stand a fingertip tall on a phone. The mark takes no box of its own. */}
      <div {...DESK_MARK} style={{ display: 'contents' }}>
      <style>{DESK_THUMB_CSS}</style>
      <PersonDeskHeader
        pinName={pinName}
        personKey={key}
        user={user}
        person={person}
        viewer={viewer}
        serviceTypeNames={serviceTypeNames}
        changeKey={changeKey}
        onChanged={onChanged}
        onClose={onClose}
        placeholderName={payload.displayName ?? null}
        onOpenFlow={(m) => setFlow(m)}
        onBringBack={bringBackOffered ? () => setFlow('bring_back') : undefined}
        hideClose={variant === 'page'}
      />
      <div
        style={{
          overflow: variant === 'drawer' && !pinName ? 'auto' : undefined,
          flex: variant === 'drawer' && !pinName ? 1 : undefined,
          display: 'grid',
          // `min(340px, 100%)`: the same 340 px wherever there is room, and a 375 px phone's 333 px page fits its section (punch list #519).
          gridTemplateColumns: variant === 'page' ? 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))' : '1fr',
          alignItems: 'start',
          // v2.7015: the sections stack from the top; a short desk no longer spreads them down the panel.
          alignContent: 'start',
          gap: '0.6rem',
          padding: '0.7rem 0.75rem 1rem',
        }}
      >
        {error ? (
          <p role="alert" style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-red-600)', gridColumn: '1 / -1' }}>
            {error}
          </p>
        ) : null}
        {loading && !key ? <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Loading…</p> : null}
        {key ? (
          <>
            <PersonDeskHoursSection userId={key.userId} payName={key.payName} displayName={displayName} viewer={viewer} viewerUserId={viewerUserId} changeKey={changeKey} onChanged={onChanged} />
            {key.isSub ? <PersonDeskPortalSection personId={key.personId} displayName={displayName} changeKey={changeKey} /> : null}
            {key.isSub ? <PersonDeskWorkOrdersSection personId={key.personId} changeKey={changeKey} /> : null}
            <PersonDeskPaySection personKey={key} viewer={viewer} changeKey={changeKey} onChanged={onChanged} />
            <PersonDeskPushSection userId={key.userId} canSeePush={access.canSeePushStatus} changeKey={changeKey} />
            <PersonDeskFieldSection userId={key.userId} payName={key.payName} displayName={displayName} viewer={viewer} changeKey={changeKey} onChanged={onChanged} />
            {/* Your week (v2.6589, punch list #255): the one signal this person sees move on their home, the office's pick. */}
            <PersonDeskWeekSection userId={key.userId} displayName={displayName} personRole={user?.role ?? null} viewer={viewer} changeKey={changeKey} />
            {/* Dashboard view: Short or Full for a leader, the office's press, so he gets the short page without opening Settings. */}
            <PersonDeskDashboardViewSection userId={key.userId} displayName={displayName} personRole={user?.role ?? null} viewer={viewer} viewerUserId={viewerUserId} changeKey={changeKey} />
            <PersonDeskBioSection userId={key.userId} displayName={displayName} personRole={user?.role ?? null} viewer={viewer} changeKey={changeKey} />
            <PersonDeskPaperworkSection payName={key.payName} personId={key.personId} viewer={viewer} changeKey={changeKey} onChanged={onChanged} />
            <PersonDeskRecordsSection userId={key.userId} personId={key.personId} viewer={viewer} changeKey={changeKey} />
            <PersonDeskScheduleSection userId={key.userId} displayName={displayName} />
            <PersonDeskAccessSection user={user} viewer={viewer} viewerUserId={viewerUserId} serviceTypeNames={serviceTypeNames} onChanged={onChanged} onOpenFlow={viewer.canAccessPay ? (m) => setFlow(m) : undefined} onBringBack={bringBackOffered ? () => setFlow('bring_back') : undefined} openAttach={payload.flow === 'attach_login'} />
          </>
        ) : null}
      </div>
      </div>
      </DeskScroll>
      {flow && flow !== 'bring_back' && key ? <PersonDeskLifecycleModal mode={flow} personKey={key} viewer={viewer} viewerUserId={viewerUserId} userEmail={user?.email ?? null} userHasLogin={user?.login_attached_at != null} onClose={() => setFlow(null)} onChanged={onChanged} /> : null}
      {flow === 'bring_back' && key ? <PersonDeskBringBackModal personKey={key} viewer={viewer} viewerUserId={viewerUserId} onClose={() => setFlow(null)} onChanged={onChanged} /> : null}
    </>
  )
}

/**
 * A phone's drawer: the one box that scrolls the head and the sections together. Off, it draws nothing of its own,
 * so the head stands outside the sections' box as before.
 */
function DeskScroll({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>
  return (
    <div data-desk-scroll style={{ flex: 1, minHeight: 0, overflow: 'auto', WebkitOverflowScrolling: 'touch' }}>
      {children}
    </div>
  )
}
