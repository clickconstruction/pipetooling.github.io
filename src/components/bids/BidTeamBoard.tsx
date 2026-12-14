import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { BidWithBuilder as Bid } from '../../types/bidWithBuilder'
import type { BidFlow, BidFlowStep } from '../../lib/bids/bidFlow'
import type { BidFormFocus } from '../../lib/bids/bidFormFocus'
import type { GcPacket } from '../../lib/bids/gcPackets'
import type { SubmissionSectionKey as Stage } from '../../lib/bids/submissionSections'
import { groups, readTrial, teamTask, type Trial } from '../../lib/bids/teamBoard'
import { builderFollowupYmd, followupReasonLabel } from '../../lib/bids/bidNextFollowup'
import { formatBidDueTime } from '../../lib/bids/formatBidDueTime'
import { calendarYmdInAppTzFromIso, formatWorkDateYmdMonthDayShort as short, todayYmdInAppTz } from '../../utils/dateUtils'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { Money } from '../Money'
import { BidEvaluateChecklistModal } from './BidEvaluateChecklistModal'
import { BidPlansPanel } from './BidPlansPanel'
import './BidTeamBoard.css'

type Props = {
  userId: string
  buckets: Record<Stage, Bid[]>
  packets: Record<string, GcPacket[]>
  flow: (bid: Bid) => BidFlow
  value: (bid: Bid) => number | null
  number: (bid: Bid) => string | null
  unread: Record<string, number>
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
  searching: boolean
}

