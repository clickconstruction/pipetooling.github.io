import { useState, useRef, useEffect, type ReactNode } from 'react'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Asterisk,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  LockKeyhole,
  MessageCircleQuestion,
  Radio,
  SlidersHorizontal,
  TriangleAlert,
  X,
} from 'lucide-react'
import { RobotLineBar } from '../../src/components/bids/RobotLineView'
import {
  active,
  age,
  detail,
  line,
  mine,
  needs,
  people,
  queue,
  sink,
  stages,
  status,
  viewer,
  type Action,
  type Bid,
  type Fleet,
  type Person,
} from './model'
type Props = {
  toggle: (v: boolean) => void
  show: boolean
  fleet: Fleet
  open: (id: string) => void
  go: (tab: string) => void
  act: (action: Action, input?: string[], id?: string) => void
}
function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="as drawer"
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.clientX < e.currentTarget.getBoundingClientRect().left) close()
      }}
    >
      <div className="dtop between">
        <b className="inline">
          <Asterisk size={20} />
          {title}
        </b>
        <button aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="dcontent">{children}</div>
    </dialog>
  )
}
const star = (toggle: Props['toggle']) => (
  <>
    <button aria-label="Offline spike" className="inplace" onClick={() => toggle(true)}>
      <SlidersHorizontal size={16} />
    </button>
    <span className="star">
      <Asterisk size={21} strokeWidth={2.8} />
    </span>
  </>
)
export function Tools({
  fleet,
  go,
  act,
  reset,
  change,
  show,
  toggle,
}: Props & { reset: () => void; change: (person: Person) => void }) {
  const cur = active(fleet),
    next = queue(fleet)[0]
  function run(fn: () => void) {
    toggle(false)
    fn()
  }
  return (
    <div className="as">
      <button aria-label="Offline spike" className="trigger" onClick={() => toggle(true)}>
        <SlidersHorizontal size={16} />
        <span>Offline spike</span>
      </button>
      {show && (
        <Dialog title="Offline spike" close={() => toggle(false)}>
          <h2>Test the handoff</h2>
          <small>
            These sample bids reset on reload. No live account, messages or data changes. Other app features are here
            for context.
          </small>
          <div className="stack">
            <strong>View as</strong>
            <select
              aria-label="View as"
              value={viewer.id}
              onChange={(e) => run(() => change(e.target.value as Person))}
            >
              {Object.entries(people).map(([id, name]) => (
                <option key={id} value={id}>
                  {name} · {id === 'ops' ? 'Operator' : id === 'view' ? 'Read only' : 'Estimator'}
                </option>
              ))}
            </select>
          </div>
          <div className="box stack">
            <b>{cur ? cur.name + ' · ' + stages[cur.step] : 'No active bid'}</b>
            <span>{next ? 'Next in line · ' + next.name : 'Queue empty'}</span>
            <button
              className="primary"
              disabled={fleet.stopped || fleet.quiet || (!cur && (!fleet.online || !next))}
              onClick={() => run(() => act('advance'))}
            >
              {cur ? 'Finish current step' : 'Simulate pickup'}
            </button>
            {cur && (
              <button onClick={() => run(() => act('signal'))}>
                {fleet.quiet ? 'Expire worker claim' : 'Lose worker signal'}
              </button>
            )}
            <button onClick={() => run(() => act('checker'))}>
              {fleet.online ? 'Miss checker signals' : 'Restore checker'}
            </button>
            <button
              disabled={fleet.bids.some(
                (b) => b.id === '1024' && (b.revision > 1 || ['sealed', 'cancelled'].includes(b.state)),
              )}
              onClick={() => run(() => act('revision', [], '1024'))}
            >
              Replace Northline plans
            </button>
          </div>
          <div className="stack">
            <button onClick={() => run(() => go('bid-board'))}>Bid Board</button>
            <button onClick={() => run(() => go('robot-board'))}>Robot Board</button>
            <button onClick={() => run(() => go('needs'))}>Needs you · {fleet.bids.filter(needs).length}</button>
            <button onClick={() => run(() => change('ops'))}>Open Console as operator</button>
            <button onClick={() => run(reset)}>Reset spike</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
export function Summary({ fleet, go, open, toggle }: Props) {
  const cur = active(fleet),
    tasks = fleet.bids.filter(needs)
  return (
    <section className="as strip between" aria-label="Astra overview">
      <div className="inline">
        {star(toggle)}
        <strong>Astra</strong>
        <button className="plain" onClick={() => (cur ? open(cur.id) : go('robot-board'))}>
          {cur ? (fleet.quiet ? 'Quiet · ' : 'Working · ') + cur.name : fleet.stopped ? 'Rounds stopped' : 'Idle'}
        </button>
      </div>
      <div className="inline">
        {tasks.length > 0 && (
          <button className="attention" onClick={() => go('needs')}>
            Needs you · {tasks.length}
          </button>
        )}
        <button className="plain" onClick={() => go('robot-board')}>
          {queue(fleet).length} queued · Robot Board <ArrowRight size={15} />
        </button>
      </div>
    </section>
  )
}
function fact(b: Bid, f: Fleet) {
  if (b.state === 'running') return f.quiet ? 'held' : 'running'
  if (['held', 'stale'].includes(b.state)) return 'held'
  return b.state
}
export function Board({ fleet: f, open, go, act, toggle, operator = false }: Props & { operator?: boolean }) {
  const [which, filter] = useState('all'),
    [search, find] = useState(''),
    [confirm, stop] = useState(false)
  const cur = active(f),
    q = queue(f),
    tasks = f.bids.filter(needs)
  const rows = [...f.bids].sort((a, b) => rank(a) - rank(b))
  function rank(b: Bid) {
    if (operator && fact(b, f) === 'held') return -2
    if (b === cur) return -1
    if (b.state === 'queued') return q.indexOf(b)
    if (needs(b)) return 100
    if (b.state === 'held') return 101
    return 102
  }
  const group = (b: Bid, k: string) => k === 'all' || (k === 'mine' ? mine(b) : fact(b, f) === k)
  const visible = rows.filter(
    (b) =>
      group(b, which) && [b.name, b.id, people[b.owner]].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  )
  const choices = [
    ['queued', 'Queued'],
    ['waiting', 'Blocked'],
    ['review', 'For review'],
    ['held', 'Stale / held'],
  ] as const
  return (
    <section className="as board" aria-label="Astra workload">
      <div className="between wrap title">
        <span className="inline">
          {star(toggle)}
          <strong>Astra</strong>
          <small>{operator ? 'Operator controls' : 'Request only'}</small>
        </span>
        <div className="inline wrap">
          <span className={f.online ? 'signal' : 'bad'}>
            <Radio size={16} /> Checker {f.online ? 'online · 18s ago' : 'overdue · 5m ago'}
          </span>
          {operator ? (
            <button onClick={() => (f.stopped ? act('stop') : stop(true))}>
              {f.stopped ? 'Start again' : 'Stop the rounds'}
            </button>
          ) : tasks.length > 0 ? (
            <button className="attention" onClick={() => go('needs')}>
              Needs you · {tasks.length}
            </button>
          ) : null}
        </div>
      </div>
      {confirm && (
        <div className="box stack">
          <b>Stop Astra rounds?</b>
          <p>New pickups stop. The current claim will be held for review.</p>
          <button
            onClick={() => {
              act('stop')
              stop(false)
            }}
          >
            Confirm stop
          </button>
          <button onClick={() => stop(false)}>Keep running</button>
        </div>
      )}
      <div className="overview">
        <button className="activebid" onClick={() => (cur ? open(cur.id) : filter('queued'))}>
          <span className="between">
            <b className="inline">
              <Activity size={16} /> Astra 01 · {cur ? '1 of 1 busy' : f.stopped ? 'Stopped' : 'Idle'}
            </b>
            <ArrowUpRight size={16} />
          </span>
          <strong>{cur ? cur.name : 'No active bid'}</strong>
          <span>
            {cur
              ? stages[cur.step] + ' · ' + detail(f, cur)
              : f.stopped
                ? 'Rounds stopped'
                : !f.online
                  ? 'Waiting for checker'
                  : q[0]
                    ? 'Next in line · ' + q[0].name
                    : 'Awaiting requests'}
          </span>
          {cur && (
            <small>
              Signal {f.quiet ? '11m' : '12s'} ago · Saved {age(cur).toLowerCase()}
            </small>
          )}
        </button>
        <div className="metrics">
          {choices.map(([k, label], i) => (
            <button key={k} aria-pressed={which === k} onClick={() => filter(which === k ? 'all' : k)}>
              <span className={'tag ' + k}>
                {[<Clock3 />, <MessageCircleQuestion />, <ClipboardCheck />, <TriangleAlert />][i]}
              </span>
              <strong>{rows.filter((b) => group(b, k)).length}</strong>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>
      {operator && (
        <small>
          Checks every 60 seconds. Idle checks use no model. A held claim requires verification before retry.
        </small>
      )}
      <div className="between wrap controls">
        <b>Bid activity · {visible.length}</b>
        <div className="inline">
          <input
            type="search"
            aria-label="Search Astra bids"
            placeholder="Find a bid"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <select value={which} aria-label="Astra filter" onChange={(e) => filter(e.target.value)}>
            <option value="all">All bids</option>
            {viewer.id !== 'ops' && viewer.id !== 'view' && <option value="mine">Mine</option>}
            {choices.map(([k, l]) => (
              <option value={k} key={k}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="agrid cols">
        <span>Bid</span>
        <span>Status</span>
        <span>Current step</span>
        <span>Estimator</span>
        <span>Updated</span>
        <span />
      </div>
      {visible.map((b) => (
        <button className="agrid entry" data-row={b.id} key={b.id} onClick={() => open(b.id)}>
          <span>
            <b>{b.name}</b>
            <small>
              b{b.id} · Due Dec {b.due}
            </small>
          </span>
          <span className={'tag ' + fact(b, f)}>{status(f, b)}</span>
          <span className="progress">
            {detail(f, b)}
            <RobotLineBar parts={line(f, b).bar ?? []} />
          </span>
          <span>{people[b.owner]}</span>
          <small>{age(b)}</small>
          <ChevronRight size={16} />
        </button>
      ))}
      {!visible.length && (
        <div className="box">
          No matching bids.{' '}
          <button
            onClick={() => {
              filter('all')
              find('')
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </section>
  )
}
function Verify({ text, button, run }: { text: string; button: string; run: () => void }) {
  const [ok, set] = useState(false)
  return (
    <>
      <label className="inline">
        <input type="checkbox" checked={ok} onChange={(e) => set(e.target.checked)} />
        {text}
      </label>
      <button disabled={!ok} className="primary" onClick={run}>
        {button}
      </button>
    </>
  )
}
function Check({ act }: Props) {
  const [rows, setRows] = useState(['', '']),
    [miss, add] = useState(false)
  const [values, setValues] = useState(['', ''])
  const decisions = rows.map((r, i) =>
    r === 'Correct count'
      ? Number.isInteger(Number(values[i])) && Number(values[i]) > 0 && Number(values[i]) < 1000
        ? 'Corrected to ' + values[i]
        : ''
      : r,
  )
  return (
    <>
      <b>Check fixtures on P2.1</b>
      {['WC-1 · Water closet', 'L-1 · Lavatory'].map((s, i) => (
        <label className="stack" key={s}>
          {s} · 2 ea
          <select
            aria-label={s}
            value={rows[i]}
            onChange={(e) => setRows(rows.map((r, j) => (j === i ? e.target.value : r)))}
          >
            {['', 'Right', 'Correct count', 'Set aside · By others', 'Set aside · Existing'].map((v) => (
              <option key={v} value={v}>
                {v || 'Choose a decision'}
              </option>
            ))}
          </select>
          {rows[i] === 'Correct count' && (
            <input
              aria-label={'Correct ' + s}
              value={values[i]}
              type="number"
              min={1}
              max={999}
              onChange={(e) => setValues(values.map((r, j) => (j === i ? e.target.value : r)))}
            />
          )}
        </label>
      ))}
      <label className="inline">
        <input type="checkbox" checked={miss} onChange={(e) => add(e.target.checked)} />
        Add missed SK-1 · 1 ea
      </label>
      <button
        className="primary"
        disabled={!decisions.every(Boolean)}
        onClick={() => act('check', miss ? [...decisions, 'Added SK-1'] : decisions)}
      >
        Finish check
      </button>
    </>
  )
}
function Question({ bid: b, act }: Props & { bid: Bid }) {
  const [answer, set] = useState('')
  const supply = b.questions[0] === sink
  return (
    <>
      <b>{b.questions[0]}</b>
      <span>
        {supply
          ? 'A1.0 says owner supplied. P6.1 lists SK-1 under plumbing.'
          : 'P2.1 shows the staff sink as an alternate.'}
      </span>
      {(supply ? ['Owner supplies', 'We supply'] : ['Include it', 'Leave it out']).map((v) => (
        <label key={v} className="choice">
          <input type="radio" name="answer" checked={answer === v} onChange={() => set(v)} />
          {v}
        </label>
      ))}
      <small>
        {b.questions.length === 1
          ? 'Your answer moves this bid to the front of the queue. Astra finishes its current work first.'
          : 'One more answer will be needed before pickup.'}
      </small>
      <button className="primary" disabled={!answer} onClick={() => act('answer', [answer])}>
        Save answer
      </button>
    </>
  )
}
export function Sheet(props: Props & { bid: Bid }) {
  const { bid: b, fleet: f, open, act, go } = props
  const cur = active(f),
    rank = queue(f).indexOf(b) + 1
  const [cancel, ask] = useState(false),
    [way, choose] = useState<Action>('beside')
  const can = mine(b),
    available = ['ready', 'cancelled', 'stale'].includes(b.state)
  return (
    <Dialog title={'Astra · b' + b.id} close={() => open('')}>
      <div className="stack">
        <div className="between wrap">
          <h2>{b.name}</h2>
          <span className={'tag ' + fact(b, f)}>{status(f, b)}</span>
        </div>
        <small>
          {b.gc} · Due Dec {b.due} · {people[b.owner]}
        </small>
      </div>
      <div className="steps">
        {stages.map((s, i) => (
          <div className={line(f, b).bar?.[i]} key={s}>
            {s}
          </div>
        ))}
      </div>
      <div className="box stack" key={b.state}>
        {b.state === 'waiting' && can ? (
          <Question {...props} key={b.questions.length} />
        ) : b.state === 'review' && b.step === 1 && can ? (
          <Check {...props} />
        ) : (
          <b>{detail(f, b)}</b>
        )}
        {b.state === 'running' && (
          <p>
            Astra 01 · {stages[b.step]} · Last save {age(b).toLowerCase()}.{' '}
            {f.quiet ? 'Operator review required.' : 'No action needed.'}
          </p>
        )}
        {b.state === 'queued' && (
          <p>
            {b.reason === 'answer' ? 'Answer saved. ' : ''}Queue position {rank} of {queue(f).length}.{' '}
            {f.stopped
              ? 'Rounds stopped.'
              : !f.online
                ? 'Waiting for the checker.'
                : f.quiet
                  ? 'Current claim needs verification.'
                  : cur
                    ? 'Astra will finish ' + cur.name + ' first.'
                    : 'Waiting for the next check.'}
          </p>
        )}
        {b.state === 'sealed' && (
          <p>Comparison stays locked until the human value is recorded and the run is scored.</p>
        )}
        {b.state === 'held' &&
          (viewer.id === 'ops' ? (
            <>
              <p>Previous claim revoked. Revision R{b.revision} matches. No completion receipt found.</p>
              <Verify
                text="I verified the claim and last save"
                button="Requeue request"
                run={() => act('recover', ['verified'])}
              />
            </>
          ) : (
            <p>The operator must verify the last receipt before retrying.</p>
          ))}
        {b.state === 'review' && b.step === 3 && can && (
          <>
            <p>Checked fixtures from P6.1 and cold water trace from P2.1. Labor and final pricing stay with you.</p>
            <Verify
              text="I checked the internal scope"
              button="Approve internal draft"
              run={() => act('approve', ['verified'])}
            />
          </>
        )}
        {b.state === 'approved' && <p>The working bid is unchanged. Nothing was sent.</p>}
        {b.state === 'stale' && (
          <p>Addendum 1 replaces P2.1. The previous run is frozen. Confirm the new set before restarting.</p>
        )}
        {available && can && (
          <>
            <select aria-label="How to work" value={way} onChange={(e) => choose(e.target.value as Action)}>
              <option value="beside">Beside me</option>
              {!b.assisted && <option value="blind">Blind</option>}
              <option value="cancel">Leave this one to me</option>
            </select>
            <button className="primary" disabled={way === 'cancel' && b.state === 'cancelled'} onClick={() => act(way)}>
              {way === 'cancel'
                ? 'Work alone'
                : way === 'blind'
                  ? 'Request blind run'
                  : b.state === 'stale'
                    ? 'Confirm set and request counts'
                    : 'Request counts'}
            </button>
          </>
        )}
        {!can && ['waiting', 'review', 'ready', 'cancelled', 'stale'].includes(b.state) && (
          <small>Only {people[b.owner]} can act on this bid.</small>
        )}
      </div>
      {can && b.answers.length > 0 && <span>Saved answers · {b.answers.join(' · ')}</span>}
      {can && b.checked && <span>Fixture decisions · {b.checked.join(' · ')}</span>}
      <div className="stack">
        <div className="between">
          <b>Mode</b>
          {b.blind ? 'Blind' : b.state === 'cancelled' ? 'Working alone' : 'Beside me'}
        </div>
        <div className="between">
          <b>Robot reads</b>
          {b.revision === 1 ? 'Issued set · R1' : 'Addendum 1 · R2'}
        </div>
        <div className="between">
          <b>Priced on</b>Issued set · R1
        </div>
        <small className="inline">
          <LockKeyhole size={14} /> Robot numbers stay sealed.
        </small>
      </div>
      <div className="stack">
        <b>Bid activity</b>
        {b.history.map((e, i) => (
          <div className="event" key={i}>
            {e}
          </div>
        ))}
      </div>
      {can &&
        ['running', 'waiting', 'review', 'queued'].includes(b.state) &&
        (cancel ? (
          <div className="box stack">
            Withdraw the request and stop further work?<button onClick={() => act('cancel')}>Confirm withdrawal</button>
            <button onClick={() => ask(false)}>Keep request</button>
          </div>
        ) : (
          <button onClick={() => ask(true)}>Leave this one to me</button>
        ))}
      <button onClick={() => go('robot-board')}>See Robot Board</button>
    </Dialog>
  )
}
