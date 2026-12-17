import { useBodyScrollLock } from '../../src/hooks/useBodyScrollLock'
import { useEffect, useId, useRef, useState } from 'react'
import {
  ArrowLeft,
  Map as MapIcon,
  Check,
  ChevronDown,
  ClipboardList,
  Files,
  FileQuestion,
  FilePenLine,
  FileCheck2,
  Clock3,
  FileText,
  Layers3,
  LockKeyhole,
  RotateCcw,
  Tag,
  X,
} from 'lucide-react'
import { Plans } from './Plans'
import type { Target } from './worksheet'
import {
  views,
  type View,
  tabPath,
  tabFromKey,
  tools,
  type Tool,
  type BidTab,
} from './tabs'
import { localClient, type Tables } from './previewDb'
import { workspaceHtml } from './workspaceHtml'
import './worksheet.css'

// Keep the native Takeoffs view choice between openings, never bid fields.
const takeoffView = 'bids_takeoff_view_v1'
let preference: string | undefined
const icons = {
  Plans: MapIcon,
  Counts: ClipboardList,
  Takeoffs: Layers3,
  Labor: Clock3,
  Pricing: Tag,
  'Cover Letter': FileText,
  Submittals: Files,
  RFI: FileQuestion,
  'Change Order': FilePenLine,
  'Lien Release': FileCheck2,
}
export function ToolButton({
  tool,
  name,
  launch,
}: {
  tool: Tool
  name: string
  launch: (tool: Tool) => void
}) {
  const Icon = icons[tool]
  return (
    <button
      className="step toolOnly"
      aria-label={'Open ' + tool + ' for ' + name}
      aria-haspopup="dialog"
      title={'Open ' + tool}
      onClick={() => launch(tool)}
    >
      <Icon />
      <small>{tool}</small>
    </button>
  )
}
export function Shortcuts({
  launch,
  dirty,
}: {
  launch: (t: Tool) => void
  dirty: boolean
}) {
  return (
    <div className="jumpTools">
      {tools.map((tool) => {
        const Icon = icons[tool]
        return (
          <button
            key={tool}
            aria-haspopup="dialog"
            onClick={() => launch(tool)}
          >
            <Icon />
            {tool}
          </button>
        )
      })}
      {dirty && (
        <small>
          <Check />
          Local edits · Reopen to review
        </small>
      )}
    </div>
  )
}