type Prefs = Record<string, { next_followup_at: string | null; snoozed_until: string | null }>
const tabs = ['Worklist', 'Go/no-go', 'Waiting', 'Followup', 'Pipeline'] as const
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
  const [tab, setTab] = useState<Tab>('Worklist')
  const [byPerson, setByPerson] = useState(false)
  const [filter, setFilter] = useState('*')
  const [editing, setEditing] = useState<string>()
  const [preview, setPreview] = useState<Bid>()
  const [trials, setTrials] = useState<Record<string, Trial>>({})
  const [prefs, setPrefs] = useState<Prefs>()
  const [storageError, setStorageError] = useState(false)
  const [prefsError, setPrefsError] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const today = todayYmdInAppTz(now)
  const prefix = `bid-team:v1:${p.userId}:`
  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(tick)
  }, [])
  useEffect(() => {
    let active = true
    void withSupabaseRetry(
      async () => supabase.from('customer_followup_prefs').select('customer_id, next_followup_at, snoozed_until'),
      'load builder follow-up dates',
    )
      .then((rows) => {
        if (active) setPrefs(Object.fromEntries((rows ?? []).map((row) => [row.customer_id, row])))
      })
      .catch(() => {
        if (active) setPrefsError(true)
      })
    return () => {
      active = false
    }
  }, [today])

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
      const task = teamTask(
        b,
        stage,
        flow,
        p.packets[b.id] ?? [],
        trial,
        today,
        now.toISOString(),
        builderFollowupYmd(prefs?.[b.customer_id ?? ''], today),
      )
      const owner = task.outgoing ? est : am
      const value = p.value(b)
      return { b, stage, task, trial, est, am, owner, flow, value: value != null && value > 0 ? value : null }
    }),
  )
  type Row = (typeof rows)[number]
  const selected = people.has(filter) ? filter : '*'
  const scoped = rows.filter((r) => selected === '*' || r.est.id === selected || r.am.id === selected)
  const lists: Record<Tab, Row[]> = {
    Worklist: scoped.filter((r) => r.task.active),
    'Go/no-go': scoped.filter((r) => r.task.decide),
    Waiting: scoped.filter((r) => r.task.wait),
    Followup: scoped.filter((r) => r.task.followup),
    Pipeline: scoped,
  }
  const view = p.searching ? 'Pipeline' : tab
  const order = Object.keys(groups)
  const grouped = new Map<string, Row[]>()
  for (const row of lists[view].sort(
    (a, b) =>
      order.indexOf(a.task.group) - order.indexOf(b.task.group) ||
      (a.task.group === 'check' ? (a.task.wait?.until ?? '') : a.task.date || 'z').localeCompare(
        b.task.group === 'check' ? (b.task.wait?.until ?? '') : b.task.date || 'z',
      ) ||
      (a.b.bid_due_time || 'z').localeCompare(b.b.bid_due_time || 'z'),
  )) {
    const key = byPerson ? row.owner.id : row.task.group
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(row)
  }

  function renderRow({ b, stage, task: t, trial, est, am, flow, value }: Row) {
    const open = p.expanded === b.id
    const edit = () => setEditing(editing === b.id ? undefined : b.id)
    const sets = p.sets(b)
    const hasLink = !!b.plans_link?.trim()
    const due = t.date === today ? 'Today' : t.date ? short(t.date) : t.outgoing ? 'Set date' : t.call ? 'Call due' : '—'
    const hint = t.partial
      ? `${t.sent}/${t.total} sent · ${t.remaining[0]?.name} next`
      : t.followup
        ? (t.followup.source === 'bid' && followupReasonLabel(b.next_followup_reason)) ||
          (b.bid_date_sent && `Sent ${short(b.bid_date_sent)}`)
        : t.decide
          ? 'Review scope'
          : t.outgoing && !flow.loading
            ? `${flow.doneCount} of ${flow.trackedCount} done`
            : ''
    const act = () => {
      if (t.partial) p.letter(b)
      else if (t.decide || t.group === 'pass') edit()
      else if (t.followup) p.call(b)
      else if (t.action === 'Assign estimator') p.edit(b)
      else if (flow.next?.door && !flow.loading) p.step(b, flow.next)
      else p.expand(b.id)
    }
    return (
      <article key={b.id} aria-label={b.project_name || b.id}>
        <div className="bt-grid">
          <div>
            <button className="bt-name" type="button" aria-expanded={open} onClick={() => p.expand(b.id)}>
              {open ? '▾' : '▸'} {b.project_name || 'Unnamed project'}
            </button>
            <small>
              {p.mark(b)} {p.number(b)} · {b.customers?.name || b.bids_gc_builders?.name || 'No GC'}
            </small>
          </div>
          <div>
            <button type="button" className="bt-name" onClick={() => p.edit(b, { focus: 'bidValue' })}>
              {value == null ? 'Unpriced' : <Amount value={value} />}
            </button>
            <small>
              {t.partial ? 'Partly sent' : stage === 'unsent' ? 'Draft' : stage === 'pending' ? 'Sent' : groups[stage]}{' '}
              {p.alternate(b)}
            </small>
          </div>
          <div>
            <button
              type="button"
              className={t.date && t.date < today && (t.outgoing || t.call) ? 'bt-late' : t.date === today ? 'bt-today' : ''}
              onClick={() => (t.outgoing ? p.edit(b, { focus: 'dueDate' }) : t.followup ? p.call(b) : p.expand(b.id))}
            >
              {t.outgoing || t.followup ? due : groups[t.group]}
            </button>
            <small>
              {t.outgoing ? formatBidDueTime(b.bid_due_time) : t.followup ? (t.call ? 'Call due' : 'Follow up') : ''}
            </small>
          </div>
          <div>
            <button className={est.id ? 'bt-name' : 'bt-late'} type="button" onClick={() => p.edit(b)}>
              {est.id ? `Est. ${est.name}` : 'No estimator'}
            </button>
            <small>Acct. {am.name}</small>
          </div>
          <div>
            {t.wait && (
              <button type="button" className={t.check ? 'bt-late' : 'bt-today'} onClick={edit}>
                Waiting on {t.wait.on}
                {t.wait.until && ` · ${t.check ? 'Check ' : ''}${short(t.wait.until)}`}
              </button>
            )}
            <button type="button" onClick={act}>
              {t.action}
            </button>
            <small>{hint}</small>
            {(t.canWait || t.group === 'pass') && (
              <button type="button" className="bt-sub" onClick={edit}>
                {trial.decision === 'go' ? 'Go · ' : ''}
                {t.wait ? 'Edit wait' : 'Set next step'}
              </button>
            )}
          </div>
          <div>
            <button type="button" onClick={() => p.call(b)}>
              {t.partial && t.call
                ? 'Call due'
                : b.last_contact
                  ? short(calendarYmdInAppTzFromIso(b.last_contact))
                  : 'Log contact'}
            </button>
            <small>
              <button type="button" className="bt-sub" aria-expanded={open} onClick={() => p.expand(b.id)}>
                {p.unread[b.id] ? `${p.unread[b.id]} unread` : 'Notes'}
              </button>
            </small>
          </div>
          <div>
            <button
              type="button"
              className="bt-plans"
              title={hasLink ? 'Look for the plumbing floor plan in the main set' : undefined}
              onClick={() => (hasLink ? setPreview(b) : sets ? p.picker(b) : p.edit(b, { focus: 'plansLink' }))}
            >
              {hasLink ? 'Plans' : sets ? 'Pick set' : 'Add plans'}
            </button>
            {hasLink && sets > 1 && (
              <small>
                <button type="button" onClick={() => p.picker(b)}>
                  All {sets} sets
                </button>
              </small>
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
          <button
            type="button"
            key={name}
            disabled={p.searching && name !== 'Pipeline'}
            aria-pressed={view === name}
            onClick={() => setTab(name)}
          >
            {name} <b>{lists[name].length}</b>
          </button>
        ))}
        <select aria-label="Filter by team member" value={selected} onChange={(e) => setFilter(e.target.value)}>
          <option value="*">Everyone</option>
          {[...people]
            .sort((a, b) => a[1].localeCompare(b[1]))
            .map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
        </select>
        <select
          aria-label="Group bids"
          value={byPerson ? 'person' : 'task'}
          onChange={(e) => setByPerson(e.target.value === 'person')}
        >
          <option value="task">By task</option>
          <option value="person">By person</option>
        </select>
      </div>
      {p.searching && <p>Searching Pipeline. Clear the search to return to your list.</p>}
      {storageError && <p role="alert">Local storage unavailable. Your changes last until you leave this view.</p>}
      {prefsError ? (
        <p role="alert">Builder reminders unavailable. Confirm dates in Followup.</p>
      ) : (
        !prefs && <p>Checking builder reminders…</p>
      )}
      {!grouped.size && <p>No bids here. Check Pipeline or change the person filter.</p>}
      {[...grouped].map(([key, list]) => {
        const priced = list.filter((r) => r.value != null)
        const sum = priced.reduce((total, r) => total + Math.round(r.value! * 100), 0) / 100
        return (
          <details open key={`${view}:${byPerson}:${key}`}>
            <summary>
              {byPerson ? list[0]!.owner.name : groups[list[0]!.task.group]} ({list.length})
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
                {['Project / GC', 'Bid amount', 'Due / call', 'Team', 'Next step', 'Last contact', 'Plans'].map((label) => (
                  <span key={label}>{label}</span>
                ))}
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
