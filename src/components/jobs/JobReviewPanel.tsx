import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import {
  sourceUrl,
  type IssueEntry,
  type ReviewSource,
} from '../../lib/jobs/jobIssueHistory'
import {
  formatErrorMessage,
  withSupabaseRetry,
} from '../../utils/errorHandling'

type Report = {
  coverage_report: string
  coverage_gaps?: string[]
  review?: { mode: string; changed: string[] }
  responsibility?: { manager?: string; job_master?: string; legal?: string[] }
  conflicts?: { summary: string }[]
  warnings?: string[]
  decisions?: string[]
  finances?: {
    desk_open?: number
    bill_comparison?: {
      invoice_id: string
      number?: string
      mode?: string
      ledger_open: number
      stripe_remaining?: number
    }[]
  }
  priority?: { open?: number; affidavit?: WindowRow[]; upcoming?: EventRow[] }
  liens?: { affidavit?: WindowRow[] }
  legal?: { upcoming?: EventRow[] }
  postal_follow_up?: { links: string[] }
  verification?: {
    postal?: {
      tracking: string
      usps?: {
        status: string
        latest?: { event?: string; at?: string }
        exception?: { event?: string; at?: string }
      }
      reviewed?: { as_of: string; fact: string }[]
    }[]
    property?: {
      address?: string
      owner?: string
      lot?: string
      source?: string
      parcel_id?: string
      url?: string
    }[]
  }
  results?: {
    ref: string
    title?: string
    source: string
    date?: string
    excerpt?: string
    url?: string
    reviewed_at?: string
  }[]
  next_cursor?: string
}
type WindowRow = { deadline: string; filed?: boolean }
type EventRow = { occurred_on: string; event: string }
type Reply = {
  result?: { isError?: boolean; content?: { text: string }[] }
  error?: { message: string }
}
type RequestArgs = {
  job_id: string
  changes_only: boolean
  parts?: string[]
  sources?: string[]
  q?: string
  cursor?: string
}
async function review(args: RequestArgs): Promise<Report> {
  const name = args.sources ? 'search_job_evidence' : 'get_job_case_brief'
  const data = await withSupabaseRetry<Reply>(
    async () => {
      const response = await supabase.functions.invoke('dev-mcp', {
        body: {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name, arguments: args },
        },
      })
      return { data: response.data as Reply, error: response.error }
    },
    'review job',
    { maxRetries: 0 },
  )
  const text = data?.result?.content?.[0]?.text
  if (!text || data?.result?.isError)
    throw new Error(
      text || data?.error?.message || 'Review unavailable. Try again.',
    )
  const report = JSON.parse(text) as Report
  if (!report.coverage_report) throw new Error('Incomplete review. Try again.')
  return report
}
const money = (value?: number) =>
  value == null
    ? 'unavailable'
    : value.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
