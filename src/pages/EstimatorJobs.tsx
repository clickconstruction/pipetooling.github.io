import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { CalendarDays, MapPin, MessageSquareText, Users } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { APP_CALENDAR_TZ } from '../utils/dateUtils'
import { formatErrorMessage } from '../utils/errorHandling'
import { loadJobs, readHandoff } from '../lib/jobHandoff/io'
import { dayLabel, jobLabel, initials, type JobRow, type Detail } from '../lib/jobHandoff/model'
import { useHandoffSave } from '../hooks/useHandoffSave'
import { EmptyState } from '../components/EmptyState'
import { AccessBox, NoteBox } from '../components/jobHandoff/Handoff'

function Status({ job }: { job: JobRow }) {
  return (
    <div className="jh-row">
      <b className="jh-number">{jobLabel(job)}</b>
      <span className={job.working ? 'jh-working' : 'jh-waiting'}>
        {job.working ? 'Working' : job.active ? 'Waiting' : 'History'}
      </span>
    </div>
  )
}
function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden className="jh-avatar">
      {initials(name)}
    </span>
  )
}
function Job({
  id,
  back,
  dirtyNote,
  dirtyAccess,
}: {
  id: string
  back: () => void
  dirtyNote: (v: boolean) => void
  dirtyAccess: (v: boolean) => void
}) {
  const [job, set] = useState<Detail | null>(null),
    [error, fail] = useState('')
  const [version, refresh] = useState(0)
  const reload = () => refresh((x) => x + 1)
  useEffect(() => {
    const resume = () => {
      if (!document.hidden) refresh((x) => x + 1)
    }
    window.addEventListener('focus', resume)
    // Estimators cannot subscribe to the full job thread. Read only the shared projection.
    document.addEventListener('visibilitychange', resume)
    const timer = window.setInterval(resume, 60000)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [])
  const { busy, save, message, error: saveError } = useHandoffSave(id, reload)
  useEffect(() => {
    let active = true
    readHandoff(id, true)
      .then((j) => {
        if (active) {
          set(j)
          fail(j ? '' : 'Job unavailable. Ask Dispatch to check your link.')
        }
      })
      .catch((e) => {
        if (active) fail(formatErrorMessage(e))
      })
    return () => {
      active = false
    }
  }, [id, version])
  return (
    <div className="jh-work">
      <div className="jh-row">
        <button type="button" onClick={back}>
          ← Job list
        </button>
        <button type="button" onClick={reload}>
          Refresh job
        </button>
      </div>
      {saveError ? <p role="alert">{saveError}</p> : message ? <p role="status">{message}</p> : null}
      {error && <p role="alert">{error}</p>}
      {!job && !error && <p role="status">Loading job…</p>}
      {job && (
        <>
          <section className="jh-card">
            <Status job={job} />
            <h2>{job.name}</h2>
            <div>
              <MapPin /> {job.address}
            </div>
            <div>{[job.customer, job.service, job.bid, job.estimate ? 'E' + job.estimate : ''].filter(Boolean).join(' · ')}</div>
            <a className="jh-jump" href="#job-people">
              People on this job ↓
            </a>
          </section>
          <div className="jh-split">
            <section className="jh-card jh-visit">
              <h3>
                <CalendarDays />
                Next visit
              </h3>
              {job.nextDay ? (
                <>
                  <b>
                    {dayLabel(job.nextDay)} · {job.nextTime} CT
                  </b>
                  <div>
                    {job.people
                      .filter((p) => p.planned)
                      .map((p) => p.name)
                      .join(', ')}
                  </div>
                </>
              ) : (
                <EmptyState compact main="Nothing scheduled yet." />
              )}
            </section>
            <div className="jh-main">
              {job.active && !error ? (
                <AccessBox
                  reportDirty={dirtyAccess}
                  key={job.access?.revision || 'empty'}
                  job={job.id}
                  label={[jobLabel(job), job.name, job.address].join(' · ')}
                  data={job}
                  save={save}
                  busy={busy}
                  nextDay={job.nextDay}
                  unassigned={!job.people.some((p) => p.planned || p.assigned)}
                />
              ) : (
                <small>{error ? 'Refresh before making changes.' : 'History · Read only'}</small>
              )}
              <section className="jh-card">
                <h3>
                  <MessageSquareText />
                  Team notes
                </h3>
                {job.active && <NoteBox reportDirty={dirtyNote} save={save} busy={busy || !!error} />}
                <small>Latest notes shared with estimating · Up to 50</small>
                {job.notes.length === 0 && <EmptyState compact main="Nothing shared yet." />}
                {job.notes.map((n) => (
                  <article key={n.id}>
                    <Avatar name={n.name || 'Team'} />
                    <div>
                      <div className="jh-row">
                        <b>{n.name || 'Teammate'}</b>
                        <small>
                          {new Date(n.stamp).toLocaleString('en-US', {
                            timeZone: APP_CALENDAR_TZ,
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}{' '}
                          CT
                        </small>
                      </div>
                      <div className="jh-body">{n.body}</div>
                    </div>
                  </article>
                ))}
              </section>
            </div>
            <section className="jh-card jh-people" id="job-people" tabIndex={-1}>
              <h3>
                <Users />
                People on this job
              </h3>
              <div className="jh-row">
                <small>Crew</small>
                <small>Last worked</small>
              </div>
              {job.people.map((p) => (
                <div className="jh-person" key={p.id}>
                  <Avatar name={p.name} />
                  <div>
                    <b>{p.name}</b>
                    <small>{p.assigned ? 'Assigned' : p.planned ? 'Scheduled' : 'Past crew'}</small>
                  </div>
                  <span>
                    {p.last
                      ? dayLabel(p.last) + (p.last.slice(0, 4) !== job.today.slice(0, 4) ? ', ' + p.last.slice(0, 4) : '')
                      : 'Not recorded'}
                  </span>
                </div>
              ))}
              {!job.people.length && <p>Awaiting crew assignment.</p>}
              <small>Based on completed time entries.</small>
              {job.manager && (
                <div className="jh-person">
                  <Avatar name={job.manager} />
                  <div>
                    <b>{job.manager}</b>
                    <small>Account manager</small>
                  </div>
                </div>
              )}
              {job.contact && (
                <div className="jh-person">
                  <Avatar name={job.contact} />
                  <div>
                    <b>{job.contact}</b>
                    <small>Bid contact</small>
                  </div>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}

function Workspace() {
  const [params, navigate] = useSearchParams()
  const [query, search] = useState(''),
    [history, switchHistory] = useState(false),
    [offset, page] = useState(0)
  const [rows, set] = useState<JobRow[] | null>(null),
    [error, fail] = useState(''),
    [rev, retry] = useState(0)
  const [noteDirty, dirtyNote] = useState(false)
  const [accessDirty, dirtyAccess] = useState(false)
  const [pending, ask] = useState<URLSearchParams | null>(null)
  const id = params.get('job')
  const scoped = ['bid', 'customer', 'development'].some((k) => params.has(k))
  const filters = new URLSearchParams(params)
  filters.delete('job')
  const scope = filters.toString()
  function go(next: URLSearchParams) {
    if (id === next.get('job') && id) return
    const working = noteDirty || accessDirty
    if (working) ask(next)
    else {
      navigate(next)
      window.scrollTo(0, 0)
    }
  }
  useEffect(() => {
    let active = true
    set(null)
    fail('')
    const timer = window.setTimeout(() => {
      loadJobs(query, history, offset, new URLSearchParams(scope))
        .then((list) => {
          if (active) set(list)
        })
        .catch((e) => {
          if (active) fail(formatErrorMessage(e))
        })
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, history, offset, scope, rev])
  return (
    <div className="jh jh-page">
      <h1>My jobs</h1>
      {pending && (
        <div role="alert" className="jh-card jh-confirm">
          Discard your unsaved changes?
          <button type="button" onClick={() => ask(null)}>
            Keep editing
          </button>
          <button
            type="button"
            onClick={() => {
              navigate(pending)
              ask(null)
              window.scrollTo(0, 0)
            }}
          >
            Discard draft
          </button>
        </div>
      )}
      <div className={'jh-grid ' + (id ? 'jh-selected' : '')}>
        <section className="jh-card jh-list">
          <input
            type="search"
            aria-label="Find my jobs"
            placeholder="Job, address, customer or bid"
            value={query}
            onChange={(e) => {
              search(e.target.value)
              page(0)
            }}
          />
          <div className="jh-row">
            {[false, true].map((h) => (
              <button
                key={String(h)}
                type="button"
                aria-pressed={history === h}
                onClick={() => {
                  switchHistory(h)
                  page(0)
                }}
              >
                {h ? 'History' : 'Open'}
              </button>
            ))}
          </div>
          {scoped && (
            <button
              type="button"
              onClick={() => {
                page(0)
                go(new URLSearchParams())
              }}
            >
              Clear linked filter
            </button>
          )}
          {error ? (
            <p role="alert">
              {error}{' '}
              <button type="button" onClick={() => retry((x) => x + 1)}>
                Retry
              </button>
            </p>
          ) : !rows ? (
            <p role="status">Finding jobs…</p>
          ) : (
            <>
              {rows.slice(0, 25).map((j) => (
                <button
                  key={j.id}
                  className="jh-job"
                  type="button"
                  aria-current={j.id === id}
                  onClick={() => {
                    const next = new URLSearchParams(scope)
                    next.set('job', j.id)
                    go(next)
                  }}
                >
                  <Status job={j} />
                  <strong>{j.name}</strong>
                  <small>{j.address}</small>
                </button>
              ))}
              {rows.length === 0 && <p>Nothing matched. Check the address or switch lists.</p>}
              <div className="jh-row">
                {offset > 0 && (
                  <button type="button" onClick={() => page(offset - 25)}>
                    Previous
                  </button>
                )}
                {rows.length > 25 && (
                  <button type="button" onClick={() => page(offset + 25)}>
                    Next
                  </button>
                )}
              </div>
            </>
          )}
          <small>Missing a job? Ask Dispatch for a temporary link.</small>
        </section>
        {id ? (
          <Job key={id} id={id} dirtyNote={dirtyNote} dirtyAccess={dirtyAccess} back={() => go(filters)} />
        ) : (
          <section className="jh-card jh-start">
            <h2>Choose a job</h2>
            <p>Check the number and suite to see the crew, upcoming visit and team notes.</p>
          </section>
        )}
      </div>
    </div>
  )
}

export default function EstimatorJobs() {
  const { role, user, loading, readOnly } = useAuth()
  if (loading) return null
  if (role !== 'estimator' || !user) return <Navigate to="/dashboard" replace />
  if (readOnly) return <p>My jobs is unavailable in training mode.</p>
  return <Workspace key={user.id} />
}
