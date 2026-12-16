import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { EmptyState } from '../EmptyState'
import { Money, MoneyText } from '../Money'
import { ChangeableValue, ValueLine, ValueLines, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { useToastContext } from '../../contexts/ToastContext'
import type { UserRole } from '../../hooks/useAuth'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { batchOutcomeWords } from '../../lib/batchWords'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { emptyWords } from '../../lib/emptyWords'
import { formatYmdMonthDay } from '../../lib/jobs/billedExpectedPay'
import type { BankCheck } from '../../lib/jobs/checkCleared'
import { PAYOFF_CARD_WORDS, canConfirmFunds, fundsWrites, lienPayoffCard, type PayoffStopState } from '../../lib/jobs/lienPayoffCard'
import { PAYOFF_WRITE_FAILED, keepPayoffFields, type PayoffFieldsOutcome, type PayoffFieldsRow } from '../../lib/jobs/lienPayoffCardIo'
import { releaseByNow } from '../../lib/jobs/lienReleaseFacts'
import { keepReleaseFacts } from '../../lib/jobs/lienReleaseRunIo'
import {
  LIEN_PAYOFF_STEPS,
  LIEN_PAYOFF_WORDS,
  lienPayoffOtherLine,
  lienPayoffPlaces,
  lienPayoffStepState,
  lienPayoffStrip,
  type LienPayoffBill,
  type LienPayoffDoor,
  type LienPayoffFacts,
  type LienPayoffPlace,
  type LienPayoffRow,
  type LienPayoffValueKind,
} from '../../lib/jobs/lienPayoff'
import { readLienPayoffFacts } from '../../lib/jobs/lienPayoffIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import { PAYOFF_CHECK_WORDS, checkBills, liensPayoffAmount } from '../../lib/jobs/lienPayoffCheck'
import LienPayoffCheck from './LienPayoffCheck'
import { countyWords } from '../../lib/jobs/countyWords'

/**
 * Payoffs on the Lien desk (punch list #435, piece 1; the rule is `lienPayoff.ts`, the reads `lienPayoffIo.ts`).
 *
 * One line over the desk's lists says what waits on a release, with one press, *Someone paid ›*. The press opens a
 * window of every filed lien under its place. Each lien says where it stands in one sentence and offers the one
 * press that comes next: record the payment, make the release, record the county's stamp. The window stays open
 * under the door it sends the office through, and reads again when the desk does, so the next step is there on the
 * way back.
 *
 * The window itself writes one thing, since piece 3: *One check for this place ›* on a place opens the check pane
 * (`LienPayoffCheck.tsx`), which records one check over the place's bills. Everything else is a door: the Bill tab
 * records a single payment and the Lien window's Release of record tab makes the paper.
 *
 * Since piece 4 each open place carries the payoff card (`lienPayoffCard.ts`): five stops, one line that says what
 * to do today or that nothing is owed, the day a release was asked for in writing as a value changed in place, the
 * due day and the clearing day worked out, and **The bank confirmed the funds ›** for a leader, a controller or a
 * dev. The two facts are kept on each lien's affidavit row (`lienPayoffCardIo.ts`), no migration.
 */

type Props = {
  todayYmd: string
  /** Changes whenever the desk reads again: a payment saved, a release saved. */
  refreshKey: unknown
  /** The job's Bill tab, where a payment is recorded. */
  onOpenBill: (jobId: string) => void
  /** The job's Lien window on its Release of record tab. */
  /** The Lien window's Release of record tab for this job, on the lien whose row was pressed (finding 808). */
  onOpenRelease: (jobId: string, affidavitId?: string) => void
  isMobile?: boolean
  /** Told once the check pane recorded a payment, so the desk reads again. */
  onChanged?: () => void
  /** Tests hand the facts in and skip the read. */
  read?: (todayYmd: string) => Promise<LienPayoffFacts>
  /** Tests hand the check pane's write in. */
  record?: Parameters<typeof LienPayoffCheck>[0]['record']
  /** Tests hand the card's writes in: the asked day and the funds confirmation on each lien. */
  keep?: typeof keepPayoffFields
  /** The write of a release's own facts (piece 5): the day its copies were sent. */
  keepRelease?: typeof keepReleaseFacts
  /** Who is signed in: the funds press is a leader's, a controller's or a dev's, and the confirmation carries their name. */
  role?: UserRole | null
  who?: PayoffWho | null
  /** Open the window at once: the address's `?payoffs=1`. */
  initiallyOpen?: boolean
  /** Opens the window when it changes to a number above zero (v2.9142): the Board's bins past the filing press it. */
  openSignal?: number
  /**
   * A phone's home for the strip (punch list #428, the owner's answer of 2026-11-25: *It scrolls away with the list*):
   * the desk's list-top slot, inside whichever list is on the screen. Given an element, the strip is drawn into it.
   * Given null, no list is up and the strip is not drawn. Left out, the strip stands in its own row over the desk, as
   * on a computer. The window is this component's own either way, so it stays open while the strip moves.
   */
  stripHome?: HTMLElement | null
}

export type PayoffWho = { id: string; name: string }

const VALUES: Partial<Record<LienPayoffValueKind, (text: string) => ReactNode>> = {
  money: (t) => (
    <WorkedOutValue>
      <MoneyText text={t} bare />
    </WorkedOutValue>
  ),
}

const strip: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem 0.75rem', padding: '0.4rem 0.75rem', margin: '0 0 0.4rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', fontSize: '0.8125rem', lineHeight: 1.4 }
const stripAmber: CSSProperties = { ...strip, borderColor: 'var(--border-amber)', background: 'var(--bg-amber-tint)' }
const press: CSSProperties = { padding: '0.35rem 0.85rem', fontSize: '0.8125rem', fontFamily: 'inherit', fontWeight: 600, borderRadius: 6, border: '1px solid transparent', background: '#2563eb', color: '#ffffff', cursor: 'pointer', whiteSpace: 'nowrap' }
const plainPress: CSSProperties = { ...press, background: 'var(--surface)', color: 'var(--text-700)', border: '1px solid var(--border-strong)' }
const linkPress: CSSProperties = { border: 'none', background: 'none', padding: 0, margin: 0, fontFamily: 'inherit', fontSize: 'inherit', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer' }
const head: CSSProperties = { margin: 0, fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const small: CSSProperties = { fontSize: '0.75rem', color: 'var(--text-muted)' }

const STEP_LOOK: Record<'done' | 'now' | 'later', CSSProperties> = {
  done: { background: 'var(--bg-green-tint, var(--bg-muted))', color: 'var(--text-green-700)', borderColor: 'var(--text-green-700)' },
  now: { background: '#2563eb', color: '#ffffff', borderColor: '#2563eb' },
  later: { background: 'var(--surface)', color: 'var(--text-muted)', borderColor: 'var(--border-strong)' },
}
const STOP_LOOK: Record<PayoffStopState, CSSProperties> = { ...STEP_LOOK, bad: { background: 'var(--bg-red-tint, var(--bg-muted))', color: 'var(--text-red-700)', borderColor: 'var(--text-red-700)' } }
const TONE_COLOR = { plain: undefined, amber: 'var(--text-amber-800)', red: 'var(--text-red-700)', green: 'var(--text-green-700)' } as const
const box: CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '0.4rem 0.55rem', fontFamily: 'inherit', fontSize: '0.875rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-base)' }

const fieldsRows = (rows: ReadonlyArray<LienPayoffRow>): PayoffFieldsRow[] => rows.map((r) => ({ affidavitId: r.affidavitId, fields: r.fields }))

/**
 * The payoff card on an open place (piece 4; the rule is `lienPayoffCard.ts`): five stops, the one line, the two
 * days, and the funds press. Each write goes to every lien it concerns and keeps going past one that fails.
 */
function PayoffCardBlock({ place, todayYmd, isMobile, canConfirm, who, keep, keepRelease, onKept }: { place: LienPayoffPlace; todayYmd: string; isMobile: boolean; canConfirm: boolean; who: PayoffWho | null; keep: typeof keepPayoffFields; keepRelease: typeof keepReleaseFacts; onKept: () => void }) {
  const { showToast } = useToastContext()
  const card = useMemo(() => lienPayoffCard(place.rows, todayYmd), [place.rows, todayYmd])
  const [fundsOpen, setFundsOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const tall = isMobile ? { minHeight: 44 } : {}

  /** The asked day is kept on every lien not yet released. A lien that did not take it is named under the field. */
  const keepAsked = async (value: string) => {
    const outcomes = await keep(fieldsRows(card.askedRows), { askedYmd: value })
    const failed = outcomes.filter((o) => !o.ok)
    if (failed.length < outcomes.length) onKept()
    if (failed.length) throw new Error(failed[0]?.why ?? PAYOFF_WRITE_FAILED)
  }

  /** The copies' day is kept on every recorded release at the place that still owes them (piece 5). */
  const keepCopies = async (value: string) => {
    if (!who || !value) return
    const rows = card.copiesRows.flatMap((r) => (r.step.releaseId ? [{ releaseId: r.step.releaseId, fields: r.step.releaseFields }] : []))
    const outcomes = await keepRelease(rows, { copies: { ...releaseByNow(who, new Date().toISOString()), ymd: value } })
    const failed = outcomes.filter((o) => !o.ok)
    if (failed.length < outcomes.length) onKept()
    if (failed.length) throw new Error(failed[0]?.why ?? PAYOFF_WRITE_FAILED)
  }
  const copiesFrom = [...card.copiesRows.map((r) => r.step.recordedYmd ?? '')].sort().pop() ?? ''

  const confirm = async () => {
    if (!who || busy || !note.trim()) return
    setBusy(true)
    try {
      // Each confirmation names the payment it is given for (finding 1007): one write for each payment the liens wait on.
      const outcomes: PayoffFieldsOutcome[] = []
      for (const w of fundsWrites(card.fundsRows, who, note, new Date().toISOString())) outcomes.push(...(await keep(fieldsRows(w.rows), { funds: w.funds })))
      const done = outcomes.filter((o) => o.ok).length
      const words = batchOutcomeWords({ verb: 'confirm', past: 'confirmed', done, failed: outcomes.length - done, noun: ['lien’s funds', 'liens’ funds'] })
      showToast(words.line, words.tone === 'success' ? 'success' : words.tone === 'warning' ? 'info' : 'error')
      if (done > 0) {
        setFundsOpen(false)
        setNote('')
        onKept()
      }
    } finally {
      setBusy(false)
    }
  }

  const dead = busy || !note.trim()
  return (
    <div data-lien-payoff-card data-tone={card.tone} style={{ display: 'grid', gap: '0.5rem', margin: '0 0 0.55rem', padding: '0.55rem 0.7rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-subtle)' }}>
      <ol data-lien-payoff-stops style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(5, minmax(0, 1fr))', gap: isMobile ? '0.35rem' : '0.6rem' }}>
        {card.stops.map((s, i) => (
          <li key={s.key} data-lien-payoff-stop={s.key} data-state={s.state} style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '0 0.4rem', alignItems: 'start', fontSize: '0.75rem', lineHeight: 1.35 }}>
            <span aria-hidden style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, marginTop: 1, borderRadius: '50%', borderWidth: 1, borderStyle: 'solid', fontSize: '0.6875rem', fontWeight: 700, lineHeight: 1, ...STOP_LOOK[s.state] }}>
              {s.state === 'done' ? '✓' : s.state === 'bad' ? '!' : i + 1}
            </span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700, color: s.state === 'later' ? 'var(--text-muted)' : s.state === 'bad' ? 'var(--text-red-700)' : s.state === 'done' ? 'var(--text-green-700)' : undefined }}>{s.label}</span>
              <span data-lien-payoff-stop-say style={{ color: 'var(--text-muted)' }}>
                <ValueSentence<LienPayoffValueKind> text={s.say} values={VALUES} />
              </span>
            </span>
          </li>
        ))}
      </ol>
      <p data-lien-payoff-line style={{ margin: 0, fontSize: '0.8125rem', lineHeight: 1.45, fontWeight: 600, color: TONE_COLOR[card.tone] }}>
        <ValueSentence<LienPayoffValueKind> text={card.line} values={VALUES} />
      </p>
      <div style={{ fontSize: '0.8125rem' }}>
        <ValueLines>
          <ValueLine label={PAYOFF_CARD_WORDS.asked}>
            <ChangeableValue text={card.askedYmd ? formatYmdMonthDay(card.askedYmd) : PAYOFF_CARD_WORDS.notYet} label={PAYOFF_CARD_WORDS.askedLabel} type="date" value={card.askedYmd} canClear max={todayYmd} onKeep={keepAsked} />
          </ValueLine>
          {card.due ? (
            <ValueLine label={PAYOFF_CARD_WORDS.due}>
              <span data-lien-payoff-due={card.due.daysLeft < 0 ? 'late' : 'ahead'}>
                <WorkedOutValue tone={card.due.daysLeft < 0 ? 'red' : undefined}>{formatYmdMonthDay(card.due.dueYmd)}</WorkedOutValue>
              </span>{' '}
              <span style={small}>{PAYOFF_CARD_WORDS.dueHint}</span>
            </ValueLine>
          ) : null}
          {card.clearsYmd ? (
            <ValueLine label={card.cleared ? PAYOFF_CARD_WORDS.cleared : PAYOFF_CARD_WORDS.clears}>
              <span data-lien-payoff-clears={card.cleared ? 'cleared' : 'waiting'}>
                <WorkedOutValue>{formatYmdMonthDay(card.clearsYmd)}</WorkedOutValue>
              </span>
            </ValueLine>
          ) : null}
          {card.copiesRows.length > 0 && who ? (
            <ValueLine label={PAYOFF_CARD_WORDS.copies}>
              <span data-lien-payoff-copies>
                <ChangeableValue text={PAYOFF_CARD_WORDS.notYet} label={PAYOFF_CARD_WORDS.copiesLabel} type="date" value="" max={todayYmd} check={(draft) => (draft && copiesFrom && draft < copiesFrom ? PAYOFF_CARD_WORDS.copiesBeforeRecorded : null)} onKeep={keepCopies} />
              </span>
            </ValueLine>
          ) : null}
        </ValueLines>
      </div>
      {card.offerFunds && canConfirm && who ? (
        fundsOpen ? (
          <div data-lien-payoff-funds-box style={{ display: 'grid', gap: '0.45rem', padding: '0.5rem 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)' }}>
            <label style={{ display: 'grid', gap: '0.2rem', fontSize: '0.8125rem' }}>
              <span style={{ fontWeight: 600 }}>{PAYOFF_CARD_WORDS.fundsHead}</span>
              <input type="text" data-lien-payoff-funds-note value={note} onChange={(e) => setNote(e.target.value)} placeholder={PAYOFF_CARD_WORDS.fundsExample} autoComplete="off" style={box} />
            </label>
            <p style={{ ...small, margin: 0 }}>{PAYOFF_CARD_WORDS.fundsKept}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <button type="button" data-lien-payoff-funds-confirm disabled={dead} onClick={() => void confirm()} style={{ ...press, cursor: dead ? 'default' : 'pointer', ...(dead ? { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT } : { background: '#15803d', color: '#ffffff' }), ...tall }}>
                {busy ? 'Confirming…' : PAYOFF_CARD_WORDS.fundsConfirm}
              </button>
              <button type="button" data-lien-payoff-funds-cancel onClick={() => setFundsOpen(false)} style={{ ...plainPress, ...tall }}>
                {PAYOFF_CARD_WORDS.fundsCancel}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" data-lien-payoff-funds-open onClick={() => setFundsOpen(true)} style={{ ...plainPress, color: 'var(--text-link)', justifySelf: 'start', ...tall }}>
            {PAYOFF_CARD_WORDS.funds}
          </button>
        )
      ) : null}
    </div>
  )
}