function Findings({ report: r }: { report: Report }) {
  const owner = r.responsibility
  const amount = r.finances?.desk_open ?? r.priority?.open
  return (
    <div className="issueFindings">
      {r.review && (
        <strong>
          {r.review.mode === 'baseline'
            ? 'First review'
            : r.review.changed.length
              ? 'Changed sections · ' + r.review.changed.join(', ')
              : 'Visible sections are unchanged. Check coverage below for missing records.'}
        </strong>
      )}
      {amount != null && <h3>Open on job · {money(amount)}</h3>}
      {owner && (
        <small>
          Manager · {owner.manager}{' '}
          {owner.job_master && ' / Job master · ' + owner.job_master}{' '}
          {owner.legal?.length ? ' / Legal · ' + owner.legal.join(', ') : ''}
        </small>
      )}
      {r.conflicts?.map((c, i) => (
        <p className="issueRisk" key={i}>
          {c.summary}
        </p>
      ))}
      {(r.priority?.affidavit ?? r.liens?.affidavit)?.map((a, i) => (
        <p key={i}>
          Affidavit · {a.deadline}{' '}
          {a.filed ? '· filed' : '· check filing status'}
        </p>
      ))}
      {(r.priority?.upcoming ?? r.legal?.upcoming)?.map((e, i) => (
        <p key={i}>
          {e.occurred_on} · {e.event}
        </p>
      ))}
      {r.finances?.bill_comparison?.map((b) => (
        <p key={b.invoice_id}>
          Bill {b.number ?? b.invoice_id} {b.mode === 'test' ? '(test)' : ''} ·
          Job {money(b.ledger_open)} · Stripe {money(b.stripe_remaining)}
        </p>
      ))}
      {r.decisions?.length ? <h3>Decisions</h3> : null}
      {r.decisions?.map((s, i) => (
        <p key={i}>{s}</p>
      ))}
      {r.warnings
        ?.filter((s) => !r.conflicts?.some((c) => c.summary === s))
        .map((s, i) => (
          <p key={i}>{s}</p>
        ))}
      {r.verification?.property?.map((p, i) => (
        <p key={i}>
          {[p.source, p.parcel_id, p.owner, p.lot, p.address]
            .filter(Boolean)
            .join(' · ')}{' '}
          {sourceUrl(p.url) && (
            <a href={sourceUrl(p.url)} target="_blank" rel="noreferrer">
              View record
            </a>
          )}
        </p>
      ))}
      {r.verification?.postal?.map((p) => (
        <article key={p.tracking}>
          <strong>USPS · {p.tracking}</strong>
          {p.usps && (
            <p>
              {p.usps.status} · {p.usps.latest?.event} {p.usps.latest?.at}
            </p>
          )}
          {p.usps?.exception && (
            <p>
              Exception · {p.usps.exception.event} {p.usps.exception.at}
            </p>
          )}
          {p.reviewed?.map((note, i) => (
            <p key={i}>
              Reviewed {note.as_of} · {note.fact}
            </p>
          ))}
        </article>
      ))}
      {r.postal_follow_up?.links.map(
        (url, i) =>
          sourceUrl(url) && (
            <a key={i} href={sourceUrl(url)} target="_blank" rel="noreferrer">
              Check USPS · {new URL(url).searchParams.get('tLabels') || i + 1}
            </a>
          ),
      )}
      {r.results?.map((item) => (
        <article key={item.ref}>
          <small>
            {item.source} · {item.date}{' '}
            {item.reviewed_at && '· reviewed ' + item.reviewed_at}
          </small>
          <h3>{item.title}</h3>
          <p>{item.excerpt}</p>
          {sourceUrl(item.url) && (
            <a href={sourceUrl(item.url)} target="_blank" rel="noreferrer">
              Open original
            </a>
          )}
        </article>
      ))}
      <h3>Coverage</h3>
      <small>{r.coverage_report}</small>
      {r.coverage_gaps?.map((g, i) => (
        <small key={i}>{g}</small>
      ))}
    </div>
  )
}
const appSources = ['case', 'legal', 'activity', 'drive', 'bids', 'sent']
export function JobReviewPanel({ jobId }: { jobId: string }) {
  const { role } = useAuth()
  const [search, setSearch] = useState(false)
  const [scope, setScope] = useState('app')
  const [phrase, setPhrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [page, setPage] = useState<{
    args: RequestArgs
    report: Report
  } | null>(null)
  async function run(args: RequestArgs) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      setPage({ args, report: await review(args) })
    } catch (e) {
      setError(formatErrorMessage(e, 'Could not review this job. Try again.'))
    } finally {
      setBusy(false)
    }
  }
  const brief = (changes_only: boolean) =>
    void run({ job_id: jobId, changes_only, parts: ['verification'] })
  const find = (changes_only: boolean) =>
    void run({
      job_id: jobId,
      changes_only,
      sources:
        scope === 'all'
          ? [...appSources, 'mail']
          : scope === 'app'
            ? appSources
            : [scope],
      ...(phrase.trim() && { q: phrase.trim() }),
    })
  return (
    <section aria-label="Investigate job" className="issueReview">
      <div className="issueTools">
        <button type="button" disabled={busy} onClick={() => brief(false)}>
          Case brief
        </button>
        <button type="button" disabled={busy} onClick={() => brief(true)}>
          Changes
        </button>
        <button
          type="button"
          disabled={busy}
          aria-expanded={search}
          onClick={() => setSearch(!search)}
        >
          Find evidence
        </button>
      </div>
      <small>
        Briefs check balances, property and mail tracking. Changes compares with
        your last brief.
      </small>
      {search && (
        <div className="issueTools">
          <input
            disabled={busy}
            aria-label="Evidence phrase"
            maxLength={100}
            placeholder="Optional phrase"
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
          />
          <select
            disabled={busy}
            aria-label="Search sources"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
          >
            <option value="app">App records</option>
            {role === 'dev' && (
              <>
                <option value="all">App + company mail</option>
                <option value="mail">Company mail</option>
              </>
            )}
            {appSources.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
          <button type="button" disabled={busy} onClick={() => find(false)}>
            Search
          </button>
          <button type="button" disabled={busy} onClick={() => find(true)}>
            New matches
          </button>
        </div>
      )}
      {busy && <div role="status">Checking job sources…</div>}
      {error && (
        <p role="alert">
          {error} {page && 'Previous results remain below.'}
        </p>
      )}
      {!busy && page && (
        <>
          <Findings report={page.report} />
          <div className="issueTools">
            {page.report.next_cursor && (
              <button
                type="button"
                onClick={() =>
                  void run({ ...page.args, cursor: page.report.next_cursor })
                }
              >
                Next matches
              </button>
            )}
            <button type="button" onClick={() => setPage(null)}>
              Hide results
            </button>
          </div>
        </>
      )}
    </section>
  )
}

