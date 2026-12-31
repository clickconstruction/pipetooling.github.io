import { useEffect, useMemo, useRef, useState } from 'react'
import { MapPinned, ExternalLink } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { oneSheetPdf } from '../../lib/bids/questionSheetPdf'
import {
  checkedCountLink,
  drawingLayers,
  drawingWork,
  type DrawingWork,
  type DrawingEstimate,
  type DrawingSide,
} from '../../lib/bids/robotDrawing'
import './RobotDrawing.css'

type Receipt = {
  points: number
  lines: number
  feet: number | null
  ppu: number | null
}
type Props = {
  bid: string
  digest: string
  astra?: DrawingEstimate
  fable?: DrawingEstimate
  human?: string | null
}
const origin = 'https://counttooling.com'
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

async function plan(bid: string, digest: string, signal: AbortSignal) {
  const result = await withSupabaseRetry<Blob>(
    async () => {
      const response = await supabase.functions.invoke<Blob>('plan-fetch', {
        body: { bid },
        signal,
      })
      const h = response.response?.headers
      if (h?.has('X-Plan-Note') || Number(h?.get('X-Plan-Parts') ?? 1) !== 1) throw new Error('Incomplete plan')
      return response
    },
    'Check takeoff drawing',
    { maxRetries: 0 },
  )
  if (!(result instanceof Blob) || !result.size || result.size > 12 * 1024 * 1024) throw new Error('Plan')
  const bytes = await result.arrayBuffer()
  const actual = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
  if (actual !== digest) throw new Error('Revision')
  return bytes
}

function Canvas({ bytes, page, work }: { bytes: ArrayBuffer; page: number; work: DrawingWork }) {
  const [receipt, set] = useState<Receipt>()
  const [issue, fail] = useState('')
  const channel = useRef<MessagePort | undefined>(undefined)
  const timer = useRef<number | undefined>(undefined)
  const [pdf, ready] = useState<ArrayBuffer>()
  useEffect(() => {
    let ignore = false
    timer.current = window.setTimeout(() => {
      channel.current?.close()
      if (!ignore) fail('CountTooling did not respond. Reload the sheet or check your connection.')
    }, 35000)
    void oneSheetPdf(bytes, page)
      .then((data) => {
        if (!ignore) ready(data)
      })
      .catch(() => {
        if (!ignore) fail('This reference is outside the verified plan set.')
      })
    return () => {
      ignore = true
      window.clearTimeout(timer.current)
      channel.current?.close()
    }
  }, [bytes, page])
  const start = (frame: HTMLIFrameElement) => {
    if (!pdf || !frame.contentWindow) return
    channel.current?.close()
    const { port1, port2 } = new MessageChannel()
    channel.current = port1
    let sent = false
    port1.onmessage = ({ data }) => {
      if (data === 'ready' && !sent) {
        sent = true
        const copy = pdf.slice(0)
        port1.postMessage({ pdf: copy, sheet: 'P' + page, work }, [copy])
        return
      }
      window.clearTimeout(timer.current)
      if (sent && data?.state === 'opened' && data.points === work.points.length && data.lines === work.lines.length)
        set(data as Receipt)
      else fail('CountTooling could not verify these marks. Open the original plans to check them.')
      port1.close()
    }
    frame.contentWindow.postMessage('clicktooling:takeoff:1', origin, [port2])
  }
  if (issue && !receipt) return <p role="alert">{issue}</p>
  return (
    <>
      <p role="status">
        {!receipt ? (
          'Opening a verified copy in CountTooling…'
        ) : (
          <>
            <b>
              {receipt.points} {receipt.points === 1 ? 'mark' : 'marks'} · {receipt.lines}{' '}
              {receipt.lines === 1 ? 'segment' : 'segments'}
            </b>
            {receipt.feet != null && <> · {fmt(receipt.feet)} horizontal ft</>}
            {receipt.ppu != null
              ? ' · ' + receipt.ppu.toFixed(4) + ' PDF points/ft'
              : receipt.lines
                ? ' · Scale unverified. No length shown.'
                : ''}
          </>
        )}
      </p>
      {pdf && (
        <iframe
          title={work.side + ' CountTooling drawing'}
          src={origin + '/app/?reviewSheet=1'}
          referrerPolicy="no-referrer"
          onLoad={(e) => start(e.currentTarget)}
        />
      )}
    </>
  )
}

