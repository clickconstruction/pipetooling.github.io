import { loadSentPrintsForJobs } from '../../../lib/sent/sentCopiesIo'
import { sentCopyLines } from '../../../lib/sent/sentCopies'
import { SentCopyRows } from '../../documents/SentCopyRows'
import { useEffect, useRef, useState } from 'react'
import { BookOpen, CalendarDays, ChevronRight, FileText, FolderOpen, Landmark, LayoutDashboard, Mail, NotebookPen, Plus, ReceiptText } from 'lucide-react'
import { jobColors, pendingFirmRequests } from './legalWorkspaceData'
import type { LegalEntryRow } from '../../../lib/legal/legalMatters'
import type { LegalPacket } from '../../../lib/legal/legalPacket'
import { planMetaOf } from '../../../lib/legal/legalTimeline'
import type { DeskQuestion } from '../../../lib/legal/deskQuestions'
import { btn, btnPrimary, pill, TAB_LABELS, type Tab } from './legalDeskShared'
import './LegalWorkspace.css'

const groups = [
  ['Case', [['overview', LayoutDashboard], ['account', ReceiptText], ['fees_steps', Landmark]]],
  ['Records', [['communications', Mail], ['evidence', FolderOpen], ['paper', FileText]]],
  ['Analysis', [['narrative', NotebookPen], ['timeline', CalendarDays], ['themes', BookOpen]]],
] as const

export function WorkspaceTabs({ tab, themes, mail, press }: {
  tab: Tab; themes: boolean; mail: boolean; press: (tab: Tab) => void
}) {
  return <nav className="ld-tabs" aria-label="Case sections" data-legal-desk-tabs>
    {groups.map(([group, tabs]) => <div key={group}>
      <strong>{group}</strong>
      <div role="tablist" aria-label={group}>
        {tabs.map(([key, Icon]) => (key === 'themes' && !themes) || (key === 'communications' && !mail) ? null :
          <button type="button" key={key} role="tab" aria-selected={key === tab} data-testid={'legal-desk-tab-' + key} onClick={() => press(key)}>
            <Icon size={16} aria-hidden />{key === 'fees_steps' ? 'Firm & costs' : TAB_LABELS[key]}
          </button>)}
      </div>
    </div>)}
  </nav>
}

export function JobRecords({ jobs, focus, choose, manage }: {
  jobs: LegalPacket['account']['jobs']; focus: string; choose: (id: string) => void; manage?: () => void
}) {
  const order = jobs.map(j => j.jobId).sort((a,b) => a.localeCompare(b))
  return <div className="ld-jobs" role="group" aria-label="Job records">
    <strong>Job records</strong>
    {jobs.length > 1 && <button type="button" aria-pressed={!focus} onClick={() => choose('')}>All jobs</button>}
    {jobs.map(j => {
      const [color,background] = jobColors[order.indexOf(j.jobId) % jobColors.length]!
      return <button type="button" key={j.jobId} style={{ color, background }} aria-pressed={focus === j.jobId || jobs.length === 1}
        onClick={() => choose(j.jobId)}>{[j.label, j.name || j.address].filter(Boolean).join(' · ')}</button>
    })}
    {manage && <button type="button" aria-haspopup="dialog" onClick={manage}><Plus size={16} aria-hidden />Add to case</button>}
  </div>
}

export function CaseSummary({ questions, go }: { questions: DeskQuestion[]; go: (tab: Tab) => void }) {
  const [ready, claim, net, risk] = questions
  function answer(item?: DeskQuestion) {
    return item && <span><small>{item.label}</small><b>{item.answer} {item.chip && pill(item.chip.text, item.chip.tone)}</b>{item.why}</span>
  }
  return <div className="ld-summary">
    <button type="button" onClick={() => go('paper')}>{answer(ready)}<strong>Check paperwork →</strong></button>
    <button type="button" onClick={() => go('account')}>{answer(claim)}{answer(net)}<strong>Review account →</strong></button>
    <button type="button" onClick={() => go('timeline')}>{answer(risk)}<strong>Check timeline →</strong></button>
  </div>
}

// Read the existing questions and planned events. Never make a second to-do to mirror a question.
export function CaseActions({ entries, openRequest, timeline, owner, children }: {
  children?: React.ReactNode
  entries: LegalEntryRow[]; openRequest: (id: string) => void; timeline: () => void; owner: (id?: string | null) => string | null
}) {
  const requests = pendingFirmRequests(entries)
  const actions = entries.filter(e => e.kind === 'plan' && !e.voided_at && !planMetaOf(e.meta, e.via_portal).doneAt)
    .sort((a,b) => a.occurred_on.localeCompare(b.occurred_on))
  return <section className="ld-actions" aria-label="Next actions">
    <div><h3>Next actions</h3><button type="button" style={btn} onClick={timeline}>Open timeline</button></div>
    {children}
    {requests.map(({entry}) => <button className="ld-action" type="button" key={entry.id} onClick={() => openRequest(entry.id)}>
      <span>Firm request · {entry.occurred_on}</span><b>{entry.body}</b><ChevronRight size={16} aria-hidden /></button>)}
    {actions.slice(0,3).map(e => <button className="ld-action" type="button" key={e.id} onClick={timeline}>
      <span>{e.occurred_on} · {owner(e.action_owner_id) || (e.action_owner_id ? 'Assigned' : 'Unassigned')}</span><b>{e.body}</b><ChevronRight size={16} aria-hidden /></button>)}
    {!actions.length && !requests.length && <p>Plan a step on the timeline. Open firm requests also appear here.</p>}
    {actions.length > 3 && <p>Showing the earliest 3 of {actions.length} planned steps.</p>}
  </section>
}