export function SourceEditor({
  source,
  setSource,
  entries,
  disabled,
}: {
  source: ReviewSource | null
  setSource: (v: ReviewSource | null) => void
  entries: IssueEntry[]
  disabled: boolean
}) {
  if (!source)
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setSource({ kind: 'deed' })}
      >
        Add a reviewed source
      </button>
    )
  const field = (key: keyof ReviewSource, label: string, type = 'text') => (
    <label>
      {label}
      <input
        type={type}
        maxLength={key === 'url' ? 1200 : 240}
        value={source[key] ?? ''}
        onChange={(e) => setSource({ ...source, [key]: e.target.value })}
      />
    </label>
  )
  return (
    <fieldset className="issueSources" disabled={disabled}>
      <legend>Reviewed source</legend>
      <label>
        Record
        <select
          value={source.kind}
          onChange={(e) =>
            setSource({ kind: e.target.value as ReviewSource['kind'] })
          }
        >
          {['deed', 'permit', 'parcel', 'tracking', 'alias', 'withdraw'].map(
            (x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ),
          )}
        </select>
      </label>
      {source.kind === 'withdraw' ? (
        <label>
          Withdraw from future checks
          <select
            value={source.target ?? ''}
            onChange={(e) => setSource({ ...source, target: e.target.value })}
          >
            <option value="">Choose a loaded entry</option>
            {entries
              .filter(
                (e) => e.review_source && e.review_source.kind !== 'withdraw',
              )
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.review_source?.as_of} · {e.body.slice(0, 55)}
                </option>
              ))}
          </select>
        </label>
      ) : (
        <>
          {field('as_of', 'Reviewed on', 'date')}
          {field('url', 'Source link', 'url')}
          {source.kind === 'tracking' ? (
            field('tracking', 'USPS number')
          ) : source.kind === 'alias' ? (
            <small>Enter only the search alias in the case entry.</small>
          ) : (
            <>
              {field('address', 'Site address')}
              {field('county', 'County')}
              {field('parcel_id', 'Parcel ID')}
              {field('lot', 'Lot')}
              {source.kind !== 'permit' &&
                field('name', 'Recorded owner or grantee')}
            </>
          )}
        </>
      )}
      <button type="button" onClick={() => setSource(null)}>
        Remove from draft
      </button>
    </fieldset>
  )
}