/** The three steps as three small rounds: a tick behind the lien, its number on the step it stands on. */
function StepRounds({ row }: { row: LienPayoffRow }) {
  return (
    <span data-lien-payoff-steps style={{ display: 'inline-flex', gap: 4, flex: 'none' }}>
      {LIEN_PAYOFF_STEPS.map((s, i) => {
        const state = lienPayoffStepState(row.step.step, s.key)
        return (
          <span
            key={s.key}
            data-step={s.key}
            data-state={state}
            title={s.label}
            aria-label={`${s.label}: ${state === 'done' ? 'done' : state === 'now' ? 'next' : 'later'}`}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, borderRadius: '50%', borderWidth: 1, borderStyle: 'solid', fontSize: '0.6875rem', fontWeight: 700, lineHeight: 1, ...STEP_LOOK[state] }}
          >
            {state === 'done' ? '✓' : i + 1}
          </span>
        )
      })}
    </span>
  )
}

function LienRow({ row, isMobile, onDoor }: { row: LienPayoffRow; isMobile: boolean; onDoor: (door: LienPayoffDoor, jobId: string, affidavitId?: string) => void }) {
  const done = row.step.step === 'done'
  return (
    <div data-lien-payoff-row={row.affidavitId} data-step={row.step.step} style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) auto', gap: '0.4rem 0.9rem', alignItems: 'center', padding: '0.55rem 0', borderTop: '1px solid var(--border)' }}>
      <div style={{ minWidth: 0, display: 'grid', gap: 3 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.15rem 0.6rem', fontSize: '0.8125rem' }}>
          <b>{row.jobNumber}</b>
          {row.jobName ? <span>{row.jobName}</span> : null}
          <Money amount={row.lienAmount} style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }} />
        </div>
        <div style={small}>
          Filed lien{countyWords(row.county) ? `, ${countyWords(row.county)}` : ''}
          {row.instrument ? `, instrument ${row.instrument}` : ''}
          {row.filedYmd ? `, filed ${formatYmdMonthDay(row.filedYmd)}` : ''}
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: '0.8125rem', lineHeight: 1.45 }}>
          <StepRounds row={row} />
          <span data-lien-payoff-say style={{ minWidth: 0, color: done ? 'var(--text-green-700)' : undefined }}>
            <ValueSentence<LienPayoffValueKind> text={row.step.say} values={VALUES} />
          </span>
        </div>
        {row.step.warn ? (
          <div data-lien-payoff-warn={row.step.warnTone ?? ''} style={{ fontSize: '0.78rem', color: row.step.warnTone === 'red' ? 'var(--text-red-700)' : 'var(--text-amber-800)' }}>
            <ValueSentence<LienPayoffValueKind> text={row.step.warn} values={VALUES} />
          </div>
        ) : null}
      </div>
      {row.step.press ? (
        <button type="button" data-lien-payoff-press={row.step.press.door} onClick={() => onDoor(row.step.press!.door, row.jobId, row.affidavitId)} style={{ ...press, ...(isMobile ? { minHeight: 44 } : {}) }}>
          {row.step.press.label}
        </button>
      ) : done ? (
        <span data-lien-payoff-released style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-green-700)', whiteSpace: 'nowrap' }}>
          {LIEN_PAYOFF_WORDS.released}
        </span>
      ) : (
        // A check the bank has not cleared (#437, piece 1): no release press until it has.
        <span data-lien-payoff-waiting style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-amber-800)', whiteSpace: 'nowrap' }}>
          {LIEN_PAYOFF_WORDS.waiting}
        </span>
      )}
    </div>
  )
}