export function PrintReview({ source, build, contacts, jobs, held, recipient, close, file, canFile }: {
  source: string; build: (omitLedger: boolean, omitted: string[]) => string; contacts: LegalPacket['theirWord']['timeline']
  jobs: string[]; held: number; recipient: string; close: () => void; file: (recipient: string, reviewedHtml: string) => boolean; canFile: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const sent = useRef(false)
  const [name, setName] = useState(recipient)
  const [confirmed, confirm] = useState(false)
  const [original] = useState(source)
  const changed = original !== source
  const [omitLedger, setOmitLedger] = useState(false)
  const [omitted, omit] = useState<string[]>([])
  const reviewed = changed ? '' : build(omitLedger, omitted)
  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    return () => el?.close()
  }, [])
  return <dialog ref={dialog} aria-label="Review print packet" className="ld-print" onCancel={close}>
    <div><h2>Review print packet</h2><button type="button" style={btn} onClick={close}>Cancel</button></div>
    <p>{jobs.join(' · ')} · {held} held back from the contact history. This is the print copy. Portal access is separate.</p>
    {!changed && <>
      <details onToggle={() => confirm(false)}>
        <summary>Choose details for this copy · {omitted.length + Number(omitLedger)} excluded</summary>
        <p>These choices affect this print only. Account totals and the portal stay unchanged.</p>
        <label><input type="checkbox" checked={!omitLedger} onChange={() => { setOmitLedger(!omitLedger); confirm(false) }}/>Invoice and payment details</label>
        {contacts.filter(e => e.shared).map(e => <label key={e.key}>
          <input type="checkbox" checked={!omitted.includes(e.key)} onChange={() => {
            omit(omitted.includes(e.key) ? omitted.filter(key => key !== e.key) : [...omitted, e.key])
            confirm(false)
          }}/>{e.ymd} · {e.jobLabel} · {e.text}
        </label>)}
      </details>
      <iframe sandbox="" title="Packet as printed" srcDoc={reviewed} />
    </>}
    {changed ? <p role="alert">The packet changed. Close this preview and review the new copy.</p> :
      canFile ? <>
        <label>Recipient for the filing record <input value={name} maxLength={160} onChange={e => { setName(e.target.value); confirm(false) }} /></label>
        <label><input type="checkbox" checked={confirmed} onChange={e => confirm(e.target.checked)} /> I reviewed the jobs, recipient and contents. Opening print records a sent copy even if I cancel printing. No email is sent.</label>
        <button type="button" disabled={!confirmed || !name.trim()} style={btnPrimary} onClick={() => {
          if (sent.current || !confirmed || !name.trim()) return
          sent.current = true
          if (file(name.trim(), reviewed)) close()
          else sent.current = false
        }}>Print and file copy</button>
      </> : <p>Preview only. A reviewer with permission can print and file a copy.</p>}
  </dialog>
}


export function PacketHistory({ jobIds }: { jobIds: string[] }) {
  const [opened, open] = useState(false)
  const [attempt, refresh] = useState(0)
  const [result, setResult] = useState<Awaited<ReturnType<typeof loadSentPrintsForJobs>>>()
  const key = JSON.stringify(jobIds)
  useEffect(() => {
    if (!opened) return
    let current = true
    setResult(undefined)
    void loadSentPrintsForJobs(['legal_packet'], JSON.parse(key)).then(r => { if (current) setResult(r) })
    return () => { current = false }
  }, [opened, key, attempt])
  return <details className="ld-history" onToggle={event => open(event.currentTarget.open)}>
    <summary>Packet copy history</summary>
    {opened && <>
      <p>Print records for these jobs. A print does not confirm delivery. <button type="button" style={btn} onClick={() => refresh(attempt + 1)}>Refresh copies</button></p>
      {result === undefined ? <p role="status">Checking filed copies…</p> : !result ? <p role="alert">Could not check copies. Try Refresh copies.</p> :
        <>
          {!result.whole && <p role="status">Older copies may be missing.</p>}
          {result.copies.length ? <SentCopyRows lines={sentCopyLines(result.copies)} rowTestId="legal-copy"/> :
            <p>No print records returned. If you just printed, refresh after filing finishes.</p>}
        </>}
    </>}
  </details>
}
