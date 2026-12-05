import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Money } from '../Money'
import { ChangeableValue, ValueLine, ValueLines, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { useIsMobile } from '../../hooks/useIsMobile'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { formatYmdMonthDay } from '../../lib/jobs/billedExpectedPay'
import type { BankCheck } from '../../lib/jobs/checkCleared'
import {
  HELD_CHECK_WORDS,
  heldCheckChip,
  heldCheckExpectedYmd,
  heldCheckTotals,
  holdDraftFromFit,
  holdDraftProblem,
  holdFootWords,
  holdLabel,
  holdWindowBills,
  type HeldCheckFit,
  type HeldCheckLineRow,
  type HeldCheckOpenBill,
  type HeldCheckRow,
  type HeldCheckStanding,
  type HoldDraftLine,
} from '../../lib/jobs/heldCheck'
import { moneyWords } from '../../lib/moneyParts'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'

/**
 * The hold (punch list #437, piece 3): a check's facts as the bank wrote them, the bills it is for, and three
 * totals: the check, held for bills, left.
 *
 * It opens two ways. For a check nobody has held (`new`), the bills it fits are placed and each *Holds* can be
 * changed where it sits, then one press holds the check. For a hold that exists (`held`), it shows the lines as
 * they stand and offers *Let it go…* while the check has not cleared. Nothing here is counted: the count is the
 * database's, on the bank's day.
 */

export type HoldCheckWindowTarget =
  | { kind: 'new'; check: BankCheck; /** The bank's own name for the payer. */ bankPayer: string | null; fit: HeldCheckFit | null }
  | { kind: 'held'; hold: HeldCheckRow; lines: ReadonlyArray<HeldCheckLineRow>; standing: HeldCheckStanding }

export type HoldCheckWindowProps = {
  target: HoldCheckWindowTarget
  /** The sent bills that still owe, less what live holds keep. */
  bills: ReadonlyArray<HeldCheckOpenBill>
  /** A job's label by id, for a held line whose bill is no longer open. */
  jobLabel: Record<string, string>
  busy?: boolean
  onClose: () => void
  onHold: (check: BankCheck, lines: ReadonlyArray<HoldDraftLine>) => void | Promise<void>
  onLetGo: (hold: HeldCheckRow) => void | Promise<void>
}

const press: CSSProperties = { padding: '0.5rem 1rem', fontSize: '0.875rem', fontFamily: 'inherit', fontWeight: 600, borderRadius: 6, border: '1px solid transparent', background: '#2563eb', color: '#ffffff', cursor: 'pointer' }
const plainPress: CSSProperties = { ...press, background: 'var(--surface)', color: 'var(--text-700)', border: '1px solid var(--border-strong)' }
const head: CSSProperties = { margin: '0 0 0.5rem', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const small: CSSProperties = { fontSize: '0.78rem', color: 'var(--text-muted)' }
const box: CSSProperties = { border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', padding: '0.7rem 0.85rem', minWidth: 0 }
const chip: CSSProperties = { display: 'inline-block', padding: '0.05rem 0.45rem', borderRadius: 999, fontSize: '0.7rem', fontWeight: 600, border: '1px solid var(--border-amber)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', whiteSpace: 'nowrap' }
const num: CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }

const dayWords = (ymd: string | null | undefined): string => (ymd ? formatYmdMonthDay(ymd) : 'not said')


export default function HoldCheckWindow({ target, bills, jobLabel, busy = false, onClose, onHold, onLetGo }: HoldCheckWindowProps) {
  const isMobile = useIsMobile()
  const isTopmost = useModalStackEntry(true)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopmost()) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isTopmost, onClose])

  const fit = target.kind === 'new' ? target.fit : null
  const [draft, setDraft] = useState<Record<string, number>>(() => Object.fromEntries(holdDraftFromFit(fit).map((l) => [l.invoiceId, l.amount])))
  const [query, setQuery] = useState('')
  const draftLines: HoldDraftLine[] = useMemo(() => Object.entries(draft).map(([invoiceId, amount]) => ({ invoiceId, amount })), [draft])
  const placed = useMemo(() => new Set(draftLines.filter((l) => l.amount > 0).map((l) => l.invoiceId)), [draftLines])
  const shown = useMemo(() => (target.kind === 'new' ? holdWindowBills(bills, placed, fit?.bills[0]?.payerKey ?? null, query) : []), [target.kind, bills, placed, fit, query])

  const checkAmount = target.kind === 'new' ? target.check.amount : Number(target.hold.check_amount) || 0
  const totals = heldCheckTotals(checkAmount, target.kind === 'new' ? draftLines : target.lines)
  const problem = target.kind === 'new' ? holdDraftProblem(checkAmount, draftLines, bills) : null
  const tall: CSSProperties = isMobile ? { minHeight: 44 } : {}

  const facts =
    target.kind === 'new'
      ? { number: target.check.checkNumber, from: target.bankPayer, deposited: target.check.depositedYmd, bankDay: heldCheckExpectedYmd(target.check), named: Boolean(target.check.bankDayYmd), drawer: false }
      : { number: target.hold.check_number ?? '', from: target.hold.payer_name, deposited: target.hold.deposited_on, bankDay: target.standing.countYmd, named: Boolean(target.hold.bank_day), drawer: !target.hold.mercury_transaction_id }

  // One job a group, in the order the bills come.
  const groups: Array<{ jobId: string; label: string; liened: boolean; bills: HeldCheckOpenBill[] }> = []
  for (const b of shown) {
    const g = groups.find((x) => x.jobId === b.jobId)
    if (g) g.bills.push(b)
    else groups.push({ jobId: b.jobId, label: [b.jobNumber, b.jobName].filter(Boolean).join(' '), liened: b.liened, bills: [b] })
  }

  const liveHold = target.kind === 'held' && target.standing.live
  const chipWords = target.kind === 'held' ? heldCheckChip(target.hold, target.standing) : ''

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={HELD_CHECK_WORDS.holdTitle}
      data-hold-check-window={target.kind}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 'var(--app-bottom-chrome, 0px)', paddingTop: 'var(--app-top-chrome, 0px)', background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1005 }}
    >
      <div style={{ background: 'var(--bg-page, var(--surface))', borderRadius: 10, width: 'min(820px, calc(100vw - 1.5rem))', maxHeight: 'calc(100dvh - 3rem - var(--app-top-chrome, 0px) - var(--app-bottom-chrome, 0px))', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)', overflow: 'hidden', boxShadow: '0 12px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '0.75rem 1rem 0.65rem', borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: '1rem', flex: 1, minWidth: 0 }}>
            {HELD_CHECK_WORDS.holdTitle}
            {chipWords ? <span style={{ ...chip, marginLeft: 8, borderColor: 'var(--border-blue)', background: 'var(--bg-blue-tint)', color: 'var(--text-blue-800)', whiteSpace: 'normal' }}>{chipWords}</span> : null}
          </h2>
          <button type="button" data-hold-check-close aria-label="Close" onClick={onClose} style={{ ...plainPress, padding: '0.2rem 0.6rem', ...(isMobile ? { minHeight: 44, minWidth: 44 } : {}) }}>
            ✕
          </button>
        </div>
        <div style={{ overflow: 'auto', minHeight: 0, padding: '0.75rem 1rem 1rem', display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', alignItems: 'start' }}>
          <section data-hold-check-facts style={box}>
            <h3 style={head}>{facts.drawer ? HELD_CHECK_WORDS.fromDrawer : HELD_CHECK_WORDS.fromBank}</h3>
            <ValueLines>
              <ValueLine label="Amount">
                <WorkedOutValue>
                  <Money amount={checkAmount} />
                </WorkedOutValue>
              </ValueLine>
              <ValueLine label="Check number">
                <WorkedOutValue>{facts.number || 'not read'}</WorkedOutValue>
              </ValueLine>
              <ValueLine label={facts.drawer ? 'From' : 'The bank’s name for it'}>
                <WorkedOutValue>{(facts.from ?? '').trim() || 'not said'}</WorkedOutValue>
              </ValueLine>
              {facts.drawer ? null : (
                <>
                  <ValueLine label="Deposited">
                    <WorkedOutValue>{dayWords(facts.deposited)}</WorkedOutValue>
                  </ValueLine>
                  <ValueLine label={facts.named ? 'The bank’s day' : 'Its seven days end'}>
                    <WorkedOutValue>{dayWords(facts.bankDay)}</WorkedOutValue>
                  </ValueLine>
                </>
              )}
            </ValueLines>
            {facts.drawer ? null : <p style={{ ...small, margin: '0.6rem 0 0' }}>{HELD_CHECK_WORDS.fromBankFoot}</p>}
          </section>

          <section data-hold-check-lines style={box}>
            <h3 style={head}>{HELD_CHECK_WORDS.whatFor}</h3>
            {target.kind === 'new' ? (
              <>
                <input
                  type="search"
                  data-hold-check-find
                  aria-label="Find a job, a payer or an address"
                  placeholder="Find a job, a payer or an address"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.4rem 0.6rem', fontFamily: 'inherit', fontSize: '0.875rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'inherit', marginBottom: '0.5rem', ...tall }}
                />
                {groups.length === 0 ? <p style={{ ...small, margin: 0 }}>Type a job, a payer or an address above. Its open bills show here.</p> : null}
                {groups.length ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto auto', gap: '0.3rem 0.9rem', alignItems: 'baseline', fontSize: '0.8125rem' }}>
                    <span />
                    <span style={{ ...small, ...num }}>{HELD_CHECK_WORDS.open}</span>
                    <span style={{ ...small, ...num }}>{HELD_CHECK_WORDS.holds}</span>
                    {groups.map((g) => (
                      <div key={g.jobId} data-hold-check-job={g.jobId} style={{ display: 'contents' }}>
                        <span style={{ gridColumn: '1 / -1', fontWeight: 600, marginTop: '0.35rem', display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.5rem', alignItems: 'center' }}>
                          {g.label}
                          {g.liened ? <span style={chip}>lien on record</span> : null}
                        </span>
                        {g.bills.map((b) => {
                          const holds = draft[b.invoiceId] ?? 0
                          return (
                            <div key={b.invoiceId} data-hold-check-bill={b.invoiceId} style={{ display: 'contents' }}>
                              <span>Bill sent {b.sentYmd ? formatYmdMonthDay(b.sentYmd) : 'with no day'}</span>
                              <span style={num}>
                                <Money amount={b.open} />
                              </span>
                              <span style={num}>
                                <ChangeableValue
                                  text={moneyWords(holds)}
                                  label={`what this check holds for the bill sent ${b.sentYmd ? formatYmdMonthDay(b.sentYmd) : 'with no day'} on ${g.label}`}
                                  type="number"
                                  value={String(holds)}
                                  min="0"
                                  max={String(b.open)}
                                  fills={[{ label: 'All it has open', value: String(b.open) }, { label: 'Nothing', value: '0' }]}
                                  onKeep={(value) => setDraft((d) => ({ ...d, [b.invoiceId]: Math.round((Number(value) || 0) * 100) / 100 }))}
                                />
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '0.3rem 0.9rem', alignItems: 'baseline', fontSize: '0.8125rem' }}>
                {target.lines.map((l) => (
                  <div key={l.id} data-hold-check-line={l.id} style={{ display: 'contents' }}>
                    <span>
                      {jobLabel[l.job_id] ?? 'A job'}
                      {l.counted_at ? <span style={small}> · counted</span> : null}
                      {!l.counted_at && l.left_reason ? <span style={{ ...small, color: 'var(--text-amber-800)' }}> · {l.left_reason}</span> : null}
                    </span>
                    <span style={num}>
                      <Money amount={Number(l.amount) || 0} />
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div data-hold-check-totals style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: '0.75rem', paddingTop: '0.6rem', borderTop: '1px solid var(--border)' }}>
              {(
                [
                  [HELD_CHECK_WORDS.totalCheck, totals.check],
                  [HELD_CHECK_WORDS.totalHeld, totals.held],
                  [HELD_CHECK_WORDS.totalLeft, totals.left],
                ] as const
              ).map(([label, amount]) => (
                <div key={label} style={{ minWidth: 0 }}>
                  <div style={small}>{label}</div>
                  <WorkedOutValue tone={label === HELD_CHECK_WORDS.totalLeft && amount < 0 ? 'red' : undefined}>
                    <Money amount={amount} />
                  </WorkedOutValue>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem 0.9rem', alignItems: 'center', marginTop: '0.75rem' }}>
              {target.kind === 'new' ? (
                <>
                  <span data-hold-check-foot style={{ ...small, flex: '1 1 14rem', minWidth: 0 }}>
                    {problem && placed.size > 0 ? <span style={{ color: 'var(--text-red-700)' }}>{problem}. </span> : null}
                    <ValueSentence text={holdFootWords(target.check)} />
                  </span>
                  <button
                    type="button"
                    data-hold-check-hold
                    disabled={busy || problem != null}
                    title={problem ?? undefined}
                    onClick={() => void onHold(target.check, draftLines)}
                    style={{ ...press, ...tall, ...(busy || problem != null ? { background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' } : {}) }}
                  >
                    {holdLabel(placed.size)}
                  </button>
                </>
              ) : (
                <>
                  <span style={{ ...small, flex: '1 1 14rem', minWidth: 0 }}>{liveHold ? 'Nothing is counted while the check is held. Letting it go undoes nothing.' : `This hold has ended. It was held ${dayWords(calendarYmdInAppTzFromIso(target.hold.held_at))}.`}</span>
                  {liveHold ? (
                    <button type="button" data-hold-check-let-go disabled={busy} onClick={() => void onLetGo(target.hold)} style={{ ...plainPress, ...tall }}>
                      {HELD_CHECK_WORDS.letGo}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
