import type { CSSProperties } from 'react'
import { ACTION_KINDS, LEAD_DAYS, type ActionOwner, type ActionSetup } from '../../../lib/legal/legalActions'

export function LegalActionFields({ owners, setup, change, input }: {
  owners: readonly ActionOwner[]; setup?: ActionSetup; change: (s: ActionSetup) => void; input: CSSProperties
}) {
  const s: ActionSetup = setup ?? { ownerId: '', dateKind: '', days: 7 }
  const style = { ...input, minHeight: 44, minWidth: 0, width: '100%' }
  return <fieldset style={{ margin: 0, padding: 0, border: 0, minWidth: 0, fontSize: '0.8rem' }}>
    <legend style={{ padding: 0, marginBottom: 6, fontWeight: 600 }}>Office follow-up</legend>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,160px),1fr))', gap: 8 }}>
      <label>Responsible person<select required style={style} value={s.ownerId} onChange={e => change({ ...s, ownerId: e.target.value })}>
        <option value="">Choose owner</option>
        {owners.map(o => <option key={o.id} value={o.id}>{o.name || 'Office user'}</option>)}
      </select></label>
      <label>Date type<select required style={style} value={s.dateKind} onChange={e => change({ ...s, dateKind: e.target.value as ActionSetup['dateKind'] })}>
        <option value="">Choose type</option>
        {Object.entries(ACTION_KINDS).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
      </select></label>
      <label>Start reminding<select style={style} value={s.days} onChange={e => change({ ...s, days: Number(e.target.value) })}>
        {LEAD_DAYS.map(n => <option key={n} value={n}>{n} day{n === 1 ? '' : 's'} before</option>)}
      </select></label>
    </div>
    <div style={{ marginTop: 6 }}>The owner sees an in-app reminder in Needs you until completion. Dates use Central time. Verify legal dates against the source.</div>
    {!owners.length && <div role="alert">No eligible owners loaded. Refresh the desk to retry.</div>}
  </fieldset>
}
