/**
 * The arrival sheet (punch list #502, PR 3b): what **It's here** opens, on the Job Mode card's line and on a load's
 * row on Materials → Deliveries.
 *
 * It names each load due today or overdue and not in, and asks two things of each: **All of it is here**, or **Some
 * is missing**. A short load is the common trouble, so Some is missing takes the words for what did not come. The
 * press keeps the time and where the person stands: the phone is asked for its place as the sheet opens, and a place
 * that does not come in time never stops the press. Once a press is kept the load's card offers the ticket's photo,
 * with the camera of the Job Mode card's own Ticket line, and puts the ticket with the delivery.
 *
 * The loads are the ones the sheet opened with, so a load answered stays on the sheet with what was kept. The words
 * and the press's arguments are `deliveryArrival.ts`. The database decides who may press and what a press changes
 * (`delivery_arrive`), and a refusal is shown in its own words.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { EmptyState } from '../EmptyState'
import { PhoneSheet } from '../PhoneSheet'
import { TicketPress } from '../tickets/TicketPress'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import type { TicketCaptureIo, TicketSaveOutcome } from '../../hooks/useTicketCapture'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { emptyWords } from '../../lib/emptyWords'
import { arrivalHour } from '../../lib/materials/deliveriesByDay'
import {
  ALL_OF_IT_IS_HERE,
  ARRIVAL_KEEPS,
  ARRIVAL_PRESS_FAILED,
  ARRIVAL_TICKET_ASK,
  ARRIVAL_TICKET_FAILED,
  ARRIVAL_TICKET_KEPT,
  ARRIVAL_TICKET_TIED,
  ARRIVING_TODAY,
  MISSING_MAX,
  SOME_IS_MISSING,
  WHAT_IS_MISSING,
  WHAT_IS_MISSING_HINT,
  arrivalKeptNote,
  arrivalKeptWords,
  arriveArgs,
  jobLoadShortWords,
  jobLoadWords,
  missingClean,
  type ArrivalAnswer,
  type ArrivalFix,
  type JobLoad,
} from '../../lib/materials/deliveryArrival'
import { supabaseDeliveryArrivalIo, type DeliveryArrivalIo } from '../../lib/materials/deliveryArrivalIo'
import { requestMyFix } from '../../lib/materials/myLocation'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import type { TicketScreensIo } from '../../lib/tickets/ticketScreensIo'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { LANDING_FAILED, landedWords, shouldLand } from '../../lib/materials/deliveryLanding'
import { loadJob } from '../../lib/materials/onSiteStore'
import { tellOfficeOfShortLoad, toldOfficeWords } from '../../lib/materials/deliveryShortTold'
import type { JobTold } from '../../lib/jobChanges/tellJob'
import { supabase } from '../../lib/supabase'

/** The longest the press waits for the phone's place. */
export const ARRIVAL_FIX_WAIT_MS = 2500

type Kept = { answer: ArrivalAnswer; arrivalId: string; hour: string; missing: string | null; ticket: 'none' | 'tied' | 'onPhone'; ticketError: string | null }
/** `asking`: the field for what is missing is open. `busy`: the answer being sent. */
type LoadState = { asking: boolean; busy: ArrivalAnswer | null; words: string; error: string | null; kept: Kept | null; landed: string; landError: string | null; toldOffice: string }

const START: LoadState = { asking: false, busy: null, words: '', error: null, kept: null, landed: '', landError: null, toldOffice: '' }

