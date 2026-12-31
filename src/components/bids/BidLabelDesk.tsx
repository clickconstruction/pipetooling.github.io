import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { EmptyState } from '../EmptyState'
import { Pencil } from 'lucide-react'
import { useOptionalAuth } from '../../hooks/useAuth'
import { PlumbingHistoryContext } from '../../hooks/usePlumbingHistory'
import { editable, eligibleLabelBid, needsLabels, reviewOrder, workName, type BidLabels, type LabelBid } from '../../lib/research/bidLabels'
import { projectTypes, workTypes } from '../../lib/research/plumbingHistory'
import type { PermitComparisons } from '../../lib/research/bidPermitComparison'

import './BidLabelDesk.css'

type Desk = { open: (bid?: LabelBid) => void; count: number; eligible: (b: LabelBid) => boolean }
const DeskContext = createContext<Desk | null>(null)
const title = (b: LabelBid) => [b.bid_number, b.project_name].filter(Boolean).join(' · ') || 'Untitled bid'
const owner = (b: LabelBid) => (Array.isArray(b.estimator) ? b.estimator[0] : b.estimator)?.name || (b.estimator_id ? 'Assigned' : 'Unassigned')
const stage = (b: LabelBid) => b.working_board_archived_at ? 'Archived' : b.bid_date_sent ? 'Sent' : 'Working'

export function ReviewLabels({icon}: {icon?: React.ReactNode}) {
  const desk = useContext(DeskContext)
  const labels = useContext(PlumbingHistoryContext)?.labels
  if (!desk || !labels || labels.rows === undefined) return null
  if (!labels.rows) return <button type="button" onClick={() => void labels.refresh()}>Retry bid labels</button>
  return <button type="button" className="bl-review" onClick={() => desk.open()}>
    {icon}{desk.count ? <>Needs labels <b>{desk.count}</b></> : 'All labeled'}
  </button>
}

export function BidLabelLine({ bid, phone }: { bid: LabelBid; phone?: boolean }) {
  const desk = useContext(DeskContext)
  const rows = useContext(PlumbingHistoryContext)?.labels?.rows
  if (!rows || !desk?.eligible(bid)) return null
  const row = rows.get(bid.id)
  return <button type="button" className={'bl-line' + (phone ? ' bl-phone' : '')}
    aria-label={'Review labels for ' + title(bid) + ' · ' + (row?.category || 'Missing type') + ' · ' + (row?.work ? workName(row.work) : 'Missing work')}
    onKeyDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}
    onClick={e => { e.stopPropagation(); desk.open(bid) }}>
    <span data-missing={!row?.category}>{row?.category || '+ Type'}</span>
    <span data-missing={!row?.work}>{row?.work ? workName(row.work) : '+ Work'}</span>
    <Pencil size={13} aria-hidden />
  </button>
}

