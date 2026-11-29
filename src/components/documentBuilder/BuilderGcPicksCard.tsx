/**
 * What a GC can do with a walked builder, and the picks GCs sent (punch list #404, step 10). On the Share side, under
 * the send to GCs. Two choices, as the drawing has them: **Look only**, or **Look, then send their picks**. The second
 * gives a GC's walk its last press. Their picks then land in the list here, newest first, each *New* until someone
 * opens it.
 *
 * The picks set nothing. **Open** shows where they put each topic, and marks the send as read by whoever opened it.
 * A dev's card, as the tab is. The words are `lib/documentBuilder/gcPicks.ts` and the io is `gcPicksIo.ts`.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import { EmptyState } from '../EmptyState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import type { PaperDef } from '../../lib/documentBuilder/documentBuilder'
import { GC_CAN_WORDS, gcPickLines, gcPicksCountLine, gcPicksRowWords, type GcPicksRow } from '../../lib/documentBuilder/gcPicks'
import { markGcPicksRead, readGcPicks, setGcCanSendPicks, type GcPicksRead } from '../../lib/documentBuilder/gcPicksIo'
import { emptyWords } from '../../lib/emptyWords'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'

export type BuilderGcPicksIo = { read: typeof readGcPicks; setCan: typeof setGcCanSendPicks; markRead: typeof markGcPicksRead }

export const BUILDER_GC_PICKS_IO: BuilderGcPicksIo = { read: readGcPicks, setCan: setGcCanSendPicks, markRead: markGcPicksRead }

type Props = {
  builderKey: string
  /** The builder as published, which is what a GC walked. Null before the first publish. */
  def: PaperDef | null
  /** The builder's published revision. 0 before the first publish. */
  revision: number
  io?: BuilderGcPicksIo
}

