import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { MoneyText } from '../Money'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { useToastContext } from '../../contexts/ToastContext'
import type { UserRole } from '../../hooks/useAuth'
import { useIsMobile } from '../../hooks/useIsMobile'
import { isOfficeRole } from '../../lib/doorRoles'
import type { BankCheck } from '../../lib/jobs/checkCleared'
import {
  HELD_CHECK_WORDS,
  checkAtBankWords,
  heldCheckFitWords,
  heldCheckName,
  heldChecksView,
  holdDraftFromFit,
  holdFitLabel,
  type HeldCheckFacts,
  type HeldCheckLine,
  type HeldCheckOffer,
  type HeldCheckRow,
  type HeldCheckSaid,
  type HoldDraftLine,
} from '../../lib/jobs/heldCheck'
import { holdCheckForBills, letHeldCheckGo, pairHeldCheck, readHeldCheckFacts } from '../../lib/jobs/heldCheckIo'
import { formatErrorMessage } from '../../utils/errorHandling'
import HoldCheckWindow, { type HoldCheckWindowTarget } from './HoldCheckWindow'

/**
 * The Dashboard's held checks (punch list #437, piece 3): the door to a hold is the bank's own row.
 *
 * A check that reaches the bank is said here the day it is deposited, with what it fits, and one press holds it
 * for those bills. Nobody types the check. After that the card is quiet while the check waits, and speaks again
 * when the bank answers: it cleared and is counted, it is late, the bank could not read it, or it came back.
 *
 * It draws nothing with no check to hold and nothing to say, and nothing for anyone but the office's four, the
 * ones the database lets hold a check. The rule is `heldCheck.ts`; the reads and presses are `heldCheckIo.ts`.
 */

const VALUES = {
  money: (t: string) => (
    <WorkedOutValue>
      <MoneyText text={t} bare />
    </WorkedOutValue>
  ),
}

const TONE: Record<HeldCheckLine['tone'], CSSProperties> = {
  amber: { borderColor: 'var(--border-amber)', background: 'var(--bg-amber-tint)' },
  red: { borderColor: 'var(--border-red)', background: 'var(--bg-red-tint)' },
  green: { borderColor: 'var(--border-green)', background: 'var(--bg-green-tint)' },
  blue: { borderColor: 'var(--border-blue)', background: 'var(--bg-blue-tint)' },
}

