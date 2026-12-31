import { EstimateHistory } from './EstimateHistory'
import { EstimatingInsights, BidComparison, ShareButton, type Explore } from './EstimatingInsights'
import type { Insight } from '../../lib/research/estimatingInsights'
import { projectTypes, workTypes } from '../../lib/research/plumbingHistory'
import { workName } from '../../lib/research/bidLabels'
import { ConsolidatedToolbar, type ConsolidatedControls } from './ConsolidatedToolbar'
import { bidBoardLastContactParts } from '../../lib/bids/bidBoardDateCells'
import { EmptyState } from '../EmptyState'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { BidWithBuilder as Bid } from '../../types/bidWithBuilder'
import type { BidFlow, BidFlowStep } from '../../lib/bids/bidFlow'
import type { BidFormFocus } from '../../lib/bids/bidFormFocus'
import type { GcPacket } from '../../lib/bids/gcPackets'
import type { SubmissionSectionKey as Stage } from '../../lib/bids/submissionSections'
import { groups, readTrial, teamTask, type Trial } from '../../lib/bids/teamBoard'
import { formatBidDueTime } from '../../lib/bids/formatBidDueTime'
import { compareBidsForBidBoardPendingRecency } from '../../lib/compareBidsForBidBoardDueDate'
import { formatWorkDateYmdFriendly, formatWorkDateYmdMonthDayShort as short, todayYmdInAppTz } from '../../utils/dateUtils'
import { Money } from '../Money'
import { BidEvaluateChecklistModal } from './BidEvaluateChecklistModal'
import { BidPlansPanel } from './BidPlansPanel'
import { ReviewActions } from './BidReview'
import { bidDevelopmentName } from '../../lib/bids/bidBoardDevelopment'
import { compareActivity, reviewOf, statusOf, type Filters } from '../../lib/bids/bidVisibility'
import './BidTeamBoard.css'
import './ConsolidatedBoard.css'

import { Users, Bot, ChevronDown, Map as MapIcon, ChartNoAxesCombined } from 'lucide-react'

type Props = {
  consolidated?: ConsolidatedControls & {
    filters: Filters
    highlight?: string | null
    map?: (rows: Bid[]) => ReactNode
    insights?:Insight[]
    phone?:boolean
    review?:ReactNode
    historyNotice?:ReactNode
    health: boolean
    jumps: (bid: Bid) => ReactNode
    customer: (bid: Bid) => void
    labels: (bid: Bid) => ReactNode
  }
  selfStyle: {backgroundColor:string;color:string}
  robotStatus?: (bid:Bid)=>string
  userId: string
  searching: boolean
  emptyBoard: ReactNode
  buckets: Record<Stage, Bid[]>
  packets: Record<string, GcPacket[]>
  flow: (bid: Bid) => BidFlow
  value: (bid: Bid) => number | null
  shortcuts: (bid: Bid) => ReactNode
  context: (bid: Bid) => ReactNode
  links: (bid: Bid, preview: ReactNode) => ReactNode
  due: (bid: Bid) => ReactNode
  contact: (bid: Bid) => ReactNode
  price: (bid: Bid) => void
  mark: (bid: Bid) => ReactNode
  expanded: string | null
  expand: (id: string) => void
  details: (bid: Bid) => ReactNode
  alternate: (bid: Bid) => ReactNode
  edit: (bid: Bid, opts?: { focus?: BidFormFocus }) => void
  call: (bid: Bid) => void
  step: (bid: Bid, step: BidFlowStep) => void
  letter: (bid: Bid) => void
  sets: (bid: Bid) => number
  picker: (bid: Bid) => void
}

const tabs = ['Worklist', 'Sent bids', 'Go/no-go', 'Waiting', 'Pipeline'] as const
type Tab = (typeof tabs)[number]

function person(raw: Bid['estimator'], id: string | null) {
  const user = Array.isArray(raw) ? raw[0] : raw
  return { id: user?.id || id || '', name: user?.name || user?.email || (id ? 'Assigned' : 'Unassigned') }
}

function Amount({ value }: { value: number }) {
  return <Money amount={value} cents={!Number.isInteger(value)} />
}

