import { useEffect, useState } from 'react'
import type { UserRole } from '../../types/userRole'
import { canReadCallLog, callLength, initialFilters, phoneTime, type CallRecord } from '../../lib/quo/phoneReview'
import { lookupCaller, fetchCalls } from '../../lib/quo/phoneReviewIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import ResponsiveModalShell from '../ResponsiveModalShell'
import './phoneReview.css'

type Props = { role: UserRole | null; userId: string; openThread: (id: string, at: string) => void }
export function CompanyCalls({ role, userId, openThread }: Props) {
  const [opened, setOpened] = useState(false)
  if (!canReadCallLog(role) || !userId) return null
  return (
    <span className="phoneReview">
      <button type="button" onClick={() => setOpened(true)}>
        Call log
      </button>
      {opened && (
        <Log
          key={userId}
          close={() => setOpened(false)}
          jump={(r) => {
            setOpened(false)
            openThread(r.contact_id, r.id)
          }}
        />
      )}
    </span>
  )
}
function Log({ close, jump }: { close: () => void; jump: (r: CallRecord) => void }) {
  const [input, edit] = useState(initialFilters)
  const [query, search] = useState({ filters: initialFilters, after: undefined as CallRecord | undefined })
  const [more, setMore] = useState(false)
  const [rows, show] = useState<CallRecord[]>([])
  const [error, fail] = useState('')
  const [busy, loading] = useState(true)
  useEffect(() => {
    let current = true
    loading(true)
    fail('')
    fetchCalls(query.filters, query.after)
      .then((next) => {
        if (current) {
          setMore(next.length > 50)
          show((old) => [...(query.after ? old : []), ...next.slice(0, 50)])
        }
      })
      .catch((err) => {
        if (current) fail(formatErrorMessage(err, 'Could not read calls'))
      })
      .finally(() => {
        if (current) loading(false)
      })
    return () => {
      current = false
    }
  }, [query])
  const visible = rows
  const invalid = !!input.end && input.start > input.end
  const run = (filters: typeof initialFilters) => {
    show([])
    setMore(false)
    search({ filters, after: undefined })
  }
  return (
    <ResponsiveModalShell title="Call log" onRequestClose={close} maxWidthDesktop={950}>
      <div className="phoneReview">
        <p>Times are Central. Personal calls appear only when logged. Select a call to open the conversation.</p>
        <form
          className="phoneFields callFilters"
          onSubmit={(e) => {
            e.preventDefault()
            if (!invalid) run(input)
          }}
        >
          <label style={{ flex: '1 1 100%' }}>
            Find calls
            <input
              type="search"
              value={input.q}
              maxLength={120}
              placeholder="Name, phone number, employee or job"
              onChange={(e) => edit({ ...input, q: e.target.value })}
            />
          </label>
          <label>
            Direction
            <select
              value={input.direction}
              onChange={(e) => edit({ ...input, direction: e.target.value, kind: e.target.value === 'out' ? '' : input.kind })}
            >
              <option value="">Both</option>
              <option value="out">Outgoing</option>
              <option value="in">Incoming</option>
            </select>
          </label>
          <label>
            Line
            <select value={input.line} onChange={(e) => edit({ ...input, line: e.target.value })}>
              <option value="">All lines</option>
              <option value="team">Team</option>
              <option value="bids">Bids</option>
            </select>
          </label>
          <label>
            Type
            <select value={input.kind} onChange={(e) => edit({ ...input, kind: e.target.value, direction: e.target.value ? 'in' : input.direction })}>
              <option value="">All calls</option>
              <option value="missed">Missed</option>
              <option value="voicemail">Voicemail</option>
            </select>
          </label>
          <label>
            From
            <input type="date" value={input.start} onChange={(e) => edit({ ...input, start: e.target.value })} />
          </label>
          <label>
            Through
            <input type="date" value={input.end} onChange={(e) => edit({ ...input, end: e.target.value })} />
          </label>
          <button className="action" disabled={invalid} type="submit">
            Search
          </button>
          <button
            type="button"
            onClick={() => {
              edit(initialFilters)
              run(initialFilters)
            }}
          >
            Clear
          </button>
        </form>
        {invalid && <p role="alert">Choose an end date on or after the start date.</p>}
        {!busy && !error && !visible.length && <p role="status">Nothing matched. Try a shorter name or clear the filters.</p>}
        {visible.map((r) => (
          <button className="phoneRecord" type="button" key={r.id} onClick={() => jump(r)}>
            <span>
              <b>{r.name}</b>
              <small>{r.phone}</small>
            </span>
            <span>
              {r.direction === 'out' ? 'Outgoing' : 'Incoming'}
              {r.channel !== 'call' ? ' · ' + r.channel : ''}
              <small>{r.handler || 'No employee recorded'}</small>
            </span>
            <span>
              {phoneTime(r.at)}
              <small>{callLength(r.seconds)}</small>
            </span>
            <span>
              {r.manual ? 'Manual entry' : r.mailbox === 'team' ? 'Team' : r.mailbox === 'bids' ? 'Bids' : 'Line unknown'}
              <small>{r.job}</small>
            </span>
          </button>
        ))}
        {busy ? (
          <p role="status">Reading calls…</p>
        ) : error ? (
          <p role="alert">
            {error}{' '}
            <button type="button" onClick={() => search({ ...query })}>
              Retry
            </button>
          </p>
        ) : (
          more && (
            <button type="button" onClick={() => search({ ...query, after: visible[visible.length - 1] })}>
              Older calls
            </button>
          )
        )}
      </div>
    </ResponsiveModalShell>
  )
}

export function FindCaller({ openThread }: { openThread: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="phoneReview">
      <button type="button" onClick={() => setOpen(true)}>
        Find caller
      </button>
      {open && (
        <CallerLookup
          close={() => setOpen(false)}
          openThread={(id) => {
            setOpen(false)
            openThread(id)
          }}
        />
      )}
    </span>
  )
}
function CallerLookup({ openThread, close }: { openThread: (id: string) => void; close: () => void }) {
  const [phone, type] = useState('')
  const [error, fail] = useState('')
  const [people, show] = useState<{ id: string; name: string }[]>()
  const [busy, setBusy] = useState(false)
  async function find() {
    setBusy(true)
    fail('')
    show(undefined)
    try {
      show(await lookupCaller(phone))
    } catch (e) {
      fail(formatErrorMessage(e, 'Could not look up that number'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <ResponsiveModalShell title="Find caller" maxWidthDesktop={460} onRequestClose={close}>
      <div className="phoneReview">
        <form
          className="phoneFields"
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy) void find()
          }}
        >
          <label>
            Caller’s number
            <input
              type="tel"
              autoFocus
              value={phone}
              readOnly={busy}
              onChange={(e) => {
                type(e.target.value)
                show(undefined)
                fail('')
              }}
            />
          </label>
          <button type="submit" disabled={busy || !phone.trim()}>
            Find
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
        {people?.length === 0 && <p>Nothing matched. Check the number before adding a contact.</p>}
        {people && people.length > 1 && <p>Several people share this number. Confirm who is calling first.</p>}
        {people?.map((p) => (
          <p key={p.id}>
            <button type="button" onClick={() => openThread(p.id)}>
              {p.name} · Open conversation →
            </button>
          </p>
        ))}
      </div>
    </ResponsiveModalShell>
  )
}