function Workspaces({ bid, digest, astra, fable }: Props) {
  const layers = useMemo(
    () => ({
      Astra: drawingLayers(astra ?? { items: [] }),
      Fable: drawingLayers(fable ?? { items: [] }),
    }),
    [astra, fable],
  )
  const [side, pick] = useState<DrawingSide>(layers.Astra.size ? 'Astra' : 'Fable')
  const [selection, select] = useState(0)
  const [index, row] = useState(-1)
  const [otherScale, test] = useState(false)
  const [hide, toggle] = useState(false)
  const [file, setFile] = useState<ArrayBuffer>()
  const [error, fail] = useState(false)
  const [retry, reload] = useState(0)
  const other = side === 'Astra' ? 'Fable' : 'Astra'
  const pages = layers[side]
  const page = pages.has(selection) ? selection : ([...pages.keys()][0] ?? 0)
  const layer = pages.get(page)
  const alternative = layers[other].get(page)?.scale
  const compare = otherScale && !!alternative
  const scale = compare ? alternative : layer?.scale
  const chosen = layer?.rows.find((r) => r.index === index)
  const active = chosen?.index ?? -1
  const work = layer && drawingWork(side, layer, hide ? -2 : active, scale ?? null)
  const count = layer?.rows.length ?? 0
  const markedEach =
    chosen?.line.unit === 'ea'
      ? [...pages.values()].reduce((n, p) => n + (p.rows.find((r) => r.index === active)?.coords.length ?? 0), 0)
      : null
  const hasPage = page > 0
  useEffect(() => {
    if (!hasPage) return
    const controller = new AbortController()
    void plan(bid, digest, controller.signal)
      .then((b) => {
        if (!controller.signal.aborted) setFile(b)
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true)
      })
    return () => controller.abort()
  }, [bid, digest, retry, hasPage])
  const reset = () => {
    row(-1)
    test(false)
    toggle(false)
  }
  return (
    <>
      <div className="fb-actions">
        {(['Astra', 'Fable'] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={side === name}
            onClick={() => {
              pick(name)
              select(page)
              reset()
            }}
          >
            {name} · {layers[name].size} {layers[name].size === 1 ? 'sheet' : 'sheets'}
          </button>
        ))}
      </div>
      <small>Read-only preview · Marks stay with the estimate. Your CountTooling project stays separate.</small>
      {!layer || !work ? (
        <p>{side} has no saved marks for this estimate. Quantities alone cannot reconstruct a drawing.</p>
      ) : (
        <>
          <div className="rd-fields">
            <label>
              Drawing
              <select
                value={page}
                onChange={(e) => {
                  select(+e.target.value)
                  reset()
                }}
              >
                {[...pages.keys()].map((n) => (
                  <option key={n} value={n}>
                    PDF page {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Takeoff item
              <select
                value={active}
                onChange={(e) => {
                  row(+e.target.value)
                  toggle(false)
                }}
              >
                <option value={-1}>All marked items ({count})</option>
                {layer.rows.map(({ index: i, line }) => (
                  <option key={i} value={i}>
                    {line.item}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {chosen && (
            <p>
              <b>
                {chosen.line.item} · {fmt(chosen.line.qty)} {chosen.line.unit} in estimate
              </b>
              <br />
              {chosen.line.amount == null
                ? 'Price needed'
                : 'Line amount ' + chosen.line.amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}
              <br />
              {chosen.line.source}
            </p>
          )}
          {chosen && markedEach != null && chosen.line.qty !== markedEach && (
            <p className="fb-alert">
              Check quantity · {markedEach} marks across the drawings and {fmt(chosen.line.qty)} in the estimate. Check
              for unmarked work before using the count.
            </p>
          )}
          <div className="fb-actions">
            <button
              type="button"
              onClick={() => {
                toggle(!hide)
                test(false)
              }}
            >
              {hide ? 'Show marks' : 'Hide marks'}
            </button>
            {alternative && !!layer.scale && !hide && (
              <button type="button" aria-pressed={compare} onClick={() => test(!compare)}>
                {compare ? 'Restore ' + side + '’s scale' : 'Try ' + other + '’s scale'}
              </button>
            )}
          </div>
          {compare && (
            <p className="fb-alert">
              Previewing {side}’s marks at {other}’s scale on page {page}. No saved quantity changes.
            </p>
          )}
          {error ? (
            <p role="alert">
              Could not match the current plans to this estimate.{' '}
              <button
                type="button"
                onClick={() => {
                  fail(false)
                  reload(retry + 1)
                }}
              >
                Check again
              </button>
            </p>
          ) : file ? (
            <Canvas key={JSON.stringify([page, work])} bytes={file} page={page} work={work} />
          ) : (
            <p>Checking the plan revision…</p>
          )}
          <small>
            Verify the scale against a dimension on this sheet. Marks cover drawn work only. A priced quantity can
            include other sheets, drops and allowances.
          </small>
        </>
      )}
    </>
  )
}
export function RobotDrawing(props: Props) {
  const [open, show] = useState(false)
  const link = checkedCountLink(props.human)
  const marked = [props.astra, props.fable].some((e) => e?.items.some((l) => l.plot))
  if (!props.astra && !props.fable) return null
  return (
    <div className="rd-work">
      <div className="fb-top">
        <button type="button" aria-expanded={open} onClick={() => show(!open)}>
          <MapPinned size={15} />
          {open ? 'Close drawings' : 'Compare in CountTooling'}
        </button>
        {link && (
          <a href={link} target="_blank" rel="noreferrer">
            Your takeoff <ExternalLink size={13} />
          </a>
        )}
      </div>
      {open &&
        (marked && /^[a-f0-9]{64}$/.test(props.digest) ? (
          <Workspaces key={props.bid + props.digest} {...props} />
        ) : (
          <p>This estimate has no verified drawing marks. You can still review its original quantities and sources.</p>
        ))}
    </div>
  )
}