function TrialEditor({
  bid,
  trial,
  save,
  close,
  partial,
}: {
  partial: boolean
  bid: Bid
  trial: Trial
  save: (trial: Trial) => void
  close: () => void
}) {
  const [on, setOn] = useState(trial.wait?.on ?? '')
  const [until, setUntil] = useState(trial.wait?.until ?? '')
  const [checklist, setChecklist] = useState(false)
  return (
    <div
      className="bt-edit"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !checklist) close()
      }}
    >
      <div className="bt-line">
        <strong>{bid.project_name} · My next step</strong>
        <span>Only in this browser. {trial.stage === 'unsent' && !partial && 'Passing keeps this bid in Pipeline.'}</span>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
      {trial.stage === 'unsent' && !partial && (
        <div className="bt-line">
          <b>Go/no-go</b>
          <button type="button" onClick={() => setChecklist(true)}>
            Evaluation checklist
          </button>
          <button type="button" aria-pressed={trial.decision === 'go'} onClick={() => save({ ...trial, decision: 'go' })}>
            Go
          </button>
          <button
            type="button"
            aria-pressed={trial.decision === 'pass'}
            onClick={() => save({ stage: trial.stage, decision: 'pass' })}
          >
            Pass
          </button>
          {trial.decision && (
            <button type="button" onClick={() => save({ ...trial, decision: undefined })}>
              Reset decision
            </button>
          )}
        </div>
      )}
      {trial.decision !== 'pass' && (
        <form
          className="bt-line"
          onSubmit={(e) => {
            e.preventDefault()
            if (on.trim()) save({ ...trial, wait: { on: on.trim(), until } })
          }}
        >
          <label>
            Waiting on{' '}
            <input
              required
              maxLength={100}
              placeholder="Who or what? e.g. Eli · copper quote"
              value={on}
              onChange={(e) => setOn(e.target.value)}
            />
          </label>
          <label>
            Check back <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
          </label>
          <button type="submit" disabled={!on.trim()}>
            Save wait
          </button>
          {trial.wait && (
            <button type="button" onClick={() => save({ ...trial, wait: undefined })}>
              Resolve wait
            </button>
          )}
        </form>
      )}
      {checklist && <BidEvaluateChecklistModal onClose={() => setChecklist(false)} />}
    </div>
  )
}