const CARD: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', display: 'grid', gap: 10, minWidth: 0 }
const CARD_TITLE: CSSProperties = { margin: 0, fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-strong)' }
const MUTED: CSSProperties = { margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }
const FINE: CSSProperties = { margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }
const REFUSAL: CSSProperties = { margin: 0, fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-red-700)' }
const CHIP: CSSProperties = { display: 'inline-flex', alignItems: 'center', borderRadius: 999, padding: '1px 8px', fontSize: '0.72rem', fontWeight: 600 }
const LEVEL_CHIP: CSSProperties = { ...CHIP, background: 'var(--bg-muted)', color: 'var(--text-700)' }
const NEW_CHIP: CSSProperties = { ...CHIP, background: 'var(--bg-blue-tint)', color: 'var(--text-link)' }
const SMALL_PRESS: CSSProperties = { border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', borderRadius: 8, padding: '3px 10px', fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 600, minHeight: 32, cursor: 'pointer' }
const WARN: CSSProperties = { border: '1px solid var(--text-amber-700)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', borderRadius: 8, padding: '7px 10px', fontSize: '0.78rem', margin: 0 }
const ROW: CSSProperties = { borderTop: '1px solid var(--border)', paddingTop: 8, display: 'grid', gap: 8, minWidth: 0 }

function choiceStyle(on: boolean, busy: boolean): CSSProperties {
  return { display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 10, alignItems: 'start', textAlign: 'left', border: `1px solid ${on ? '#2563eb' : 'var(--border-strong)'}`, background: 'var(--surface)', color: 'var(--text-base)', borderRadius: 9, padding: '9px 12px', minHeight: 44, fontFamily: 'inherit', fontSize: '0.85rem', cursor: busy ? 'progress' : 'pointer', minWidth: 0 }
}

function dotStyle(on: boolean): CSSProperties {
  return { width: 14, height: 14, borderRadius: 999, marginTop: 3, boxSizing: 'border-box', border: on ? '4px solid #2563eb' : '2px solid var(--border-strong)', background: 'var(--surface)' }
}

function PicksRow({ row, def, revision, open, refusal, onToggle }: { row: GcPicksRow; def: PaperDef; revision: number; open: boolean; refusal: string; onToggle: () => void }) {
  const w = gcPicksRowWords(row, def, revision)
  return (
    <div style={ROW} data-gc-picks-row={row.id}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 8px', alignItems: 'center', minWidth: 0 }}>
        <span style={{ fontSize: '0.85rem', color: 'var(--text-base)', overflowWrap: 'anywhere' }}>
          <WorkedOutValue>{w.who}</WorkedOutValue>
          {w.day ? (
            <>
              {' sent '}
              <WorkedOutValue>{w.day}</WorkedOutValue>
            </>
          ) : null}
        </span>
        <span style={LEVEL_CHIP}>{w.level}</span>
        {w.fresh ? <span style={NEW_CHIP}>New</span> : null}
        <button type="button" style={{ ...SMALL_PRESS, marginLeft: 'auto' }} aria-expanded={open} aria-label={`${open ? GC_CAN_WORDS.close : GC_CAN_WORDS.open} the picks from ${w.who}${w.day ? `, ${w.day}` : ''}`} onClick={onToggle}>
          {open ? GC_CAN_WORDS.close : GC_CAN_WORDS.open}
        </button>
      </div>
      {open ? (
        <div style={{ display: 'grid', gap: 8, minWidth: 0 }} data-gc-picks-open={row.id}>
          {w.older ? <p style={WARN}>{w.older}</p> : null}
          <ValueLines>
            {gcPickLines(def, row.settings).map((line) => (
              <ValueLine key={line.key} label={line.label}>
                <WorkedOutValue>{line.stop}</WorkedOutValue>
                {line.offBasis ? <span style={{ color: 'var(--text-muted)' }}>{' · off their basis'}</span> : null}
              </ValueLine>
            ))}
          </ValueLines>
          {w.read ? <p style={FINE}>{w.read}</p> : null}
          {refusal ? (
            <p role="alert" style={REFUSAL}>
              {refusal}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function BuilderGcPicksCard({ builderKey, def, revision, io = BUILDER_GC_PICKS_IO }: Props) {
  const [got, setGot] = useState<GcPicksRead | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [reading, setReading] = useState(true)
  const [tries, setTries] = useState(0)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [markRefusal, setMarkRefusal] = useState<{ id: string; words: string } | null>(null)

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
        if (!cancelled) setFailure(recoveryFailureFromError(e, 'What a GC can do did not read.'))
      })
      .finally(() => {
        if (!cancelled) setReading(false)
      })
    return () => {
      cancelled = true
    }
  }, [io, builderKey, revision, tries])

  if (failure) return <OfflineRetryPanel failure={failure} onRetry={() => setTries((n) => n + 1)} surface="documents-builder-gc-picks" idempotent busy={reading} />
  if (!got) return <p style={MUTED}>Reading what a GC can do…</p>

  const choose = async (on: boolean) => {
    if (busy || on === got.canSend) return
    setBusy(true)
    setRefusal('')
    const res = await io.setCan(builderKey, on)
    setBusy(false)
    if (res.ok) setGot((was) => (was ? { ...was, canSend: res.value } : was))
    else setRefusal(res.error)
  }

  /** Open shows the picks at once. An unread send is then marked read, and a refusal of that mark is said under the picks. */
  const toggle = async (row: GcPicksRow) => {
    if (openId === row.id) {
      setOpenId(null)
      return
    }
    setOpenId(row.id)
    setMarkRefusal(null)
    if (row.readAt != null) return
    const res = await io.markRead(row.id)
    if (res.ok) setGot((was) => (was ? { ...was, rows: was.rows.map((r) => (r.id === row.id ? { ...r, readAt: res.value.readAt, readByName: res.value.readByName } : r)) } : was))
    else setMarkRefusal({ id: row.id, words: res.error })
  }

  const choices = [
    { on: false, words: GC_CAN_WORDS.look },
    { on: true, words: GC_CAN_WORDS.send },
  ]
  const count = gcPicksCountLine(got.rows)

  return (
    <section style={CARD} data-testid="builder-gc-picks">
      <h3 style={CARD_TITLE}>{GC_CAN_WORDS.title}</h3>
      <div role="group" aria-label={GC_CAN_WORDS.title} style={{ display: 'grid', gap: 6, minWidth: 0 }}>
        {choices.map((c) => (
          <button key={String(c.on)} type="button" aria-pressed={got.canSend === c.on} disabled={busy} style={choiceStyle(got.canSend === c.on, busy)} onClick={() => void choose(c.on)}>
            <span aria-hidden="true" style={dotStyle(got.canSend === c.on)} />
            <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
              <span style={{ fontWeight: 600, color: 'var(--text-strong)' }}>{c.words.label}</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{c.words.says}</span>
            </span>
          </button>
        ))}
      </div>
      {refusal ? (
        <p role="alert" style={REFUSAL}>
          {refusal}
        </p>
      ) : null}
      {!def ? <p style={MUTED}>Publish the builder first. A GC is sent the published one.</p> : null}
      {def && (got.canSend || got.rows.length > 0) ? (
        <div style={{ display: 'grid', gap: 8, minWidth: 0 }} data-testid="builder-gc-picks-list">
          <p style={{ ...MUTED, fontWeight: 600, color: 'var(--text-strong)' }}>{GC_CAN_WORDS.list}</p>
          {count ? <p style={FINE}>{count}</p> : null}
          {got.rows.length === 0 ? (
            <EmptyState compact main={emptyWords({ kind: 'waiting', who: 'you' }).main} tail={'A GC’s picks show here when they send them.'} />
          ) : (
            got.rows.map((row) => <PicksRow key={row.id} row={row} def={def} revision={revision} open={openId === row.id} refusal={markRefusal?.id === row.id ? markRefusal.words : ''} onToggle={() => void toggle(row)} />)
          )}
        </div>
      ) : null}
    </section>
  )
}
