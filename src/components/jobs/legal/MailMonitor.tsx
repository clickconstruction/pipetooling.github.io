import { ChevronDown, CircleAlert, ShieldCheck } from 'lucide-react'
import { useId, useEffect, useRef, useState } from 'react'
import { APP_CALENDAR_TZ, todayYmdInAppTz } from '../../../utils/dateUtils'
import {
  deskRequest,
  readableSize,
  type Coverage,
  type Data,
  type Decision,
  type Inventory,
  type Preview,
  type Watchlist,
} from '../../../lib/legal/mailMonitor'
import { communicationsHref } from '../../../lib/legal/legalDeskRoute'
import { EmptyState } from '../../EmptyState'
import './MailMonitor.css'

const sections = ['Mailboxes', 'Review', 'Storage', 'Related cases'] as const
type Section = (typeof sections)[number]
type Prompt = { kind: Decision; args: Data; label: string; info: string; plan: Preview }
const date = (s?: string) =>
  s
    ? new Date(s).toLocaleString('en-US', { timeZone: APP_CALENDAR_TZ, dateStyle: 'medium', timeStyle: 'short' }) + ' CT'
    : 'No full scan yet'
function download(value: unknown, filename: string) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }))
  a.href = url
  a.download = filename + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
function Pager({ offset, total, step, go }: { offset: number; total: number; step: number; go: (n: number) => void }) {
  if (!offset && total <= step) return null
  return (
    <div className="ld-row">
      <button disabled={!offset} onClick={() => go(offset - step)}>
        Previous
      </button>
      <small>
        {total ? Math.min(offset + 1, total) : 0}–{Math.min(offset + step, total)} of {total}
      </small>
      <button disabled={offset + step >= total} onClick={() => go(offset + step)}>
        Next
      </button>
    </div>
  )
}

export function MailAlerts() {
  const panel = useId()
  const [expanded, setExpanded] = useState(false)
  const [data, setData] = useState<Watchlist>()
  const [offset, setOffset] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    const run = () =>
      void deskRequest<Watchlist>('', 'get_matter_watchlist', { offset }).then(
        (v) => {
          if (active) {
            setData(v)
            setFailed(false)
          }
        },
        () => {
          if (active) {
            setData(undefined)
            setFailed(true)
          }
        },
      )
    run()
    const timer = setInterval(run, 120000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [offset])
  const reviews = data?.cases?.reduce((t, c) => t + c.waiting + c.alerts, 0)
  const MailIcon = failed || reviews ? CircleAlert : ShieldCheck
  if (!failed && !offset && !data?.cases?.length) return null
  return (
    <>
      <button
        type="button"
        className="ldh-tool ldh-mail"
        data-attention={failed || !!reviews || undefined}
        aria-expanded={expanded}
        aria-controls={expanded ? panel : undefined}
        title={failed ? 'Check access' : reviews ? reviews + ' to review on this page' : 'Mailbox coverage'}
        onClick={() => setExpanded(!expanded)}
      >
        <MailIcon size={16} aria-hidden />
        Private mail
        {failed ? <span>Check access</span> : reviews ? <span aria-label={reviews + ' to review on this page'}>{reviews}</span> : null}
        <ChevronDown size={13} aria-hidden />
      </button>
      {expanded && (
        <div id={panel} className="ld-watch ldh-coverage">
          <strong>Mailbox coverage</strong>
          {failed ? (
            <p role="status">Could not check recent mail. Refresh before relying on coverage.</p>
          ) : (
            data?.cases?.map((c) => (
              <div key={c.matter_id} className="ld-split">
                <a href={communicationsHref({ matter: c.matter_id })}>{c.payer_name}</a>
                <span>
                  {c.enabled} active {c.enabled === 1 ? 'watch' : 'watches'} · {c.saved} saved in 24h · {c.waiting} to
                  review · {c.alerts} alerts
                </span>
              </div>
            ))
          )}
          <Pager
            step={40}
            offset={offset}
            total={data?.cases?.[0]?.case_count ?? 0}
            go={setOffset}
          />
        </div>
      )}
    </>
  )
}