export function BidTeamBoard(p: Props) {
  const c = p.consolidated
  const [reportBid,selectReportBid]=useState('')
  const [report,display]=useState<Explore>()
  const [category,setCategory]=useState(''),[work,setWork]=useState('')
  const data=useMemo(()=>new Map(c?.insights?.map(r=>[r.id,r])),[c?.insights])
  const explore=(options:Explore)=>{selectReportBid('');display(options);requestAnimationFrame(()=>document.querySelector('.ei:not(.ei-detail)')?.scrollIntoView({block:'start'}))}
  const saved=c?.personal.view
  const [teamCompact, setTeamCompact] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const bySite = !!c?.filters.group
  const [teamPerson, teamChoosePerson] = useState<string>()
  const [teamRobot, teamChooseRobot] = useState<string>()
  const [teamTab, changeTab] = useState<Tab>('Worklist')
  const [personGrouping, setByPerson] = useState(false)
  const [teamFilter, changeFilter] = useState('*')
  const compact=saved?.compact??teamCompact
  const personKey=saved?saved.personKey:teamPerson
  const robotKey=saved?saved.robotKey:teamRobot
  const view:Tab=saved?.tab??teamTab
  const filter=saved?.person??teamFilter
  const byPerson=!bySite&&(saved?.byPerson??personGrouping)
  const clear=()=>{if(c)c.personal.update({personKey:undefined,robotKey:undefined});else {teamChoosePerson(undefined);teamChooseRobot(undefined)}}
  const setTab=(v:Tab)=>{
    if(c&&v!=='Go/no-go'){
      c.personal.update({tab:v,personKey:undefined,robotKey:undefined})
    }else{clear();changeTab(v)}
  }
  const setFilter=(id:string)=>{
    if(c)c.personal.update({person:id,personKey:undefined,robotKey:undefined})
    else {clear();changeFilter(id)}
  }
  const tag = (who:{id:string;name:string}) => who.id===p.userId ? <mark className="bt-me-tag" style={p.selfStyle} title="You">{who.name}</mark> : who.name
  const [editing, setEditing] = useState<string>()
  const [preview, setPreview] = useState<Bid>()
  const [trials, setTrials] = useState<Record<string, Trial>>({})
  const [storageError, setStorageError] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const today = todayYmdInAppTz(now)
  const prefix = `bid-team:v1:${p.userId}:`
  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(tick)
  }, [])
  // Avoid synchronous storage reads on every interaction or clock tick.
  const stored = useMemo(() => {
    const result = new Map<string, Trial>()
    try {
      for (const stage of Object.keys(p.buckets) as Stage[]) {
        for (const b of p.buckets[stage]) {
          const raw = localStorage.getItem(prefix + b.id)
          if (raw) result.set(b.id, readTrial(raw, stage))
        }
      }
    } catch {
      /* A private session still supports in-memory edits. */
    }
    return result
  }, [prefix, p.buckets])
  function save(id: string, trial: Trial) {
    setTrials((prev) => ({ ...prev, [id]: trial }))
    try {
      localStorage.setItem(prefix + id, JSON.stringify(trial))
    } catch {
      setStorageError(true)
    }
    setEditing(undefined)
  }

  const people = new Map<string, string>()
  const rows = (Object.keys(p.buckets) as Stage[]).flatMap((stage) =>
    p.buckets[stage].map((b) => {
      const est = person(b.estimator, b.estimator_id)
      const am = person(b.account_manager, b.account_manager_id)
      for (const user of [est, am]) people.set(user.id, user.name)
      const flow = p.flow(b)
      const saved = trials[b.id] ?? stored.get(b.id)
      const trial: Trial = saved?.stage === stage ? saved : { stage }
      const task = teamTask(b, stage, flow, p.packets[b.id] ?? [], trial, today)
      const owner = task.outgoing ? est : am
      const value = p.value(b)
      return { b, stage, task, trial, est, am, owner, flow, robot:p.robotStatus?.(b) ?? 'No status', value: value != null && value > 0 ? value : null }
    }),
  )
  type Row = (typeof rows)[number]
  const selected = (people.has(filter) || c) ? filter : '*'
  const byMember = rows.filter(r => selected === '*' || r.est.id === selected || r.am.id === selected)
  const scoped = c ? byMember.filter(r => {
    const item=data.get(r.b.id)
    return c.visibleIds.has(r.b.id)&&(!category||item&&category===(item.category||'Unlabeled'))&&(!work||item&&work===(item.work||'Unlabeled'))
  }) : byMember
  const sentView = view === 'Sent bids'
  // The list count and the breakdown must agree even on partial sends and personal waits.
  const inList: Record<Tab, (row:Row) => boolean> = {
    Worklist: r => r.task.active,
    'Sent bids': r => !!r.b.bid_date_sent,
    'Go/no-go': r => r.task.decide,
    Waiting: r => !!r.task.wait && (!c || statusOf(r.b) === 'active'),
    Pipeline: () => true,
  }
  const sentRows = scoped.filter(inList['Sent bids'])
  const lists: Record<Tab, Row[]> = {
    Worklist: scoped.filter(inList.Worklist),
    'Sent bids': sentRows,
    'Go/no-go': scoped.filter(inList['Go/no-go']),
    Waiting: scoped.filter(inList.Waiting),
    Pipeline: scoped,
  }
  const stages = {
    unsent: 'Unsent',
    pending: sentView ? 'Awaiting decision' : 'Pending',
    won: 'Won',
    startedOrComplete: 'Started',
    lost: 'Lost',
  }
  const rowStatus = { ...groups, unsent: 'Draft', pending: sentView ? stages.pending : 'Sent' }
  const human = (r:Row) => byPerson ? r.owner.id : r.task.partial ? 'Partly sent' : stages[r.stage]
  const personMatch = (r:Row) => personKey===undefined || human(r)===personKey
  const robotMatch = (r:Row) => robotKey===undefined || r.robot===robotKey
  const current = lists[view]
  const visible = current.filter(r=>personMatch(r)&&robotMatch(r))
  const filtered = personKey!==undefined || robotKey!==undefined
  const showSent = {
    label: `Show ${sentRows.length} sent ${sentRows.length === 1 ? 'bid' : 'bids'}`,
    onPress: () => setTab('Sent bids'),
  }
  const suggestSent = view === 'Worklist' && !filtered && sentRows.some((r) => !r.task.active)
  function breakdown(machine:boolean) {
    const active=machine?robotKey:personKey
    const pick=(value:string|undefined)=>{
      if(c)c.personal.update(machine?{robotKey:value}:{personKey:value})
      else if(machine)teamChooseRobot(value)
      else teamChoosePerson(value)
    }
    const labels = machine ? ['Needs you','Blocked','Ready','Queued','Working','Needs an estimator','Question','Review','On hold','Done','Not started','No request','Opted out','Blind','No status']
      : byPerson ? [...people.keys()].sort((a,b)=>a.localeCompare(b)) : ['Unsent','Partly sent',stages.pending,'Won','Started','Lost']
    const counts = new Map<string,number>()
    for(const row of current.filter(machine?personMatch:robotMatch)){
      const key = machine ? row.robot : human(row)
      counts.set(key,(counts.get(key)??0)+1)
    }
    const name = machine?'Robots':'People'
    return <div className={machine?'bt-slice bt-machines':'bt-slice'} role="group" aria-label={name}>
      <strong title={machine?'Robot status for these same bids':byPerson?'Who owns the next step':'Submission stage for these bids'}>{machine?<Bot size={17}/>:<Users size={17}/>}{name}</strong>
      <div className="bt-options">
      {[...new Set([...labels,...counts.keys(),...(active===undefined?[]:[active])])].map(key=>{
        if(!counts.has(key)&&key!==active) return null
        const text = !machine && byPerson ? (people.get(key)??'Unassigned') : key
        return <button type="button" className={machine && key==='Needs you'?'bt-needs-chip':undefined} key={key} aria-pressed={key===active} onClick={()=>pick(active===key?undefined:key)}>
          {!machine && byPerson ? tag({name:text,id:key}) : text}<b>{counts.get(key)??0}</b>
        </button>
      })}
      </div>
    </div>
  }
  const order = Object.keys(groups)
  const grouped = new Map<string, Row[]>()
  const activityOrder = c?.filters.order ?? 'board'
  for (const row of visible.sort(
    (a, b) => activityOrder !== 'board' ? compareActivity(a.b,b.b,activityOrder) : sentView ? compareBidsForBidBoardPendingRecency(a.b, b.b) :
      order.indexOf(a.task.group) - order.indexOf(b.task.group) ||
      (a.task.group === 'late' ? (b.task.date ?? '').localeCompare(a.task.date ?? '') : 0) ||
      (a.task.group === 'check' ? (a.task.wait?.until ?? '') : a.task.date || 'z').localeCompare(
        b.task.group === 'check' ? (b.task.wait?.until ?? '') : b.task.date || 'z',
      ) ||
      (a.b.bid_due_time || 'z').localeCompare(b.b.bid_due_time || 'z'),
  )) {
    const key = bySite ? row.b.development_id || 'none' : byPerson ? row.owner.id :
      sentView ? 'sent' : c && view === 'Pipeline' ? row.stage : row.task.group
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(row)
  }

  function renderRow({ b, stage, task: t, trial, est, am, flow, value, robot }: Row) {
    const insight=data.get(b.id)
    const open = !!report || p.expanded === b.id
    const toggleRow=()=>{if(report)selectReportBid('');else p.expand(b.id)}
    const edit = () => setEditing(editing === b.id ? undefined : b.id)
    const sets = p.sets(b)
    const hasLink = !!b.plans_link?.trim()
    const hint = t.partial
      ? `${t.sent}/${t.total} sent · ${t.remaining[0]?.name} next`
      : t.decide
        ? 'Review scope'
        : t.outgoing && !flow.loading
          ? `${flow.doneCount} of ${flow.trackedCount} done`
          : ''
    // Keep the analytics key beside the action. Labels can contain a customer's name.
    function nextPress(): [string, () => void] {
      if (t.partial) return ['letter', () => p.letter(b)]
      if (t.decide || t.group === 'pass') return ['decision', edit]
      if (stage === 'pending') return ['call', () => p.call(b)]
      if (t.outgoing && t.assign) return ['assign', () => p.edit(b)]
      if (t.outgoing && !flow.loading && t.needsPrice) return ['price', () => p.price(b)]
      const step = flow.next
      if (step?.door && !flow.loading) return [step.key, () => p.step(b, step)]
      return ['details', toggleRow]
    }
    const [nextKey, act] = nextPress()
    const state = statusOf(b)
    const paused = state === 'archived' || state === 'parked'
    const revisit = reviewOf(b).revisit
    const gc = b.customers?.name || b.bids_gc_builders?.name
    const due = b.bid_due_date
    const wait = t.wait
    const previewButton = (
      <button type="button" className="bt-plans"
        aria-label={hasLink ? 'Preview plans' : sets ? 'Pick set' : 'Add plans'}
        title={hasLink ? 'Look for the plumbing floor plan in the main set' : undefined}
        onClick={() => (hasLink ? setPreview(b) : sets ? p.picker(b) : p.edit(b, { focus: 'plansLink' }))}>
        {hasLink ? 'Preview' : sets ? 'Pick set' : 'Add plans'}
      </button>
    )
    return (
      <article data-click-bid={b.id} key={b.id} aria-label={b.project_name || b.id}
        id={c ? `bid-board-row-${b.id}` : undefined} className={c?.highlight === b.id ? 'bc-highlight' : undefined}>
        {c ? (
          <div className="bc-row">
            {p.shortcuts(b)}
            <div className="bc-project">
              <button type="button" className="bc-name" title={b.project_name || undefined} aria-expanded={open}
                onClick={toggleRow}>{b.project_name || 'Unnamed project'}</button>
              <div className="ei-gc">{gc ? <button type="button" title={gc} onClick={() => c.customer(b)}>{gc}</button>
                : <small>{bidDevelopmentName(b) || 'No GC'}</small>}{insight&&c.labels(b)}</div>
            </div>
            <div className={insight?"bc-value ei-amount":"bc-value"}>
              <button type="button" title="Edit bid value" onClick={() => p.edit(b, {focus:'bidValue'})}>
                {value == null ? 'Unpriced' : <Amount value={value}/>}
              </button>
              {insight&&<ShareButton row={insight} expand={()=>{if(!open)p.expand(b.id);requestAnimationFrame(()=>document.getElementById('bid-board-notes-'+b.id)?.querySelector('.ei-detail')?.scrollIntoView({block:'nearest'}))}}/>}
              {sentView && b.bid_date_sent && !t.partial ? <small>Sent {short(b.bid_date_sent)}</small> :
                <button type="button" className={t.outgoing && due && due <= today && !paused ? 'bc-urgent' : ''}
                  title="Edit due date" onClick={() => p.edit(b, {focus:'dueDate'})}>
                  {due ? due === today ? 'Today' : short(due) : 'Set due date'} {formatBidDueTime(b.bid_due_time)}
                </button>}
            </div>
            <div className="bc-people">
              <button type="button" title={`Estimator · ${est.name} · Edit bid`} onClick={() => p.edit(b)}>{tag(est)}</button>
              <small title={`Account manager · ${am.name}`}>{tag(am)}</small>
            </div>
            <div className="bc-contact">
              <button type="button" onClick={() => p.call(b)} title="Update last contact">
                {bidBoardLastContactParts(b.last_contact, now)?.dateLabel || 'Log contact'}
              </button>
              <button type="button" onClick={toggleRow} aria-expanded={open}>Notes</button>
            </div>
            <div className="bc-next">
              {paused ? <>
                <button type="button" onClick={toggleRow} aria-expanded={open}>
                  {state === 'archived' ? 'Archived' : 'Parked'}
                </button>
                <small>{revisit && state === 'parked' ? `Review ${short(revisit)}` : stages[stage]}</small>
              </> : <>
                <button type="button" data-bid-action={`Consolidated/next-${nextKey}`} onClick={act} title={t.action}>{t.action}</button>
                {wait ? <button type="button" title={wait.on} onClick={edit}>{wait.on} {wait.until && short(wait.until)}</button>
                  : <small title={robot}>{t.outgoing ? hint || robot : stages[stage]}</small>}
              </>}
            </div>
            <div className="bc-tools">
              <div className="bc-jumps" role="group" aria-label="Estimate">{c.jumps(b)}</div>
              <div className="bc-links" role="group" aria-label="Links">{p.links(b, null)}</div>
            </div>
            <div className="bc-actions">
              <ReviewActions bid={b} part="controls" icons />
              <button type="button" aria-label={open ? 'Collapse bid' : 'Expand bid'} aria-expanded={open}
                onClick={toggleRow}><ChevronDown size={16}/></button>
            </div>
          </div>
        ) : (
        <div className="bt-grid">
          <div className="bt-tools">{p.shortcuts(b)}</div>
          <div className="bt-project">
            <div className="bt-title">
              {p.mark(b)}
              <button className="bt-name" type="button" aria-expanded={open} data-bid-action="Team/toggle-details" onClick={toggleRow}>
                {open ? '▾' : '▸'} {b.project_name || 'Unnamed project'}
              </button>
            </div>
            {p.context(b)}
          </div>
          <div className="bt-terms">
            <div className="bt-amount">
              <button type="button" className="bt-name" data-bid-action="Team/edit-value" onClick={() => p.edit(b, { focus: 'bidValue' })}>
                {value == null ? 'Unpriced' : <Amount value={value} />}
              </button>
              <small>
                {t.partial ? 'Partly sent' : rowStatus[stage]}{' '}
                {p.alternate(b)}
              </small>
            </div>
            {sentView && b.bid_date_sent && (
              <time className="bt-sent-date" dateTime={b.bid_date_sent}>Sent {formatWorkDateYmdFriendly(b.bid_date_sent)}</time>
            )}
            {(!sentView || t.partial) && (
              <div className="bt-deadline">
                <button type="button" title="Edit due date" onClick={() => p.edit(b, { focus: 'dueDate' })}>
                  {sentView && b.bid_due_date ? `Due ${short(b.bid_due_date)}` : p.due(b)}
                </button>
                <small>{formatBidDueTime(b.bid_due_time)}</small>
              </div>
            )}
          </div>
          <div className="bt-people">
            <button className={est.id ? 'bt-name' : 'bt-late'} type="button" data-bid-action="Team/edit-bid" onClick={() => p.edit(b)}>
              {est.id ? <>Est. {tag(est)}</> : 'No estimator'}
            </button>
            <small>Acct. {tag(am)}</small>
            <div className="bt-contact">
              {p.contact(b)}
              <button type="button" className="bt-sub" aria-expanded={open} onClick={toggleRow}>
                Notes
              </button>
            </div>
          </div>
          <div className="bt-action">
            {t.wait && (
              <button type="button" className={t.check ? 'bt-late' : 'bt-today'} onClick={edit}>
                Waiting on {t.wait.on}
                {t.wait.until && ` · ${t.check ? 'Check ' : ''}${short(t.wait.until)}`}
              </button>
            )}
            <div className="bt-next">
              <button type="button" data-bid-action={`Team/next-${nextKey}`} onClick={act}>
                {t.action}
              </button>
              {hint && <small>{hint}</small>}
            </div>
            {(t.active || t.group === 'pass') && (
              <button type="button" className="bt-sub" onClick={edit}>
                {trial.decision === 'go' ? 'Go · ' : ''}
                {t.wait ? 'Edit wait' : 'Set next step'}
              </button>
            )}
          </div>
          <div className="bt-files">
            {p.links(b, previewButton)}
          </div>
        </div>
        )}
        {editing === b.id && (
          <TrialEditor
            partial={t.partial}
            key={stage}
            bid={b}
            trial={trial}
            save={(next) => save(b.id, next)}
            close={() => setEditing(undefined)}
          />
        )}
        {open && (
          <div className="bt-more" id={`bid-board-notes-${b.id}`}>
            {c && <>
              <div className="bt-line bc-edit">
                {p.mark(b)}
                <button type="button" onClick={()=>p.edit(b)}>Edit bid</button>
                {previewButton}
                {!paused && (t.active || t.group === 'pass') &&
                  <button type="button" onClick={edit}>{t.wait ? 'Edit wait' : 'Set next step'}</button>}
                {p.alternate(b)}
                <ReviewActions bid={b} part="details"/>
                {!insight&&c.labels(b)}
              </div>
              <EstimateHistory context="board" bid={b} onRevisit={()=>p.price(b)}/>
              {insight&&<BidComparison key={b.id} row={insight} rows={c.insights!} explore={explore} edit={()=>p.edit(b,{focus:'bidValue'})}/>}
              <div className="bt-line bc-context">{p.context(b)}{p.contact(b)}</div>
            </>}
            {p.details(b)}
          </div>
        )}
      </article>
    )
  }

  const buttons = <>
        {tabs.filter(name => !c || name !== 'Go/no-go').map((name) => (
          <button type="button" key={name} aria-pressed={view === name} data-bid-action={`Team/${name.toLowerCase().replace(/[ /]/g, '-')}`} onClick={() => setTab(name)}>
            {name} <b>{lists[name].length}</b>
          </button>
        ))}
