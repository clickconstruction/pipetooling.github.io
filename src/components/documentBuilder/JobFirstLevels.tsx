/**
 * **Who sets the levels?**, the second step of the Sub NDA's job-first road (punch list #456, step 3), under the
 * picked job. Two ways on. **Set them myself** opens the job's own settings window. **Ask the GC** sends the builder
 * to the job's GC about that job: the send that already exists (`document-builder-send`), made for the picked job, so
 * its row keeps the job and the job's line then reads *Asked the GC*.
 *
 * A GC holds one live send of a builder, about one job or about all their jobs. An ask that would move it off another
 * job says so and asks first. A GC who was asked already gets the send's second press. Every rule is
 * `lib/documentBuilder/jobFirstAsk.ts` and the send's own `send.ts`. This file draws.
 */
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { useToastContext } from '../../contexts/ToastContext'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import type { Landed } from '../../lib/documentBuilder/documentBuildersIo'
import { jobFirstHead, type JobFirstHeld, type JobFirstJob } from '../../lib/documentBuilder/jobFirst'
import { JOB_ASK_WORDS as W, askMovesConfirm, askPressLabel, jobAsk } from '../../lib/documentBuilder/jobFirstAsk'
import { readJobGc, type JobGc } from '../../lib/documentBuilder/jobFirstIo'
import { resendHold, resendTo, sendBox, unreadGateWords, type PartyContact } from '../../lib/documentBuilder/send'
import { sendBuilder } from '../../lib/documentBuilder/sendIo'
import { BUILDER_SEND_NOTE } from '../../lib/documentBuilder/sendWords'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { BUILDER_GC_SEND_IO } from './BuilderGcSendCard'

/** The ask's reads and its send. A smoke hands its own in. */
export type JobAskIo = {
  /** The picked job's GC, as the send's list reads them. Null when the customer is gone. */
  readGc: typeof readJobGc
  send: typeof sendBuilder
  /** Turns the GC's own page on again. Its own press: a send never does it. */
  turnPageOn: (customerId: string) => Promise<Landed<true>>
}

export const JOB_ASK_IO: JobAskIo = { readGc: readJobGc, send: sendBuilder, turnPageOn: BUILDER_GC_SEND_IO.turnPageOn }

type Props = {
  builderKey: string
  job: JobFirstJob
  /** The builder's published revision. 0 before the first publish. */
  revision: number
  /** Why the revision is unread, or an empty string. A send of an unread revision takes the box *Send it anyway*. */
  unread: string
  /** Why **Set them myself** cannot open the job's window: the library's note. Null when it can. */
  mineHeld: JobFirstHeld | null
  onMine: () => void
  /** The ask went: the job's line reads again. */
  onAsked: () => void
  /** Today in the company's zone. A smoke hands its own, so its day words do not turn with the calendar. */
  today?: string
  io?: JobAskIo
}

const CARD: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', display: 'grid', gap: 10, minWidth: 0 }
const CARD_TITLE: CSSProperties = { margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-strong)', lineHeight: 1.25 }
const MUTED: CSSProperties = { margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }
const REFUSAL: CSSProperties = { margin: 0, fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-red-700)' }
const NUMBER: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: 999, fontSize: '0.78rem', fontWeight: 700, flex: '0 0 auto', background: '#2563eb', color: 'white' }
const CHOICE: CSSProperties = { display: 'grid', gap: 6, justifyItems: 'start', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 8, minWidth: 0 }
const SECOND_PRESS: CSSProperties = { border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', borderRadius: 9, padding: '7px 12px', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, minHeight: 44, cursor: 'pointer' }
const INPUT: CSSProperties = { width: '100%', color: 'var(--text-base)', background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 8, padding: '7px 9px', fontFamily: 'inherit', fontSize: '1rem', minWidth: 0, minHeight: 44, boxSizing: 'border-box' }
const LABEL: CSSProperties = { display: 'grid', gap: 4, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-700)', width: '100%' }
const WARN: CSSProperties = { margin: 0, border: '1px solid var(--text-amber-700)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', borderRadius: 8, padding: '7px 10px', fontSize: '0.78rem' }
const BTNS: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }
const DOOR_LINK: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 44, color: 'var(--text-link)', fontWeight: 600, fontSize: '0.85rem' }

