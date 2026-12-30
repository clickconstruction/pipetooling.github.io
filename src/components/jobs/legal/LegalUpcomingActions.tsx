import { DiscoveryQuestions } from './DiscoveryQuestions'
import { useState } from 'react'
import { notifyLegalActions, useLegalActions } from '../../../hooks/useLegalActions'
import { ACTION_KINDS, actionArgs, dueWords, filterActions, type ActionOwner, type LegalAction } from '../../../lib/legal/legalActions'
import { legalRpc } from '../../../lib/legal/legalRpc'
import { DESK_LOOK, PlanForm } from './LegalTimelinePanel'
import { btn, btnPrimary, MUTED, pill, sheetInput } from './legalDeskShared'

const control = { ...sheetInput, minHeight: 44, minWidth: 0, boxSizing: 'border-box' as const }
const button = { ...btn, minHeight: 44, justifyContent: 'center' }
const row = { display: 'flex', flexWrap: 'wrap' as const, alignItems: 'center', gap: 8 }

export function LegalUpcomingActions({ viewerId, owners, open, onSaved, accountKeys, requests = [] }: {
  requests?: React.ReactNode[]
  accountKeys?: readonly string[]; viewerId: string; owners: readonly ActionOwner[]; open: (key: string) => void; onSaved: () => void
}) {
  const { data, error, reload } = useLegalActions(viewerId, false)
  const [adding, setAdding] = useState(false)
  const [matterId, setMatterId] = useState('')
  const selected = data?.matters?.find(m => m.id === matterId)
  const [scope, choose] = useState('all')
  const [kind, setKind] = useState('')
  const [query, search] = useState('')
  const [edit, setEdit] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [busy, saving] = useState(false)
  const [message, setMessage] = useState('')
  const items = data?.items ?? []
  const visible = filterActions(items, viewerId, scope, kind, query)
  const write = async (fn: string, args: Record<string, unknown>) => {
    saving(true)
    setMessage('')
    try {
      const problem = await legalRpc(fn, args)
      if (problem) { setMessage(problem); return false }
      setEdit(null)
      setConfirm(null)
      if (adding) {
        setAdding(false)
        choose('all')
        setKind('')
        search('')
      }
      notifyLegalActions()
      onSaved()
      setMessage('Timeline updated.')
      return true
    } catch {
      setMessage('Could not confirm the change. Refresh before trying again.')
      return false
    } finally {
      saving(false)
    }
  }
  function controls(a: LegalAction) {
    return <div style={row}>
      {!a.personal && (!accountKeys || accountKeys.includes(a.payer_key)) && <button style={button} type="button" onClick={() => open(a.payer_key)}>Open timeline</button>}
      <button disabled={busy} style={button} type="button" onClick={() => { setAdding(false); setEdit(a.id); setConfirm(null); setMessage('') }}>Edit step</button>
      {confirm === a.id ? <>
        <button disabled={busy} style={{ ...btnPrimary, minHeight: 44 }} type="button" onClick={() => void write('legal_plan_mark_done', { p_entry_id: a.id, p_done_on: data?.today, p_note: '' })}>Confirm done today</button>
        <button style={button} type="button" onClick={() => setConfirm(null)}>Cancel</button>
      </> : <button disabled={busy} style={button} type="button" onClick={() => { setAdding(false); setEdit(null); setConfirm(a.id); setMessage('') }}>Mark done</button>}
    </div>
  }
  return <section aria-label="Upcoming legal actions" style={{ overflowY: 'auto', minHeight: 0, flex: 1, padding: 16, color: 'var(--text-base)' }}>
    <div style={{ maxWidth: 1080, margin: '0 auto' }}>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>Next actions</h3>
        <button type="button" style={button} onClick={reload}>Refresh</button>
      </div>
      <DiscoveryQuestions key={viewerId} owners={owners} />
      {requests.length > 0 && <div className="ld-actions"><h3>Firm requests · {requests.length}</h3>{requests}</div>}
      <h4 style={{ marginBottom: 0 }}>Planned steps</h4>
      <p style={{ ...MUTED, fontSize: '0.86rem', margin: '6px 0 12px' }}>Open steps across matters, earliest first. Check the lien clock separately for calculated deadlines.</p>
      {error ? <p role="alert">Could not check legal actions. Refresh to retry.</p> : !data ? <p role="status">Checking open steps…</p> : <>
        <div style={{ ...row, marginBottom: 14 }}>
          {Boolean(data.matters?.length) && <button type="button" disabled={busy} style={{ ...btnPrimary, minHeight: 44 }} aria-expanded={adding}
            onClick={() => { setAdding(!adding); setEdit(null); setConfirm(null); setMessage('') }}>{adding ? 'Close form' : 'Plan a step'}</button>}
          {pill(`${data.overdue} overdue`, data.overdue ? 'stop' : 'neutral')}
          {pill(`${data.todayCount} due today`, data.todayCount ? 'warn' : 'neutral')}
          {pill(`${data.unassigned} unassigned`, data.unassigned ? 'warn' : 'neutral')}
          <span style={MUTED}>{data.today} · Central</span>
        </div>
        {adding && <div style={{ marginBottom: 16 }}>
          <label>Matter<select value={matterId} style={control} onChange={e => setMatterId(e.target.value)}>
            <option value="">Choose an active matter</option>
            {data.matters?.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select></label>
          {selected && <>
            <p style={MUTED}>Step text and notes follow normal firm sharing. Keep private strategy out of shared notes.</p>
            <PlanForm key={selected.id} look={DESK_LOOK} todayYmd={data.today} busy={busy} btn={button}
              owners={selected.personal ? owners.filter(o => o.role === 'dev') : owners}
              onCancel={() => setAdding(false)}
              initial={{ on: data.today, body: '', notes: '' }}
              onSave={draft => write('legal_action_save', actionArgs(selected.id, null, draft))} />
          </>}
        </div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,210px),1fr))', gap: 10 }}>
          <select style={control} aria-label="Show actions" value={scope} onChange={e => choose(e.target.value)}>
            <option value="all">All open steps</option><option value="mine">Assigned to me</option>
            <option value="reminders">My reminders + unassigned due</option>
            <option value="overdue">Overdue</option><option value="triage">Needs owner or date type</option>
          </select>
          <select style={control} aria-label="Filter date type" value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">All date types</option>
            {Object.entries(ACTION_KINDS).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input type="search" aria-label="Search actions" placeholder="Matter, step, owner or date" value={query} onChange={e => search(e.target.value)} style={control} />
        </div>
        <p role="status" style={{ fontSize: '0.85rem' }}>{message} Showing {visible.length} of {items.length} open steps.</p>
        {!visible.length && <p>{items.length ? 'No matches. Try a different filter.' : 'Plan a step here or on a matter’s Timeline.'}</p>}
        {visible.map(a => <article key={a.id} style={{ padding: '14px 0', borderTop: '1px solid var(--border)', overflowWrap: 'anywhere' }}>
          <div style={row}>
            <strong><time dateTime={a.due}>{a.due}</time></strong>
            {pill(dueWords(a.remaining), a.remaining < 0 ? 'stop' : a.remaining <= a.days ? 'warn' : 'neutral')}
            {pill(a.action_kind ? ACTION_KINDS[a.action_kind] : 'Needs date type', a.action_kind ? 'blue' : 'warn')}
            <span>{a.owner_id ? a.owner_name || 'Assigned' : 'Needs owner'}</span>
            <span style={MUTED}>· {a.days}d reminder</span>
          </div>
          <div style={{ ...row, justifyContent: 'space-between', marginTop: 8 }}>
            <div style={{ flex: '1 1 275px', minWidth: 0 }}>
              <div style={{ ...MUTED, fontSize: '0.84rem' }}>{a.payer_name}</div>
              <strong>{a.body}</strong>
            </div>
            {edit !== a.id && controls(a)}
          </div>
          {edit === a.id && <>
            {a.deadline_key && <p>Linked lien deadline retained. Review timing on the matter’s Timeline.</p>}
            <PlanForm look={DESK_LOOK} todayYmd={data.today} busy={busy} btn={button}
              title="Edit planned step" saveLabel="Save step" onCancel={() => setEdit(null)}
              owners={a.personal ? owners.filter(o => o.role === 'dev') : owners}
              initial={{ on: a.due, body: a.body, notes: a.notes ?? '', deadlineKey: a.deadline_key,
                setup: { ownerId: a.owner_id ?? '', dateKind: a.action_kind ?? '', days: a.days } }}
              onSave={draft => write('legal_action_save', actionArgs(a.matter_id, a.id, draft))} />
          </>}
        </article>)}
      </>}
    </div>
  </section>
}