function PlaceCard({ place, isMobile, onDoor, onCheck, card }: { place: LienPayoffPlace; isMobile: boolean; onDoor: (door: LienPayoffDoor, jobId: string, affidavitId?: string) => void; onCheck?: () => void; card?: ReactNode }) {
  const other = lienPayoffOtherLine(place.other)
  return (
    <section data-lien-payoff-place={place.key} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.6rem 0.85rem 0.15rem', background: 'var(--surface)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.1rem 0.6rem' }}>
        <b style={{ fontSize: '0.875rem' }}>{place.place}</b>
        {place.payer ? <span style={small}>{place.payer}</span> : null}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem 0.9rem', margin: '0.15rem 0 0.45rem' }}>
        <p data-lien-payoff-headline style={{ margin: 0, flex: '1 1 14rem', minWidth: 0, fontSize: '0.8125rem', lineHeight: 1.45 }}>
          <ValueSentence<LienPayoffValueKind> text={place.headline} values={VALUES} />
        </p>
        {/* One check that pays several bills here (piece 3): typed once, placed by the app. */}
        {onCheck ? (
          <button type="button" data-lien-payoff-check-open onClick={onCheck} style={{ ...plainPress, color: 'var(--text-link)', ...(isMobile ? { minHeight: 44 } : {}) }}>
            {PAYOFF_CHECK_WORDS.open}
          </button>
        ) : null}
      </div>
      {/* The bank's check for exactly what pays these liens off (#437, piece 1): at the bank, or cleared and ready. */}
      {place.bank ? (
        <p data-lien-payoff-bank={place.bank.answer.state} style={{ margin: '-0.2rem 0 0.45rem', fontSize: '0.78rem', fontWeight: place.bank.answer.cleared ? 600 : undefined, color: place.bank.tone === 'red' ? 'var(--text-red-700)' : place.bank.tone === 'green' ? 'var(--text-green-700)' : 'var(--text-amber-800)' }}>
          <ValueSentence<LienPayoffValueKind> text={place.bank.say} values={VALUES} />
        </p>
      ) : null}
      {other ? (
        <p data-lien-payoff-other style={{ margin: '-0.2rem 0 0.45rem', fontSize: '0.78rem', color: 'var(--text-amber-800)' }}>
          <ValueSentence<LienPayoffValueKind> text={other} values={VALUES} />
        </p>
      ) : null}
      {/* The payoff card (piece 4): five stops, the line for today, the two days and the funds press. */}
      {card}
      {place.rows.map((row) => (
        <LienRow key={row.affidavitId} row={row} isMobile={isMobile} onDoor={onDoor} />
      ))}
    </section>
  )
}

