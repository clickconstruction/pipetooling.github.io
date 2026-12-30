import { MailMonitor } from './MailMonitor'
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { calendarYmdInAppTzFromIso } from '../../../utils/dateUtils'
import type { LegalEntryRow } from '../../../lib/legal/legalMatters'
import {
  archiveGroups,
  archiveQuery,
  archiveSelections,
  initialFilters,
  pageSize,
  sourceKeys,
  type ArchiveFilters,
  type ArchiveItem,
  type ArchivePage,
  type ArchiveScope,
  type ArchiveView,
  type ExhibitDraft,
} from '../../../lib/legal/matterArchive'
import { archiveDetail, archivePlan, archiveScope, archiveSearch, archiveThread } from '../../../lib/legal/matterArchiveIo'
import { WorkedOutValue } from '../../valuesInPlace/ValuesInPlace'
import { btn, btnPrimary, sheetInput, MUTED } from './legalDeskShared'
import { PrivateArchiveSetup, type Setup } from './PrivateArchiveSetup'
import { ArchivePreview, ArchiveSummary } from './LegalCommunicationsPreview'

type Props = {
  matterId: string
  jobId?: string
  jobs: { id: string; hcp_number?: string | null; click_number?: number | string | null; job_address?: string | null }[]
  entries: LegalEntryRow[]
  canWrite: boolean
  initialView?: ArchiveView
  setup?: Setup
}
const bar: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }
const panel: CSSProperties = {
  padding: 12,
  margin: '12px 0',
  border: '1px solid var(--border)',
  borderRadius: 8,
  fontSize: '0.85rem',
  overflowWrap: 'anywhere',
  background: 'var(--surface)',
}
const input: CSSProperties = { ...sheetInput, minWidth: 0, maxWidth: '100%', boxSizing: 'border-box' }
const unavailable = 'Private history unavailable. Check matter and source access, then reopen to verify any pending change.'

export default function LegalCommunications(props: Props) {
  const { user, role, loading, readOnly, archivedCaller } = useAuth()
  if (!user?.id || loading || archivedCaller || role !== 'dev') return <p role="alert">{unavailable}</p>
  return (
    <ArchiveGate
      key={JSON.stringify([user.id, role, props.matterId, props.jobId, props.initialView, readOnly, props.canWrite])}
      {...props}
      canWrite={props.canWrite && !readOnly}
    />
  )
}

// Nothing from the archive lives in a shared cache, a URL, or the firm's packet.
// Throw away the entire reader (including drafts and plans) if a check fails.
function ArchiveGate(props: Props) {
  const { matterId, jobId } = props
  const [scope, setScope] = useState<ArchiveScope | null>(null)
  const [failed, setFailed] = useState(false)
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    if (failed) return
    let active = true
    let generation = 0
    function check() {
      const request = ++generation
      if (document.hidden) {
        setScope(null)
        return
      }
      void archiveScope(matterId, jobId).then(
        (result) => {
          if (active && generation === request) setScope((prev) => (JSON.stringify(prev) === JSON.stringify(result) ? prev : result))
        },
        () => {
          if (active && generation === request) setFailed(true)
        },
      )
    }
    check()
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, 60000)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [matterId, jobId, refresh, failed])
  function reopen() {
    setScope(null)
    setFailed(false)
    setRefresh((n) => n + 1)
  }
  const deny = useCallback(() => {
    setFailed(true)
    setScope(null)
  }, [])
  if (failed)
    return (
      <div style={panel}>
        <span role="alert">{unavailable}</span>{' '}
        <button type="button" style={btn} onClick={reopen}>
          Reopen
        </button>
        {props.canWrite && props.setup && <PrivateArchiveSetup {...props.setup} reload={async () => {
          await props.setup?.reload()
          reopen()
        }} />}
      </div>
    )
  if (!scope) return <p role="status">Checking private access…</p>
  return <Reader key={JSON.stringify(scope)} {...props} scope={scope} deny={deny} reopen={reopen} />
}

