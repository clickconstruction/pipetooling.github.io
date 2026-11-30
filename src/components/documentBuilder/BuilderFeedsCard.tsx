/**
 * The builder's standard words, on a job (punch list #456, step 7, its first piece). Under a walked builder's editor.
 *
 * A job's walk shows the words of one Contract library paper. This card says which paper this builder feeds, at which
 * revision and with how many clauses, and its one press moves the published words onto that paper. The first press
 * makes the paper, in a packet the person picks. A dev's card, as the tab is.
 *
 * The plan and the words are `lib/documentBuilder/feedsLibrary.ts`. The io is `feedsLibraryIo.ts`: the library's own
 * tables and `set_paper_settings`, nothing new. No clause wording is here: a paper's clauses are typed in Settings →
 * Contracts and clauses, and the card opens that paper there.
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { useToastContext } from '../../contexts/ToastContext'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import type { PaperDef } from '../../lib/documentBuilder/documentBuilder'
import { clausesDoor, FEED_WORDS as W, feedPlan } from '../../lib/documentBuilder/feedsLibrary'
import { makeFedPaper, moveWordsToPaper, readFedPapers, type FeedRead } from '../../lib/documentBuilder/feedsLibraryIo'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'

export type BuilderFeedsIo = { read: typeof readFedPapers; make: typeof makeFedPaper; move: typeof moveWordsToPaper }

const BUILDER_FEEDS_IO: BuilderFeedsIo = { read: readFedPapers, make: makeFedPaper, move: moveWordsToPaper }

type Props = {
  builderKey: string
  /** The builder's own name, which a paper made here takes: *Sub NDA*. */
  name: string
  /** The builder as published. Null before the first publish, and for a published copy that does not read. */
  published: PaperDef | null
  /** The builder's published revision. A new one reads the paper again. */
  revision: number
  io?: BuilderFeedsIo
}

const CARD: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', display: 'grid', gap: 10, minWidth: 0 }
const CARD_TITLE: CSSProperties = { margin: 0, fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-strong)' }
const MUTED: CSSProperties = { margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }
const SAYS: CSSProperties = { margin: 0, fontSize: '0.85rem', color: 'var(--text-base)', overflowWrap: 'anywhere' }
const REFUSAL: CSSProperties = { margin: 0, fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-red-700)' }
const WARN: CSSProperties = { border: '1px solid var(--text-amber-700)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', borderRadius: 8, padding: '7px 10px', fontSize: '0.78rem', display: 'grid', gap: 4 }
const LIST: CSSProperties = { margin: 0, paddingLeft: 18, display: 'grid', gap: 2, fontSize: '0.78rem', color: 'var(--text-muted)' }
const LABEL: CSSProperties = { display: 'grid', gap: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-700)', maxWidth: 360 }
const SELECT: CSSProperties = { width: '100%', color: 'var(--text-base)', background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 8, padding: '7px 9px', fontFamily: 'inherit', fontSize: '1rem', minHeight: 44, minWidth: 0, boxSizing: 'border-box' }
const DOOR: CSSProperties = { fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-link)' }

function mainPress(dead: boolean): CSSProperties {
  return { justifySelf: 'start', border: 0, background: dead ? DEAD_PRESS_FILL : '#2563eb', color: dead ? DEAD_PRESS_TEXT : 'white', borderRadius: 9, padding: '9px 14px', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 700, minHeight: 44, cursor: dead ? 'not-allowed' : 'pointer' }
}

