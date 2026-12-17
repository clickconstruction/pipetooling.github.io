import { useEffect, useState } from 'react'
import {
  ExternalLink,
  FolderOpen,
  Map as MapIcon,
  Search,
  RotateCcw,
} from 'lucide-react'
import { DrawingPdf } from './DrawingPdf'
import { Drawing } from './Evidence'
import {
  findSheets,
  planSource,
  readPlans,
  type PlanSet,
  type SheetIndexRow,
} from './planSources'
import type { Target } from './worksheet'
import './plans.css'

function SheetIndex({
  pages,
  page,
  go,
}: {
  pages: SheetIndexRow[]
  page?: number
  go?: (p: number) => void
}) {
  const [q, set] = useState('')
  const shown = findSheets(pages, q)
  return (
    <details className="planIndex" open>
      <summary>Sheet index · {pages.length}</summary>
      <label>
        <Search />
        <input
          type="search"
          placeholder="Find a sheet or title"
          value={q}
          aria-label="Find a sheet or title"
          onChange={(e) => set(e.target.value)}
        />
      </label>

      {shown.length === 0 && <p>No matching sheets.</p>}
      <ol>
        {shown.map((p) => (
          <li key={p.page}>
            <button
              type="button"
              disabled={!go}
              aria-current={page === p.page ? 'page' : undefined}
              onClick={() => go?.(p.page)}
            >
              <div>
                <b>{p.sheet || 'Sheet ' + p.page}</b>
                {p.title && <span>{p.title}</span>}
              </div>
              <span>p. {p.page}</span>
            </button>
          </li>
        ))}
      </ol>
    </details>
  )
}
function Viewer({ data, planKey }: { data: PlanSet; planKey: string }) {
  const sources = data.links.map(planSource).filter((s) => s !== null)
  const [index, choose] = useState(0)
  const source = sources[index]
  const [page, go] = useState(1)
  const pages = source?.main ? data.pages : []
  if (!source)
    return (
      <div className="planNotice">
        <MapIcon />
        <h3>No drawings linked to this bid</h3>
        <p>The snapshot has no plan link for this project.</p>
        {data.pages.length > 0 && <SheetIndex pages={data.pages} />}
      </div>
    )
  return (
    <section className="planViewer" aria-label="Bid drawings">
      <div className="planBar">
        {sources.length === 1 ? (
          <strong>{source.label}</strong>
        ) : (
          <select
            aria-label="Drawing set"
            value={index}
            onChange={(e) => choose(Number(e.target.value))}
          >
            {sources.map((s, i) => (
              <option key={s.url} value={i}>
                {s.label}
                {s.detail ? ' · ' + s.detail : ''}
              </option>
            ))}
          </select>
        )}
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {source.folder ? 'Open folder' : 'Open original'} <ExternalLink />
        </a>
      </div>
      <div className="planBody">
        {pages.length > 0 && <SheetIndex pages={pages} page={page} go={go} />}
        {source.main ? (
          <DrawingPdf planKey={planKey} page={page} go={go} />
        ) : (
          <div className="planNotice">
            <FolderOpen />
            <h3>{source.label}</h3>
            <p>{source.detail}</p>
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              View on {source.host} <ExternalLink />
            </a>
          </div>
        )}
      </div>
    </section>
  )
}

export function Plans({ target }: { target: Target }) {
  const [data, setData] = useState<PlanSet | null>(null)
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const key = target.planKey
  useEffect(() => {
    if (!key) return
    const abort = new AbortController()
    fail(false)
    readPlans(key, abort.signal)
      .then((result) => {
        if (!abort.signal.aborted) setData(result)
      })
      .catch(() => {
        if (!abort.signal.aborted) fail(true)
      })
    return () => abort.abort()
  }, [key, attempt])
  if (target.sample)
    return (
      <div className="planSample">
        <small>Sample drawings</small>
        <Drawing />
      </div>
    )
  if (!key)
    return (
      <div className="planNotice">
        <MapIcon />
        <h3>This snapshot has no drawing links</h3>
        <a href="http://127.0.0.1:5198/">
          Open the board with drawings <ExternalLink />
        </a>
      </div>
    )
  if (failed)
    return (
      <div className="planNotice" role="alert">
        <p>
          Couldn’t open this bid’s plans. If the snapshot changed, reload the
          board.
        </p>
        <button onClick={() => retry((v) => v + 1)}>
          <RotateCcw />
          Try again
        </button>
      </div>
    )
  if (!data)
    return (
      <div className="wsLoading" role="status">
        Opening drawings…
      </div>
    )
  return <Viewer data={data} planKey={key} />
}