const body: CSSProperties = { overflowY: 'auto', minHeight: 0, padding: '0.5rem 1rem 1rem', display: 'grid', gap: '0.75rem' }
const card: CSSProperties = { display: 'grid', gap: '0.5rem', padding: '0.75rem 0.85rem', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }
const name: CSSProperties = { fontSize: '1rem', fontWeight: 700, color: 'var(--text-strong)' }
const under: CSSProperties = { fontSize: '0.875rem', color: 'var(--text-muted)' }
const shortNote: CSSProperties = { fontSize: '0.875rem', color: 'var(--text-amber-800)', background: 'var(--bg-amber-100)', borderRadius: 8, padding: '0.45rem 0.6rem' }
const presses: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }
const pressBase: CSSProperties = { flex: '1 1 9rem', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0 0.9rem', borderRadius: 10, fontFamily: 'inherit', fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer' }
const allPress: CSSProperties = { ...pressBase, border: 'none', background: '#15803d', color: '#fff' }
const quietPress: CSSProperties = { ...pressBase, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)' }
const deadPress: CSSProperties = { ...pressBase, border: 'none', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }
const field: CSSProperties = { width: '100%', boxSizing: 'border-box', minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0.5rem 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)', fontFamily: 'inherit', fontSize: '1rem' }
const label: CSSProperties = { display: 'grid', gap: 4, fontSize: '0.8125rem', color: 'var(--text-muted)' }
const alertText: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-red-700)' }
const keptChip = (answer: ArrivalAnswer): CSSProperties => ({
  justifySelf: 'start',
  padding: '0.1rem 0.6rem',
  borderRadius: 999,
  fontSize: '0.875rem',
  fontWeight: 600,
  ...(answer === 'all' ? { background: 'var(--bg-green-100)', color: 'var(--text-green-800)' } : { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' }),
})

export interface DeliveryArrivalSheetProps {
  jobId: string
  /** The loads as they were read when It's here was pressed. */
  loads: ReadonlyArray<JobLoad>
  /** Who presses. With nobody signed in the sheet offers no ticket's photo. */
  userId: string | null
  byName: string
  /** After a press is kept: the caller reads its loads again. */
  onChanged: () => void
  onClose: () => void
  io?: DeliveryArrivalIo
  today?: string
  now?: () => number
  /** Asks the phone where it stands, once. */
  askFix?: typeof requestMyFix
  /** The longest the press waits for that place, in milliseconds. */
  fixWaitMs?: number
  ticketIo?: TicketScreensIo
  ticketCaptureIo?: TicketCaptureIo
  /** After an order's parts landed in Unsorted: the job's site ledger is read again, so its screens show them. */
  onLanded?: (jobId: string) => void
  /** Tells the office a load came short, by its arrival. Null when nobody was told or the call did not come back. */
  tellOffice?: (arrivalId: string) => Promise<JobTold | null>
}

const tellOfficeOverSupabase = (arrivalId: string): Promise<JobTold | null> => tellOfficeOfShortLoad(supabase, arrivalId)

/** The site ledger this phone holds for the job, read again without its loading state. */
const readLedgerAgain = (jobId: string): void => {
  void loadJob(jobId, { force: true, quiet: true })
}

export default function DeliveryArrivalSheet({ jobId, loads, userId, byName, onChanged, onClose, io = supabaseDeliveryArrivalIo, today = todayYmdInAppTz(), now = Date.now, askFix = requestMyFix, fixWaitMs = ARRIVAL_FIX_WAIT_MS, ticketIo, ticketCaptureIo, onLanded = readLedgerAgain, tellOffice = tellOfficeOverSupabase }: DeliveryArrivalSheetProps) {
  const [shown] = useState(() => [...loads])
  const [states, setStates] = useState<Record<string, LoadState>>({})
  const stateOf = (key: string): LoadState => states[key] ?? START
  const patch = (key: string, next: Partial<LoadState>) => setStates((all) => ({ ...all, [key]: { ...(all[key] ?? START), ...next } }))

  // Where the person stands: asked once as the sheet opens, so the place is in hand by the press.
  const fix = useRef<ArrivalFix | null>(null)
  const fixSettled = useRef<Promise<void>>(Promise.resolve())
  useEffect(() => {
    fixSettled.current = new Promise<void>((done) => {
      askFix(
        (place) => {
          fix.current = place
          done()
        },
        () => done(),
      )
    })
  }, [askFix])

  // An order with all of it here: the database lands its parts in Unsorted where it can know what came. The arrival
  // is kept before this runs, so a landing that fails says so under the kept words and undoes nothing.
  const land = async (key: string, arrivalId: string) => {
    try {
      const landing = await io.land(arrivalId)
      patch(key, { landed: landedWords(landing), landError: null })
      if (landing && landing.landed > 0) onLanded(jobId)
    } catch (e) {
      patch(key, { landError: `${LANDING_FAILED} ${formatErrorMessage(e, '')}`.trim() })
    }
  }

  const press = async (load: JobLoad, answer: ArrivalAnswer) => {
    const before = stateOf(load.key)
    if (before.busy || before.kept) return
    const missing = answer === 'short' ? missingClean(before.words) : null
    patch(load.key, { busy: answer, error: null })
    try {
      // A place that has not come yet is waited for a moment, and then the press goes without one.
      await Promise.race([fixSettled.current, new Promise<void>((done) => setTimeout(done, fixWaitMs))])
      const arrivalId = await io.arrive(arriveArgs({ jobId, load, answer, missing, fix: fix.current }))
      const hour = arrivalHour({ on: today, at: new Date(now()).toISOString(), answer, missing })
      patch(load.key, { busy: null, asking: false, error: null, kept: { answer, arrivalId, hour, missing, ticket: 'none', ticketError: null } })
      onChanged()
      if (shouldLand(load, answer)) void land(load.key, arrivalId)
      // A short load: the office is told, once. Best effort, and the sheet adds the count when one comes back.
      if (answer === 'short') void tellOffice(arrivalId).then((told) => patch(load.key, { toldOffice: toldOfficeWords(told) }))
    } catch (e) {
      patch(load.key, { busy: null, error: formatErrorMessage(e, ARRIVAL_PRESS_FAILED) })
    }
  }

  const ticketSaved = async (load: JobLoad, kept: Kept, outcome: TicketSaveOutcome) => {
    if (outcome.kind === 'kept') {
      patch(load.key, { kept: { ...kept, ticket: 'onPhone', ticketError: null } })
      return
    }
    try {
      await io.setTicket(kept.arrivalId, outcome.ticketId)
      patch(load.key, { kept: { ...kept, ticket: 'tied', ticketError: null } })
    } catch (e) {
      patch(load.key, { kept: { ...kept, ticketError: `${ARRIVAL_TICKET_FAILED} ${formatErrorMessage(e, '')}`.trim() } })
    }
  }

  return (
    <PhoneSheet label={ARRIVING_TODAY} title={ARRIVING_TODAY} width={460} zIndex={1100} dataAttrs={{ 'data-delivery-arrival': '' }} onClose={onClose}>
      <div style={body} data-testid="delivery-arrival-sheet">
        {shown.length === 0 ? <EmptyState main={emptyWords({ kind: 'waiting', who: 'a delivery' }).main} tail="A load shows here the day it is due." /> : null}
        {shown.map((load) => {
          const s = stateOf(load.key)
          const busy = s.busy !== null
          const words = jobLoadWords(load, today)
          return (
            <section key={load.key} style={card} aria-label={load.title} data-testid="arrival-load" data-kept={s.kept?.answer ?? ''}>
              <div>
                <div style={name} data-testid="arrival-load-title">
                  {load.title}
                </div>
                {words ? (
                  <div style={under}>
                    <ValueSentence text={words} />
                  </div>
                ) : null}
              </div>
              {s.kept ? (
                <>
                  <span style={keptChip(s.kept.answer)} role="status" data-testid="arrival-kept">
                    <ValueSentence text={arrivalKeptWords(s.kept.answer, s.kept.hour, s.kept.missing)} />
                  </span>
                  <div style={under}>{arrivalKeptNote(s.kept.answer, load.holdsWork)}</div>
                  {s.toldOffice ? (
                    <div style={under} role="status" data-testid="arrival-told-office">
                      {s.toldOffice}
                    </div>
                  ) : null}
                  {s.landed ? (
                    <div style={under} role="status" data-testid="arrival-landed">
                      {s.landed}
                    </div>
                  ) : null}
                  {s.landError ? (
                    <p role="alert" style={alertText} data-testid="arrival-land-error">
                      {s.landError}
                    </p>
                  ) : null}
                  {s.kept.ticket === 'tied' ? (
                    <div style={under} role="status" data-testid="arrival-ticket-tied">
                      {ARRIVAL_TICKET_TIED}
                    </div>
                  ) : s.kept.ticket === 'onPhone' ? (
                    <div style={under} role="status" data-testid="arrival-ticket-on-phone">
                      {ARRIVAL_TICKET_KEPT}
                    </div>
                  ) : userId ? (
                    <div>
                      <div style={under}>{ARRIVAL_TICKET_ASK}</div>
                      <TicketPress variant="line" jobId={jobId} userId={userId} byName={byName} io={ticketIo} captureIo={ticketCaptureIo} onTicket={(outcome) => void ticketSaved(load, s.kept as Kept, outcome)} />
                    </div>
                  ) : null}
                  {s.kept.ticketError ? (
                    <p role="alert" style={alertText}>
                      {s.kept.ticketError}
                    </p>
                  ) : null}
                </>
              ) : (
                <>
                  {load.short ? (
                    <div style={shortNote} role="note" data-testid="arrival-load-short">
                      <ValueSentence text={jobLoadShortWords(load.short, today)} />
                    </div>
                  ) : null}
                  {s.asking ? (
                    <>
                      <label style={label}>
                        {WHAT_IS_MISSING}
                        <input
                          type="text"
                          data-testid="arrival-missing"
                          value={s.words}
                          maxLength={MISSING_MAX}
                          disabled={busy}
                          autoFocus
                          onChange={(e) => patch(load.key, { words: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void press(load, 'short')
                          }}
                          style={field}
                        />
                        <span>{WHAT_IS_MISSING_HINT}</span>
                      </label>
                      <div style={presses}>
                        <button type="button" data-testid="arrival-keep-short" disabled={busy} onClick={() => void press(load, 'short')} style={busy ? deadPress : { ...pressBase, border: 'none', background: '#2563eb', color: '#fff' }} aria-label={`Keep that some of ${load.title} is missing`}>
                          {busy ? 'Keeping…' : 'Keep'}
                        </button>
                        <button type="button" data-testid="arrival-cancel-short" disabled={busy} onClick={() => patch(load.key, { asking: false, error: null })} style={quietPress}>
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <div style={presses}>
                      <button type="button" data-testid="arrival-all" disabled={busy} onClick={() => void press(load, 'all')} style={busy ? deadPress : allPress}>
                        {busy ? 'Keeping…' : ALL_OF_IT_IS_HERE}
                      </button>
                      <button type="button" data-testid="arrival-short" disabled={busy} onClick={() => patch(load.key, { asking: true, error: null })} style={quietPress}>
                        {SOME_IS_MISSING}
                      </button>
                    </div>
                  )}
                  {s.error ? (
                    <p role="alert" style={alertText} data-testid="arrival-error">
                      {s.error}
                    </p>
                  ) : null}
                </>
              )}
            </section>
          )
        })}
        {shown.length > 0 ? <div style={under}>{ARRIVAL_KEEPS}</div> : null}
        <button type="button" data-testid="arrival-done" onClick={onClose} style={{ ...quietPress, flex: 'none' }}>
          Done
        </button>
      </div>
    </PhoneSheet>
  )
}
