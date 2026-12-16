import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import SubPortalGlobeButton from '../../people/SubPortalGlobeButton'
import { setSubPortalGlobeState, useSubPortalGlobeState } from '../../../hooks/useSubPortalOffStates'
import { useAuth } from '../../../hooks/useAuth'
import { useToastContext } from '../../../contexts/ToastContext'
import { isAssistantLike } from '../../../lib/subcontractorLikeRole'
import { DESK_PORTAL_CREATE, deskPortalRow } from '../../../lib/people/deskPortalRow'
import { formatErrorMessage } from '../../../utils/errorHandling'
import { recordNavClick } from '../../../lib/navClickTelemetry'
import { buildSubComplianceBadges, type ComplianceBadge } from '../../../lib/people/subCompliance'
import { denverCalendarDayKey } from '../../../utils/dateUtils'
import { BTN_BLUE, Chip, DeskEmpty, DeskRow, DeskSection, deskBtn } from '../personDeskShared'

const TONE: Record<ComplianceBadge['state'], 'green' | 'amber' | 'red' | 'gray'> = { ok: 'green', expiring: 'amber', expired: 'red', missing: 'gray' }

export function PersonDeskPortalSection({ personId, displayName, changeKey }: { personId: string | null; displayName: string; changeKey: number }) {
  const [badges, setBadges] = useState<ComplianceBadge[] | null>(null)
  const [workOrders, setWorkOrders] = useState<{ offered: number; accepted: number } | null>(null)
  const [sheets, setSheets] = useState<number | null>(null)
  // The same state the globe reads, so the row and the globe's window cannot disagree (finding 1100).
  const portal = deskPortalRow(useSubPortalGlobeState(personId ?? ''))
  const { user, role } = useAuth()
  const { showToast } = useToastContext()
  const [creating, setCreating] = useState(false)
  // Whoever the globe lets manage a sub's portal may make its first link here.
  const canManage = role === 'dev' || role === 'master_technician' || isAssistantLike(role)

  /** The first link, made as the globe's own **Create their link** makes it. */
  const createLink = async () => {
    if (!personId) return
    setCreating(true)
    try {
      const { data, error } = await supabase.rpc('mint_sub_portal_link' as never, { p_person_id: personId, p_rotate: false } as never)
      if (error) throw error
      const res = data as unknown as { token?: string; error?: string }
      if (res.error) throw new Error(res.error)
      if (!res.token) throw new Error('No link returned')
      setSubPortalGlobeState(personId, 'active')
      showToast('Portal link created.', 'success')
      recordNavClick(user?.id, role, 'portal_link_minted', '#person-desk-portal')
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not create the link'), 'error')
    } finally {
      setCreating(false)
    }
  }

  useEffect(() => {
    if (!personId) return
    let cancelled = false
    void (async () => {
      const [{ data: docs }, { data: commitments }, { count }] = await Promise.all([
        supabase.from('person_contract_documents').select('doc_type, status, expires_at').eq('person_id', personId),
        supabase.from('step_commitments').select('status').eq('person_id', personId).in('status', ['offered', 'accepted']),
        supabase.from('people_labor_job_assignees').select('labor_job_id', { count: 'exact', head: true }).eq('person_id', personId),
      ])
      if (cancelled) return
      setBadges(buildSubComplianceBadges((docs ?? []) as Array<{ doc_type: string; status: string; expires_at: string | null }>, denverCalendarDayKey(Date.now())))
      const list = (commitments ?? []) as Array<{ status: string }>
      setWorkOrders({ offered: list.filter((c) => c.status === 'offered').length, accepted: list.filter((c) => c.status === 'accepted').length })
      setSheets(count ?? 0)
    })()
    return () => {
      cancelled = true
    }
  }, [personId, changeKey])

  if (!personId) {
    return (
      <DeskSection id="portal" title="Portal & paperwork">
        <DeskEmpty>The portal, compliance documents and work orders hang off the roster row. Create it from the header first.</DeskEmpty>
      </DeskSection>
    )
  }

  return (
    <DeskSection id="portal" title="Portal & paperwork">
      <DeskRow label="Portal" actions={<SubPortalGlobeButton personId={personId} personName={displayName} size={16} />}>
        {portal.chip ? <Chip tone={portal.chip.tone}>{portal.chip.words}</Chip> : null}
        <span style={{ color: 'var(--text-muted)' }} data-testid="desk-portal-words">{portal.words}</span>
        {portal.offersCreate && canManage ? (
          <button type="button" data-testid="desk-portal-create" style={deskBtn(BTN_BLUE, creating)} disabled={creating} onClick={() => void createLink()}>
            {creating ? 'Creating…' : DESK_PORTAL_CREATE}
          </button>
        ) : null}
      </DeskRow>
      <DeskRow
        label="Compliance"
        actions={
          <a href="/people?tab=contracts" style={{ fontSize: '0.75rem', color: 'var(--text-link)', textDecoration: 'none', whiteSpace: 'nowrap' }}>
            Contracts ›
          </a>
        }
      >
        {badges == null ? <span style={{ color: 'var(--text-muted)' }}>Loading…</span> : badges.length === 0 ? <span style={{ color: 'var(--text-muted)' }}>No documents on file</span> : badges.map((b) => (
          <Chip key={b.key} tone={TONE[b.state]}>
            {b.label}
          </Chip>
        ))}
      </DeskRow>
      <DeskRow label="Work orders">
        {workOrders == null ? (
          <span style={{ color: 'var(--text-muted)' }}>—</span>
        ) : workOrders.offered + workOrders.accepted === 0 ? (
          <span style={{ color: 'var(--text-muted)' }}>None open</span>
        ) : (
          <span>
            {workOrders.offered} offered · {workOrders.accepted} accepted, not settled
          </span>
        )}
      </DeskRow>
      <DeskRow
        label="Sheets"
        actions={
          <a href="/jobs?tab=subs&view=pay" style={{ fontSize: '0.75rem', color: 'var(--text-link)', textDecoration: 'none', whiteSpace: 'nowrap' }}>
            Sub Labor ›
          </a>
        }
      >
        {sheets == null ? '—' : `${sheets} sheet${sheets === 1 ? '' : 's'} linked`}
      </DeskRow>
    </DeskSection>
  )
}