type Active = { bid: LabelBid; before?: BidLabels }
type Props = { bids: LabelBid[]; comparisons?: PermitComparisons; children: ReactNode }
export function BidLabelDesk({ bids, comparisons, children }: Props) {
  const auth = useOptionalAuth()
  const user = auth?.user?.id ?? ''
  const state = useContext(PlumbingHistoryContext)
  const labels = state?.labels
  const rows = labels?.rows
  const [shown, show] = useState(false)
  const [active, select] = useState<Active>()
  const [scope, filter] = useState('All')
  const [query, search] = useState('')
  const [queue, list] = useState(false)
  const [saving, lock] = useState(false)
  const [notice, say] = useState('')
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!shown || !dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [shown, user])
  const eligible = (b: LabelBid) => !!eligibleLabelBid(b, comparisons)
  const canEdit = (b: LabelBid) => editable(b, user, auth?.role === 'dev', !!auth?.readOnly)
  const included = bids.filter(eligible)
  const pending = rows ? included.filter(b => needsLabels(rows.get(b.id))) : []
  const mine = pending.filter(b => b.estimator_id === user)
  const unassigned = pending.filter(b => !b.estimator_id)
  const visible = (scope === 'Mine' ? mine : scope === 'Unassigned' ? unassigned : pending)
    .filter(b => (title(b) + ' ' + owner(b)).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => reviewOrder(a, rows?.get(a.id)) - reviewOrder(b, rows?.get(b.id)))
  function pick(bid?: LabelBid) {
    select(bid ? { bid, before: rows?.get(bid.id) } : undefined)
    ref.current?.scrollTo?.(0, 0)
  }
  function open(bid?: LabelBid) {
    say(''); search(''); filter(mine.length ? 'Mine' : 'All')
    list(!bid); pick(bid); show(true)
  }
  function close() {
    if (saving) return
    show(false); select(undefined)
  }
  async function save(category: string, work: string) {
    if (!active || !labels || !canEdit(active.bid) || saving) return
    lock(true); say('')
    try {
      await labels.save(active.bid.id, active.before, category, work)
      const next = visible.find(b => b.id !== active.bid.id && canEdit(b))
      if (queue && category && work && next) pick(next)
      else if (queue) pick()
      else { show(false); select(undefined) }
      say(category && work ? 'Labels saved.' : 'Saved. Missing fields stay in review.')
    } catch {
      say('Could not save. Another person may have changed the labels. Close and reopen to check the latest values.')
      await labels.refresh()
    } finally { lock(false) }
  }
  const available = !!labels && !!user && !!included.length
  return <DeskContext.Provider value={available ? { open, count: pending.length, eligible } : null}>
    {children}
    {available && shown && <dialog ref={ref} className="bl-dialog" aria-label="Review bid labels"
      onCancel={e => { e.preventDefault(); close() }} onKeyDown={e => e.stopPropagation()}
      onClick={e => { if (e.target === ref.current) close() }}>
      <div>
        <header><strong>{active ? 'Bid labels' : 'Needs labels · ' + pending.length}</strong>
          <button type="button" disabled={saving} onClick={close}>Close</button></header>
        {notice && <p role="status">{notice}</p>}
        {!rows ? <button type="button" onClick={() => void labels?.refresh()}>Reload labels</button> :
          active ? <EditLabels key={active.bid.id} {...active} saving={saving} canEdit={canEdit(active.bid)}
            queued={queue} save={save} back={() => { say(''); pick() }}
            suggestion={state?.history?.profiles.get(active.bid.id)?.suggestion} /> : <>
            <nav aria-label="Review by estimator">{[['Mine', mine.length], ['Unassigned', unassigned.length], ['All', pending.length]].map(([name, count]) =>
              <button type="button" key={name} aria-pressed={name === scope} onClick={() => filter(String(name))}>{name} · {count}</button>)}</nav>
            <input type="search" aria-label="Find a bid or estimator" placeholder="Bid number, project or estimator" value={query} onChange={e => search(e.target.value)} />
            <small>All visible plumbing bids, including archived bids. Working bids and conflicting clues come first.</small>
            {!visible.length && <EmptyState compact main={query ? 'No bids match this search.' : 'No bids need review in this view.'}
              next={pending.length ? { label: 'Show all pending bids', onPress: () => { filter('All'); search('') } }
                : { label: 'Return to board', onPress: close }} />}
            {visible.map(b => {
              const row = rows.get(b.id)
              return <button type="button" key={b.id} className="bl-item" onClick={() => { say(''); pick(b) }}>
                <strong>{title(b)}</strong><small>{stage(b)} · {owner(b)}{!canEdit(b) && ' · View only'}</small>
                <span>{row?.category || 'Type needed'} · {row?.work ? workName(row.work) : 'Work needed'}
                  {reviewOrder(b, row) % 2 === 0 && ' · Conflicting clues'}</span>
              </button>
            })}
          </>}
      </div>
    </dialog>}
  </DeskContext.Provider>
}

function EditLabels({ bid, before, queued, back, saving, save, canEdit, suggestion }: Active & {
  saving: boolean; queued: boolean; canEdit: boolean; back: () => void
  save: (category: string, work: string) => Promise<void>
  suggestion?: { category: string; work: string }
}) {
  const [category, type] = useState(before?.category || '')
  const [work, kind] = useState(before?.work || '')
  return <>
    {queued && <button type="button" onClick={back} disabled={saving}>← Review list</button>}
    <h3>{title(bid)}</h3>
    <small>{stage(bid)} · {owner(bid)} · {before?.reviewed ? 'Saved by a reviewer' : 'Check the evidence'}</small>
    {(['Project type', 'Work'] as const).map((name, i) => {
      const clue = before?.seed?.[i]
      const choices = i ? workTypes : projectTypes
      const change = i ? kind : type
      const fallback = i ? suggestion?.work : suggestion?.category
      const options = [...new Set(clue ? clue.e.map(entry => entry[1]) : fallback ? [fallback] : [])]
      return <section key={name}>
        <label>{name}<select value={i ? work : category} disabled={!canEdit || saving} onChange={e => change(e.target.value)}>
          <option value="">Unlabeled</option>
          {choices.map(v => <option key={v} value={v}>{workName(v)}</option>)}
        </select></label>
        <small>{clue?.state === 'conflict' ? 'Conflicting clues. Choose the correct label.' :
          options.length ? 'Source clues' : 'No reliable clue. Check the plans or permit.'}</small>
        {options.filter(v => choices.includes(v)).map(v => <div key={v} className="bl-clue">
          <button type="button" disabled={!canEdit || saving} onClick={() => change(v)}>{workName(v)}</button>
          <small>{clue ? clue.e.filter(e => e[1] === v).map(([source,,page, more]) =>
            source + (page ? ' p. ' + page + (more ? '+' : '') : '')).join(' · ') : 'Name or permit suggestion'}</small>
        </div>)}
      </section>
    })}
    {canEdit ? <footer><button type="button" disabled={saving || (!before && !category && !work)}
      onClick={() => void save(category, work)}>{saving ? 'Saving…' : !category || !work ? 'Save partial' : queued ? 'Save & next' : 'Save labels'}</button></footer>
      : <p>View only. The assigned estimator, account manager or a developer can correct these labels.</p>}
  </>
}
