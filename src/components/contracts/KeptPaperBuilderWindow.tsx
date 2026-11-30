import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useToastContext } from '../../contexts/ToastContext'
import { KEPT_WORDS, keepPlan, keptPapersAtLevel, type KeptBookRow } from '../../lib/contracts/keptPaper'
import { supabaseKeptPaperIo, type BuiltPaper, type KeptPaperIo } from '../../lib/contracts/keptPaperIo'
import { KEPT_WINDOW_SETTINGS_HREF, KEPT_WINDOW_WORDS as W, builtPapers, keptToast, siteFlowDef } from '../../lib/contracts/keptPaperWindow'
import { blanksMissing, blanksToType, flowDefFromBook, flowUnfit, hasNotice, picksFromFlow } from '../../lib/contracts/jobPaperFlow'
import type { PaperSettings } from '../../lib/documentBuilder/documentBuilder'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { DocumentBuilderFlow } from '../documentBuilder/DocumentBuilderFlow'
import OfflineRetryPanel from '../OfflineRetryPanel'
import ResponsiveModalShell from '../ResponsiveModalShell'
import { FILL_IN_AND_READ_WORDS as R, paperToRead, readPaperPlain } from '../../lib/contracts/keptPaperRead'
import { KEPT_FORM_WORDS as F, keptFormFailedWords, keptFormName, keptFormRefusal, keptFormTags, keptFormToast } from '../../lib/contracts/keptPaperForm'
import { ChangeableValue, ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { PICK_BOX_THUMB } from '../../lib/phonePress'

/**
 * **Build a paper from settings** (punch list #451): the builder's walk in a window, opened from a site's Turn on
 * panel. A paper built from settings is put together for one job's picks, and a site cannot take one. Here the same
 * walk is made for the site, its words are read, and **Keep these words as a paper** writes them to the Contract
 * library as a paper of plain words. The window closes on the kept paper, and the panel picks it.
 *
 * The review is the walk's last step, **Fill in and read** (the person's yes of 2026-11-29): the paper is drawn as the
 * other side will read it, always open, and each blank is a value where it sits. One the office typed for the site is
 * changed in place. One the level filled is worked out. One with no value yet says what to type.
 *
 * Before the press a person reads the level the words are built at and whether an attorney has read that revision.
 * A paper already kept at that level is offered first. An unread paper is not refused: its line says so.
 */

/** Our name as a paper says it, as the Form Studio's own window remembers it on this browser. */
const COMPANY_KEY = 'pt.formStudio.paperCompany'

const muted: CSSProperties = { margin: 0, color: 'var(--text-muted)', fontSize: '0.8125rem' }
const card: CSSProperties = { border: '1px solid var(--border)', borderRadius: 8, padding: '0.6rem 0.7rem', display: 'grid', gap: '0.45rem', background: 'var(--surface)' }
const head: CSSProperties = { margin: 0, fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-strong)' }
const field: CSSProperties = { minHeight: 44, fontSize: '1rem', fontFamily: 'inherit', padding: '0.4rem 0.55rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', width: '100%', boxSizing: 'border-box' }
const label: CSSProperties = { display: 'grid', gap: '0.25rem', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-strong)' }
const linkPress: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 44, border: 'none', background: 'transparent', padding: '0 0.5rem 0 0', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--text-link)', fontWeight: 600, fontSize: '0.8125rem' }
const pick: CSSProperties = { display: 'flex', alignItems: 'center', minHeight: 44, padding: '0.3rem 0.6rem', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--surface)', textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer', width: '100%', fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-strong)' }

type BookRow = KeptBookRow & { settings_def?: unknown }
type Read = { kind: 'reading' } | { kind: 'read'; built: BuiltPaper | null; packets: Array<{ id: string; name: string }> } | { kind: 'failed'; failure: OfflineRecoveryLastError }

export interface KeptPaperBuilderWindowProps {
  /** The library as the panel read it: the built papers to walk, and the papers already kept. */
  book: ReadonlyArray<BookRow>
  onClose: () => void
  /** A paper was kept, or one already kept was taken: its entry's id, for the panel to pick. */
  onKept: (bookDocumentId: string) => void
  /** The built paper to walk, when the window is opened from that paper's own card. Left out, the one there is, or a pick. */
  startOn?: string | null
  io?: KeptPaperIo
  zIndex?: number
}