type Props = {
  matter: string
  job?: string
  jobs: string[]
  label: (job: string) => string
  refresh: () => void
  grant: (source: string) => void
}
export function MailMonitor({ matter, job, jobs, label, refresh, grant }: Props) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Section>('Mailboxes')
  const [version, setVersion] = useState(0)
  const [box, setBox] = useState<Coverage>()
  const [storage, setStorage] = useState<Inventory>()
  const [offset, setOffset] = useState(0)
  const [dismissed, setDismissed] = useState(false)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [prompt, setPrompt] = useState<Prompt>()
  const [since, setSince] = useState(() => String(Number(todayYmdInAppTz().slice(0, 4)) - 1) + '-01-01')
  const [rate, setRate] = useState('')
  const review = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    let active = true
    const query = { job_id: job, offset, filter: dismissed ? 'dismissed' : 'open' }
    void Promise.all([
      deskRequest<Coverage>(matter, 'get_matter_monitor', query),
      tab === 'Storage' ? deskRequest<Inventory>(matter, 'get_matter_storage', query) : undefined,
    ])
      .then(([v, i]) => {
        if (active) {
          setBox(v)
          setStorage(i)
        }
      })
      .catch(() => {
        if (active) {
          setBox(undefined)
          setStorage(undefined)
          setNotice('Coverage unavailable. Check access and refresh.')
        }
      })
    return () => {
      active = false
    }
  }, [open, version, matter, job, offset, dismissed, tab])
  useEffect(() => {
    if (prompt) review.current?.focus()
  }, [prompt])
  function reload() {
    setVersion((v) => v + 1)
    setBox(undefined)
    setStorage(undefined)
  }
  async function perform(fn: () => Promise<void>) {
    if (pending) return
    setNotice('')
    setPending(true)
    try {
      await fn()
    } catch {
      setPrompt(undefined)
      setNotice(
        'Could not verify this operation. Refresh and check the scope, source permissions and file contents before retrying.',
      )
      reload()
    } finally {
      setPending(false)
    }
  }
  function preview(kind: Decision, args: Data, actionLabel: string, info: string) {
    return perform(async () => {
      const plan = await deskRequest<Preview>(matter, 'plan_matter_' + kind, args)
      setPrompt({ kind, args, label: actionLabel, info, plan })
    })
  }
  function confirm(p: Prompt) {
    void perform(async () => {
      await deskRequest(matter, 'apply_matter_' + p.kind, { ...p.args, plan_hash: p.plan.plan_hash })
      setPrompt(undefined)
      setOffset(0)
      setNotice(
        p.kind === 'match' && p.args.operation === 'preserve'
          ? 'Queued. Check back after the worker retrieves the original.'
          : 'Saved privately.',
      )
      reload()
      refresh()
    })
  }
  const active = box?.watches.filter((w) => w.enabled).length ?? 0
  const gmail = box?.sources.filter((s) => s.startsWith('gmail:')) ?? []
  const eligible = job ? [job] : jobs
  function show(t: Section) {
    setOffset(0)
    setNotice('')
    setTab(t)
    setDismissed(false)
    reload()
  }
  const watch = (source: string, id: string, operation: string, title: string) =>
    void preview(
      'watch',
      { source, job_id: id, operation, ...(operation === 'start' ? { since } : {}) },
      title,
      label(id) +
        ' · ' +
        source.slice(6) +
        '. ' +
        (operation === 'pause'
          ? 'Stops new scans and keeps all saved copies.'
          : (operation === 'start' ? 'Search from ' + since + '. ' : '') +
            'The worker reads the authorized mailbox, including recoverable Trash. Linked threads are checked in full. Strong matches and approved selections are copied privately.'),
    )
  return (
    <details className="ld-watch" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        Mail preservation &amp; related cases{' '}
        <span>{open && box ? active + ' active watches' : 'Check coverage, review matches or import a case file'}</span>
      </summary>
      {notice && <p role="status">{notice}</p>}
      {prompt ? (
        <div className="ld-choice" ref={review} tabIndex={-1} role="group" aria-label="Review private change">
          <strong>{prompt.label}</strong>
          <p>{prompt.info}</p>
          {prompt.plan.inventory && (
            <>
              <p>
                {prompt.plan.new} new records · {prompt.plan.duplicates} duplicates
              </p>
              {prompt.plan.inventory.map((i) => (
                <div className="ld-split" key={i.id}>
                  <div>
                    {i.title}
                    <small>
                      {label(i.job_id)} · {i.kind} · {i.files} files
                    </small>
                  </div>
                </div>
              ))}
            </>
          )}
          <p>
            Only the archive owner can see these records with current access. Billing, case stage, job messages and firm
            access stay unchanged.
          </p>
          <div className="ld-row">
            <button onClick={() => setPrompt(undefined)} disabled={pending}>
              Cancel
            </button>
            <button disabled={pending || prompt.plan.new === 0} className="ld-main" onClick={() => confirm(prompt)}>
              Confirm {prompt.label.toLowerCase()}
            </button>
          </div>
        </div>
      ) : (
        <fieldset disabled={pending}>
          <nav className="ld-row" aria-label="Archive tools">
            {sections.map((t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => show(t)}>
                {t}
                {t === 'Review' && box?.total && !dismissed ? ' (' + box.total + ')' : ''}
              </button>
            ))}
            <button
              onClick={() => {
                reload()
                refresh()
              }}
            >
              Refresh
            </button>
          </nav>
          {!box && !notice && <p role="status">Checking source access…</p>}
          {box && tab === 'Mailboxes' && (
            <>
              <strong>
                {active} of {eligible.length * gmail.length} approved job and mailbox pairs monitored
              </strong>
              <p>
                Start a watch to search past mail and check for new messages about every 15 minutes. The worker saves linked
                threads and matches with both a job number and site. You decide on other matches.
              </p>
              <small>
                Only approved mailboxes can be searched. No mail is sent or moved. Removing a source stops its watches.
                Copies stay private across all three stages.
              </small>
              {box.unavailable > 0 && (
                <p className="ld-alert">
                  {box.unavailable} source permissions unavailable. Check Sources and coverage below.
                </p>
              )}
              {!gmail.length && <EmptyState compact main="No mailbox approved for this case." />}
              {box.available
                .filter((s) => !gmail.includes(s))
                .map((s) => (
                  <button key={s} onClick={() => grant(s)}>
                    Review access for {s.slice(6)}
                  </button>
                ))}
              {!box.available.length && (
                <p>
                  Enable your own mailbox or request an independent, time-limited delegation before connecting a team inbox.
                </p>
              )}
              {gmail.length > 0 && (
                <label>
                  Search new watches from
                  <input type="date" value={since} max={todayYmdInAppTz()} onChange={(e) => setSince(e.target.value)} />
                </label>
              )}
              {eligible.map((id) => (
                <div key={id}>
                  <h4>{label(id)}</h4>
                  {gmail.map((s) => {
                    const w = box.watches.find((x) => x.source === s && x.job_id === id)
                    return (
                      <div className="ld-split" key={s}>
                        <div>
                          <b>{s.slice(6)}</b>
                          <small>
                            {w
                              ? (w.enabled ? (w.busy ? 'Scanning' : w.partial ? 'More pages queued' : 'Active') : 'Paused') +
                                ' · ' +
                                w.saved +
                                ' saved · From ' +
                                w.since
                              : 'Not started'}
                          </small>
                          {w && <small>Last full check · {date(w.checked)}</small>}
                          {w && (w.fault || w.late) && (
                            <p className="ld-alert">{w.fault || 'Scan overdue. Check the worker.'}</p>
                          )}
                        </div>
                        <div className="ld-row">
                          {w?.enabled ? (
                            <>
                              <button onClick={() => watch(s, id, 'retry', 'Check now')}>Check now</button>
                              <button onClick={() => watch(s, id, 'rescan', 'Rescan history')}>Rescan history</button>
                              <button onClick={() => watch(s, id, 'pause', 'Pause')}>Pause</button>
                            </>
                          ) : (
                            <button
                              disabled={!since || since > todayYmdInAppTz()}
                              className="ld-main"
                              onClick={() => watch(s, id, 'start', 'Start watch')}
                            >
                              Start watch
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}
            </>
          )}
          {box && tab === 'Review' && (
            <>
              <div className="ld-row">
                <strong>
                  {box.total} {dismissed ? 'dismissed' : 'to review or queued'}
                </strong>
                <button
                  onClick={() => {
                    setOffset(0)
                    setDismissed(!dismissed)
                    reload()
                  }}
                >
                  {dismissed ? 'Return to review' : 'Show dismissed'}
                </button>
              </div>
              <p>
                Review the sender and excerpt. Preserve queues a full private copy. Dismiss keeps this match out of future
                scans. You can restore it.
              </p>
              {box.matches.map((x) => {
                const choose = (operation: string, title: string) =>
                  void preview(
                    'match',
                    { source: x.source, job_id: x.job_id, ref: x.ref, operation },
                    title,
                    x.subject + ' · ' + x.source.slice(6) + ' · ' + label(x.job_id),
                  )
                return (
                  <div key={x.job_id + x.source + x.ref} className="ld-split">
                    <div>
                      <b>{x.subject || 'No subject available'}</b>
                      <small>
                        {x.sender} · {x.source.slice(6)} · {label(x.job_id)}
                      </small>
                      <p>{x.snippet}</p>
                      <small>{x.reason}</small>
                      <a
                        href={
                          'https://mail.google.com/mail/u/?authuser=' +
                          encodeURIComponent(x.source.slice(6)) +
                          '#all/' +
                          encodeURIComponent(x.ref)
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open in Gmail
                      </a>
                    </div>
                    <div className="ld-row">
                      {dismissed ? (
                        <button onClick={() => choose('restore', 'Restore match')}>Restore</button>
                      ) : x.state === 'requested' ? (
                        'Queued'
                      ) : (
                        <>
                          <button onClick={() => choose('preserve', 'Preserve message')}>
                            {x.state === 'failed' ? 'Retry capture' : 'Preserve'}
                          </button>
                          <button onClick={() => choose('dismiss', 'Dismiss match')}>Dismiss</button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
              <Pager
                offset={offset}
                total={box.total}
                step={15}
                go={(n) => {
                  setOffset(n)
                  reload()
                }}
              />
            </>
          )}
          {storage && tab === 'Storage' && (
            <>
              <strong>
                {readableSize(storage.bytes)} · {storage.total} records · {storage.missing} with missing files
              </strong>
              <p>
                Largest saved records first. Includes stored message and file data. Excluding hides a record from the working
                list and retains its bytes. Filed exhibits stay visible.
              </p>
              <div className="ld-row">
                <label>
                  Storage rate ($ per GB per month)
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    placeholder="Enter your rate"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                  />
                </label>
                {rate && Number(rate) >= 0 && (
                  <strong>
                    About ${((storage.bytes * 12 * Number(rate)) / 1e9).toFixed(4)} per year before database overhead
                  </strong>
                )}
              </div>
              {storage.items.map((x) => (
                <div className="ld-split" key={x.id}>
                  <div>
                    {x.subject || 'Untitled'}
                    <small>
                      {label(x.job_id)} · {x.source}
                      {x.copies > 1 ? ' · ' + x.copies + ' records share this Message-ID' : ''}
                      {x.missing ? ' · Missing files' : ''}
                    </small>
                  </div>
                  <b>{readableSize(x.bytes)}</b>
                  {x.filed ? (
                    'Exhibit'
                  ) : (
                    <button
                      onClick={() =>
                        void preview(
                          'visibility',
                          { item_id: x.id, operation: x.hidden ? 'restore' : 'exclude' },
                          x.hidden ? 'Restore to list' : 'Exclude from list',
                          x.subject + '. The original copy and storage are retained.',
                        )
                      }
                    >
                      {x.hidden ? 'Restore' : 'Exclude'}
                    </button>
                  )}
                </div>
              ))}
              <Pager
                offset={offset}
                total={storage.total}
                step={20}
                go={(n) => {
                  setOffset(n)
                  reload()
                }}
              />
            </>
          )}
          {box && tab === 'Related cases' && (
            <>
              <strong>Link a related case</strong>
              <p>
                Links are one-way shortcuts. Each case keeps its own deadlines, records, access and balance. Only archives
                you already own are listed.
              </p>
              {!box.related.length && <EmptyState compact main="No other eligible private cases." />}
              {box.related.map((x) => (
                <div className="ld-split" key={x.id}>
                  {x.linked ? <a href={communicationsHref({ matter: x.id })}>{x.name} ↗</a> : <b>{x.name}</b>}
                  <button
                    onClick={() =>
                      void preview(
                        'link',
                        { related_id: x.id, operation: x.linked ? 'unlink' : 'link' },
                        x.linked ? 'Remove link' : 'Link case',
                        x.name + ' · ' + (x.linked ? 'Remove this shortcut.' : 'Create a shortcut only.'),
                      )
                    }
                  >
                    {x.linked ? 'Remove link' : 'Link case'}
                  </button>
                </div>
              ))}
              <h4>Merge an external case file</h4>
              <p>
                Import same-payer history into the private archive. Existing jobs must already belong to this archive.
                Actions and costs arrive as reference records. This does not assign work, post costs or increase the claim.
              </p>
              {!box.sources.includes('local') ? (
                <button onClick={() => grant('local')}>Review access for local files</button>
              ) : (
                <>
                  <div className="ld-row">
                    <button
                      onClick={() =>
                        download(
                          {
                            case_id: 'replace-with-file-id',
                            payer_key: box.payer_key,
                            records: eligible.map((id, index) => ({
                              id: String(index + 1),
                              job_id: id,
                              kind: 'note',
                              title: '',
                              date: '',
                              body: '',
                            })),
                          },
                          'case-template',
                        )
                      }
                    >
                      Get JSON template
                    </button>
                    <label>
                      Choose JSON file (4 MB max)
                      <input
                        type="file"
                        accept="application/json,.json"
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          if (!file) return
                          try {
                            if (file.size > 4000000) throw Error()
                            const manifest = JSON.parse(await file.text())
                            if (
                              manifest?.payer_key !== box.payer_key ||
                              !Array.isArray(manifest.records) ||
                              !manifest.records.length ||
                              manifest.records.some((r: Data) => !eligible.includes(String(r.job_id)))
                            )
                              throw Error()
                            await preview(
                              'merge',
                              { operation: 'merge', manifest },
                              'Merge private records',
                              file.name +
                                ' · ' +
                                manifest.case_id +
                                ' · The submitted file remains available. Existing IDs cannot be overwritten.',
                            )
                          } catch {
                            setNotice('Check file size, JSON format, payer and the selected jobs against the template.')
                          }
                        }}
                      />
                    </label>
                  </div>
                  <small>
                    Use a unique file ID and record IDs. Give each record a title, ISO date with time zone and body. Kinds
                    include note, agreement, email, action, cost and document.
                  </small>
                  {box.files.map((x) => (
                    <div className="ld-split" key={x.key}>
                      <div>
                        {x.key} · {x.count} records<small>{date(x.imported)}</small>
                      </div>
                      <button
                        onClick={() =>
                          void perform(async () => {
                            const out = await deskRequest<{ manifest: Data }>(matter, 'get_matter_case_file', {
                              case_id: x.key,
                            })
                            download(out.manifest, x.key)
                          })
                        }
                      >
                        Download original data
                      </button>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </fieldset>
      )}
      {pending && <small role="status">Checking current access…</small>}
    </details>
  )
}