const card: CSSProperties = { border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', padding: '0.75rem 0.9rem', margin: '0 0 1rem', display: 'grid', gap: '0.6rem' }
const title: CSSProperties = { margin: 0, fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const strip: CSSProperties = { border: '1px solid var(--border)', borderRadius: 8, padding: '0.55rem 0.75rem', fontSize: '0.875rem', lineHeight: 1.5 }
const foot: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem 0.9rem', marginTop: '0.5rem' }
const say: CSSProperties = { flex: '1 1 14rem', minWidth: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }
const pressBase: CSSProperties = { padding: '0.45rem 0.95rem', minHeight: 36, fontSize: '0.875rem', fontFamily: 'inherit', fontWeight: 600, borderRadius: 6, border: '1px solid transparent', background: '#2563eb', color: '#ffffff', cursor: 'pointer' }
const plainPressBase: CSSProperties = { ...pressBase, background: 'var(--surface)', color: 'var(--text-700)', border: '1px solid var(--border-strong)' }
const linkPressBase: CSSProperties = { border: 'none', background: 'none', padding: '0.3rem 0', margin: 0, fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer' }


export type HeldChecksViewProps = {
  offers: ReadonlyArray<HeldCheckOffer>
  said: ReadonlyArray<HeldCheckSaid>
  todayYmd: string
  /** The id of the check or hold a press is working on. Its presses are dead meanwhile. */
  busyId?: string | null
  onHoldFit: (offer: HeldCheckOffer) => void
  onOpenHold: (offer: HeldCheckOffer) => void
  onPair: (offer: HeldCheckOffer) => void
  onOpenSaid: (said: HeldCheckSaid) => void
  onLetGo: (said: HeldCheckSaid) => void
  onCase?: (said: HeldCheckSaid) => void
  onRelease?: () => void
}

/** The card itself, with nothing read and nothing written: what it is handed, drawn. */
export function HeldChecksView({ offers, said, todayYmd, busyId = null, onHoldFit, onOpenHold, onPair, onOpenSaid, onLetGo, onCase, onRelease }: HeldChecksViewProps) {
  // A thumb's height on a phone, for every press of the card.
  const isPhone = useIsMobile()
  const press: CSSProperties = isPhone ? { ...pressBase, minHeight: 44 } : pressBase
  const plainPress: CSSProperties = isPhone ? { ...plainPressBase, minHeight: 44 } : plainPressBase
  const linkPress: CSSProperties = isPhone ? { ...linkPressBase, minHeight: 44 } : linkPressBase
  if (offers.length === 0 && said.length === 0) return null
  const pressOf = (s: HeldCheckSaid): ReactNode => {
    const dead = busyId === s.hold.id
    switch (s.line.press) {
      case 'release':
        return onRelease ? (
          <button type="button" data-held-check-release onClick={onRelease} style={{ ...press, background: '#15803d' }}>
            Release the liens ›
          </button>
        ) : null
      case 'let_go':
        return (
          <button type="button" data-held-check-let-go disabled={dead} onClick={() => onLetGo(s)} style={plainPress}>
            {HELD_CHECK_WORDS.letGo}
          </button>
        )
      case 'case':
        return onCase ? (
          <button type="button" data-held-check-case onClick={() => onCase(s)} style={plainPress}>
            {HELD_CHECK_WORDS.openCase}
          </button>
        ) : null
      case 'open':
        return (
          <button type="button" data-held-check-open onClick={() => onOpenSaid(s)} style={plainPress}>
            See the hold ›
          </button>
        )
      default:
        return null
    }
  }
  return (
    <section data-held-checks aria-label="Checks at the bank" style={card}>
      <h3 style={title}>Checks</h3>
      {said.map((s) => (
        <div key={s.hold.id} data-held-check-said={s.standing.state} style={{ ...strip, ...TONE[s.line.tone] }}>
          <div>
            <b>
              <ValueSentence text={s.line.head} values={VALUES} />
            </b>{' '}
            <ValueSentence text={s.line.say} values={VALUES} />
          </div>
          <div style={foot}>
            <span style={say}>{s.line.foot ? <ValueSentence text={s.line.foot} values={VALUES} /> : null}</span>
            {pressOf(s)}
          </div>
        </div>
      ))}
      {offers.map((o) => {
        const dead = busyId === o.check.id
        const n = o.fit.fit?.bills.length ?? 0
        return (
          <div key={o.check.id} data-held-check-offer={o.check.id} style={{ ...strip, ...TONE.amber }}>
            <div>
              <b>{HELD_CHECK_WORDS.atBank}</b> <ValueSentence text={checkAtBankWords(o.check, o.payerName, todayYmd)} values={VALUES} />
            </div>
            <div data-held-check-fit>
              {o.drawerHold ? (
                <>
                  It is <WorkedOutValue>{heldCheckName(o.drawerHold)}</WorkedOutValue>, held in the drawer for its bills.
                </>
              ) : (
                <ValueSentence text={heldCheckFitWords(o.fit)} values={VALUES} />
              )}
            </div>
            <div style={foot}>
              <span style={{ ...say, display: 'flex', flexWrap: 'wrap', gap: '0 1rem' }}>
                {o.fit.fit && !o.drawerHold ? (
                  <button type="button" data-held-check-else onClick={() => onOpenHold({ ...o, fit: { fit: null, ways: o.fit.ways } })} style={linkPress}>
                    {HELD_CHECK_WORDS.somethingElse}
                  </button>
                ) : null}
              </span>
              {o.drawerHold ? (
                <button type="button" data-held-check-pair disabled={dead} onClick={() => onPair(o)} style={press}>
                  {HELD_CHECK_WORDS.pair}
                </button>
              ) : o.fit.fit ? (
                <>
                  <button type="button" data-held-check-see onClick={() => onOpenHold(o)} style={plainPress}>
                    See its bills ›
                  </button>
                  <button type="button" data-held-check-hold disabled={dead} onClick={() => onHoldFit(o)} style={press}>
                    {holdFitLabel(n)}
                  </button>
                </>
              ) : (
                <button type="button" data-held-check-choose onClick={() => onOpenHold(o)} style={press}>
                  {HELD_CHECK_WORDS.choose}
                </button>
              )}
            </div>
          </div>
        )
      })}
    </section>
  )
}

export type DashboardHeldChecksProps = {
  todayYmd: string
  role: UserRole | string | null
  /** Opens the returned-check case of a deposit, in Accounts Receivable. */
  onOpenCase?: (mercuryTransactionId: string) => void
  /** Opens the Lien desk's Payoffs. */
  onOpenPayoffs?: () => void
  /** Told after a hold is made, ended or paired, so a screen that counts bills can read again. */
  onChanged?: () => void
  read?: typeof readHeldCheckFacts
  hold?: typeof holdCheckForBills
  letGo?: typeof letHeldCheckGo
  pair?: typeof pairHeldCheck
}

export default function DashboardHeldChecks({ todayYmd, role, onOpenCase, onOpenPayoffs, onChanged, read = readHeldCheckFacts, hold = holdCheckForBills, letGo = letHeldCheckGo, pair = pairHeldCheck }: DashboardHeldChecksProps) {
  const office = isOfficeRole(role)
  const [facts, setFacts] = useState<HeldCheckFacts | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [again, setAgain] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [target, setTarget] = useState<HoldCheckWindowTarget | null>(null)
  const toast = useToastContext()
  const confirm = useConfirmDialog()
  const readRef = useRef(read)
  readRef.current = read

  useEffect(() => {
    if (!office) return
    let live = true
    readRef
      .current(todayYmd)
      .then((f) => {
        if (!live) return
        setFacts(f)
        setFailure(null)
      })
      .catch((e: unknown) => {
        if (live) setFailure(formatErrorMessage(e, HELD_CHECK_WORDS.readFailed))
      })
    return () => {
      live = false
    }
  }, [office, todayYmd, again])

  const view = useMemo(() => (facts ? heldChecksView(facts) : { offers: [], said: [] }), [facts])

  /** One press: its id is busy meanwhile, a failure is said with its reason, and the card reads again after. */
  const act = useCallback(
    async (id: string, run: () => Promise<void>, done: string): Promise<boolean> => {
      setBusyId(id)
      try {
        await run()
        toast?.showToast(done, 'success')
        setAgain((n) => n + 1)
        onChanged?.()
        return true
      } catch (e: unknown) {
        toast?.showToast(formatErrorMessage(e, 'That could not be done.'), 'error')
        return false
      } finally {
        setBusyId(null)
      }
    },
    [toast, onChanged],
  )

  const holdLines = useCallback((check: BankCheck, lines: ReadonlyArray<HoldDraftLine>) => act(check.id, () => hold(check.id, lines), lines.length === 1 ? 'The check is held for its bill.' : `The check is held for its ${lines.length} bills.`), [act, hold])

  const askLetGo = useCallback(
    async (h: HeldCheckRow): Promise<boolean> => {
      if (!(await confirm({ title: HELD_CHECK_WORDS.letGoTitle, message: HELD_CHECK_WORDS.letGoBody, confirmLabel: HELD_CHECK_WORDS.letGoConfirm, cancelIsSafe: true }))) return false
      return act(h.id, () => letGo(h.id), 'The hold has ended.')
    },
    [act, confirm, letGo],
  )

  if (!office) return null
  if (failure) {
    return (
      <div role="alert" data-held-checks-failure style={{ ...card, borderColor: 'var(--text-red-700)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem 0.75rem', fontSize: '0.8125rem' }}>
        <span style={{ flex: '1 1 16rem', color: 'var(--text-red-700)' }}>{failure}</span>
        <button type="button" onClick={() => setAgain((n) => n + 1)} style={{ ...plainPressBase, minHeight: 44 }}>
          Try again
        </button>
      </div>
    )
  }
  if (!facts) return null
  return (
    <>
      <HeldChecksView
        offers={view.offers}
        said={view.said}
        todayYmd={todayYmd}
        busyId={busyId}
        onHoldFit={(o) => void holdLines(o.check, holdDraftFromFit(o.fit.fit))}
        onOpenHold={(o) => setTarget({ kind: 'new', check: o.check, bankPayer: facts.bankPayer[o.check.id] ?? null, fit: o.fit.fit })}
        onPair={(o) => (o.drawerHold ? void act(o.check.id, () => pair(o.drawerHold!.id, o.check.id), 'The check has its deposit.') : undefined)}
        onOpenSaid={(s) => setTarget({ kind: 'held', hold: s.hold, lines: s.lines, standing: s.standing })}
        onLetGo={(s) => void askLetGo(s.hold)}
        onCase={onOpenCase ? (s) => (s.hold.mercury_transaction_id ? onOpenCase(s.hold.mercury_transaction_id) : undefined) : undefined}
        onRelease={onOpenPayoffs}
      />
      {target ? (
        <HoldCheckWindow
          target={target}
          bills={facts.bills}
          jobLabel={facts.jobLabel}
          busy={busyId != null}
          onClose={() => setTarget(null)}
          onHold={async (check, lines) => {
            if (await holdLines(check, lines)) setTarget(null)
          }}
          onLetGo={async (h) => {
            if (await askLetGo(h)) setTarget(null)
          }}
        />
      ) : null}
    </>
  )
}