function mainPress(dead: boolean): CSSProperties {
  return { border: 0, background: dead ? DEAD_PRESS_FILL : '#2563eb', color: dead ? DEAD_PRESS_TEXT : 'white', borderRadius: 9, padding: '9px 14px', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 700, minHeight: 44, cursor: dead ? 'not-allowed' : 'pointer' }
}
function secondPress(dead: boolean): CSSProperties {
  return dead ? { ...SECOND_PRESS, border: '1px solid var(--border)', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' } : SECOND_PRESS
}

export function JobFirstLevels({ builderKey, job, revision, unread, mineHeld, onMine, onAsked, today = todayYmdInAppTz(), io = JOB_ASK_IO }: Props) {
  const confirmDialog = useConfirmDialog()
  const { showToast } = useToastContext()
  /** The job's GC: read, gone (null), or not read yet (undefined). */
  const [gc, setGc] = useState<JobGc | null | undefined>(undefined)
  const [readFailed, setReadFailed] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  /** The ask's box, open: who it goes to and the note. */
  const [box, setBox] = useState<{ email: string; note: string } | null>(null)
  const [anyway, setAnyway] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)

  const customerId = job.gcCustomerId
  useEffect(() => {
    setReadFailed(null)
    if (!customerId) {
      setGc(null)
      return
    }
    let cancelled = false
    void io
      .readGc(builderKey, customerId)
      .then((got) => {
        if (!cancelled) setGc(got)
      })
      .catch((e: unknown) => {
        if (!cancelled) setReadFailed(formatErrorMessage(e, W.readFailed))
      })
    return () => {
      cancelled = true
    }
  }, [io, builderKey, customerId, tries])

  const party = gc?.party ?? null
  const ask = jobAsk(job, party, gc?.live ?? null, revision, today)
  const gate = { published: revision > 0, unpublishedWords: 'Publish the builder’s standard words first.', unread, anyway }
  const jobLabel = party?.jobs?.find((j) => j.id === job.id)?.label ?? (job.name || jobFirstHead(job))

  /** One press of the ask: it runs, says the reason when it is refused, and reads the GC again when it lands. */
  const run = useCallback(
    async (act: () => Promise<Landed<unknown>>, after?: () => void) => {
      if (busy) return
      setBusy(true)
      setRefusal(null)
      const res = await act()
      setBusy(false)
      if (!res.ok) {
        setRefusal(res.error)
        return
      }
      after?.()
      setTries((n) => n + 1)
    },
    [busy],
  )

  const sendFirst = async (to: PartyContact) => {
    if (!party || ask.kind !== 'ask') return
    // An ask that moves the GC's one send off another job says so first.
    const moves = askMovesConfirm(party.name, jobLabel, ask.leaves)
    if (moves && !(await confirmDialog(moves))) return
    await run(
      () => io.send({ builderKey, customerId: party.id, aboutJobId: job.id, contactEmail: to.email, note: box?.note ?? '', why: 'first', anyway }),
      () => {
        setBox(null)
        showToast(W.asked(party.name, jobLabel), 'success')
        onAsked()
      },
    )
  }

  const unreadGate =
    unread && revision > 0 ? (
      <label style={{ ...WARN, display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
        <input type="checkbox" checked={anyway} onChange={(e) => setAnyway(e.target.checked)} style={{ width: 18, height: 18, margin: '1px 0 0', accentColor: '#2563eb', flex: '0 0 auto' }} />
        <span>{unreadGateWords(unread)}</span>
      </label>
    ) : null

  const to = box && party ? (party.contacts.find((c) => c.email === box.email) ?? party.contacts[0] ?? null) : null
  const state = box && party ? sendBox(party, to, gate) : null
  const goesTo = party && ask.kind === 'asked' ? resendTo(party) : null
  const hold = party && ask.kind === 'asked' ? resendHold(party, goesTo, gate) : null

  return (
    <div style={CARD} data-job-first-levels={job.id}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={NUMBER} aria-hidden="true">
          2
        </span>
        <h2 style={CARD_TITLE}>{W.step}</h2>
      </div>

      <div style={CHOICE} data-levels-choice="mine">
        <button type="button" disabled={mineHeld != null} style={mainPress(mineHeld != null)} onClick={onMine}>
          {W.mine}
        </button>
        <p style={MUTED}>{mineHeld ? mineHeld.lines.join(' ') : W.mineSays}</p>
      </div>

      <div style={CHOICE} data-levels-choice="ask" data-ask={readFailed ? 'failed' : gc === undefined ? 'reading' : ask.kind}>
        {readFailed ? (
          <>
            <p role="status" style={MUTED}>
              {readFailed}
            </p>
            <button type="button" style={SECOND_PRESS} onClick={() => setTries((n) => n + 1)}>
              Read it again
            </button>
          </>
        ) : gc === undefined ? (
          <p style={MUTED}>{W.reading}</p>
        ) : ask.kind === 'no-gc' || !party ? (
          <>
            <p style={MUTED}>{W.noGc}</p>
            <Link to="/jobs" style={DOOR_LINK}>
              {W.noGcDoor}
            </Link>
          </>
        ) : ask.kind === 'asked' ? (
          <>
            <p style={{ ...MUTED, color: 'var(--text-base)' }}>
              <b style={{ fontWeight: 700, color: 'var(--text-strong)' }}>{party.name}</b> <ValueSentence text={ask.says} />
            </p>
            {unreadGate}
            <button type="button" disabled={busy || hold != null} aria-label={`${ask.again.label}, ${party.name}`} style={secondPress(busy || hold != null)} onClick={() => goesTo?.to && void run(() => io.send({ builderKey, customerId: party.id, aboutJobId: null, contactEmail: goesTo.to!.email, note: '', why: ask.again.why, anyway }), onAsked)}>
              {ask.again.label}
            </button>
            {hold?.words ? (
              <p style={WARN} data-resend-hold={hold.reason}>
                {hold.words}
                {hold.turnOn ? (
                  <>
                    {' '}
                    <button type="button" disabled={busy} style={secondPress(busy)} onClick={() => void run(() => io.turnPageOn(party.id))}>
                      Turn their page on
                    </button>
                  </>
                ) : null}
              </p>
            ) : null}
            {goesTo ? (
              <p style={MUTED}>
                <ValueSentence text={goesTo.words} />
              </p>
            ) : null}
          </>
        ) : !box ? (
          <>
            <button type="button" style={SECOND_PRESS} onClick={() => setBox({ email: party.contacts[0]?.email ?? '', note: BUILDER_SEND_NOTE })}>
              {askPressLabel(party.name)}
            </button>
            <p style={MUTED}>{W.askSays}</p>
          </>
        ) : (
          <div style={{ display: 'grid', gap: 10, width: '100%', minWidth: 0 }} data-ask-box="">
            <p style={{ ...MUTED, fontWeight: 600, color: 'var(--text-700)' }}>{`${askPressLabel(party.name)} about ${jobLabel}`}</p>
            {party.contacts.length > 0 ? (
              <label style={LABEL}>
                <span>{W.to}</span>
                <select value={to?.email ?? ''} onChange={(e) => setBox((b) => (b ? { ...b, email: e.target.value } : b))} style={INPUT}>
                  {party.contacts.map((c) => (
                    <option key={c.email} value={c.email}>
                      {c.role ? `${c.name}, ${c.role}` : c.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label style={LABEL}>
              <span>{W.note}</span>
              <textarea value={box.note} onChange={(e) => setBox((b) => (b ? { ...b, note: e.target.value } : b))} style={{ ...INPUT, minHeight: 58, resize: 'vertical' }} />
            </label>
            {state?.note ? (
              <div style={state.note.tone === 'warn' ? WARN : MUTED}>
                {state.note.words}
                {state.note.turnOn ? (
                  <>
                    {' '}
                    <button type="button" disabled={busy} style={secondPress(busy)} onClick={() => void run(() => io.turnPageOn(party.id))}>
                      Turn their page on
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
            {unreadGate}
            <div style={BTNS}>
              <button type="button" disabled={!state || state.press.dead || busy} style={mainPress(!state || state.press.dead || busy)} onClick={() => to && void sendFirst(to)}>
                {state?.press.label ?? 'Send'}
              </button>
              <button type="button" style={SECOND_PRESS} onClick={() => setBox(null)}>
                {W.cancel}
              </button>
            </div>
          </div>
        )}
        {refusal ? (
          <p role="alert" style={REFUSAL}>
            {refusal}
          </p>
        ) : null}
      </div>
    </div>
  )
}

export default JobFirstLevels
