import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabaseCallTasksIo } from '../../lib/calls/callTasksIo'
import { callbackAge, phoneTime, reviewHref, callSuggestion, type Attention, type Task, type FieldStatus } from '../../lib/quo/phoneReview'
import { fetchAttention, fieldCallback } from '../../lib/quo/phoneReviewIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import type { JobActivityMessage } from '../../lib/jobs/jobActivityMessages'
import './phoneReview.css'

const refresh = 'click:phone-activity'
const notify = () => window.dispatchEvent(new Event(refresh))
function useRefresh() {
  const [rev, set] = useState(0)
  useEffect(() => {
    const renew = () => {
      if (!document.hidden) set((n) => n + 1)
    }
    const timer = window.setInterval(renew, 60000)
    window.addEventListener('focus', renew)
    window.addEventListener(refresh, renew)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', renew)
      window.removeEventListener(refresh, renew)
    }
  }, [])
  return rev
}
export function FieldCallback({ jobId, latest }: { jobId: string; latest?: string }) {
  const [state, set] = useState<FieldStatus>()
  const [problem, fail] = useState('')
  const [busy, wait] = useState(false)
  const rev = useRefresh()
  useEffect(() => {
    if (busy) return
    let live = true
    fieldCallback(jobId, false)
      .then((s) => {
        if (live) {
          set(s)
          if (s === 'pending') fail('')
        }
      })
      .catch((e) => {
        if (live) fail(formatErrorMessage(e, 'Could not check the request'))
      })
    return () => {
      live = false
    }
  }, [jobId, rev, busy])
  async function ask() {
    wait(true)
    fail('')
    try {
      set(await fieldCallback(jobId, true))
      notify()
    } catch (e) {
      fail(formatErrorMessage(e, 'Could not ask the office'))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="phoneReview">
      {latest && (
        <div className="attentionItem">
          <small>Last customer text on this job</small>
          {latest}
        </div>
      )}
      {state === 'pending' ? (
        <b role="status">Office callback pending</b>
      ) : state === 'unavailable' ? (
        <small>Ask the office to link this customer first.</small>
      ) : (
        <div className="phoneHead">
          {state === 'called' ? 'Office marked the call made.' : state === 'closed' ? 'Office closed the request.' : ''}
          <button type="button" disabled={busy} onClick={() => void ask()}>
            {busy ? 'Requesting…' : 'Ask office to call'}
          </button>
        </div>
      )}
      {problem && (
        <span role="alert">
          {problem}{' '}
          <button
            type="button"
            onClick={() => {
              fail('')
              notify()
            }}
          >
            Check again
          </button>
        </span>
      )}
    </div>
  )
}

function Settle({ task, changed }: { task: Task; changed?: () => void }) {
  const [note, write] = useState('')
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try {
      await supabaseCallTasksIo().done(task.id, 'called', note.trim() || null)
      notify()
      changed?.()
    } catch (e) {
      fail(formatErrorMessage(e, 'Could not close this task'))
      setBusy(false)
    }
  }
  return (
    <details>
      <summary>Review this call task</summary>
      <p>
        Close only <b>{task.what}</b> for {task.name}
        {task.job ? ' · ' + task.job : ''}?
      </p>
      <div className="phoneFields">
        <label>
          Team note
          <input value={note} onChange={(e) => write(e.target.value)} placeholder="Optional" />
        </label>
        <button type="button" disabled={busy} onClick={() => void save()}>
          I called · Close this task
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
type Props = { jobId?: string; contactId?: string; week?: boolean; dashboard?: boolean; changed?: () => void }
export function PhoneAttention({ jobId, contactId, week, dashboard, changed }: Props) {
  const rev = useRefresh()
  const [data, set] = useState<Attention>()
  const [problem, fail] = useState('')
  const [all, expand] = useState(false)
  useEffect(() => {
    let live = true
    fetchAttention(jobId, contactId, week)
      .then((value) => {
        if (live) {
          set(value)
          fail('')
        }
      })
      .catch((e) => {
        if (live) fail(formatErrorMessage(e, 'Could not check calls and texts'))
      })
    return () => {
      live = false
    }
  }, [jobId, contactId, week, rev])
  const tasks = data?.tasks ?? [],
    failed = data?.failed ?? [],
    stats = week ? data?.week : null
  if (!tasks.length && !failed.length && !stats && !problem) return null
  const scoped = !!(jobId || contactId)
  const max = all ? Infinity : dashboard ? 2 : 3
  return (
    <section className="phoneReview" aria-label="Calls and delivery">
      {problem && (
        <p role="alert">
          Call status may be out of date. {problem}{' '}
          <button type="button" onClick={notify}>
            Retry
          </button>
        </p>
      )}
      {stats && (
        <div className="attentionItem">
          <b>Last 7 days</b> · {stats.missed} missed or voicemail · {stats.outgoing} outgoing · {stats.returned} callback tasks marked called
          <small>
            Last Quo activity · Team {stats.team ? phoneTime(stats.team) : 'quiet this week'} · Bids{' '}
            {stats.bids ? phoneTime(stats.bids) : 'quiet this week'}
          </small>
        </div>
      )}
      {(tasks.length > 0 || failed.length > 0) && (
        <div className="phoneHead">
          <strong>
            {tasks.length} {scoped ? 'open call tasks' : 'callbacks'} · {failed.length} failed texts in 7 days
          </strong>
          {(tasks.length > max || failed.length > max || all) && (
            <button type="button" onClick={() => expand(!all)}>
              {all ? 'Show less' : 'Show all'}
            </button>
          )}
        </div>
      )}
      {tasks.slice(0, max).map((t) => (
        <div key={t.id} className="attentionItem">
          <div className="phoneHead">
            <strong>
              {t.name} · {t.what}
            </strong>
            {!contactId && <Link to={reviewHref(t.contact_id)}>Open conversation →</Link>}
          </div>
          <small>
            {[
              t.number,
              t.job,
              t.owner || 'Unassigned',
              t.requester ? 'Requested by ' + t.requester : '',
              t.step_key?.startsWith('quo_callback:') ? callbackAge(t.made_at, Date.now()) + ' waiting' : 'Due ' + t.due_on,
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
          {!dashboard && <Settle task={t} changed={changed} />}
        </div>
      ))}
      {failed.slice(0, max).map((f) => (
        <div className="attentionItem" key={f.id}>
          <b>Text failed · {f.name}</b> · {f.mailbox || 'Line unknown'} · {phoneTime(f.at)}{' '}
          {!contactId && <Link to={reviewHref(f.contact_id, f.id)}>Review text →</Link>}
        </div>
      ))}
    </section>
  )
}

export function SuggestedCall({ line, jobId }: { line: JobActivityMessage; jobId: string }) {
  const suggestion = callSuggestion(line.transcript || line.summary)
  const [words, edit] = useState(suggestion?.what ?? '')
  const [day, date] = useState(todayYmdInAppTz())
  const [state, set] = useState<'open' | 'busy' | 'saved' | 'dismissed'>('open')
  const [error, fail] = useState('')
  if (!suggestion || !line.tied || line.officeOnly || state === 'dismissed') return null
  if (state === 'saved') return <div role="status">Call task added.</div>
  async function save() {
    set('busy')
    try {
      await supabaseCallTasksIo().add({
        contactId: line.contactId,
        stepKey: 'review:' + line.id,
        jobKey: 'pipeline:' + jobId,
        dueYmd: day,
        what: words.trim(),
        script: null,
      })
      set('saved')
      notify()
    } catch (e) {
      fail(formatErrorMessage(e, 'Could not save the call task'))
      set('open')
    }
  }
  return (
    <details className="phoneReview">
      <summary>Suggested follow-up · Review before adding</summary>
      <p>
        {line.contact.name} · {phoneTime(line.at)}
      </p>
      <blockquote>{suggestion.quote}</blockquote>
      <div className="phoneFields">
        <label>
          Call task
          <input maxLength={120} value={words} onChange={(e) => edit(e.target.value)} />
        </label>
        <label>
          Call on
          <input type="date" value={day} onChange={(e) => date(e.target.value)} />
        </label>
        <button type="button" disabled={state === 'busy' || !words.trim() || !day} onClick={() => void save()}>
          Add call task
        </button>
        <button type="button" disabled={state === 'busy'} onClick={() => set('dismissed')}>
          Dismiss
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
