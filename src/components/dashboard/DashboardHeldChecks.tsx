import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { MoneyText } from '../Money'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import type { UserRole } from '../../hooks/useAuth'
import { useIsMobile } from '../../hooks/useIsMobile'
import { isOfficeRole } from '../../lib/doorRoles'
import {
  HELD_CHECK_WORDS,
  checkAtBankWords,
  heldCheckFitWords,
  heldCheckName,
  heldChecksView,
  holdFitLabel,
  type HeldCheckLine,
  type HeldCheckOffer,
  type HeldCheckSaid,
} from '../../lib/jobs/heldCheck'
import type { holdCheckForBills, letHeldCheckGo, pairHeldCheck } from '../../lib/jobs/heldCheckIo'
import type { HeldCheckReader } from '../../lib/jobs/heldChecksShared'
import { useHeldCheckFacts } from '../../hooks/useHeldCheckFacts'
import { useHeldCheckPresses } from './useHeldCheckPresses'

/**
 * The Dashboard's held checks (punch list #437, piece 3): the door to a hold is the bank's own row.
 *
 * A check that reaches the bank is said here the day it is deposited, with what it fits, and one press holds it
 * for those bills. Nobody types the check. After that the card is quiet while the check waits, and speaks again
 * when the bank answers: it cleared and is counted, it is late, the bank could not read it, or it came back.
 *
 * It draws nothing with no check to hold and nothing to say, and nothing for anyone but the office's four, the
 * ones the database lets hold a check. The rule is `heldCheck.ts`; the reads and presses are `heldCheckIo.ts`.
 *
 * It sits inside Money in's open bar, and Needs you carries the same checks as one line, the person's pick of
 * 2026-12-05: two doors to the same thing. Both read through `useHeldCheckFacts` and press through
 * `useHeldCheckPresses`, so the doors cannot disagree. Needs you's line opens this card in `HeldChecksWindow`,
 * where the window is the frame: there the card draws `bare`, with no border, no padding and no label of its own.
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
// In the window Needs you opens, the window is the frame and its heading the label: the checks sit straight in it.
const bareCard: CSSProperties = { margin: 0, display: 'grid', gap: '0.75rem' }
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
  /** Drawn inside another card, Money in's open bar: no margin of its own under it. */
  inside?: boolean
  /** Drawn in a window that carries the card's name: no border, no padding and no label of its own. */
  bare?: boolean
}

/** The card itself, with nothing read and nothing written: what it is handed, drawn. */
export function HeldChecksView({ offers, said, todayYmd, busyId = null, onHoldFit, onOpenHold, onPair, onOpenSaid, onLetGo, onCase, onRelease, inside = false, bare = false }: HeldChecksViewProps) {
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
            {HELD_CHECK_WORDS.release}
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
            {HELD_CHECK_WORDS.seeHold}
          </button>
        )
      default:
        return null
    }
  }
  return (
    <section data-held-checks={bare ? 'bare' : 'card'} aria-label="Checks at the bank" style={bare ? bareCard : inside ? { ...card, margin: 0 } : card}>
      {bare ? null : <h3 style={title}>{HELD_CHECK_WORDS.cardTitle}</h3>}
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
                    {HELD_CHECK_WORDS.seeBills}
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
  /** Drawn inside another card, Money in's open bar: no margin of its own under it. */
  inside?: boolean
  /** Drawn in the window Needs you opens, which is the frame: no border, no padding and no label of its own. */
  bare?: boolean
  read?: HeldCheckReader
  hold?: typeof holdCheckForBills
  letGo?: typeof letHeldCheckGo
  pair?: typeof pairHeldCheck
}

export default function DashboardHeldChecks({ todayYmd, role, onOpenCase, onOpenPayoffs, onChanged, inside = false, bare = false, read, hold, letGo, pair }: DashboardHeldChecksProps) {
  const office = isOfficeRole(role)
  const { facts, failure, retry } = useHeldCheckFacts(todayYmd, office, read)
  const presses = useHeldCheckPresses({ facts, onChanged, hold, letGo, pair })
  const view = useMemo(() => (facts ? heldChecksView(facts) : { offers: [], said: [] }), [facts])

  if (!office) return null
  if (failure) {
    return (
      <div role="alert" data-held-checks-failure style={{ ...card, ...(inside || bare ? { margin: 0 } : {}), borderColor: 'var(--text-red-700)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem 0.75rem', fontSize: '0.8125rem' }}>
        <span style={{ flex: '1 1 16rem', color: 'var(--text-red-700)' }}>{failure}</span>
        <button type="button" onClick={retry} style={{ ...plainPressBase, minHeight: 44 }}>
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
        busyId={presses.busyId}
        inside={inside}
        bare={bare}
        onHoldFit={presses.holdFit}
        onOpenHold={presses.openHold}
        onPair={presses.pairOffer}
        onOpenSaid={presses.openSaid}
        onLetGo={presses.letGoSaid}
        onCase={onOpenCase ? (s) => (s.hold.mercury_transaction_id ? onOpenCase(s.hold.mercury_transaction_id) : undefined) : undefined}
        onRelease={onOpenPayoffs}
      />
      {presses.window}
    </>
  )
}
