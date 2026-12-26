import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { usePeopleAccess } from '../../hooks/usePeopleAccess'
import { loadRailFacts } from '../../lib/people/loadRailFacts'
import { activeRosterOnly } from '../../lib/people/activeRoster'
import { buildRailSections, normaliseKind, type RailFacts, type RailPersonInput, type RailRow } from '../../lib/people/deskRailAttention'
import { parsePersonDeskParam, personDeskParam } from '../../lib/people/personKey'
import { denverCalendarDayKey } from '../../utils/dateUtils'
import { PAY_WINDOW_PHONE_CSS } from '../../lib/pay/payWindowPhone'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { PersonDeskBody } from './PersonDeskBody'

/**
 * People → Person (PR 3): the Desk as a page. A roster rail on the left with
 * attention dots (sessions waiting, unsent or expiring paperwork, expired
 * paperwork in red, no roster row), the whole person on the right. Deep link:
 * `?tab=person&id=u:<users.id>` / `p:<people.id>`.
 *
 * On a narrow screen the rail is the whole page until a person is picked (punch list #519): each name is a line a
 * fingertip tall, a name that needs you says why under it, since a phone has no hover, and the hint stands over the
 * list it speaks of.
 */
export function PersonDeskPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { user: authUser, role } = useAuth()
  const access = usePeopleAccess(authUser?.id)
  const [people, setPeople] = useState<RailPersonInput[]>([])
  const [facts, setFacts] = useState<RailFacts>({ pendingByUserId: {}, unsentDocsByName: {}, expiringByName: {}, expiredByName: {} })
  const [search, setSearch] = useState('')
  const [archivedOpen, setArchivedOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [changeKey, setChangeKey] = useState(0)
  const [narrow, setNarrow] = useState<boolean>(() => (typeof window !== 'undefined' ? window.innerWidth <= 760 : false))

  const selectedParam = searchParams.get('id')
  const selected = useMemo(() => parsePersonDeskParam(selectedParam), [selectedParam])

  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth <= 760)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      const todayYmd = denverCalendarDayKey(Date.now())
      const [usersRes, peopleRes, facts] = await Promise.all([
        supabase.from('users').select('id, name, role, archived_at, is_digital_twin, login_attached_at'),
        supabase.from('people').select('id, name, kind, archived_at, account_user_id'),
        loadRailFacts(access, todayYmd),
      ])
      if (cancelled) return
      // Tier-2 #19 (J32-F3): the rail folds archived rows itself, so keep those — but twins never
      // sit on a human rail, and dev rows (the `test` fixture) show only to dev viewers.
      const users = activeRosterOnly(
        (usersRes.data ?? []) as Array<{ id: string; name: string | null; role: string | null; archived_at: string | null; is_digital_twin: boolean | null; login_attached_at: string | null }>,
        { includeArchived: true, includeDev: role === 'dev' },
      )
      const roster = ((peopleRes.data ?? []) as Array<{ id: string; name: string; kind: string; archived_at: string | null; account_user_id: string | null }>)
      const rosterByAccount = new Map<string, (typeof roster)[number]>()
      for (const p of roster) if (p.account_user_id) rosterByAccount.set(p.account_user_id, p)
      const rows: RailPersonInput[] = []
      const seenPerson = new Set<string>()
      for (const u of users) {
        const p = rosterByAccount.get(u.id)
        if (p) seenPerson.add(p.id)
        rows.push({ userId: u.id, hasLogin: u.login_attached_at !== null, personId: p?.id ?? null, name: (u.name ?? '').trim() || u.id, kind: normaliseKind(u.role), archived: Boolean(u.archived_at) })
      }
      for (const p of roster) {
        if (seenPerson.has(p.id) || p.account_user_id) continue
        rows.push({ userId: null, hasLogin: false, personId: p.id, name: p.name.trim(), kind: normaliseKind(p.kind), archived: Boolean(p.archived_at) })
      }
      setPeople(rows)
      setFacts(facts)
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [access.canAccessHours, access.canAccessPay, access.canAccessContracts, access.canAccessLicenses, changeKey, role])

  const rail = useMemo(() => buildRailSections(people, facts, search), [people, facts, search])

  function select(row: RailRow) {
    const param = personDeskParam({ userId: row.userId, personId: row.personId })
    if (!param) return
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('tab', 'person')
      next.set('id', param)
      return next
    })
  }

  const isSelected = (row: RailRow) => (selected?.userId && row.userId === selected.userId) || (selected?.personId && row.personId === selected.personId)

  const railNode = (
    <aside data-pay-window data-person-rail style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.8125rem', maxHeight: narrow ? undefined : 'calc(100vh - 12rem)', overflow: 'auto' }}>
      <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search people…" style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '0.3rem 0.5rem', fontSize: '0.8125rem', marginBottom: '0.3rem' }} aria-label="Search people" />
      {loading ? <span style={{ color: 'var(--text-muted)' }}>Loading…</span> : null}
      {rail.attention.length > 0 ? (
        <>
          <RailGroupLabel>Needs attention · {rail.attention.length}</RailGroupLabel>
          {rail.attention.map((r) => (
            <RailButton key={`att-${r.userId ?? r.personId}`} row={r} narrow={narrow} selected={Boolean(isSelected(r))} onClick={() => select(r)} />
          ))}
        </>
      ) : null}
      {rail.sections.map((s) => (
        <div key={s.label} style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
          <RailGroupLabel>{s.label}</RailGroupLabel>
          {s.rows.map((r) => (
            <RailButton key={r.userId ?? r.personId ?? r.name} row={r} narrow={narrow} selected={Boolean(isSelected(r))} onClick={() => select(r)} />
          ))}
        </div>
      ))}
      {rail.archived.length > 0 ? (
        <button type="button" onClick={() => setArchivedOpen((v) => !v)} style={{ border: 'none', background: 'none', textAlign: 'left', padding: '0.3rem 0.4rem', cursor: 'pointer', color: 'var(--text-muted)', fontFamily: 'inherit', fontSize: narrow ? '0.875rem' : '0.75rem', minHeight: narrow ? PHONE_PRESS_MIN_HEIGHT : undefined }}>
          {archivedOpen ? '▾' : '▸'} Archived ({rail.archived.length})
        </button>
      ) : null}
      {archivedOpen ? rail.archived.map((r) => <RailButton key={`arch-${r.userId ?? r.personId}`} row={r} narrow={narrow} selected={Boolean(isSelected(r))} onClick={() => select(r)} />) : null}
    </aside>
  )

  // The rail is over the hint on a narrow screen and beside it on a wide one, so the hint says where at each width.
  const dotWords = 'Dots: amber needs you (sessions waiting, paperwork unsent or expiring, no roster row), red has expired paperwork.'

  if (narrow && !selected) {
    return (
      <div data-person-page="phone" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.5rem' }}>
        <style>{PAY_WINDOW_PHONE_CSS}</style>
        <p data-person-hint style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>Pick a person below. {dotWords}</p>
        {railNode}
      </div>
    )
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : '230px minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
      {narrow && selected ? null : railNode}
      <div style={{ background: 'var(--bg-page)', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden', minHeight: 320 }}>
        {selected ? (
          <>
            {narrow ? (
              <button
                type="button"
                onClick={() =>
                  setSearchParams((prev) => {
                    const next = new URLSearchParams(prev)
                    next.delete('id')
                    return next
                  })
                }
                style={{ margin: '0.25rem 0.75rem 0', border: 'none', background: 'none', color: 'var(--text-link)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9375rem', padding: 0, minHeight: PHONE_PRESS_MIN_HEIGHT, minWidth: PHONE_PRESS_MIN_HEIGHT, textAlign: 'left' }}
              >
                ‹ All people
              </button>
            ) : null}
            <PersonDeskBody key={selectedParam ?? ''} payload={{ userId: selected.userId ?? null, personId: selected.personId ?? null, displayName: null }} changeKey={changeKey} onChanged={() => setChangeKey((k) => k + 1)} onClose={() => undefined} variant="page" />
          </>
        ) : (
          <p style={{ margin: 0, padding: '1.25rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>Pick a person on the left. {dotWords}</p>
        )}
      </div>
    </div>
  )
}

function RailGroupLabel({ children }: { children: React.ReactNode }) {
  return <span style={{ fontSize: '0.65625rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', marginTop: '0.4rem' }}>{children}</span>
}

function RailButton({ row, selected, narrow, onClick }: { row: RailRow; selected: boolean; narrow: boolean; onClick: () => void }) {
  const dot = row.attention === 'red' ? '#dc2626' : row.attention === 'amber' ? '#f59e0b' : '#22c55e'
  if (narrow) {
    // A phone's line: a fingertip tall, the name at a size to read, and why the dot is amber or red in words under it.
    // The words say what the wide rail's short badge (23 · doc) stands for, so the badge is left out.
    const why = row.reasons.join(' · ')
    return (
      <button
        type="button"
        data-rail-person
        onClick={onClick}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          padding: '0.4rem 0.5rem',
          minHeight: PHONE_PRESS_MIN_HEIGHT,
          borderRadius: 6,
          border: 'none',
          background: selected ? 'var(--bg-blue-tint)' : 'transparent',
          color: selected ? 'var(--text-blue-800)' : 'var(--text-700)',
          fontWeight: selected ? 700 : 500,
          cursor: 'pointer',
          textAlign: 'left',
          fontFamily: 'inherit',
          fontSize: '0.9375rem',
          width: '100%',
        }}
      >
        <span aria-hidden style={{ width: 9, height: 9, borderRadius: '50%', background: dot, flexShrink: 0 }} />
        <span style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.name}</span>
          {why ? <span data-rail-why style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{why}</span> : null}
        </span>
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      title={row.reasons.join(' · ') || undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        padding: '0.22rem 0.4rem',
        borderRadius: 4,
        border: 'none',
        background: selected ? 'var(--bg-blue-tint)' : 'transparent',
        color: selected ? 'var(--text-blue-800)' : 'var(--text-700)',
        fontWeight: selected ? 700 : 500,
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: 'inherit',
        fontSize: 'inherit',
        width: '100%',
      }}
    >
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: '50%', background: dot, flexShrink: 0 }} />
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.name}</span>
      {row.badge ? <span style={{ marginLeft: 'auto', fontSize: '0.6875rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{row.badge}</span> : null}
    </button>
  )
}
