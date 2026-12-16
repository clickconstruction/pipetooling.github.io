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
import './BidTeamBoard.css'

import { Users, Bot, ChevronDown } from 'lucide-react'

type Props = {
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
  const [compact, setCompact] = useState(false)
  const [personKey, choosePerson] = useState<string>()
  const [robotKey, chooseRobot] = useState<string>()
  const clear = () => {choosePerson(undefined); chooseRobot(undefined)}
  const [view, changeTab] = useState<Tab>('Worklist')
  const [byPerson, setByPerson] = useState(false)
  const [filter, changeFilter] = useState('*')
  const setTab = (v:Tab) => {clear();changeTab(v)}
  const setFilter = (id:string) => {clear();changeFilter(id)}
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
  const selected = people.has(filter) ? filter : '*'
  const scoped = rows.filter((r) => selected === '*' || r.est.id === selected || r.am.id === selected)
  const sentView = view === 'Sent bids'
  // Same unit as bidSentCounts: one bid with a recorded send, regardless of GC count or later outcome.
  const sentRows = scoped.filter((r) => !!r.b.bid_date_sent)
  const lists: Record<Tab, Row[]> = {
    Worklist: scoped.filter((r) => r.task.active),
    'Sent bids': sentRows,
    'Go/no-go': scoped.filter((r) => r.task.decide),
    Waiting: scoped.filter((r) => r.task.wait),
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
    const pick=machine?chooseRobot:choosePerson
    const labels = machine ? ['Needs you','Blocked','Ready','Queued','Working','Needs a person','Question','Review','On hold','Done','Not started','No request','Opted out','Blind','No status']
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
  for (const row of visible.sort(
    (a, b) => sentView ? compareBidsForBidBoardPendingRecency(a.b, b.b) :
      order.indexOf(a.task.group) - order.indexOf(b.task.group) ||
      (a.task.group === 'late' ? (b.task.date ?? '').localeCompare(a.task.date ?? '') : 0) ||
      (a.task.group === 'check' ? (a.task.wait?.until ?? '') : a.task.date || 'z').localeCompare(
        b.task.group === 'check' ? (b.task.wait?.until ?? '') : b.task.date || 'z',
      ) ||
      (a.b.bid_due_time || 'z').localeCompare(b.b.bid_due_time || 'z'),
  )) {
    const key = byPerson ? row.owner.id : sentView ? 'sent' : row.task.group
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(row)
  }

  function renderRow({ b, stage, task: t, trial, est, am, flow, value }: Row) {
    const open = p.expanded === b.id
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
      return ['details', () => p.expand(b.id)]
    }
    const [nextKey, act] = nextPress()
    return (
      <article data-click-bid={b.id} key={b.id} aria-label={b.project_name || b.id}>
        <div className="bt-grid">
          <div className="bt-tools">{p.shortcuts(b)}</div>
          <div className="bt-project">
            <div className="bt-title">
              {p.mark(b)}
              <button className="bt-name" type="button" aria-expanded={open} data-bid-action="Team/toggle-details" onClick={() => p.expand(b.id)}>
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
              <button type="button" className="bt-sub" aria-expanded={open} onClick={() => p.expand(b.id)}>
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
            {p.links(
              b,
              <button
                type="button"
                className="bt-plans"
                aria-label={hasLink ? 'Preview plans' : sets ? 'Pick set' : 'Add plans'}
                title={hasLink ? 'Look for the plumbing floor plan in the main set' : undefined}
                onClick={() => (hasLink ? setPreview(b) : sets ? p.picker(b) : p.edit(b, { focus: 'plansLink' }))}
              >
                {hasLink ? 'Preview' : sets ? 'Pick set' : 'Add plans'}
              </button>,
            )}
          </div>
        </div>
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
            {p.details(b)}
          </div>
        )}
      </article>
    )
  }

  return (
    <div className="bt-board">
      <div className="bt-line bt-tabs">
        {tabs.map((name) => (
          <button type="button" key={name} aria-pressed={view === name} data-bid-action={`Team/${name.toLowerCase().replace(/[ /]/g, '-')}`} onClick={() => setTab(name)}>
            {name} <b>{lists[name].length}</b>
          </button>
        ))}
        <span className="bt-filter">
          <select title="Estimator or account manager" aria-label="Filter by team member" value={selected} onChange={(e) => setFilter(e.target.value)}>
            <option value="*">Everyone</option>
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
            value={byPerson ? 'person' : 'task'}
            onChange={(e) => {choosePerson(undefined);setByPerson(e.target.value === 'person')}}
          >
            <option value="task">By task</option>
            <option value="person">By person</option>
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
        {!!(current.length||filtered) && <button className="bt-toggle-breakdown" type="button" aria-expanded={!compact} aria-controls="breakdown" onClick={()=>setCompact(!compact)}>{compact?'Show':'Hide'} filters</button>}
      </div>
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
        const priced = list.filter((r) => r.value != null)
        const sum = priced.reduce((total, r) => total + Math.round(r.value! * 100), 0) / 100
        return (
          <details open={byPerson || key !== 'late' || !grouped.has('upcoming')} key={`${view}:${byPerson}:${key}`}>
            <summary>
              {byPerson ? tag(list[0]!.owner) : sentView ? 'Sent bids' : groups[list[0]!.task.group]} ({list.length})
              {sentView && !byPerson && ' · Newest first'}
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
              <div className="bt-grid bt-head">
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
              </div>
              {list.slice(0, 35).map(renderRow)}
              {list.length > 35 && <More entries={list.slice(35)} draw={renderRow} />}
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
    </div>
  )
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