</>
  const selectors = <>
        {!!data.size&&c&&<>
          <button type="button" className="ei-launch" onClick={()=>explore({tab:0})}><ChartNoAxesCombined size={16}/> Estimating Insights</button>
          {c.review}
          <select aria-label="Project type filter" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All project types</option>{[...projectTypes,'Unlabeled'].map(t=><option key={t}>{t}</option>)}</select>
          <select aria-label="Work filter" value={work} onChange={e=>setWork(e.target.value)}><option value="">All work</option>{[...workTypes,'Unlabeled'].map(t=><option key={t} value={t}>{workName(t)}</option>)}</select>
          {(category||work)&&<button type="button" onClick={()=>{setCategory('');setWork('')}}>Clear labels</button>}
          {c.historyNotice}
        </>}
        {c && <>
          <button type="button" aria-pressed={selected === p.userId} onClick={()=>setFilter(selected === p.userId ? '*' : p.userId)}>My bids</button>
          {c.map && <button type="button" aria-label="Map" title="Map" aria-pressed={showMap} onClick={()=>setShowMap(!showMap)}><MapIcon size={16}/></button>}
          {c.health && <button type="button" aria-label="Estimating health" title="Estimating health"
            onClick={()=>document.getElementById('bid-board-health-section')?.scrollIntoView()}><ChartNoAxesCombined size={16}/></button>}
        </>}
        <span className="bt-filter">
          <select title="Estimator or account manager" aria-label="Filter by team member" value={selected} onChange={(e) => setFilter(e.target.value)}>
            <option value="*">Everyone</option>
            {c && !people.has(p.userId) && <option value={p.userId}>Me</option>}
            {c && selected!=='*' && selected!==p.userId && !people.has(selected) && <option value={selected}>Saved person unavailable</option>}
            {[...people]
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([id, name]) => (
                <option key={id} value={id}>
                  {id===p.userId ? name+' (me)' : name}
                </option>
              ))}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
        <span className="bt-filter">
          <select
            aria-label="Group bids"
            value={bySite ? 'site' : byPerson ? 'person' : 'task'}
            onChange={(e) => {
              if(c)c.personal.update({personKey:undefined,byPerson:e.target.value==='person',filters:{...c.filters,group:e.target.value==='site'}})
              else {teamChoosePerson(undefined);setByPerson(e.target.value==='person')}
            }}
          >
            <option value="task">{c && view === 'Pipeline' ? 'By stage' : 'By task'}</option>
            {c && <option value="site">By development</option>}
            <option value="person">By person</option>
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
        {!!(current.length||filtered) && <button className="bt-toggle-breakdown" type="button" aria-expanded={!compact} aria-controls="breakdown" onClick={()=>c?c.personal.update({compact:!compact}):setTeamCompact(!compact)}>{compact?'Show':'Hide'} {c ? 'people & robots' : 'filters'}</button>}
