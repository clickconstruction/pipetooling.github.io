import { useWorksheets } from './useWorksheets'
import { Shortcuts, ToolButton } from './BidWorksheet'
import { columns, sampleTarget, type Tool } from './worksheet'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  CircleAlert,
  FileCheck2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  UserRound,
  X,
  Clock3,
  Undo2,
  ClipboardList,
  LockKeyhole,
} from 'lucide-react'
import {
  action,
  type Bid,
  deadline,
  decide,
  load,
  newBid,
  nextReview,
  offset,
  options,
  phase,
  replace,
  revise,
  seed,
  sorted,
  stages,
  status,
  storageKey,
  tick,
} from './board'
import { Human } from './Human'
import { CurrentBoard } from './CurrentBoard'
import { Inspector } from './Evidence'
import '../../src/index.css'
import './style.css'

function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog aria-label={title} ref={dialog} onCancel={close}>
      <div className="flex between">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
function Intake({
  bid,
  save,
  close,
}: {
  bid: Bid
  save: (b: Bid) => void
  close: () => void
}) {
  const [name, setName] = useState(bid.name),
    [builder, setBuilder] = useState(bid.builder)
  const localTime = (due: number) =>
    new Date((due - new Date(due * 60000).getTimezoneOffset()) * 60000)
      .toISOString()
      .slice(0, 16)
  const [due, setDue] = useState(localTime(bid.due))
  const edit = !!bid.name
  return (
    <Modal title={edit ? 'Edit invitation' : 'New sample bid'} close={close}>
      <p>
        Use fictional details. The demo pairs your invitation with a sample
        plumbing plan.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (name.trim() && builder.trim() && Number.isFinite(Date.parse(due)))
            save({
              ...bid,
              name: name.trim(),
              builder: builder.trim(),
              due: Date.parse(due) / 60000,
            })
        }}
      >
        {!edit && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setName('Willow Dental')
              setBuilder('Dovetail Builders')
              setDue(localTime(offset(2, 16)))
            }}
          >
            <ClipboardList />
            Use sample invitation
          </button>
        )}
        <label>
          Project name
          <input
            required
            maxLength={65}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Willow Dental"
          />
        </label>
        <label>
          General contractor
          <input
            required
            maxLength={65}
            value={builder}
            onChange={(e) => setBuilder(e.target.value)}
            placeholder="Dovetail Builders"
          />
        </label>
        <label>
          Bid due · Local time
          <input
            required
            type="datetime-local"
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </label>
        <button
          className="primary"
          disabled={!name.trim() || !builder.trim() || !due}
        >
          {edit ? 'Save invitation' : 'Review intake'}
          <ArrowRight />
        </button>
      </form>
    </Modal>
  )
}
const groups = [
  { key: 'review', title: 'Needs your attention', icon: CircleAlert },
  { key: 'working', title: 'Astra working', icon: Sparkles },
  { key: 'ready', title: 'Ready for manual submission', icon: FileCheck2 },
] as const
function Row({
  bid,
  active,
  select,
  paused,
  launch,
  edited,
}: {
  bid: Bid
  active: boolean
  select: () => void
  paused: boolean
  launch: (tool: Tool) => void
  edited: boolean
}) {
  const due = deadline(bid.due)
  return (
    <div className="line job launchable" data-selected={active}>
      <button
        className="rowHit"
        aria-pressed={active}
        onClick={select}
        aria-label={'Show ' + bid.name + ' details'}
      />
      <span className="name">
        <b>{bid.name}</b>
        {edited && <small className="edited">Local edits</small>}
        <small>
          B-{bid.id} · {due}
        </small>
      </span>
      {columns.map(({ label: stage, index: i, tool }) => {
        if (i < 0 && tool)
          return (
            <ToolButton
              key={tool}
              name={bid.name}
              tool={tool}
              launch={launch}
            />
          )
        const state =
          i < phase(bid) ? 'complete' : i > phase(bid) ? 'later' : status(bid)
        const inside = (
          <>
            {state === 'complete' ? (
              <Check />
            ) : state === 'later' ? (
              <i />
            ) : state === 'review' ? (
              <>
                <CircleAlert />
                <span>Review</span>
              </>
            ) : paused ? (
              <Pause />
            ) : (
              <>
                <Sparkles />
                <span>
                  {Math.floor(100 * (1 - bid.remaining / bid.duration))}%
                </span>
              </>
            )}
            <small>{stage}</small>
          </>
        )
        return tool ? (
          <button
            key={stage}
            aria-label={'Open ' + tool + ' for ' + bid.name}
            aria-haspopup="dialog"
            className={'step ' + state}
            onClick={() => launch(tool)}
          >
            {inside}
          </button>
        ) : (
          <span
            key={stage}
            className={'step ' + state}
            aria-label={stage + ' ' + state}
          >
            {inside}
          </span>
        )
      })}
      <span className="action">
        {action(bid)}
        <ChevronRight />
      </span>
    </div>
  )
}