export function KeptPaperBuilderWindow({ book, onClose, onKept, startOn = null, io = supabaseKeptPaperIo, zIndex = 1150 }: KeptPaperBuilderWindowProps) {
  const { showToast } = useToastContext()
  const built = useMemo(() => builtPapers(book), [book])
  // One built paper is the paper. Several are a pick.
  const [sourceId, setSourceId] = useState<string | null>(startOn && built.some((b) => b.id === startOn) ? startOn : built.length === 1 ? built[0]!.id : null)
  const [read, setRead] = useState<Read>({ kind: 'reading' })
  const [attempt, setAttempt] = useState(0)
  const [answer, setAnswer] = useState<{ settings: PaperSettings; ackAt: string | null } | null>(null)
  const [typed, setTyped] = useState<Record<string, string>>({})
  /** The final pass: a clause's words as changed by hand, by the clause's id, and the clause being changed now. */
  const [changed, setChanged] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState<{ id: string; draft: string } | null>(null)
  /** Part 3: also make the form an outside company fills in, with our own name as the paper says it. */
  const [withForm, setWithForm] = useState(false)
  const [company, setCompany] = useState(() => {
    try {
      return localStorage.getItem(COMPANY_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const [name, setName] = useState<string | null>(null)
  const [packetId, setPacketId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const blanksRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!sourceId) return
    let mine = true
    setRead({ kind: 'reading' })
    Promise.all([io.readBuilt(sourceId), io.readPackets()]).then(
      ([b, packets]) => {
        if (!mine) return
        setRead({ kind: 'read', built: b, packets })
        setPacketId((was) => was || packets[0]?.id || '')
      },
      (e: unknown) => mine && setRead({ kind: 'failed', failure: recoveryFailureFromError(e, 'Couldn’t read the paper’s settings') }),
    )
    return () => {
      mine = false
    }
  }, [io, sourceId, attempt])

  const builtPaper = read.kind === 'read' ? read.built : null
  const flowDef = useMemo(() => (builtPaper ? siteFlowDef(flowDefFromBook(builtPaper.def, { paperId: builtPaper.paper.id, title: builtPaper.paper.title, job: 'this site' })) : null), [builtPaper])
  const picks = builtPaper && answer ? picksFromFlow(builtPaper.def, answer.settings) : null
  const taken = useMemo(() => book.map((b) => b.document_name), [book])
  const plan = useMemo(
    () => (builtPaper ? keepPlan({ paper: builtPaper.paper, clauses: builtPaper.clauses, picks, fields: typed, readRevision: builtPaper.readRevision, name, todayYmd: todayYmdInAppTz(), taken, changed }) : null),
    [builtPaper, picks, typed, name, taken, changed],
  )
  const already = useMemo(() => (builtPaper && plan?.level ? keptPapersAtLevel(book, builtPaper.paper.id, plan.level) : []), [book, builtPaper, plan?.level])
  const missing = builtPaper ? blanksMissing(builtPaper.def, picks, typed) : []
  // The paper as it will be read, cut into words and values. It is there before every blank is typed.
  const toRead = useMemo(() => (builtPaper ? paperToRead({ paper: builtPaper.paper, clauses: builtPaper.clauses, picks, typed, changed }) : null), [builtPaper, picks, typed, changed])
  const keepTyped = (key: string, value: string) => setTyped((was) => ({ ...was, [key]: value }))
  /** Keep the clause's words as typed. Words that are empty, or the built words again, put the built words back. */
  const keepClause = () => {
    if (!editing) return
    const words = editing.draft.trim()
    const built = paperToRead({ paper: builtPaper!.paper, clauses: builtPaper!.clauses, picks, typed })?.clauses.find((c) => c.id === editing.id)?.words.trim() ?? ''
    setChanged((was) => {
      const next = { ...was }
      if (!words || words === built) delete next[editing.id]
      else next[editing.id] = words
      return next
    })
    setEditing(null)
  }
  const backToBuilt = (id: string) =>
    setChanged((was) => {
      const next = { ...was }
      delete next[id]
      return next
    })
  const packets = read.kind === 'read' ? read.packets : []

  const keep = useCallback(async () => {
    if (!plan?.entry || !packetId || busy) return
    setBusy(true)
    setError(null)
    try {
      const id = await io.keep(packetId, plan.entry)
      if (withForm && io.makeForm && toRead) {
        // The paper is kept. Its form is made next, and a form that fails never takes the paper back: it is said,
        // with the reason and the door that still makes one.
        const formName = keptFormName(plan.entry.document_name, taken)
        try {
          await io.makeForm({ packetId, formName, title: toRead.title, paragraphs: readPaperPlain(toRead), company: company.trim(), tags: keptFormTags(plan.entry.tags) })
          try {
            localStorage.setItem(COMPANY_KEY, company.trim())
          } catch {
            /* a browser that keeps nothing still made the form */
          }
          showToast(keptFormToast(plan.entry.document_name, formName), 'success')
        } catch (e) {
          showToast(keptFormFailedWords(plan.entry.document_name, formatErrorMessage(e, 'The form was not made.')), 'error')
        }
      } else showToast(keptToast(plan.entry.document_name), 'success')
      onKept(id)
    } catch (e) {
      setError(formatErrorMessage(e, 'The paper was not kept.'))
      setBusy(false)
    }
  }, [plan, packetId, busy, io, showToast, onKept, withForm, toRead, company, taken])

  const toBlank = () => {
    // A blank with no value stands open as its own field. One that was closed again is a press: it takes the focus.
    const empty = [...(blanksRef.current?.querySelectorAll('input') ?? [])].find((i) => i.value.trim() === '') ?? blanksRef.current?.querySelector<HTMLButtonElement>('[data-blank-empty="true"] button')
    empty?.scrollIntoView?.({ block: 'center' })
    empty?.focus()
  }

  let body
  if (built.length === 0) {
    // Nothing to build from (punch list #439): the press is drawn whatever the library holds, so the window says what
    // a built paper takes, gives the door to where one is made, in a new tab so the panel stays, and names the road
    // that works today.
    body = (
      <div style={{ display: 'grid', gap: '0.6rem' }} data-testid="kept-paper-none">
        <p style={{ ...head, fontSize: '0.9375rem' }}>{W.none}</p>
        <p style={muted}>{W.noneTakes}</p>
        <p style={muted}>{W.noneWording}</p>
        <div>
          <Link to={KEPT_WINDOW_SETTINGS_HREF} target="_blank" rel="noopener noreferrer" style={{ ...linkPress, display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>
            {W.openSettings}
          </Link>
        </div>
        <p style={muted}>{W.byHand}</p>
      </div>
    )
  } else if (!sourceId) {
    body = (
      <div style={{ display: 'grid', gap: '0.4rem' }}>
        <p style={head}>{W.pickPaper}</p>
        {built.map((b) => (
          <button key={b.id} type="button" style={pick} onClick={() => setSourceId(b.id)}>
            {b.name}
          </button>
        ))}
      </div>
    )
  } else if (read.kind === 'failed') {
    body = <OfflineRetryPanel failure={read.failure} onRetry={() => setAttempt((n) => n + 1)} surface="kept-paper-builder" idempotent />
  } else if (read.kind === 'reading') {
    body = <p style={muted}>Loading…</p>
  } else if (!builtPaper || !flowDef) {
    body = <p style={muted}>{W.gone}</p>
  } else if (flowUnfit(builtPaper.def)) {
    body = <p style={muted}>{W.noLevels}</p>
  } else {
    const blanks = blanksToType(builtPaper.def, picks)
    const formRefusal = keptFormRefusal({ on: withForm && Boolean(io.makeForm), title: toRead?.title ?? '', company, paragraphs: toRead ? readPaperPlain(toRead) : [] })
    const note = missing.length > 0 ? `Type ${missing.join(' and ')} first.` : (plan?.problem ?? (packets.length === 0 ? W.noPacket : (formRefusal ?? undefined)))
    const dead = busy || !plan?.entry || !packetId || formRefusal != null
    body = (
      <DocumentBuilderFlow
        def={flowDef}
        style={{ height: 'min(72vh, 680px)' }}
        host={{
          // A list with no notice has no box to tick: the walk opens on the basis.
          ...(hasNotice(builtPaper.def) ? {} : { start: { ackAt: new Date().toISOString(), step: 1 } }),
          onHeld: setAnswer,
          // Read by an attorney at this revision: the review leaves out its placeholder line, which the line below would contradict.
          read: plan?.read === 'read',
          onConfirm: () => void keep(),
          confirm: { label: busy ? W.keeping : withForm && io.makeForm ? F.press : KEPT_WORDS.keep, ...(dead ? { dead: true } : {}), ...(note ? { note } : {}), ...(missing.length > 0 ? { onNote: toBlank } : {}) },
          reviewExtra: (
            <div ref={blanksRef} style={{ display: 'grid', gap: 12 }} data-testid="kept-paper-review">
              {/* Fill in and read: the paper as the other side will read it, each blank a value where it sits. */}
              {toRead && toRead.clauses.length > 0 ? (
                <div style={card} data-testid="kept-paper-read">
                  <h4 style={head}>{R.heading}</h4>
                  <p style={muted}>{R.lead}</p>
                  <div data-testid="kept-paper-words" data-theme="light" style={{ maxHeight: 'min(46vh, 380px)', overflow: 'auto', border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem 0.85rem', background: 'var(--surface)', color: 'var(--text)', display: 'grid', gap: '0.55rem', fontSize: '0.875rem', lineHeight: 1.55 }}>
                    <b style={{ fontSize: '1rem', color: 'var(--text-strong)' }}>{toRead.title}</b>
                    {toRead.clauses.map((c) =>
                      editing?.id === c.id ? (
                        // The final pass: the clause's own words in a box, kept or left as they were.
                        <div key={c.id} data-read-clause={c.n} style={{ display: 'grid', gap: '0.35rem' }}>
                          <b>{c.n}.</b>
                          <textarea
                            autoFocus
                            aria-label={R.clauseField(c.n)}
                            value={editing.draft}
                            onChange={(e) => setEditing({ id: c.id, draft: e.target.value })}
                            onKeyDown={(e) => {
                              // Escape leaves the words as they were, and the window keeps its own Escape for the next press.
                              if (e.key !== 'Escape') return
                              e.preventDefault()
                              e.stopPropagation()
                              setEditing(null)
                            }}
                            style={{ ...field, minHeight: 96, resize: 'vertical', lineHeight: 1.5 }}
                          />
                          <span style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <button type="button" onClick={keepClause} style={{ minHeight: 44, padding: '0 0.9rem', borderRadius: 6, border: '1px solid #2563eb', background: '#2563eb', color: '#fff', fontFamily: 'inherit', fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer' }}>
                              Keep
                            </button>
                            <button type="button" onClick={() => setEditing(null)} style={{ minHeight: 44, padding: '0 0.9rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontWeight: 600, fontSize: '0.875rem', cursor: 'pointer' }}>
                              Cancel
                            </button>
                          </span>
                        </div>
                      ) : (
                      <p key={c.id} style={{ margin: 0, overflowWrap: 'anywhere', ...(c.changed ? { background: 'var(--bg-amber-tint)', borderRadius: 6, padding: '0.3rem 0.45rem' } : {}) }} data-read-clause={c.n} data-read-changed={c.changed ? 'true' : undefined}>
                        <b>{c.n}.</b>{' '}
                        {c.pieces.map((p, i) =>
                          p.kind === 'words' ? (
                            <span key={i} style={{ whiteSpace: 'pre-wrap' }}>
                              {p.text}
                            </span>
                          ) : p.kind === 'typed' ? (
                            <ChangeableValue key={`${i}:${p.key}`} text={p.value} label={p.label} type="text" value={p.value} onKeep={(v) => keepTyped(p.key, v)} canClear />
                          ) : p.kind === 'filled' ? (
                            <WorkedOutValue key={i} title={R.fromLevel}>
                              {p.value}
                            </WorkedOutValue>
                          ) : (
                            <span key={i} data-read-empty={p.key} style={{ color: 'var(--text-amber-800)', background: 'var(--bg-amber-tint)', borderRadius: 4, padding: '0 0.25rem', fontWeight: 600 }}>
                              {R.empty(p.label)}
                            </span>
                          ),
                        )}
                        <span style={{ display: 'flex', gap: '0 0.9rem', flexWrap: 'wrap', alignItems: 'center' }}>
                          {c.changed ? <b style={{ fontSize: '0.75rem', color: 'var(--text-amber-800)' }}>{R.changedMark}</b> : null}
                          <button type="button" style={linkPress} onClick={() => setEditing({ id: c.id, draft: c.words })} aria-label={`${R.change}, clause ${c.n}`}>
                            {R.change}
                          </button>
                          {c.changed ? (
                            <button type="button" style={linkPress} onClick={() => backToBuilt(c.id)} aria-label={`${R.back}, clause ${c.n}`}>
                              {R.back}
                            </button>
                          ) : null}
                        </span>
                      </p>
                      ),
                    )}
                  </div>
                  {toRead.clauses.some((c) => c.changed) ? <p style={{ ...muted, color: 'var(--text-amber-800)' }}>{R.changedNote}</p> : null}
                </div>
              ) : null}
              {blanks.length > 0 ? (
                <div style={card}>
                  <h4 style={head}>{W.forSite}</h4>
                  <ValueLines>
                    {blanks.map((f) => {
                      const name = f.label || f.key
                      const value = (typed[f.key] ?? '').trim()
                      return (
                        <ValueLine key={f.key} label={name}>
                          {/* A blank with no value opens as its own field: it is the next thing to type. */}
                          <span data-blank-line={f.key} data-blank-empty={value === '' ? 'true' : 'false'}>
                            <ChangeableValue text={value || W.notTyped} label={name} type="text" value={value} onKeep={(v) => keepTyped(f.key, v)} canClear startOpen={value === ''} />
                          </span>
                        </ValueLine>
                      )
                    })}
                  </ValueLines>
                </div>
              ) : null}
              {/* Where the words come from and the level, said before the press. A read that was marked is said in green. A read not given is not said: the paper kept here is ticked Secrecy agreement (punch list #457, call 8). */}
              {plan?.line ? (
                <p role="status" data-testid="kept-paper-line" data-read={plan.read} style={{ ...muted, ...(plan.tone ? { color: plan.tone === 'read' ? 'var(--text-green-700)' : 'var(--text-amber-800)' } : {}), fontWeight: 600 }}>
                  {plan.line}
                </p>
              ) : null}
              {/* A paper already kept at this level is offered first, the ones an attorney read on top. */}
              {already.length > 0 ? (
                <div style={card} data-testid="kept-paper-already">
                  <h4 style={head}>{KEPT_WORDS.already}</h4>
                  {already.map((k) => (
                    <div key={k.id} style={{ display: 'grid', gap: '0.1rem' }}>
                      <b style={{ fontSize: '0.875rem', color: 'var(--text-strong)' }}>{k.name}</b>
                      <span style={muted}>{k.line}</span>
                      <button type="button" style={linkPress} disabled={busy} onClick={() => onKept(k.id)} aria-label={`${W.useThis}: ${k.name}`}>
                        {W.useThis}
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
              {plan?.entry ? (
                <div style={card}>
                  <label style={label}>
                    <span>{W.name}</span>
                    <input aria-label={W.name} value={name ?? plan.entry.document_name} onChange={(e) => setName(e.target.value)} style={field} />
                  </label>
                  {packets.length > 0 ? (
                    <label style={label}>
                      <span>{W.packet}</span>
                      <select aria-label={W.packet} value={packetId} onChange={(e) => setPacketId(e.target.value)} style={{ ...field, ...PICK_BOX_THUMB }}>
                        {packets.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </div>
              ) : null}
              {/* Part 3: one tick, and the keep also makes the form an outside company fills in. */}
              {plan?.entry && io.makeForm ? (
                <div style={card} data-testid="kept-paper-form">
                  <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', minHeight: 44, fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-strong)', cursor: 'pointer' }}>
                    <input type="checkbox" aria-label={F.tick} checked={withForm} onChange={(e) => setWithForm(e.target.checked)} style={{ marginTop: '0.2rem' }} />
                    <span>{F.tick}</span>
                  </label>
                  <p style={muted}>{F.hint}</p>
                  {withForm ? (
                    <label style={label}>
                      <span>{F.company}</span>
                      <input aria-label={F.company} value={company} onChange={(e) => setCompany(e.target.value)} style={field} />
                    </label>
                  ) : null}
                </div>
              ) : null}
              {error ? (
                <div role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.85rem' }}>
                  {error}
                </div>
              ) : null}
            </div>
          ),
        }}
      />
    )
  }

  return (
    <ResponsiveModalShell title={W.title} onRequestClose={onClose} maxWidthDesktop={860} zIndex={zIndex}>
      <div style={{ display: 'grid', gap: '0.6rem', padding: '0.25rem 0 0.75rem' }} data-testid="kept-paper-builder">
        {body}
      </div>
    </ResponsiveModalShell>
  )
}

export default KeptPaperBuilderWindow