function BidTabMenu({
  title,
  ready,
  select,
}: {
  title: string
  ready: boolean
  select: (tab: View) => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  const current = views.find((t) => t === title)
  const Icon = current ? icons[current] : ClipboardList
  function dismiss() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!open) return
    const root = menu.current!
    const selected =
      root.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
      root.querySelector('button')
    selected?.focus({ preventScroll: true })
    selected?.scrollIntoView({ block: 'nearest' })
    const outside = (event: PointerEvent) => {
      if (!root.parentElement?.contains(event.target as Node)) setOpen(false)
    }
    // Clicks inside the bid frame do not bubble to the parent document.
    const leave = () => setOpen(false)
    window.addEventListener('blur', leave)
    document.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('blur', leave)
      document.removeEventListener('pointerdown', outside)
    }
  }, [open])
  return (
    <div
      className="wsTool"
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget as Node)
        )
          setOpen(false)
      }}
    >
      <h2>
        <button
          className="wsTrigger"
          ref={trigger}
          aria-label={'Switch bid tab, current tab ' + title}
          aria-haspopup="menu"
          aria-controls={open ? id : undefined}
          aria-expanded={open}
          disabled={!ready}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setOpen(true)
            }
          }}
        >
          <Icon aria-hidden="true" />
          {title}
          <ChevronDown className="wsChevron" aria-hidden="true" />
        </button>
      </h2>
      {open && (
        <div
          id={id}
          className="wsMenu"
          role="menu"
          aria-label="Bid tabs"
          ref={menu}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              dismiss()
              return
            }
            if (e.key === 'Tab') {
              dismiss()
              return
            }
            const options = Array.from(
              e.currentTarget.querySelectorAll('button'),
            )
            const i = options.indexOf(
              document.activeElement as HTMLButtonElement,
            )
            let next
            if (e.key === 'ArrowDown') next = (i + 1) % options.length
            else if (e.key === 'ArrowUp')
              next = (i + options.length - 1) % options.length
            else if (e.key === 'Home') next = 0
            else if (e.key === 'End') next = options.length - 1
            else if (e.key.length === 1 && /[a-z]/i.test(e.key))
              next = options.findIndex((o) =>
                o.textContent?.toLowerCase().startsWith(e.key.toLowerCase()),
              )
            if (next != null && next >= 0) {
              e.preventDefault()
              options[next]?.focus()
            }
          }}
        >
          {views.map((tab) => {
            const TabIcon = icons[tab]
            return (
              <button
                key={tab}
                type="button"
                role="menuitemradio"
                tabIndex={-1}
                aria-checked={tab === title}
                onClick={() => {
                  dismiss()
                  if (tab !== title) select(tab)
                }}
              >
                <TabIcon aria-hidden="true" />
                {tab}
                {tab === title && (
                  <Check className="wsCurrent" aria-hidden="true" />
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

type Props = {
  target: Target
  tool: View
  tables: Tables
  edited: boolean
  close: () => void
  save: () => void
  discard: (tool: View) => void
}
export function Worksheet({
  target,
  tool,
  tables,
  edited,
  close,
  save,
  discard,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [entry, setEntry] = useState(tool)
  // Mount the external viewer only on request. Keep it alive across tab
  // switches so the drawing retains its page, zoom and index search.
  const [plansState, setPlansState] = useState<'closed' | 'open' | 'hidden'>(
    tool === 'Plans' ? 'open' : 'closed',
  )
  const showPlans = plansState === 'open'
  const [editorTitle, setTitle] = useState<string>(tool)
  const title = showPlans ? 'Plans' : editorTitle
  const switchTab = useRef<((tab: BidTab) => void) | null>(null)
  const active = views.find((t) => t === title)
  const note = showPlans
    ? 'Drawings'
    : title === 'Labor'
      ? 'Saved hours not included'
      : title === 'Cover Letter'
        ? 'Saved wording not included'
        : 'Preview totals'
  const callbacks = useRef({ close, save })
  callbacks.current = { close, save }
  const [confirm, ask] = useState(false)
  const [status, setStatus] = useState<'opening' | 'ready' | 'failed'>(
    'opening',
  )
  const [reload, retry] = useState(0)
  useBodyScrollLock(true)
  useEffect(() => {
    const el = dialog.current!
    const original = document.activeElement
    el.showModal()
    return () => {
      el.close()
      if (original instanceof HTMLElement)
        original.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    if (entry === 'Plans') return
    const el = frame.current!
    let active = true
    setStatus('opening')
    setTitle(entry)
    const timer = window.setTimeout(() => {
      if (active) setStatus((v) => (v === 'opening' ? 'failed' : v))
    }, 20000)
    const client = localClient(tables, () => {
      if (active) callbacks.current.save()
    })
    const preferences = new Map<string, string>()
    if (preference) preferences.set(takeoffView, preference)
    const bridge = {
      preferences,
      ...client,
      path: tabPath(entry, String(tables.bids![0]!.id)),
      connect(listener: (tab: BidTab) => void) {
        if (active) switchTab.current = listener
        return () => {
          if (switchTab.current === listener) switchTab.current = null
        }
      },
      back() {
        if (active) callbacks.current.close()
      },
      route(path: string) {
        if (!active) return
        const name = new URL(path, 'http://localhost').searchParams.get('tab')
        const tab = tabFromKey(name)
        if (name)
          setTitle(
            tab ??
              name
                .split('-')
                .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                .join(' '),
          )
        setStatus('ready')
      },
    }
    Object.assign(el, { bidPreview: bridge })
    workspaceHtml()
      .then((src) => {
        if (active) el.srcdoc = src.replace('__BID_SAMPLES__', '[]')
      })
      .catch(() => {
        if (active) setStatus('failed')
      })
    return () => {
      preference = preferences.get(takeoffView)
      active = false
      clearTimeout(timer)
    }
  }, [tables, entry, reload])
  return (
    <dialog
      ref={dialog}
      className="worksheet"
      aria-label={title + ' for ' + target.name}
      onCancel={(e) => {
        e.preventDefault()
        if (confirm) ask(false)
        else close()
      }}
    >
      <header className="wsTop">
        <button className="wsBack" onClick={close}>
          <ArrowLeft />
          Back to board
        </button>
        <BidTabMenu
          title={title}
          ready={(showPlans || status === 'ready') && !confirm}
          select={(tab) => {
            setPlansState((prev) =>
              tab === 'Plans'
                ? 'open'
                : prev === 'closed'
                  ? 'closed'
                  : 'hidden',
            )
            if (tab === 'Plans') return
            if (entry === 'Plans') {
              setEntry(tab)
              setTitle(tab)
            } else switchTab.current?.(tab)
          }}
        />
        <div className="wsTitle">
          <strong title={target.name}>{target.name}</strong>
          <small>
            {target.number} · {target.builder || 'Plumbing'}
          </small>
        </div>
        <div className="wsSave">
          <LockKeyhole />
          {note} ·{' '}
          {showPlans && target.planKey
            ? 'Access status may update'
            : edited
              ? 'Edits clear on reload'
              : 'Production read-only'}
        </div>
        {edited && (
          <button onClick={() => ask(true)}>
            <RotateCcw />
            Discard edits
          </button>
        )}
        <button aria-label="Close workspace" onClick={close}>
          <X />
        </button>
      </header>
      {confirm && (
        <div className="wsConfirm" role="alert">
          Restore all tabs and versions for this bid from the snapshot?
          <button onClick={() => ask(false)}>Cancel</button>
          <button
            className="primary"
            onClick={() => {
              ask(false)
              discard(active ?? tool)
            }}
          >
            Restore bid
          </button>
        </div>
      )}
      {plansState !== 'closed' && (
        <div className="plansSlot" hidden={!showPlans}>
          <Plans target={target} />
        </div>
      )}
      {!showPlans && status !== 'ready' && (
        <div className="wsLoading" role="status">
          {status === 'opening' ? (
            'Opening ' + entry + '…'
          ) : (
            <>
              Couldn’t open this tab.
              <button onClick={() => retry((v) => v + 1)}>Retry</button>
            </>
          )}
        </div>
      )}
      {entry !== 'Plans' && (
        <iframe
          style={showPlans ? { display: 'none' } : undefined}
          ref={frame}
          key={reload}
          title={editorTitle + ' for ' + target.name}
          sandbox="allow-same-origin allow-scripts allow-downloads allow-modals"
        />
      )}
    </dialog>
  )
}