// Only the separate loopback snapshot server provides this endpoint.
const currentPreview = [
  'http://127.0.0.1:5194',
  'http://127.0.0.1:5196',
].includes(window.location.origin)
export function App() {
  const workspace = useWorksheets()
  const [board, set] = useState(currentPreview ? seed : load)
  const [undo, setUndo] = useState<{ bid: Bid; label: string } | null>(null)
  const [modal, setModal] = useState<'reset' | Bid | null>(null)
  const [offline, setOffline] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const { human, paused, selected } = board
  const bids = sorted(board.bids)
  const current = bids.find((b) => b.id === selected)!
  const next = nextReview(board)
  const running =
    !currentPreview &&
    !workspace.modal &&
    !modal &&
    !human &&
    !paused &&
    bids.some((b) => b.remaining > 0)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      if (!document.hidden) set(tick)
    }, 1000)
    return () => clearInterval(timer)
  }, [running])
  useEffect(() => {
    if (currentPreview) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(board))
    } catch {
      setOffline(true)
    }
  }, [board])
  function focusPanel() {
    requestAnimationFrame(() => {
      if (matchMedia('(max-width: 1110px)').matches)
        panel.current?.scrollIntoView({ block: 'start' })
    })
  }
  function select(id: number) {
    set((prev) => ({ ...prev, selected: id }))
    focusPanel()
  }
  function change(bid: Bid) {
    set((prev) => replace(prev, bid))
  }
  function toggle() {
    set((prev) => ({ ...prev, paused: !prev.paused }))
  }
  function approve(i: number) {
    setUndo({ bid: current, label: options[phase(current)]?.[i] ?? '' })
    set((prev) => decide(prev, i))
    focusPanel()
  }
  function add() {
    setModal(
      newBid(Math.max(...bids.map((b) => b.id)) + 1, '', '', offset(2, 16)),
    )
  }
  function save(bid: Bid) {
    if (undo?.bid.id === bid.id) setUndo(null)
    set((prev) => ({
      ...prev,
      bids: prev.bids.some((b) => b.id === bid.id)
        ? replace(prev, bid).bids
        : [...prev.bids, bid],
      selected: bid.id,
    }))
    setModal(null)
    focusPanel()
  }
  function rewind(i: number) {
    setUndo({ bid: current, label: 'Reopened ' + stages[i] })
    change(revise(current, i))
    focusPanel()
  }
  const isReady = status(current) === 'ready'
  const isWorking = status(current) === 'working'
  const detail = (
    <aside className="panel" aria-label="Selected bid">
      <div className="flex between">
        <strong className={'badge ' + status(current)}>
          {isReady ? (
            <FileCheck2 />
          ) : isWorking ? (
            <Sparkles />
          ) : (
            <CircleAlert />
          )}
          {isReady
            ? 'Approved'
            : stages[phase(current)] +
              ' · ' +
              (isWorking ? (paused ? 'Paused' : 'Working') : 'Review')}
        </strong>
        {!human && next !== undefined && next !== selected && (
          <button className="link" onClick={() => select(next)}>
            Next review <ArrowRight />
          </button>
        )}
      </div>
      <h2>{current.name}</h2>
      <div className="subtitle">
        {current.builder} · B-{current.id}
      </div>
      <div className="due">
        <Clock3 />
        Due {deadline(current.due)}
        {phase(current) === 0 && (
          <button className="link" onClick={() => setModal(current)}>
            Edit invitation
          </button>
        )}
      </div>
      <Shortcuts
        launch={(t) => workspace.open(sampleTarget(current), t)}
        dirty={workspace.dirty(current.id)}
      />
      <Inspector
        key={current.id + '-' + phase(current)}
        bid={current}
        paused={paused}
        approve={approve}
        rewind={rewind}
        finish={() => change({ ...current, remaining: 0 })}
        toggle={toggle}
      />
    </aside>
  )
  return (
    <>
      <header>
        <div className="wrap flex between">
          <div className="flex brand">
            <span className="logo">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <path d="M18 7V4H4v16h14v-3M10 8v4h11m-5-3v6" />
              </svg>
            </span>
            <b>ClickTooling</b>
            <span className="slash">/</span>Bids
          </div>
          <div className="modes" role="group" aria-label="Bid mode">
            <button
              aria-pressed={human}
              onClick={() => set({ ...board, human: true })}
            >
              <UserRound />
              Human
            </button>
            <button
              aria-pressed={!human}
              onClick={() => set({ ...board, human: false })}
            >
              <Sparkles />
              AI mode
            </button>
          </div>
        </div>
      </header>
      <div className="workspace" hidden={!human}>
        <div className="previewNote">
          <LockKeyhole />
          Sample bids · Read-only preview
        </div>
        {(!currentPreview || human) && <Human bids={bids} />}
      </div>
      {workspace.modal}
      {currentPreview && (
        <div hidden={human}>
          <CurrentBoard />
        </div>
      )}
      {!human && !currentPreview && (
        <main className="wrap">
          <div className="flex between heading">
            <div className="flex">
              <h1>Bid board</h1>
              <small>Plumbing · {bids.length} bids</small>
            </div>
            <div className="flex controls">
              <button onClick={toggle}>
                {paused ? <Play /> : <Pause />}
                {paused ? 'Resume' : 'Pause'} Astra
              </button>
              <button className="primary" onClick={add}>
                <Plus />
                New bid
              </button>
            </div>
          </div>
          <div className="layout">
            <div className="board">
              <div className="line labels">
                <span>Project</span>
                {columns.map(({ label: s }) => (
                  <span key={s}>{s}</span>
                ))}
                <span>Next step</span>
              </div>
              {groups.map((g) => {
                const rows = bids.filter((b) => status(b) === g.key)
                const today = rows.filter((b) =>
                  deadline(b.due).startsWith('Today'),
                ).length
                if (!rows.length && g.key !== 'review') return null
                return (
                  <section key={g.key}>
                    <h2 className={'group ' + g.key}>
                      <g.icon />
                      {g.key === 'working' && paused
                        ? 'Astra paused'
                        : g.title}{' '}
                      <b>{rows.length}</b>
                      {g.key === 'review' && today > 0 && (
                        <small>{today} due today</small>
                      )}
                    </h2>
                    {!rows.length && (
                      <p className="clear">
                        <Check />
                        All caught up. New reviews appear here.
                      </p>
                    )}
                    {rows.map((b) => (
                      <Row
                        key={b.id}
                        bid={b}
                        active={selected === b.id}
                        launch={(t) => {
                          set((prev) => ({ ...prev, selected: b.id }))
                          workspace.open(sampleTarget(b), t)
                        }}
                        edited={workspace.dirty(b.id)}
                        select={() => select(b.id)}
                        paused={paused}
                      />
                    ))}
                  </section>
                )
              })}
            </div>
            <div ref={panel} className="reviewArea">
              <button
                className="link backToBoard"
                onClick={() => window.scrollTo(0, 0)}
              >
                ↑ Back to board
              </button>
              {undo && (
                <div className="notice flex between" role="status">
                  <span>
                    <b>{undo.bid.name}</b> · {undo.label}
                  </span>
                  <button
                    onClick={() => {
                      set((prev) => ({
                        ...replace(prev, undo.bid),
                        selected: undo.bid.id,
                      }))
                      setUndo(null)
                      focusPanel()
                    }}
                  >
                    <Undo2 />
                    Undo
                  </button>
                </div>
              )}
              {detail}
            </div>
          </div>
          <footer className="flex between">
            <span>
              <LockKeyhole />
              Local preview ·{' '}
              {offline
                ? 'Changes last until refresh'
                : 'Saved in this browser'}{' '}
              · Sending disabled
            </span>
            <button className="link" onClick={() => setModal('reset')}>
              <RotateCcw />
              Reset demo
            </button>
          </footer>
        </main>
      )}
      {modal === 'reset' ? (
        <Modal title="Reset the demo?" close={() => setModal(null)}>
          <p>
            Restore the original five bids and remove your sample entries and
            decisions from this browser.
          </p>
          <div className="flex">
            <button onClick={() => setModal(null)}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                workspace.reset()
                set(seed())
                setUndo(null)
                setModal(null)
                window.scrollTo(0, 0)
              }}
            >
              Restore samples
            </button>
          </div>
        </Modal>
      ) : (
        modal && <Intake bid={modal} save={save} close={() => setModal(null)} />
      )}
    </>
  )
}
