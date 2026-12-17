import { useBodyScrollLock } from '../../src/hooks/useBodyScrollLock'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Clock3,
  FileText,
  Layers3,
  LockKeyhole,
  RotateCcw,
  Tag,
  X,
} from 'lucide-react'
import { tabKey, tools, type Target, type Tool } from './worksheet'
import { localClient, type Tables } from './previewDb'
import { workspaceHtml } from './workspaceHtml'
import './worksheet.css'

// Keep the native Takeoffs view choice between openings, never bid fields.
const takeoffView = 'bids_takeoff_view_v1'
let preference: string | undefined
const icons = {
  Counts: ClipboardList,
  Takeoffs: Layers3,
  Labor: Clock3,
  Pricing: Tag,
  'Cover Letter': FileText,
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

type Props = {
  target: Target
  tool: Tool
  tables: Tables
  edited: boolean
  close: () => void
  save: () => void
  discard: (tool: Tool) => void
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
  const [title, setTitle] = useState<string>(tool)
  const active = tools.find((t) => t === title)
  const Icon = active ? icons[active] : ClipboardList
  const note =
    title === 'Labor'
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
    const el = frame.current!
    let active = true
    setStatus('opening')
    setTitle(tool)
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
      path: '/bids?tab=' + tabKey(tool) + '&bidId=' + tables.bids![0]!.id,
      back() {
        if (active) callbacks.current.close()
      },
      route(path: string) {
        if (!active) return
        const name = new URL(path, 'http://localhost').searchParams.get('tab')
        const tab = tools.find((t) => tabKey(t) === name)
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
  }, [tables, tool, reload])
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
        <div className="wsTool">
          <Icon aria-hidden="true" />
          <h2>{title}</h2>
        </div>
        <div className="wsTitle">
          <strong title={target.name}>{target.name}</strong>
          <small>
            {target.number} · {target.builder || 'Plumbing'}
          </small>
        </div>
        <div className="wsSave">
          <LockKeyhole />
          {note} · {edited ? 'Edits clear on reload' : 'Production read-only'}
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
              discard(tool)
            }}
          >
            Restore bid
          </button>
        </div>
      )}
      {status !== 'ready' && (
        <div className="wsLoading" role="status">
          {status === 'opening' ? (
            'Opening ' + tool + '…'
          ) : (
            <>
              Couldn’t open this tab.
              <button onClick={() => retry((v) => v + 1)}>Retry</button>
            </>
          )}
        </div>
      )}
      <iframe
        ref={frame}
        key={reload}
        title={title + ' for ' + target.name}
        sandbox="allow-same-origin allow-scripts allow-downloads allow-modals"
      />
    </dialog>
  )
}
