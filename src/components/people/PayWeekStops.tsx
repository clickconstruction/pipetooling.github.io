import type { CSSProperties } from 'react'
import { Money, MoneyText } from '../Money'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import type { PayWeek } from '../../lib/payWeekAnchor'
import type { PayReportFailure } from '../../lib/pay/bulkPayReports'
import { PAY_RUN_STATE_COLOR } from '../../lib/pay/payRunReport'
import { ESTIMATE_CHIP_TITLE } from '../../lib/pay/draftPayrollBars'
import { PAY_WEEK_WORDS, type PayWeekPerson, type PayWeekPress, type PayWeekPressKey, type PayWeekStop, type PayWeekStopState, type PayWeekStops as PayWeekStopsAnswer } from '../../lib/pay/payWeekStops'

/**
 * What the People page hands the Payroll tab so a phone can open on the pay week (punch list #524, way 2). The week
 * is the page's own pay period, the one Draft Payroll and **Generate N reports** run on, so the stops and those
 * windows are always on the same week. Each `on…` opens something the page already has.
 */
export type PayWeekFromPage = {
  week: PayWeek
  /** The pay roster for the week, priced as the Draft Payroll window prices it. */
  people: PayWeekPerson[]
  /** `peopleMissingPayReports`' answer for the week. */
  missing: string[]
  hoursRead: boolean
  pending: { count: number; byPerson: Readonly<Record<string, number>> } | null
  pendingError: string | null
  generating: boolean
  failures: ReadonlyArray<PayReportFailure>
  canOpenHours: boolean
  onShiftWeek: (delta: number) => void
  /** People → Pay → Hours with the approvals queue open. */
  onOpenApprovals: () => void
  /** The *Generate pay reports?* confirm, for these people. Nothing is made until it is confirmed. */
  onGenerate: (people: string[]) => void
  /** The Draft Payroll window, on this week. */
  onOpenDraftPayroll: () => void
  onRetryFailure: (person: string) => void
  retryingPerson: string | null
}

const BADGE: Record<PayWeekStopState, CSSProperties> = {
  done: { background: '#15803d', borderColor: '#15803d', color: '#fff' },
  now: { background: '#2563eb', borderColor: '#2563eb', color: '#fff' },
  held: { background: 'transparent', borderColor: '#f59e0b', color: 'var(--text-amber-700)' },
  later: { background: 'transparent', borderColor: 'var(--border-strong)', color: 'var(--text-muted)' },
  reading: { background: 'transparent', borderColor: 'var(--border-strong)', color: 'var(--text-muted)' },
}
const CARD_BORDER: Record<PayWeekStopState, string> = { done: 'var(--border)', now: '#2563eb', held: '#f59e0b', later: 'var(--border)', reading: 'var(--border)' }

const PRESS: CSSProperties = { minHeight: PHONE_PRESS_MIN_HEIGHT, padding: '0.5rem 0.875rem', borderRadius: 8, fontFamily: 'inherit', fontSize: '0.9375rem', fontWeight: 600, cursor: 'pointer' }
const QUIET: CSSProperties = { ...PRESS, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-base)' }
const STEP: CSSProperties = { ...QUIET, flex: '0 0 auto', minWidth: PHONE_PRESS_MIN_HEIGHT, padding: 0, fontSize: '1.25rem', lineHeight: 1 }

