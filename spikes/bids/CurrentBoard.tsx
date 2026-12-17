import { BidDetailHeader } from './BidDetailHeader'
import { useWorksheets } from './useWorksheets'
import { Shortcuts, ToolButton } from './BidWorksheet'
import { columns, type Tool } from './worksheet'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarClock,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  FileQuestion,
  LockKeyhole,
  MessageCircleQuestion,
  RotateCcw,
} from 'lucide-react'
import {
  arrange,
  dayOf,
  dueText,
  groupFor,
  numberText,
  reason,
  signals,
  suggestion,
  type Snapshot,
  type CurrentBid,
} from './current'
import './current.css'

const groups = [
  ['Astra needs an answer', MessageCircleQuestion, 'review'],
  ['Due today', Clock3, 'review'],
  ['Upcoming', CalendarClock, 'working'],
  ['Past due · Confirm status', CircleAlert, 'late'],
  ['No due date', FileQuestion, 'unknown'],
] as const
function Facts({ bid: b }: { bid: CurrentBid }) {
  const rows = [
    ['Plans', b.plans ? 'Linked' : 'No link found'],
    ['Counts', b.counts ? b.counts + ' rows' : 'No rows found'],
    ['Takeoffs', b.lines ? b.lines + ' part lines' : 'No lines found'],
    [
      'Pricing',
      [
        b.prices ? b.prices + ' assignments' : '',
        b.value ? 'Value entered' : '',
      ]
        .filter(Boolean)
        .join(' · ') || 'No pricing found',
    ],
    ['Review', b.reviewed ? 'Recorded' : 'No review recorded'],
    ['Proposal room', b.proposal ? 'On file' : 'None found'],
    ['Submission link', b.submission ? 'On file' : 'None found'],
  ]
  return (
    <dl>
      {rows.map(([key, v]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
function Display({ data, mode }: { data: Snapshot; mode: ReactNode }) {
  const workspace = useWorksheets()
  function launch(b: CurrentBid, tool: Tool) {
    if (!b.sheets?.length) return
    select(b)
    workspace.open(
      {
        id: data.bids.indexOf(b),
        number: numberText(b),
        name: b.name,
        sheets: b.sheets,
        planKey: b.planKey,
        builder: b.builder,
        due: b.due,
      },
      tool,
    )
  }
  const [query, search] = useState('')
  const [person, filter] = useState('')
  const [choice, select] = useState<CurrentBid | null>(null)
  const day = dayOf(data.at)
  const panel = useRef<HTMLElement>(null)
  const board = useRef<HTMLDivElement>(null)
  const owner = (b: CurrentBid) => b.estimator || 'Unassigned'
  const people = Array.from(new Set(data.bids.map(owner))).sort()
  const rows = arrange(
    data.bids.filter(
      (b) =>
        (!person || owner(b) === person) &&
        [b.name, b.builder, b.number, numberText(b), owner(b)]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    ),
    day,
  )
  const selected = choice && rows.includes(choice) ? choice : rows[0]
  const stamp = new Date(data.at).toLocaleString('en-US', {
    timeZone: 'America/Chicago',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  function open(b: CurrentBid) {
    select(b)
    if (matchMedia('(max-width:1110px)').matches)
      requestAnimationFrame(() =>
        panel.current?.scrollIntoView({ block: 'start' }),
      )
  }
  function next() {
    if (!selected) return
    const n = rows[(rows.indexOf(selected) + 1) % rows.length]
    if (n) open(n)
    if (!matchMedia('(max-width:1110px)').matches)
      requestAnimationFrame(() =>
        board.current
          ?.querySelector('[aria-pressed="true"]')
          ?.scrollIntoView({ block: 'nearest' }),
      )
  }
  return (
    <main className="current wrap">
      <div className="flex between heading">
        <div className="flex">
          <h1>Bid board</h1>
          <small>Plumbing · {data.bids.length} open bids</small>
        </div>
        <span className="snapshot">
          <LockKeyhole />
          Read-only snapshot · {stamp} CT
        </span>
      </div>
      {workspace.modal}
      {location.port !== '5198' && (
        <div className="previewNote">
          <a href="http://127.0.0.1:5198/">
            Open the updated snapshot with bid drawings
          </a>
        </div>
      )}
      <div className="toolbar">
        <input
          type="search"
          aria-label="Search bids"
          placeholder="Search by project, builder or bid number"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Estimator"
          value={person}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All estimators</option>
          {people.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        {(query || person) && (
          <button
            onClick={() => {
              filter('')
              search('')
            }}
          >
            <RotateCcw />
            Clear
          </button>
        )}
        <small role="status">
          {rows.length} of {data.bids.length} bids
        </small>
        {mode}
      </div>
      <div className="layout">
        <div className="board" ref={board}>
          <div className="line labels">
            <span>Project</span>
            {columns.map(({ label: s, index: i }) => (
              <span key={s}>{i === 0 ? 'Plans' : s}</span>
            ))}
            <span>Suggested check</span>
          </div>
          {!rows.length && (
            <p className="clear">
              {data.bids.length
                ? 'No matching bids. Clear the filters to see all bids.'
                : 'No unsent bids in this snapshot.'}
            </p>
          )}
          {groups.map(([name, Icon, style], idx) => {
            const items = rows.filter((b) => groupFor(b, day) === idx)
            if (!items.length) return null
            return (
              <section key={name}>
                <h2 className={'group ' + style}>
                  <Icon />
                  {name}
                  <b>{items.length}</b>
                </h2>
                {items.map((b) => (
                  <div
                    key={data.bids.indexOf(b)}
                    className="line job launchable"
                    data-selected={selected === b}
                  >
                    <button
                      className="rowHit"
                      aria-label={'Show ' + b.name + ' details'}
                      aria-pressed={selected === b}
                      onClick={() => open(b)}
                    />
                    <span className="name">
                      <b>{b.name}</b>
                      {b.sheets?.some((s) => s.label.startsWith('Astra ')) && (
                        <small className="edited">Astra copy available</small>
                      )}
                      {workspace.dirty(data.bids.indexOf(b)) && (
                        <small className="edited">Local edits</small>
                      )}
                      <small>
                        {numberText(b)} · {dueText(b, day)}
                        {b.questions > 0 && b.due && b.due < day && (
                          <strong className="overdue"> · Past due</strong>
                        )}
                      </small>
                    </span>
                    {columns.map(({ label: stage, index: i, tool }) => {
                      if (i < 0 && tool)
                        return b.sheets?.length ? (
                          <ToolButton
                            key={tool}
                            name={b.name}
                            tool={tool}
                            launch={(t) => launch(b, t)}
                          />
                        ) : (
                          <span key={tool} />
                        )
                      const present = signals(b)[i]
                      const label = i === 0 ? 'Plans' : stage
                      if (tool && b.sheets?.length)
                        return (
                          <button
                            key={i}
                            aria-label={'Open ' + tool + ' for ' + b.name}
                            aria-haspopup="dialog"
                            className={
                              'step ' + (present ? 'complete' : 'later')
                            }
                            onClick={() => launch(b, tool)}
                          >
                            {present ? <Check /> : <i />}
                            <small>{label}</small>
                          </button>
                        )
                      return (
                        <span
                          key={i}
                          className={'step ' + (present ? 'complete' : 'later')}
                          aria-label={
                            label + (present ? ' recorded' : ' not found')
                          }
                        >
                          {present ? <Check /> : <i />}
                          <small>{label}</small>
                        </span>
                      )
                    })}
                    <span className="action">
                      {suggestion(b)}
                      <ChevronRight />
                    </span>
                  </div>
                ))}
              </section>
            )
          })}
        </div>
        {selected && (
          <aside ref={panel} className="panel reviewArea" aria-live="polite">
            <BidDetailHeader
              name={selected.name}
              subtitle={
                numberText(selected) +
                ' · ' +
                (selected.builder || 'No builder recorded')
              }
              due={
                (selected.due
                  ? 'Due ' + dueText(selected, day)
                  : 'No due date') +
                ' · ' +
                owner(selected)
              }
              back={() =>
                board.current
                  ?.querySelector('[aria-pressed="true"]')
                  ?.scrollIntoView({ block: 'center' })
              }
              status={
                <strong
                  className={'badge ' + groups[groupFor(selected, day)]![2]}
                >
                  {selected.questions
                    ? selected.due && selected.due < day
                      ? 'Past due · Needs answers'
                      : 'Needs answers'
                    : selected.due
                      ? selected.due < day
                        ? 'Past due'
                        : selected.due === day
                          ? 'Due today'
                          : 'Upcoming'
                      : 'Deadline missing'}
                </strong>
              }
              next={
                rows.length > 1 && (
                  <button className="link" onClick={next}>
                    Next bid <ArrowRight />
                  </button>
                )
              }
            />
            {!!selected.sheets?.length && (
              <Shortcuts
                launch={(t) => launch(selected, t)}
                dirty={workspace.dirty(data.bids.indexOf(selected))}
              />
            )}
            <h3>
              {!selected.questions && (!selected.due || selected.due < day)
                ? selected.due
                  ? 'Is this bid still active?'
                  : 'Confirm the deadline'
                : suggestion(selected)}
            </h3>
            <p>{reason(selected, day)}</p>
            <Facts bid={selected} />
            <div className="fine">
              <Check />
              Checks show records found. Completion and active Astra work are
              unverified.
            </div>
          </aside>
        )}
      </div>
    </main>
  )
}
export function CurrentBoard({ mode }: { mode: ReactNode }) {
  const [snapshot, set] = useState<Snapshot | null>(null)
  const [error, fail] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/current-bids', {
      method: 'POST',
      headers: { 'X-Bids-Preview': '1' },
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw new Error('Preview unavailable')
        return r.json()
      })
      .then((data) => {
        if (!Array.isArray(data?.bids) || !data.at)
          throw new Error('Missing data')
        set(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true)
      })
    return () => controller.abort()
  }, [])
  if (error)
    return (
      <div className="wrap heading" role="alert">
        {mode}
        The local snapshot is unavailable.{' '}
        <button onClick={() => location.reload()}>Retry</button>
      </div>
    )
  return snapshot ? (
    <Display data={snapshot} mode={mode} />
  ) : (
    <div className="wrap heading" role="status">
      {mode}
      Loading the read-only snapshot…
    </div>
  )
}
