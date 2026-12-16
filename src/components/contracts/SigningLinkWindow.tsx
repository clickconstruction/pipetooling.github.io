import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { paperBoxFloor, paperPressFloor } from '../../lib/documents/agreementsPhonePress'
import { readLinkBlankHold, readSigningLinkRow } from '../../lib/contracts/personPaperSendIo'
import {
  SIGNING_LINK_READ_MS,
  SIGNING_LINK_WINDOW_WORDS,
  signingCodeHint,
  signingLinkFootWords,
  signingLinkSettled,
  signingLinkState,
  signingLinkWords,
  type SigningLinkRow,
  type SigningLinkWords,
} from '../../lib/contracts/signingLinkWatch'
import { dropSigningLink, keepSigningLink } from '../../lib/contracts/signingLinkKept'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { SigningLinkCode } from './SigningLinkCode'

/**
 * The signing link, shown (punch list #458, step 1). The office made a link for a paper that waits; this window
 * holds it as a link to copy and as a code to scan, so the person standing there signs on their own phone. The line
 * under the code says where the paper stands, *Waiting*, *Opened* or *Signed by …*, by reading the paper's own row
 * every few seconds while the window shows and the tab is in front. It stops reading once the paper is signed or is
 * no longer out.
 *
 * A press outside the window does not close it: the raw link is kept nowhere, so a slip of the thumb would cost the
 * code, and the only way back is a new link.
 *
 * The link is the one `send-contract-for-signature` just made in link mode: nothing here makes a link, so opening
 * and closing the window ends none. The database keeps only a hash of it. The tab keeps the link itself for its own
 * life (`signingLinkKept.ts`, finding 691), so the paper's line can show the same code again with no new link made;
 * the kept link is dropped once the paper is signed or is no longer out. The opened stamp from before the link is
 * kept beside it, so a link shown again reads *Opened* when the paper was opened on it (finding 709).
 *
 * Once the paper is signed, or is no longer out, the window draws no code and no link (finding 697): there is
 * nothing left to scan, and a link that does not work is not offered to copy.
 */
export type SigningLinkWindowProps = {
  /** The signing link as the function handed it back. */
  url: string
  /** The paper's row, `person_contract_documents.id`. */
  documentId: string
  paperName: string
  /** Who the paper is with, as its line says it. */
  withName: string | null
  /** The opened stamp the row had before this link was made; undefined when it could not be read. */
  before: string | null | undefined
  /** The paper's row as just read, so a link shown again says where the paper stands from its first draw (finding 709). */
  firstRow?: SigningLinkRow | null
  /** The press that makes a new link, named in the window's foot. */
  pressLabel: string
  /** True when the paper was made a moment ago, so no earlier link stopped working (punch list #458, step 3). */
  first?: boolean
  /** True when this is a link the tab kept, shown again: nothing was made (finding 691). */
  again?: boolean
  /** The press on the paper's line that shows this link again, named in the window's foot. Left out where there is none. */
  againLabel?: string | null
  onClose: () => void
  /** Called once when the paper reads signed, so the list behind can read again. */
  onSigned?: () => void
}

