import { useEffect, useRef, useState } from 'react'
import { KeyRound, Users, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { isOfficeRole } from '../../lib/doorRoles'
import { readHandoff, revealEntry } from '../../lib/jobHandoff/io'
import { dayLabel, entrances, expiry, looksLikeCode, type Summary, type Change } from '../../lib/jobHandoff/model'
import { useHandoffSave, type Save } from '../../hooks/useHandoffSave'
import { useHoldsUnsavedWork } from '../../hooks/useHoldsUnsavedWork'
import './handoff.css'

export function NoteBox({
  busy,
  save,
  shared = false,
  reportDirty,
}: {
  reportDirty?: (v: boolean) => void
  busy: boolean
  save: Save
  shared?: boolean
}) {
  const [draft, set] = useState('')
  const retry = useRef<{ body: string; key: string } | null>(null)
  useHoldsUnsavedWork(!!draft.trim(), 'Shared job note')
  useEffect(() => {
    reportDirty?.(!!draft.trim())
    return () => reportDirty?.(false)
  }, [draft, reportDirty])
  const warn = looksLikeCode(draft)
  return (
    <div className="jh-compose">
      <label>
        {shared ? 'Message for the team' : ''}
        <textarea
          aria-label={shared ? 'Message for the team' : 'Team note'}
          maxLength={600}
          placeholder="What does the team need to know?"
          value={draft}
          disabled={busy}
          onChange={(e) => {
            retry.current = null
            set(e.target.value)
          }}
        />
      </label>
      {warn && <p role="alert">Keep entry codes out of notes. Use Site access.</p>}
      <div className="jh-row">
        <small>Office, crew &amp; linked estimators</small>
        <button
          type="button"
          className="jh-primary"
          disabled={busy || warn || !draft.trim()}
          onClick={async () => {
            const body = draft.trim()
            if (retry.current?.body !== body) retry.current = { body, key: crypto.randomUUID() }
            if (await save({ action: 'post', body }, retry.current.key)) {
              retry.current = null
              set('')
            }
          }}
        >
          {shared ? 'Share with estimating' : 'Post note'}
        </button>
      </div>
    </div>
  )
}

function Reveal({ job, revision }: { job: string; revision: string }) {
  const [value, set] = useState(''),
    [error, fail] = useState(false),
    [loading, wait] = useState(false)
  const seq = useRef(0)
  useEffect(() => {
    const hide = () => {
      seq.current++
      set('')
      wait(false)
    }
    window.addEventListener('blur', hide)
    window.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', hide)
    const timer = value ? window.setTimeout(hide, 15000) : undefined
    return () => {
      clearTimeout(timer)
      window.removeEventListener('blur', hide)
      window.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [value])
  async function show() {
    if (value) {
      set('')
      return
    }
    const i = ++seq.current
    wait(true)
    fail(false)
    try {
      const code = await revealEntry(job, revision)
      if (i === seq.current && !document.hidden) set(code)
    } catch {
      if (i === seq.current) fail(true)
    } finally {
      if (i === seq.current) wait(false)
    }
  }
  return (
    <>
      {value && (
        <div className="jh-reveal">
          <strong>{value}</strong>
          <small>Hides in 15 seconds</small>
        </div>
      )}
      <button type="button" disabled={loading} onClick={() => void show()}>
        {value ? (
          <>
            <EyeOff />
            Hide
          </>
        ) : (
          <>
            <Eye />
            Reveal
          </>
        )}
      </button>
      {error && <p role="alert">Couldn’t reveal entry details. Refresh or contact Dispatch.</p>}
    </>
  )
}

export function AccessBox({
  data,
  job,
  label,
  save,
  busy,
  canReveal = false,
  nextDay,
  unassigned = false,
  reportDirty,
}: {
  data: Summary
  job: string
  label: string
  save?: Save
  busy: boolean
  canReveal?: boolean
  nextDay?: string | null
  reportDirty?: (v: boolean) => void
  unassigned?: boolean
}) {
  const { access, today } = data
  const { last, suggested } = expiry(today, nextDay)
  const [editing, edit] = useState(false),
    [removing, remove] = useState(false)
  const [value, setValue] = useState(''),
    [entrance, choose] = useState(access?.entrance || entrances[0]!),
    [until, expire] = useState(access?.until || suggested)
  useHoldsUnsavedWork(Boolean(value), 'Site access')
  useEffect(() => {
    reportDirty?.(!!value)
    return () => reportDirty?.(false)
  }, [value, reportDirty])
  function close() {
    setValue('')
    edit(false)
    remove(false)
  }
  return (
    <div className="jh-access">
      <div className="jh-row">
        <div>
          <b>
            <KeyRound /> Site access
          </b>
          {access ? (
            <div>
              {access.entrance} · Expires end of {dayLabel(access.until)} CT
            </div>
          ) : (
            <small>{save ? 'Keep entry codes out of notes.' : 'Contact Dispatch if you need help entering.'}</small>
          )}
        </div>
        {access && canReveal && <Reveal key={access.revision} job={job} revision={access.revision} />}
        {save && !editing && (
          <button type="button" onClick={() => edit(true)}>
            {access ? 'Manage' : 'Add code'}
          </button>
        )}
      </div>
      {access && nextDay && nextDay > access.until && <p role="alert">This code expires before the next visit.</p>}
      {editing && save && (
        <div className="jh-fields">
          <strong>{label}</strong>
          {removing && access ? (
            <p>Remove this code from Job Mode now?</p>
          ) : (
            <>
              <label>
                Entrance
                <select value={entrance} onChange={(e) => choose(e.target.value)}>
                  {entrances.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                {access ? 'Replacement code' : 'Entry code'}
                <input
                  type="password"
                  autoComplete="new-password"
                  maxLength={32}
                  disabled={busy}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </label>
              <label>
                Expires at end of day (CT)
                <input type="date" value={until} min={today} max={last} onChange={(e) => expire(e.target.value)} />
              </label>
              {unassigned && <small>Dispatch still needs to assign a crew.</small>}
              {nextDay && until < nextDay && <p role="alert">This expires before the next visit. Coordinate with Dispatch.</p>}
              <small>
                Assigned crew, workers dispatched for today and the office can reveal this code. Saving replaces the current code.
                The thread gets a notice without the code.
              </small>
            </>
          )}
          <div className="jh-row">
            {access && !removing && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setValue('')
                  remove(true)
                }}
              >
                Remove
              </button>
            )}
            <button type="button" disabled={busy} onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className="jh-primary"
              disabled={busy || (!removing && (!value.trim() || until < today || until > last))}
              onClick={async () => {
                const change: Change =
                  removing && access
                    ? { action: 'remove', revision: access.revision }
                    : { action: 'save', entrance, value, until, revision: access?.revision ?? null }
                if (await save(change)) close()
              }}
            >
              {removing ? 'Remove access' : 'Save access'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function JobPanel({ job, label, office, onChange }: { job: string; label: string; office: boolean; onChange?: () => void }) {
  const [data, set] = useState<Summary | null>(null),
    [error, fail] = useState(false)
  const [rev, refresh] = useState(0)
  const reload = () => refresh((x) => x + 1)
  const {
    save,
    busy,
    error: saveError,
    message,
  } = useHandoffSave(job, () => {
    reload()
    onChange?.()
  })
  useEffect(() => {
    let active = true,
      seq = 0
    async function load() {
      const i = ++seq
      try {
        const next = await readHandoff(job, false)
        if (active && i === seq) {
          set(next)
          fail(false)
        }
      } catch {
        if (active && i === seq) {
          set(null)
          fail(true)
        }
      }
    }
    void load()
    const resume = () => {
      if (!document.hidden) void load()
    }
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', resume)
    const timer = window.setInterval(resume, 60000)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [job, rev])
  if (error)
    return (
      <div className="jh">
        <small>Couldn’t load site access. Contact Dispatch if needed.</small>{' '}
        <button type="button" onClick={reload}>
          Retry
        </button>
      </div>
    )
  if (!data?.active) return null
  return (
    <div className="jh jh-panel">
      {(data.access || office) && (
        <AccessBox
          key={data.access?.revision || data.today}
          data={data}
          job={job}
          label={label}
          canReveal
          busy={busy}
          save={office ? save : undefined}
        />
      )}
      {saveError ? <p role="alert">{saveError}</p> : message ? <p role="status">{message}</p> : null}
      <details>
        <summary>
          <Users /> {office ? 'Estimator access and notes' : 'Share a note with estimating'}
        </summary>
        {office && (
          <>
            <small>
              Give an estimator seven days on this job. Removing a temporary link leaves existing bid and estimate access intact.
            </small>
            {data.estimators?.map((e) => (
              <div className="jh-row" key={e.id}>
                <span>
                  {e.name}
                  {e.until ? ' · through ' + dayLabel(e.until) : ''}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save({ action: e.until ? 'revoke' : 'assign', estimator: e.id })}
                >
                  {e.until ? 'Remove link' : 'Link for 7 days'}
                </button>
              </div>
            ))}
          </>
        )}
        <NoteBox save={save} busy={busy} shared />
      </details>
      <button type="button" className="jh-refresh" onClick={reload}>
        <RefreshCw />
        Refresh site access
      </button>
    </div>
  )
}

export function JobHandoff({ job, label, onChange }: { job: string; label: string; onChange?: () => void }) {
  const { role, user, readOnly } = useAuth()
  if (!role || !user || readOnly || role === 'estimator') return null
  return (
    <JobPanel key={user.id + ':' + role + ':' + job} job={job} label={label} office={isOfficeRole(role)} onChange={onChange} />
  )
}
