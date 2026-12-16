import type { CSSProperties } from 'react'
import { LockMark } from './SignerPagePieces'
import { SIGNER_BOX, SIGNER_FIELD, SIGNER_HINT } from './signerFieldStyles'
import { codeBoxIsMarked, type CodePageWords, type CodeReach, type WalkUpBox } from '../../lib/contracts/signingCodePage'

/**
 * *Where should your signed copy go?*: the one question with its Email or Mobile switch, the one box under it, and
 * the line beside the lock that says what the answer is used for (punch list #471, step 3).
 *
 * The signing page draws it after the paper is read, for a paper off a signing code. The code's own page drew it
 * before v2.9176 and keeps it for one case: a function older than the page still asks there. Both draw this, so the
 * question reads the same wherever it is asked.
 *
 * What was typed in the box not shown is kept, and is not sent. A refusal marks its box in red with its own line, and
 * the pair's refusal, *give one of the two*, marks whichever box shows. Each box has a label of its own, tied by id
 * (finding 721). The question and its two presses are centred in the block; a box's label stays at the left, over its
 * box (v2.9539).
 */

/** One side of the Email or Mobile switch. */
const side = (on: boolean): CSSProperties => ({ minHeight: 44, padding: '0 0.75rem', border: on ? '1px solid #2563eb' : '1px solid var(--border-strong)', borderRadius: 8, background: on ? '#2563eb' : 'var(--surface)', color: on ? 'white' : 'var(--text-700)', fontFamily: 'inherit', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' })
const wrong: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-red-700)' }
const boxWrong: CSSProperties = { ...SIGNER_BOX, border: '2px solid var(--text-red-700)' }

/** The ids of what says more about a box, for `aria-describedby`: the ones that are drawn, in reading order. */
const described = (...ids: Array<string | null>): string | undefined => ids.filter(Boolean).join(' ') || undefined

export interface SignerReachBoxProps {
  /** The start of every id in the box, the page's own. */
  ids: string
  words: Pick<CodePageWords, 'copyAsk' | 'byEmail' | 'byMobile' | 'email' | 'mobile' | 'mobileHint' | 'lock' | 'box'>
  /** Which of the two the one box asks for. */
  reach: CodeReach
  onReach: (way: CodeReach) => void
  email: string
  mobile: string
  onTyped: (box: 'email' | 'mobile', value: string) => void
  /** The box a refusal is about, or null. */
  marked: WalkUpBox | null
  /** A box's `autocomplete` for a kind: the page says `off` on our own device, handed from one person to the next. */
  fill?: (kind: string) => string
  disabled?: boolean
}

export function SignerReachBox({ ids, words, reach, onReach, email, mobile, onTyped, marked, fill = (kind) => kind, disabled = false }: SignerReachBoxProps) {
  const reachMarked = codeBoxIsMarked(marked, reach)
  return (
    <div style={{ display: 'grid', gap: '0.4rem', textAlign: 'left' }} data-testid="signer-reach-box">
      {/* The question over its two presses, each centred in the block as the form's heading and Type and Draw are (v2.9539). */}
      <div data-testid="signer-reach-ask" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span id={`${ids}-copy-ask`} style={{ flex: '0 0 100%', textAlign: 'center', fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-strong)' }}>
          {words.copyAsk}
        </span>
        <div role="radiogroup" aria-labelledby={`${ids}-copy-ask`} data-testid="signing-code-reach" style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '0.35rem' }}>
          {(['email', 'mobile'] as const).map((way) => (
            <button key={way} type="button" role="radio" aria-checked={reach === way} disabled={disabled} style={side(reach === way)} onClick={() => onReach(way)}>
              {way === 'email' ? words.byEmail : words.byMobile}
            </button>
          ))}
        </div>
      </div>
      {reach === 'email' ? (
        <div style={SIGNER_FIELD}>
          <label htmlFor={`${ids}-email`}>{words.email}</label>
          <input id={`${ids}-email`} value={email} onChange={(e) => onTyped('email', e.target.value)} type="email" inputMode="email" autoComplete={fill('email')} autoCapitalize="none" maxLength={320} disabled={disabled} aria-invalid={reachMarked} aria-describedby={described(marked === 'email' ? `${ids}-email-wrong` : null, marked === 'reach' ? `${ids}-reach-wrong` : null, `${ids}-lock`)} style={reachMarked ? boxWrong : SIGNER_BOX} />
          {marked === 'email' ? (
            <span id={`${ids}-email-wrong`} role="alert" style={wrong}>
              {words.box.email}
            </span>
          ) : null}
        </div>
      ) : (
        <div style={SIGNER_FIELD}>
          <label htmlFor={`${ids}-mobile`}>{words.mobile}</label>
          <input id={`${ids}-mobile`} value={mobile} onChange={(e) => onTyped('mobile', e.target.value)} type="tel" inputMode="tel" autoComplete={fill('tel')} maxLength={40} disabled={disabled} aria-invalid={reachMarked} aria-describedby={described(marked === 'mobile' ? `${ids}-mobile-wrong` : null, marked === 'reach' ? `${ids}-reach-wrong` : null, `${ids}-mobile-hint`, `${ids}-lock`)} style={reachMarked ? boxWrong : SIGNER_BOX} />
          {marked === 'mobile' ? (
            <span id={`${ids}-mobile-wrong`} role="alert" style={wrong}>
              {words.box.mobile}
            </span>
          ) : null}
          <span id={`${ids}-mobile-hint`} style={SIGNER_HINT}>
            {words.mobileHint}
          </span>
        </div>
      )}
      {marked === 'reach' ? (
        <span id={`${ids}-reach-wrong`} role="alert" style={wrong}>
          {words.box.reach}
        </span>
      ) : null}
      <p id={`${ids}-lock`} data-testid="signing-code-lock" style={{ ...SIGNER_HINT, display: 'flex', alignItems: 'flex-start', gap: '0.35rem' }}>
        <LockMark />
        <span>{words.lock}</span>
      </p>
    </div>
  )
}