const TONE: Record<SigningLinkWords['tone'], CSSProperties> = {
  waiting: { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', border: '1px solid var(--border-amber)' },
  opened: { background: 'var(--bg-blue-tint)', color: 'var(--text-link)', border: '1px solid var(--border-blue)' },
  signed: { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)', border: '1px solid var(--border-green)' },
  gone: { background: 'var(--bg-muted)', color: 'var(--text-muted)', border: '1px solid var(--border)' },
  held: { background: 'var(--bg-red-tint)', color: 'var(--text-red-700)', border: '1px solid var(--border-red)' },
}

const press: CSSProperties = { padding: '0.5rem 0.9rem', border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text-strong)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.9375rem', fontWeight: 600 }

export function SigningLinkWindow({ url, documentId, paperName, withName, before, firstRow, pressLabel, first = false, again = false, againLabel = null, onClose, onSigned }: SigningLinkWindowProps) {
  const narrow = useNarrowViewport640()
  const pressFloor = paperPressFloor(narrow)
  const isTopmost = useModalStackEntry(true)
  const [row, setRow] = useState<SigningLinkRow | null | undefined>(firstRow)
  const [live, setLive] = useState(true)
  const [note, setNote] = useState<string | null>(null)
  // With no stamp from before the link was made, the first read stands in for it.
  const beforeRef = useRef<string | null | undefined>(before)
  const signedTold = useRef(false)
  const [openedAt] = useState(() => Date.now())
  // Why the paper cannot be signed now, when a blank in it has no value (finding 707). It is read when the window
  // opens, each time the opened stamp changes, and on every read while it stands, so it clears once the value is set.
  const [hold, setHold] = useState<string | null>(null)
  const holdRead = useRef<{ stamp: string | null; held: boolean } | null>(null)

  const state = row === undefined ? ({ kind: 'waiting' } as const) : signingLinkState(beforeRef.current, row, hold)
  const settled = signingLinkSettled(state)
  const words = signingLinkWords(state, withName)

  useEffect(() => {
    if (settled) return
    let stopped = false
    let reading = false
    const read = async () => {
      // A tab behind another reads nothing: the line catches up when it is in front again.
      if (stopped || reading || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return
      reading = true
      try {
        const next = await readSigningLinkRow(documentId)
        if (stopped) return
        if (beforeRef.current === undefined) {
          beforeRef.current = next?.signer_last_viewed_at ?? null
          // The stamp the first read stood in for is kept with the link, for the next time it is shown (finding 709).
          if (next?.status === 'sent') keepSigningLink(documentId, url, beforeRef.current)
        }
        setRow(next)
        setLive(true)
        const stamp = next?.signer_last_viewed_at ?? null
        const last = holdRead.current
        if (next?.status === 'sent' && (!last || last.held || last.stamp !== stamp)) {
          // A failed read of the blanks changes nothing: the window never says *not ready* on a guess.
          const why = await readLinkBlankHold(documentId).catch(() => undefined)
          if (stopped) return
          if (why !== undefined) {
            holdRead.current = { stamp, held: why != null }
            setHold(why)
          }
        }
      } catch {
        if (!stopped) setLive(false)
      } finally {
        reading = false
      }
    }
    void read()
    const timer = window.setInterval(() => void read(), SIGNING_LINK_READ_MS)
    const onVisible = () => void read()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [documentId, url, settled])

  useEffect(() => {
    if (state.kind !== 'signed' || signedTold.current) return
    signedTold.current = true
    onSigned?.()
  }, [state.kind, onSigned])

  // The tab keeps the link while the paper is out, so its line can show the same code again (finding 691). A paper
  // that is signed or no longer out has no use for it. The opened stamp from before the link goes with it, so the
  // window that shows it again knows a look at this link from one before it (finding 709).
  useEffect(() => {
    if (settled) dropSigningLink(documentId)
    else keepSigningLink(documentId, url, before)
  }, [documentId, url, settled, before])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopmost()) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isTopmost, onClose])

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setNote(SIGNING_LINK_WINDOW_WORDS.copied)
    } catch {
      setNote(SIGNING_LINK_WINDOW_WORDS.byHand)
    }
  }

  const name = (withName ?? '').trim()
  return (
    <div role="presentation" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 716, padding: 'calc(0.75rem + var(--app-top-chrome, 0px)) 0.75rem 0.75rem' }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signing-link-title"
        data-testid="signing-link-window"
        style={{ background: 'var(--surface)', color: 'var(--text-base)', borderRadius: 10, width: 'min(420px, 100%)', maxHeight: '100%', overflow: 'auto', boxSizing: 'border-box', display: 'grid', gap: '0.75rem', padding: '0.9rem 1rem 1rem', boxShadow: '0 10px 40px rgba(0,0,0,0.2)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <h2 id="signing-link-title" style={{ margin: 0, flex: 1, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-strong)' }}>
            {SIGNING_LINK_WINDOW_WORDS.title}
          </h2>
          <button type="button" aria-label={SIGNING_LINK_WINDOW_WORDS.closeX} onClick={onClose} style={{ border: 'none', background: 'transparent', color: 'var(--text-muted)', fontSize: '1.4rem', lineHeight: 1, cursor: 'pointer', minWidth: 44, minHeight: 44, fontFamily: 'inherit' }}>
            ×
          </button>
        </div>
        <div style={{ display: 'grid', gap: '0.15rem' }}>
          <b style={{ color: 'var(--text-strong)' }}>{paperName}</b>
          {name ? <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>with {name}</span> : null}
        </div>
        {settled ? null : (
          <>
            <div role="note" data-testid="signing-link-made" style={{ padding: '0.5rem 0.7rem', borderRadius: 8, fontSize: '0.8125rem', ...TONE.waiting }}>
              {again ? SIGNING_LINK_WINDOW_WORDS.again : first ? SIGNING_LINK_WINDOW_WORDS.madeFirst : SIGNING_LINK_WINDOW_WORDS.made}
            </div>
            <SigningLinkCode url={url} label={`Signing code for ${paperName}`} />
            <div style={{ textAlign: 'center', fontSize: '0.9375rem' }}>{signingCodeHint(withName)}</div>
          </>
        )}
        <div role="status" aria-live="polite" data-testid="signing-link-state" data-state={state.kind} style={{ display: 'grid', gap: '0.3rem', justifyItems: 'start', padding: '0.6rem 0.75rem', border: '1px solid var(--border)', borderRadius: 8 }}>
          <span style={{ padding: '0.1rem 0.55rem', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, ...TONE[words.tone] }}>{words.chip}</span>
          <span style={{ fontSize: '0.9375rem' }}>
            <ValueSentence text={words.line} />
          </span>
          {!live && !settled ? <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{SIGNING_LINK_WINDOW_WORDS.notLive}</span> : null}
        </div>
        {settled ? null : (
        <input
          readOnly
          aria-label={SIGNING_LINK_WINDOW_WORDS.linkLabel}
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '0.45rem 0.5rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-subtle)', color: 'var(--text-700)', fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: '0.75rem', ...paperBoxFloor(narrow) }}
        />
        )}
        <div style={{ display: 'grid', gap: '0.5rem' }}>
          {settled ? null : (
            <button type="button" onClick={() => void copy()} style={{ ...press, background: '#2563eb', border: '1px solid #2563eb', color: 'white', ...pressFloor }}>
              {SIGNING_LINK_WINDOW_WORDS.copy}
            </button>
          )}
          <button type="button" onClick={onClose} style={{ ...press, ...pressFloor }}>
            {SIGNING_LINK_WINDOW_WORDS.close}
          </button>
        </div>
        {note ? (
          <span role="status" data-testid="signing-link-note" style={{ fontSize: '0.8125rem', color: 'var(--text-700)' }}>
            {note}
          </span>
        ) : null}
        {settled ? null : (
          <span data-testid="signing-link-foot" style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
            <ValueSentence text={signingLinkFootWords(openedAt, pressLabel, againLabel)} />
          </span>
        )}
      </div>
    </div>
  )
}