type Plan = Awaited<ReturnType<typeof archivePlan>>
type ReaderProps = Props & { scope: ArchiveScope; deny: () => void; reopen: () => void }

function Reader({ matterId, jobId, jobs, entries, canWrite, initialView = 'communications', scope, deny, reopen }: ReaderProps) {
  const [filters, setFilters] = useState(initialFilters(initialView, jobId))
  const [search, setSearch] = useState({ filters, offset: 0 })
  const [result, setResult] = useState<ArchivePage | null>(null)
  const [threads, setThreads] = useState(false)
  const [context, setContext] = useState<ArchiveItem[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [detail, setDetail] = useState<ArchiveItem[]>([])
  const [draft, setDraft] = useState<ExhibitDraft | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [sources, setSources] = useState(scope.sources.join('\n'))
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState<unknown>(null)
  const label = (id: string) => {
    const job = jobs.find((j) => j.id === id)
    return [job?.hcp_number || job?.click_number, job?.job_address].filter(Boolean).join(' · ') || id
  }
  useEffect(() => {
    let live = true
    if (scope.sources.length)
      void archiveSearch(matterId, { ...archiveQuery(search.filters, search.offset), working: true }).then(
        (page) => {
          if (!live) return
          if (
            JSON.stringify({ sources: page.sources, job_ids: page.job_ids }) !==
            JSON.stringify({ sources: scope.sources, job_ids: scope.job_ids })
          )
            return deny()
          setResult(page)
        },
        () => {
          if (live) deny()
        },
      )
    return () => {
      live = false
    }
  }, [matterId, scope, search, deny])
  function reset() {
    setPicked([])
    setDetail([])
    setDraft(null)
    setPlan(null)
  }
  function run(next: ArchiveFilters, offset = 0) {
    reset()
    setContext(null)
    setResult(null)
    setFilters(next)
    setSearch({ filters: next, offset })
  }
  async function perform(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } catch {
      deny()
    } finally {
      setBusy(false)
    }
  }
  const groups = archiveGroups(context ?? result?.items ?? [], threads)
  const rows = groups.flat()
  function preview(selected: ArchiveItem[]) {
    void perform(async () => {
      const items: ArchiveItem[] = []
      for (const item of selected) items.push(await archiveDetail(matterId, item))
      const first = items[0]
      if (!first) return
      setDetail(items)
      setDraft({
        title: (first.subject || first.channel).slice(0, 490),
        explanation: '',
        dated_on: calendarYmdInAppTzFromIso(first.sent_at),
        part_id: '',
        event_id: '',
      })
    })
  }
  const choices = (key: keyof ArchiveFilters, title: string, options: string[]) => (
    <label>
      {title}
      <select style={input} value={filters[key]} onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}>
        <option value="">Any</option>
        {options.map((value) => (
          <option key={value} value={value}>
            {key === 'job_id' ? label(value) : value}
          </option>
        ))}
      </select>
    </label>
  )
  const field = (key: keyof ArchiveFilters, title: string, type = 'text') => (
    <label>
      {title}
      <input
        type={type}
        style={input}
        value={filters[key]}
        max={key === 'from' ? filters.to : undefined}
        min={key === 'to' ? filters.from : undefined}
        onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
      />
    </label>
  )
  const selected = rows.filter((row) => picked.includes(row.id))
  const single = detail.length === 1 ? detail[0] : undefined
  const confirm = plan && (
    <div style={panel}>
      <strong>{plan.kind === 'matter_sources' ? 'Source access for your account' : 'Private Evidence only'}</strong>
      <p>Only the matter owner with source access can read these records. Nothing goes to the firm, the job or the mailbox.</p>
      {plan.kind === 'matter_sources' ? (
        <>
          <p>
            Add · <strong>{Array.isArray(plan.preview.added) ? plan.preview.added.join(', ') || 'None' : 'Unknown'}</strong>
          </p>
          <p>
            Remove · <strong>{Array.isArray(plan.preview.removed) ? plan.preview.removed.join(', ') || 'None' : 'Unknown'}</strong>
          </p>
        </>
      ) : (
        <p>
          New exhibits <WorkedOutValue>{String(plan.preview.new)}</WorkedOutValue> · Duplicates skipped{' '}
          <WorkedOutValue>{String(plan.preview.duplicates ?? 0)}</WorkedOutValue>
        </p>
      )}
      <details>
        <summary>Full plan</summary>
        <ArchiveSummary value={plan.preview} />
      </details>
      <div style={bar}>
        <button
          type="button"
          style={btnPrimary}
          disabled={plan.kind === 'evidence_import' && !plan.preview.new}
          onClick={() =>
            void perform(async () => {
              const saved = await plan.apply()
              if (plan.kind === 'matter_sources') return reopen()
              setReceipt(saved)
              run({ ...initialFilters('evidence', jobId) })
            })
          }
        >
          {plan.kind === 'matter_sources' ? 'Apply source access' : 'File private exhibits (' + String(plan.preview.new) + ')'}
        </button>
        <button type="button" style={btn} onClick={() => setPlan(null)}>
          Cancel preview
        </button>
      </div>
    </div>
  )
  return (
    <section style={panel} aria-label="Private matter archive">
      <div style={bar}>
        <strong>Restricted archive</strong>
        <span style={MUTED}>Private copies stay outside the firm packet and job messages. Changing who handles the case does not share them.</span>
      </div>
      <fieldset disabled={busy} style={{ margin: '10px 0 0', padding: 0, border: 0, minWidth: 0 }}>
        {busy && <div role="status">Checking the archive…</div>}
        {detail.length && draft ? (
          <>
            <button type="button" style={btn} onClick={reset}>
              ← Back to results
            </button>
            {detail.map((item) => (
              <ArchivePreview key={item.id} item={item} matterId={matterId} job={label(item.job_id)} deny={deny} />
            ))}
            {canWrite && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!plan)
                    void perform(async () =>
                      setPlan(await archivePlan(matterId, 'evidence_import', { selections: archiveSelections(detail, draft) })),
                    )
                }}
              >
                <h4>Promote to private Evidence</h4>
                <fieldset disabled={!!plan} style={{ border: 0, padding: 0, minWidth: 0 }}>
                  <p>Review recipients, quoted history and files above. A message keeps its full version. Other replies stay separate.</p>
                  {single && !!single.files?.length && (
                    <label>
                      What to file
                      <select style={input} value={draft.part_id} onChange={(e) => setDraft({ ...draft, part_id: e.target.value })}>
                        <option value="">Whole record</option>
                        {single.files.map((file) => (
                          <option disabled={!file.content_base64 && !file.pages?.length && !file.text} key={file.part_id} value={file.part_id}>
                            Attachment only · {file.name} · {file.part_id}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    Exhibit title
                    <input
                      style={input}
                      maxLength={detail.length > 1 ? 490 : 500}
                      required
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    />
                  </label>
                  <label>
                    Why it matters
                    <textarea
                      style={input}
                      maxLength={8000}
                      required
                      value={draft.explanation}
                      onChange={(e) => setDraft({ ...draft, explanation: e.target.value })}
                    />
                  </label>
                  <label>
                    Exhibit date
                    <input
                      type="date"
                      style={input}
                      required
                      value={draft.dated_on}
                      onChange={(e) => setDraft({ ...draft, dated_on: e.target.value })}
                    />
                  </label>
                  <label>
                    Link to timeline
                    <select style={input} value={draft.event_id} onChange={(e) => setDraft({ ...draft, event_id: e.target.value })}>
                      <option value="">Leave unlinked</option>
                      {entries
                        .filter((e) => e.kind === 'event' && !e.voided_at && e.matter_id === matterId)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.occurred_on} · {e.kind} · {e.body.slice(0, 90)}
                          </option>
                        ))}
                    </select>
                  </label>
                  {!plan && (
                    <button type="submit" style={btnPrimary} disabled={!draft.title.trim() || !draft.explanation.trim()}>
                      Preview promotion
                    </button>
                  )}
                </fieldset>
                {confirm}
              </form>
            )}
          </>
        ) : (
          <>
            {canWrite && !plan && <MailMonitor matter={matterId} job={jobId} jobs={scope.job_ids} label={label}
              refresh={() => { reset(); setSearch(s => ({ ...s, offset: 0 })) }}
              grant={(source) => {
                const keys = [...new Set([...scope.sources, source])]
                setSources(keys.join('\n'))
                void perform(async () => setPlan(await archivePlan(matterId, 'matter_sources', { sources: keys })))
              }} />}
            <details open={!scope.sources.length || plan?.kind === 'matter_sources'}>
              <summary>Sources and coverage</summary>
              <p>Coverage comes from the latest accessible reviewer import. The archive does not verify provider completeness.</p>
              <p>Authorized sources · {scope.sources.join(', ') || 'Awaiting setup'}</p>
              {result && <ArchiveSummary value={result.coverage} />}
              {canWrite && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!plan) void perform(async () => setPlan(await archivePlan(matterId, 'matter_sources', { sources: sourceKeys(sources) })))
                  }}
                >
                  <label>
                    Source keys for this matter, one per line
                    <textarea style={input} disabled={!!plan} rows={4} value={sources} onChange={(e) => setSources(e.target.value)} />
                  </label>
                  <p>
                    Use messages, gmail:address, quo:line ID, drive or local. Only the owner can change authorized sources. Review removals
                    before applying.
                  </p>
                  {!plan && (
                    <button type="submit" style={btn}>
                      Preview source access
                    </button>
                  )}
                  {confirm}
                </form>
              )}
            </details>
            {receipt != null && (
              <details>
                <summary>Last filing result</summary>
                <ArchiveSummary value={receipt} />
              </details>
            )}
            {!plan && scope.sources.length > 0 && (
              <>
                <form
                  autoComplete="off"
                  onSubmit={(e) => {
                    e.preventDefault()
                    run(filters)
                  }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 150px),1fr))', gap: 8, marginTop: 10 }}>
                    <label>
                      Search in
                      <select
                        style={input}
                        value={filters.view}
                        onChange={(e) => setFilters({ ...filters, view: e.target.value as ArchiveView })}
                      >
                        <option value="all">All</option>
                        <option value="communications">Communications</option>
                        <option value="evidence">Evidence</option>
                      </select>
                    </label>
                    {field('q', 'Words, files or OCR', 'search')}
                    {field('sender', 'Sender or phone')}
                    {jobId ? (
                      <p>
                        Job · <WorkedOutValue>{label(jobId)}</WorkedOutValue>
                      </p>
                    ) : (
                      choices('job_id', 'Job', scope.job_ids)
                    )}
                    {field('from', 'From', 'date')}
                    {field('to', 'Through', 'date')}
                    {choices('channel', 'Channel', ['email', 'sms', 'mms', 'file'])}
                    {choices('direction', 'Direction', ['inbound', 'outbound', 'unknown'])}
                    {choices('has_attachment', 'Has attachment', ['yes', 'no'])}
                    {choices('in_evidence', 'In Evidence', ['yes', 'no'])}
                  </div>
                  <div style={bar}>
                    <button style={btnPrimary} type="submit">
                      Search archive
                    </button>
                    <button style={btn} type="button" onClick={() => run(initialFilters(initialView, jobId))}>
                      Reset filters
                    </button>
                    <button
                      style={btn}
                      type="button"
                      aria-pressed={threads}
                      onClick={() => {
                        reset()
                        setThreads(!threads)
                      }}
                    >
                      {threads ? 'Show by date' : 'Group by thread'}
                    </button>
                  </div>
                </form>
                {!result ? (
                  <p role="status">Searching…</p>
                ) : (
                  <>
                    {context ? (
                      <p>
                        Full thread for this job and source ·{' '}
                        <button
                          type="button"
                          style={btn}
                          onClick={() => {
                            reset()
                            setContext(null)
                          }}
                        >
                          Return to search
                        </button>
                      </p>
                    ) : (
                      <p role="status">
                        <WorkedOutValue>{result.total}</WorkedOutValue> matching records · {search.filters.view} ·{' '}
                        {threads ? 'Threads on this page' : 'Dates on this page'}
                        {!result.total && '. Change the filters or check source coverage.'}
                      </p>
                    )}
                    {picked.length > 0 && (
                      <div style={bar}>
                        <button type="button" disabled={selected.length > 250} style={btnPrimary} onClick={() => preview(selected)}>
                          Review selection ({selected.length})
                        </button>
                        {picked.length > 250 && <span>Choose up to 250 records per filing.</span>}
                        {picked.length === 2 && (
                          <button
                            type="button"
                            style={btn}
                            onClick={() => setPicked(rows.slice(rows.indexOf(selected[0]!), rows.indexOf(selected[1]!) + 1).map((r) => r.id))}
                          >
                            Include range between picks
                          </button>
                        )}
                        <button type="button" style={btn} onClick={reset}>
                          Clear selection
                        </button>
                      </div>
                    )}
                    {groups.map((group) => {
                      const first = group[0]!
                      return (
                        <div key={first.id} style={{ marginTop: 14 }}>
                          <strong>
                            {threads ? first.subject || first.thread_id || first.channel : calendarYmdInAppTzFromIso(first.sent_at)}
                          </strong>
                          {group.map((row) => (
                            <article key={row.id} style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}>
                              <div style={bar}>
                                <input
                                  type="checkbox"
                                  aria-label={'Select ' + (row.subject || row.source_id)}
                                  checked={picked.includes(row.id)}
                                  onChange={(e) => setPicked(e.target.checked ? [...picked, row.id] : picked.filter((id) => id !== row.id))}
                                />
                                <button
                                  style={{ ...btn, whiteSpace: 'normal', height: 'auto', minHeight: 30 }}
                                  type="button"
                                  onClick={() => preview([row])}
                                >
                                  {row.subject || row.source_id}
                                </button>
                                {!!row.evidence?.length && (
                                  <button
                                    type="button"
                                    style={{ ...btn, whiteSpace: 'normal', height: 'auto', minHeight: 30 }}
                                    onClick={() => preview([row])}
                                  >
                                    In Evidence · {row.evidence.map((e) => e.title).join(', ')}
                                  </button>
                                )}
                              </div>
                              <p style={{ margin: '5px 0' }}>
                                {row.sender} → {row.recipients?.join(', ')} · {row.channel} · {row.direction} · {row.sent_at}
                              </p>
                              <div style={MUTED}>
                                {label(row.job_id)} · {row.source} · {row.fidelity} · Files{' '}
                                <WorkedOutValue>{row.files?.length ?? 0}</WorkedOutValue>
                                {row.files?.some((f) => f.available === false) && ' · Missing file bytes'}
                                {!!row.page_hits?.length &&
                                  ' · Matching pages ' + row.page_hits.map((hit) => hit.part_id + ' / ' + hit.page).join(', ')}
                              </div>
                              {row.body && <p style={{ whiteSpace: 'pre-wrap' }}>{row.body}</p>}
                              {row.thread_id && !context && (
                                <button
                                  type="button"
                                  style={btn}
                                  onClick={() =>
                                    void perform(async () => {
                                      reset()
                                      setContext(await archiveThread(matterId, row))
                                    })
                                  }
                                >
                                  Open thread
                                </button>
                              )}
                            </article>
                          ))}
                        </div>
                      )
                    })}
                    {context ? (
                      <button type="button" style={btn} onClick={() => setPicked(rows.map((r) => r.id))}>
                        Select thread ({rows.length})
                      </button>
                    ) : (
                      <div style={bar}>
                        {search.offset > 0 && (
                          <button type="button" style={btn} onClick={() => run(search.filters, Math.max(0, search.offset - pageSize))}>
                            Previous page
                          </button>
                        )}
                        {search.offset + result.items.length < result.total && !!result.items.length && (
                          <button type="button" style={btn} onClick={() => run(search.filters, search.offset + result.items.length)}>
                            Next page
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
      </fieldset>
    </section>
  )
}