</>
  const content = <>
      {p.searching && suggestSent && current.length > 0 && (
        <div className="bt-sent-match" role="status">
          Your search also matched sent bids. <button type="button" onClick={showSent.onPress}>{showSent.label}</button>
        </div>
      )}
      {!!(current.length||filtered) && <div id="breakdown" className={'bt-slices'+(compact?' compact':'')}>
        {breakdown(false)}
        {p.robotStatus && breakdown(true)}
        {filtered && <div className="bt-showing" role="status">Showing {visible.length} of {current.length} <button type="button" onClick={clear}>Clear filters ×</button></div>}
      </div>}
      {showMap&&data.size>0&&<button type="button" className="ei-launch" onClick={()=>explore({tab:3,ids:visible.map(r=>r.b.id)})}>Map plumbing shares</button>}
      {showMap && c?.map?.(visible.map(row => row.b))}
      {storageError && <p role="alert">Local storage unavailable. Your changes last until you leave this view.</p>}
      {p.emptyBoard ?? (!grouped.size && (
        <EmptyState
          main={robotKey === 'Needs you' ? 'No robot setup steps left in this list.'
            : suggestSent ? (p.searching ? 'No active bids match your search.' : 'No active bids in this Worklist.')
            : sentView ? 'No sent bids match this list.' : 'No bids match this list.'}
          compact
          next={filtered ? {label:'Clear filters',onPress:clear} : suggestSent ? showSent : view !== 'Pipeline' && scoped.length
            ? { label: `Check Pipeline (${scoped.length})`, onPress: () => setTab('Pipeline') }
            : selected !== '*'
              ? { label: 'Show everyone', onPress: () => setFilter('*') }
              : undefined}
        />
      ))}
      {[...grouped].map(([key, list]) => {
        const sectionKey=[view,bySite?'site':byPerson?'person':'task',key].join(':')
        const open=saved?.sections[sectionKey]??(bySite||byPerson||key!=='late'||!grouped.has('upcoming'))
        const focused = c?.highlight && list.some(row => row.b.id === c.highlight)
        const limit = focused ? list.length : 35
        const priced = list.filter((r) => r.value != null)
        const sum = priced.reduce((total, r) => total + Math.round(r.value! * 100), 0) / 100
        return (
          <details open={!!focused || open} key={`${view}:${byPerson}:${bySite}:${key}:${!!focused}`}>
            <summary onClick={c&&!focused?(event)=>{
                event.preventDefault()
                c.personal.update({sections:{...saved?.sections,[sectionKey]:!open}})
              }:undefined}>
              {bySite ? bidDevelopmentName(list[0]!.b) || 'No development' : byPerson ? tag(list[0]!.owner) :
                sentView ? 'Sent bids' : c && view === 'Pipeline' ? stages[list[0]!.stage] : groups[list[0]!.task.group]} ({list.length})
              {sentView && !byPerson && !bySite && activityOrder === 'board' && ' · Newest first'}
              <span>
                {priced.length > 0 && (
                  <>
                    <Amount value={sum} /> priced{list.length > priced.length ? ' · ' : ''}
                  </>
                )}
                {list.length > priced.length && `${list.length - priced.length} unpriced`}
              </span>
            </summary>
            <div className="bt-box">
              {c ? <div className="bc-row bt-head">
                <span>Bid #</span><span>Project / GC</span><span className="bc-value">Value / {sentView ? 'Sent' : 'Due'}</span>
                <span>Team</span><span>Last contact</span><span>Next step</span>
                <span className="bc-tools">Tools</span><span>Actions</span>
              </div> : <div className="bt-grid bt-head">
                {['Estimate / Bid #', 'Project / GC', sentView ? 'Amount / Sent' : 'Amount / Due', 'Team / Contact', 'Next step', 'Links'].map(
                  (label) => (
                    <span key={label}>
                      {label === 'Links' ? (
                        <>
                          Links <span className="bt-tip">· + to add</span>
                        </>
                      ) : (
                        label
                      )}
                    </span>
                  ),
                )}
              </div>}
              {list.slice(0, limit).map(renderRow)}
              {list.length > limit && <More entries={list.slice(limit)} draw={renderRow} />}
            </div>
          </details>
        )
      })}
      {preview && (
        <BidPlansPanel
          key={preview.id}
          bid={preview}
          shellBidId={null}
          canWrite={false}
          open
          preferFloorPlan
          onClose={() => setPreview(undefined)}
        />
      )}
    </>
  if(!c)return <div className="bt-board"><div className="bt-line bt-tabs">{buttons}{selectors}</div>{content}</div>
  const allInList = rows.filter(inList[view])
  if(report && c.insights)return <div className="bt-board bc-board">
    {c.historyNotice}
    {preview&&<BidPlansPanel key={preview.id} bid={preview} shellBidId={null} canWrite={false} open preferFloorPlan onClose={()=>setPreview(undefined)}/>}
    <EstimatingInsights initial={report} key={JSON.stringify(report)} rows={c.insights} phone={!!c.phone}
      opened={reportBid} show={key=>{selectReportBid(key);if(key&&p.expanded!==key)p.expand(key)}}
      close={()=>{display(undefined);selectReportBid('')}} draw={id=>{const row=rows.find(r=>r.b.id===id);return row?renderRow(row):<p>Bid is no longer available.</p>}}/>
  </div>
  return <div className="bt-board bc-board">
    <ConsolidatedToolbar controls={c} tabs={buttons} filters={selectors} rows={rows.map(r=>r.b)}
      visible={new Set(visible.map(r=>r.b.id))} list={new Set(allInList.map(r=>r.b.id))}
      person={new Set(byMember.map(r=>r.b.id))} who={selected==='*'?'Everyone':people.get(selected)||(selected===p.userId?'Me':'Saved person unavailable')}>
      {content}
    </ConsolidatedToolbar>
  </div>
}

function More<T>({ entries, draw }: { entries: T[]; draw: (row: T) => ReactNode }) {
  const [all, setAll] = useState(false)
  return (
    <>
      {all && entries.map(draw)}
      <button type="button" onClick={() => setAll(!all)}>
        {all ? 'Show fewer' : `Show ${entries.length} more`}
      </button>
    </>
  )
}