function PayoffsWindow({ places, billsByJob, bankChecks, todayYmd, failure, loading, isMobile, onRetry, onClose, onDoor, onRecorded, record, keep, keepRelease, role, who }: { places: LienPayoffPlace[]; billsByJob: Readonly<Record<string, ReadonlyArray<LienPayoffBill>>>; bankChecks?: ReadonlyArray<BankCheck>; todayYmd: string; failure: string | null; loading: boolean; isMobile: boolean; onRetry: () => void; onClose: () => void; onDoor: (door: LienPayoffDoor, jobId: string, affidavitId?: string) => void; onRecorded: () => void; record?: Parameters<typeof LienPayoffCheck>[0]['record']; keep: typeof keepPayoffFields; keepRelease: typeof keepReleaseFacts; role: UserRole | null; who: PayoffWho | null }) {
  useModalStackEntry()
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // A place whose recorded release rests on a check that came back is not done (piece 6): it stays in the open list.
  // Nor is one whose recorded release still owes its copies (piece 5): the card stays until they are out.
  const isOpen = (p: LienPayoffPlace) => p.rows.some((r) => r.step.step !== 'done' || r.step.moneyBack || r.step.copiesOwed)
  const open = places.filter(isOpen)
  const released = places.filter((p) => !isOpen(p))
  const [showReleased, setShowReleased] = useState(false)
  /** The place whose check pane is open, by key. The pane stands in for the list until it is closed. */
  const [checkKey, setCheckKey] = useState<string | null>(null)
  const checkPlace = places.find((p) => p.key === checkKey) ?? null
  /** A place offers the check pane while a job with a lien on record still has an open bill. */
  const checkDoor = (p: LienPayoffPlace) => (liensPayoffAmount(checkBills(p, billsByJob)) > 0 ? () => setCheckKey(p.key) : undefined)
  const canConfirm = canConfirmFunds(role)
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={LIEN_PAYOFF_WORDS.title}
      data-lien-payoffs-window
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 'var(--app-bottom-chrome, 0px)', paddingTop: 'var(--app-top-chrome, 0px)', background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1005 }}
    >
      <div style={{ background: 'var(--bg-page, var(--surface))', borderRadius: 10, width: 'min(760px, calc(100vw - 1.5rem))', maxHeight: 'calc(100dvh - 3rem - var(--app-top-chrome, 0px) - var(--app-bottom-chrome, 0px))', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)', overflow: 'hidden', boxShadow: '0 12px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '0.75rem 1rem 0.65rem', borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: '1rem' }}>{LIEN_PAYOFF_WORDS.title}</h2>
            <div style={{ marginTop: 2, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{LIEN_PAYOFF_WORDS.sub}</div>
          </div>
          <button type="button" data-lien-payoffs-close aria-label="Close" onClick={onClose} style={{ ...plainPress, padding: '0.2rem 0.6rem', ...(isMobile ? { minHeight: 44, minWidth: 44 } : {}) }}>
            ✕
          </button>
        </div>
        {checkPlace ? (
          <div style={{ overflow: 'auto', minHeight: 0, padding: '0.75rem 1rem 1rem' }}>
            <LienPayoffCheck place={checkPlace} billsByJob={billsByJob} bankChecks={bankChecks} todayYmd={todayYmd} isMobile={isMobile} onBack={() => setCheckKey(null)} onRecorded={onRecorded} onOpenBill={(jobId) => onDoor('bill', jobId)} record={record} keep={keep} />
          </div>
        ) : (
        <div style={{ overflow: 'auto', minHeight: 0, padding: '0.75rem 1rem 1rem', display: 'grid', gap: '0.7rem', alignContent: 'start' }}>
          <section style={{ display: 'grid', gap: '0.25rem' }}>
            <h3 style={head}>What you do when someone pays</h3>
            <ol data-lien-payoff-legend style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.8125rem', lineHeight: 1.5 }}>
              {LIEN_PAYOFF_STEPS.map((s) => (
                <li key={s.key}>{s.label}.</li>
              ))}
            </ol>
            <p style={{ ...small, margin: 0 }}>Find the place below. Each lien shows the one press that comes next.</p>
          </section>
          {failure ? (
            <div role="alert" data-lien-payoffs-failure style={{ border: '1px solid var(--text-red-700)', borderRadius: 8, padding: '0.6rem 0.85rem', fontSize: '0.8125rem', display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.75rem', alignItems: 'center' }}>
              <span style={{ flex: '1 1 16rem', color: 'var(--text-red-700)' }}>{failure}</span>
              <button type="button" onClick={onRetry} style={plainPress}>
                Try again
              </button>
            </div>
          ) : null}
          {!failure && loading && places.length === 0 ? <p style={{ ...small, margin: 0 }}>Reading the filed liens…</p> : null}
          {!failure && !loading && places.length === 0 ? <EmptyState main={emptyWords({ kind: 'waiting', who: 'a release' }).main} compact /> : null}
          {open.map((p) => (
            <PlaceCard key={p.key} place={p} isMobile={isMobile} onDoor={onDoor} onCheck={checkDoor(p)} card={<PayoffCardBlock place={p} todayYmd={todayYmd} isMobile={isMobile} canConfirm={canConfirm} who={who} keep={keep} keepRelease={keepRelease} onKept={onRecorded} />} />
          ))}
          {released.length ? (
            <section style={{ display: 'grid', gap: '0.5rem' }}>
              <button type="button" data-lien-payoffs-released-fold aria-expanded={showReleased} onClick={() => setShowReleased((v) => !v)} style={{ ...linkPress, justifySelf: 'start', fontSize: '0.8125rem' }}>
                {showReleased ? '▾' : '▸'} {LIEN_PAYOFF_WORDS.released}, {released.reduce((n, p) => n + p.rows.length, 0)}
              </button>
              {showReleased ? released.map((p) => <PlaceCard key={p.key} place={p} isMobile={isMobile} onDoor={onDoor} />) : null}
            </section>
          ) : null}
        </div>
        )}
      </div>
    </div>
  )
}

export default function LienPayoffs({ todayYmd, refreshKey, onOpenBill, onOpenRelease, onChanged, isMobile = false, read = readLienPayoffFacts, record, keep = keepPayoffFields, keepRelease = keepReleaseFacts, role = null, who = null, initiallyOpen = false, stripHome, openSignal }: Props) {
  const [facts, setFacts] = useState<LienPayoffFacts | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(initiallyOpen)
  useEffect(() => {
    if (openSignal && openSignal > 0) setOpen(true)
  }, [openSignal])
  const [again, setAgain] = useState(0)
  const readRef = useRef(read)
  readRef.current = read

  useEffect(() => {
    let live = true
    setLoading(true)
    readRef
      .current(todayYmd)
      .then((f) => {
        if (!live) return
        setFacts(f)
        setFailure(null)
      })
      .catch((e: unknown) => {
        if (live) setFailure(formatErrorMessage(e, LIEN_PAYOFF_WORDS.readFailed))
      })
      .finally(() => {
        if (live) setLoading(false)
      })
    return () => {
      live = false
    }
  }, [todayYmd, refreshKey, again])

  const places = useMemo(() => (facts ? lienPayoffPlaces(facts) : []), [facts])
  const words = useMemo(() => lienPayoffStrip(places), [places])
  // A release's door carries the row's own lien (finding 808): on a job with two filed liens the tab opened on the first one found.
  const onDoor = useCallback((door: LienPayoffDoor, jobId: string, affidavitId?: string) => (door === 'bill' ? onOpenBill(jobId) : onOpenRelease(jobId, affidavitId)), [onOpenBill, onOpenRelease])

  const stripNode =
    words.say || failure ? (
      <div data-lien-payoffs-strip data-tone={words.tone} style={words.tone === 'amber' ? stripAmber : strip}>
        <b>{LIEN_PAYOFF_WORDS.title}</b>
        <span style={{ flex: '1 1 12rem', minWidth: 0 }}>{words.say ? <ValueSentence<LienPayoffValueKind> text={words.say} values={VALUES} /> : <span style={{ color: 'var(--text-red-700)' }}>{failure}</span>}</span>
        <button type="button" data-lien-payoffs-open onClick={() => setOpen(true)} style={{ ...press, ...(isMobile ? { minHeight: 44 } : {}) }}>
          {LIEN_PAYOFF_WORDS.open}
        </button>
      </div>
    ) : null
  // A phone's strip is drawn at the top of the list on the screen, with the list's own side room, and nowhere while no list is up.
  const stripInList = stripHome && stripNode ? createPortal(<div data-lien-payoffs-in-list style={{ padding: '0.5rem 0.75rem 0' }}>{stripNode}</div>, stripHome) : null

  // The wrapper is always drawn: the page's grid gives this strip its own row, and the desk the row under it.
  return (
    <div data-lien-payoffs>
      {stripHome === undefined ? stripNode : stripInList}
      {open ? (
        <PayoffsWindow
          places={places}
          billsByJob={facts?.billsByJob ?? {}}
          bankChecks={facts?.bank}
          todayYmd={todayYmd}
          failure={failure}
          loading={loading}
          isMobile={isMobile}
          onRetry={() => setAgain((n) => n + 1)}
          onClose={() => setOpen(false)}
          onDoor={onDoor}
          onRecorded={() => {
            setAgain((n) => n + 1)
            onChanged?.()
          }}
          record={record}
          keep={keep}
          keepRelease={keepRelease}
          role={role}
          who={who}
        />
      ) : null}
    </div>
  )
}