export function BuilderFeedsCard({ builderKey, name, published, revision, io = BUILDER_FEEDS_IO }: Props) {
  const { showToast } = useToastContext()
  const [got, setGot] = useState<FeedRead | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [reading, setReading] = useState(true)
  const [tries, setTries] = useState(0)
  const [packetId, setPacketId] = useState('')
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState('')

  useEffect(() => {
    let cancelled = false
    setReading(true)
    void io
      .read(builderKey)
      .then((read) => {
        if (cancelled) return
        setGot(read)
        setFailure(null)
      })
      .catch((e: unknown) => {
        if (!cancelled) setFailure(recoveryFailureFromError(e, 'The paper this builder feeds did not read.'))
      })
      .finally(() => {
        if (!cancelled) setReading(false)
      })
    return () => {
      cancelled = true
    }
  }, [io, builderKey, revision, tries])

  const plan = useMemo(() => (got ? feedPlan({ published, papers: got.papers }) : null), [got, published])

  if (failure) return <OfflineRetryPanel failure={failure} onRetry={() => setTries((n) => n + 1)} surface="documents-builder-feeds" idempotent busy={reading} />
  if (!got || !plan) return <p style={MUTED}>Reading the paper this builder feeds…</p>

  const paper = plan.kind === 'move' || plan.kind === 'same' ? plan.paper : plan.kind === 'problems' ? plan.paper : null
  const needsPacket = plan.kind === 'make'
  const dead = busy || !(plan.kind === 'make' || plan.kind === 'move') || (needsPacket && !packetId)

  const press = async () => {
    if (dead) return
    setBusy(true)
    setRefusal('')
    const res = plan.kind === 'make' ? await io.make({ builderKey, packetId, name, def: plan.def }) : plan.kind === 'move' ? await io.move(plan.paper.id, plan.def) : null
    setBusy(false)
    if (!res) return
    if (!res.ok) {
      setRefusal(res.error)
      // A first press may have made the paper before its list was refused: read again, so the next press finds it.
      setTries((n) => n + 1)
      return
    }
    showToast(plan.kind === 'make' ? W.made(name) : W.moved(plan.kind === 'move' ? plan.paper.name : name), 'success')
    setTries((n) => n + 1)
  }

  const notes = plan.kind === 'make' || plan.kind === 'move' ? plan.notes : []
  const says = plan.kind === 'unpublished' ? W.unpublished : plan.kind === 'two' ? W.two(plan.names) : plan.kind === 'problems' ? W.problems : plan.kind === 'make' ? W.make(name) : plan.kind === 'move' ? W.move : W.same

  return (
    <section style={CARD} data-builder-feeds={plan.kind} aria-label={W.title}>
      <h4 style={CARD_TITLE}>{W.title}</h4>
      <p style={MUTED}>{W.lead}</p>

      {paper ? (
        <ValueLines>
          <ValueLine label={W.paper}>
            <WorkedOutValue>{paper.name}</WorkedOutValue>
          </ValueLine>
          <ValueLine label={W.revision}>
            <WorkedOutValue>{String(paper.revision)}</WorkedOutValue>
          </ValueLine>
          <ValueLine label={W.clauses}>
            <WorkedOutValue>{String(paper.liveClauses)}</WorkedOutValue>
          </ValueLine>
        </ValueLines>
      ) : null}

      <p style={SAYS}>{says}</p>

      {plan.kind === 'problems' ? (
        <ul style={LIST}>
          {plan.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}

      {notes.length > 0 ? (
        <ul style={LIST} data-builder-feeds-notes>
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}

      {needsPacket ? (
        got.packets.length > 0 ? (
          <label style={LABEL}>
            <span>{W.packet}</span>
            <select value={packetId} onChange={(e) => setPacketId(e.target.value)} style={SELECT} disabled={busy}>
              <option value="">{W.pickPacket}</option>
              {got.packets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p style={REFUSAL}>{W.noPacket}</p>
        )
      ) : null}

      {paper && paper.liveClauses === 0 ? (
        <div style={WARN} role="note">
          <span>{W.noClause}</span>
        </div>
      ) : null}

      {plan.kind === 'make' || plan.kind === 'move' || plan.kind === 'problems' ? (
        <button type="button" disabled={dead} style={mainPress(dead)} onClick={() => void press()}>
          {busy ? W.pressBusy : W.press}
        </button>
      ) : null}

      {paper ? (
        <Link to={clausesDoor(paper.id)} style={DOOR}>
          {W.door}
        </Link>
      ) : null}

      {refusal ? (
        <p role="alert" style={REFUSAL}>
          {refusal}
        </p>
      ) : null}
    </section>
  )
}