function pressStyle(press: PayWeekPress, state: PayWeekStopState): CSSProperties {
  if (press.dead) return { ...PRESS, border: 'none', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
  if (press.weight === 'quiet') return QUIET
  // The amber press is the door for a hold: it opens the hours that wait.
  if (state === 'held') return { ...PRESS, minHeight: 48, border: '1px solid #f59e0b', background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' }
  return { ...PRESS, minHeight: 48, border: 'none', background: '#2563eb', color: '#fff' }
}

/** A kernel's line: counts and names bold, an amount with its cents small. */
function Line({ text }: { text: string }) {
  return <ValueSentence text={text} values={{ money: (t: string) => <WorkedOutValue><MoneyText text={t} /></WorkedOutValue> }} />
}

/**
 * The pay week on a phone (punch list #524, way 2): the week with its two steps, then Hours, Pay reports, Pay and
 * Bank in order. A stop says where it stands and offers its next press. The Pay stop lists one row a person, and
 * the row opens the report's sheet as the Pay run's list does. Nothing here records pay: every press opens the
 * window that does.
 */
export function PayWeekStops({
  answer,
  failures,
  onShiftWeek,
  onPress,
  onOpenReport,
  onRecord,
  recordingId,
  onRetryFailure,
  retryingPerson,
  onAllReports,
}: {
  answer: PayWeekStopsAnswer
  failures: ReadonlyArray<PayReportFailure>
  onShiftWeek: (delta: number) => void
  onPress: (key: PayWeekPressKey) => void
  onOpenReport: (reportId: string) => void
  onRecord: (reportId: string) => void
  /** The report whose Record payment window is being opened or saved. */
  recordingId: string | null
  onRetryFailure: (person: string) => void
  retryingPerson: string | null
  onAllReports: () => void
}) {
  const { head } = answer
  return (
    <div data-pay-week-stops style={{ display: 'grid', gap: '0.625rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <button type="button" aria-label={PAY_WEEK_WORDS.earlier} onClick={() => onShiftWeek(-1)} style={STEP}>‹</button>
        <div style={{ flex: '1 1 auto', minWidth: 0, textAlign: 'center' }} aria-live="polite">
          <h3 data-pay-week-title style={{ margin: 0, fontSize: '1.0625rem' }}>{head.title}</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 0.625rem', fontSize: '0.8125rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
            {head.weekWord ? <span>{head.weekWord}</span> : null}
            {head.people > 0 ? <span style={{ whiteSpace: 'nowrap' }}><WorkedOutValue>{head.people}</WorkedOutValue> {head.people === 1 ? 'person' : 'people'}</span> : null}
            {head.people > 0 ? (
              <span style={{ whiteSpace: 'nowrap' }} title={head.estimated ? ESTIMATE_CHIP_TITLE : undefined}>
                {head.estimated ? 'about ' : ''}<WorkedOutValue><Money amount={head.total} /></WorkedOutValue>
              </span>
            ) : null}
          </div>
        </div>
        <button type="button" aria-label={PAY_WEEK_WORDS.later} onClick={() => onShiftWeek(1)} style={STEP}>›</button>
      </div>

      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.625rem' }}>
        {answer.stops.map((stop) => (
          <li key={stop.key} data-pay-week-stop={stop.key} data-state={stop.state} style={{ border: `1px solid ${CARD_BORDER[stop.state]}`, borderRadius: 10, background: 'var(--surface)', padding: '0.625rem 0.75rem' }}>
            <StopHead stop={stop} />
            {stop.presses.length > 0 ? (
              <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.5rem' }}>
                {stop.presses.map((press) => (
                  <button key={press.key} type="button" disabled={press.dead} onClick={() => onPress(press.key)} style={{ ...pressStyle(press, stop.state), width: '100%' }}>
                    {press.label}
                  </button>
                ))}
              </div>
            ) : null}
            {stop.key === 'reports' && answer.heldLine ? (
              <p data-pay-week-held style={{ margin: '0.5rem 0 0', fontSize: '0.8125rem', color: 'var(--text-amber-700)' }}><Line text={answer.heldLine} /></p>
            ) : null}
            {stop.key === 'reports' && answer.failuresHead ? (
              <div role="status" data-pay-week-failed style={{ marginTop: '0.5rem', padding: '0.5rem 0.75rem', border: '1px solid var(--border-red)', background: 'var(--bg-red-tint)', color: 'var(--text-red-700)', borderRadius: 8, fontSize: '0.8125rem' }}>
                <strong>{answer.failuresHead}</strong>
                <ul style={{ listStyle: 'none', margin: '0.35rem 0 0', padding: 0, display: 'grid', gap: '0.5rem' }}>
                  {failures.map((f) => (
                    <li key={f.person} style={{ display: 'grid', gap: '0.25rem' }}>
                      <span><b>{f.person}</b> <span style={{ overflowWrap: 'anywhere' }}>{f.why}</span></span>
                      <button type="button" disabled={retryingPerson !== null} onClick={() => onRetryFailure(f.person)} style={{ ...PRESS, justifySelf: 'start', border: '1px solid var(--border-red)', background: 'var(--surface)', color: 'var(--text-red-700)', cursor: retryingPerson !== null ? 'not-allowed' : 'pointer' }}>
                        {retryingPerson === f.person ? PAY_WEEK_WORDS.trying : PAY_WEEK_WORDS.tryAgain}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {stop.key === 'pay' && answer.payRows.length > 0 ? (
              <ul data-pay-week-rows style={{ listStyle: 'none', margin: '0.5rem 0 0', padding: 0 }}>
                {answer.payRows.map((row) => (
                  <li key={row.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', gap: '0 0.5rem', borderTop: '1px solid var(--border)' }}>
                    <button
                      type="button"
                      data-pay-week-row={row.id}
                      aria-label={`${row.person}, ${row.stateWords}. Open the pay report.`}
                      onClick={() => onOpenReport(row.id)}
                      style={{ minHeight: PHONE_PRESS_MIN_HEIGHT + 8, padding: '0.375rem 0', border: 'none', borderRadius: 0, background: 'none', color: 'var(--text-base)', fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer', minWidth: 0 }}
                    >
                      <span style={{ display: 'block', fontSize: '1rem', fontWeight: 600, overflowWrap: 'anywhere' }}>{row.person}</span>
                      <span style={{ display: 'flex', flexWrap: 'wrap', gap: '0 0.625rem', fontSize: '0.8125rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ whiteSpace: 'nowrap', color: 'var(--text-strong)' }}><WorkedOutValue><Money amount={row.amount} /></WorkedOutValue></span>
                        <span style={{ whiteSpace: 'nowrap' }}><WorkedOutValue>{row.hours.toFixed(2)}</WorkedOutValue> h</span>
                        <span style={{ whiteSpace: 'nowrap', fontWeight: 600, color: PAY_RUN_STATE_COLOR[row.state] }}>{row.stateWords}</span>
                      </span>
                    </button>
                    {row.canRecord ? (
                      <button type="button" data-pay-week-record={row.id} disabled={recordingId === row.id} onClick={() => onRecord(row.id)} style={{ ...PRESS, whiteSpace: 'nowrap', border: 'none', background: recordingId === row.id ? DEAD_PRESS_FILL : '#15803d', color: recordingId === row.id ? DEAD_PRESS_TEXT : '#fff', cursor: recordingId === row.id ? 'not-allowed' : 'pointer' }}>
                        {PAY_WEEK_WORDS.record}
                      </button>
                    ) : (
                      <span aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: '1.25rem', lineHeight: 1 }}>›</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>

      <button type="button" data-pay-week-all onClick={onAllReports} style={{ ...QUIET, width: '100%' }}>
        {PAY_WEEK_WORDS.allReports}
      </button>
    </div>
  )
}

function StopHead({ stop }: { stop: PayWeekStop }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', alignItems: 'start', gap: '0 0.625rem' }}>
      <span aria-hidden="true" style={{ width: 26, height: 26, boxSizing: 'border-box', borderRadius: '50%', border: '2px solid', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 700, ...BADGE[stop.state] }}>
        {stop.state === 'done' ? '✓' : stop.number}
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.9375rem', fontWeight: 700 }}>{stop.title}</div>
        <div style={{ fontSize: '0.8125rem', color: stop.state === 'held' ? 'var(--text-amber-700)' : stop.state === 'done' ? 'var(--text-green-700)' : 'var(--text-muted)' }}><Line text={stop.line} /></div>
        {stop.note ? <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}><Line text={stop.note} /></div> : null}
      </div>
    </div>
  )
}
