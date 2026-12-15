import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import {
  issueHistoryIo,
  issueJobs,
  issueKinds,
  issuePageSize,
  type IssueDraft,
  type IssueEntry,
  type IssueHistoryIo,
  type IssueJob,
  type IssueKind,
} from '../../lib/jobs/jobIssueHistory'
import { JobReviewPanel, SourceEditor } from './JobReviewPanel'
import {
  sourceUrl,
  sourceForSave,
  type ReviewSource,
} from '../../lib/jobs/jobIssueHistory'
import './ReviewIssue.css'

const stamp = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_CALENDAR_TZ,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
})

export function ReviewIssue({
  jobs,
  io = issueHistoryIo,
}: {
  jobs: readonly IssueJob[]
  io?: IssueHistoryIo
}) {
  const [opened, setOpened] = useState<IssueJob[] | null>(null)
  const choices = issueJobs(jobs)
  if (!choices.length) return null
  return (
    <>
      <button
        type="button"
        className="reviewIssueButton"
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation()
          setOpened(choices)
        }}
      >
        Review issue
      </button>
      {opened &&
        createPortal(
          <IssueDialog jobs={opened} io={io} close={() => setOpened(null)} />,
          document.body,
        )}
    </>
  )
}

function IssueDialog({
  jobs,
  io,
  close,
}: {
  jobs: IssueJob[]
  io: IssueHistoryIo
  close: () => void
}) {
  const [job, setJob] = useState<IssueJob | null>(
    jobs.length === 1 ? (jobs[0] ?? null) : null,
  )
  const [source, setSource] = useState<ReviewSource | null>(null)
  const [body, setBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [discard, setDiscard] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useModalStackEntry()
  useEffect(() => {
    const element = dialog.current!
    if (element.showModal) element.showModal()
    else element.setAttribute('open', '')
    return () => element.close?.()
  }, [])
  function requestClose() {
    if (saving) return
    if (body.trim() || source) setDiscard(true)
    else close()
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      className="issueDialog"
      onClick={(event) => event.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        requestClose()
      }}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') {
          event.preventDefault()
          if (discard) setDiscard(false)
          else requestClose()
        }
      }}
    >
      <header>
        <div>
          <small>Office only · Case history</small>
          <h2 id={heading}>{job?.label || 'Choose a job'}</h2>
        </div>
        <button type="button" disabled={saving} onClick={requestClose}>
          Close
        </button>
      </header>
      {discard && (
        <div className="issueDiscard" role="alert">
          <strong>Discard this unsaved entry?</strong>
          <button type="button" onClick={() => setDiscard(false)}>
            Keep writing
          </button>
          <button type="button" onClick={close}>
            Discard
          </button>
        </div>
      )}
      <div className="issueScroll" hidden={discard}>
        {job ? (
          <History
            key={job.id}
            job={job}
            io={io}
            source={source}
            setSource={setSource}
            body={body}
            setBody={setBody}
            saving={saving}
            setSaving={setSaving}
          />
        ) : (
          <div className="issueJobs">
            {jobs.map((j) => (
              <button key={j.id} type="button" onClick={() => setJob(j)}>
                {j.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </dialog>
  )
}

function History({
  job,
  io,
  source,
  setSource,
  body,
  setBody,
  saving,
  setSaving,
}: {
  job: IssueJob
  io: IssueHistoryIo
  source: ReviewSource | null
  setSource: (v: ReviewSource | null) => void
  body: string
  setBody: (v: string) => void
  saving: boolean
  setSaving: (v: boolean) => void
}) {
  const [kind, setKind] = useState<IssueKind>('note')
  const [entries, setEntries] = useState<IssueEntry[] | null>(null)
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(false)
  const request = useRef(0)
  const pending = useRef<IssueDraft | null>(null)
  const busy = useRef(false)
  const load = useCallback(
    async (before?: number) => {
      const n = ++request.current
      setLoading(true)
      setLoadError('')
      try {
        const data = await io.list(job.id, before)
        if (n !== request.current) return
        setMore(data.length > issuePageSize)
        setEntries((prev) => [
          ...(before ? (prev ?? []) : []),
          ...data.slice(0, issuePageSize),
        ])
      } catch (e) {
        if (n === request.current)
          setLoadError(formatErrorMessage(e, 'Could not load this case.'))
      } finally {
        if (n === request.current) setLoading(false)
      }
    },
    [io, job.id],
  )
  const invalidateLoad = useCallback(() => {
    request.current++
  }, [])
  useEffect(() => {
    void load()
    return invalidateLoad
  }, [load, invalidateLoad])

  async function save() {
    const text = body.trim()
    if (!text || busy.current || loading || !entries) return
    busy.current = true
    setSaving(true)
    setSaveError('')
    setSaved(false)
    try {
      const review_source = sourceForSave(source, text)
      const prior = pending.current
      const draft =
        prior &&
        prior.body === text &&
        prior.kind === kind &&
        JSON.stringify(prior.review_source) === JSON.stringify(review_source)
          ? prior
          : {
              job_id: job.id,
              id: crypto.randomUUID(),
              kind,
              body: text,
              ...(review_source && { review_source }),
            }
      pending.current = draft
      const entry = await io.append(draft)
      pending.current = null
      setEntries((prev) => [
        entry,
        ...(prev ?? []).filter((e) => e.id !== entry.id),
      ])
      setSource(null)
      setBody('')
      setKind('note')
      setSaved(true)
    } catch (e) {
      setSaveError(
        formatErrorMessage(
          e,
          'Could not confirm this entry. Retry to check and save it.',
        ),
      )
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return (
    <>
      <JobReviewPanel jobId={job.id} />
      <div className="issueCompose">
        <label>
          Entry type{' '}
          <select
            value={kind}
            disabled={saving}
            onChange={(e) => {
              setKind(e.target.value as IssueKind)
              setSaved(false)
            }}
          >
            {Object.entries(issueKinds).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <SourceEditor
          source={source}
          setSource={setSource}
          entries={entries ?? []}
          disabled={saving}
        />
        <textarea
          aria-label="Case entry"
          rows={3}
          value={body}
          maxLength={6000}
          disabled={saving}
          placeholder="What happened? Include the source, who owns the next step and when it’s due."
          onChange={(e) => {
            setBody(e.target.value)
            setSaved(false)
            setSaveError('')
          }}
        />
        <div className="issueActions">
          <small>
            Permanent entry. Only the office can read it. Saving sends nothing.
          </small>
          <button
            type="button"
            className="issueSave"
            disabled={!body.trim() || saving || loading || !entries}
            onClick={() => void save()}
          >
            {saving ? 'Saving…' : 'Save entry'}
          </button>
        </div>
        {saveError && <p role="alert">{saveError}</p>}
        {saved && <span role="status">Entry saved.</span>}
      </div>
      <div className="issueActions">
        <h3>Case history</h3>
        <button
          type="button"
          disabled={saving || loading}
          onClick={() => void load()}
        >
          {loadError ? 'Retry' : 'Refresh'}
        </button>
      </div>
      {loadError && <p role="alert">{loadError}</p>}
      {loading && <p role="status">Loading history…</p>}
      {!loading && !loadError && entries?.length === 0 && (
        <p>Start this job’s history by saving the first entry above.</p>
      )}
      <ol>
        {entries?.map((entry) => (
          <li key={entry.id}>
            <div className="issueMeta">
              <strong>{issueKinds[entry.kind]}</strong>
              <span>{entry.author?.name || 'Former staff member'}</span>
              <time dateTime={entry.created_at}>
                {stamp.format(new Date(entry.created_at))}
              </time>
            </div>
            <p>{entry.body}</p>
            {entry.review_source && (
              <small>
                {entry.review_source.kind} · {entry.review_source.as_of}{' '}
                {sourceUrl(entry.review_source.url) && (
                  <a
                    href={sourceUrl(entry.review_source.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open source
                  </a>
                )}
                {entry.review_source.target &&
                  'Entry ' + entry.review_source.target}
              </small>
            )}
          </li>
        ))}
      </ol>
      {more && entries?.length ? (
        <button
          type="button"
          disabled={loading || saving}
          onClick={() => void load(entries[entries.length - 1]!.entry_no)}
        >
          Show older entries
        </button>
      ) : null}
    </>
  )
}
