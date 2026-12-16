import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ChangeableValue, ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import {
  COPY_RESEND_REFUSALS,
  SIGNED_COPY_EMAIL_WORDS as W,
  copyEmailStart,
  copyEmailedWords,
  copyLastSentWords,
  copyMobileWords,
  copyResendAddress,
  paperTakesCopyEmail,
  seesSignedCopyEmail,
  type SignedCopyFacts,
} from '../../lib/contracts/signedCopyEmail'
import { emailSignedCopy, readSignedCopyFacts } from '../../lib/contracts/signedCopyEmailIo'

/** The read and the send, handed in so a test draws the press with no network. */
export interface SignedCopyEmailIo {
  read: (documentId: string) => Promise<SignedCopyFacts | null>
  send: (documentId: string, to: string) => Promise<{ to: string; sentAt: string }>
}

const liveIo: SignedCopyEmailIo = { read: readSignedCopyFacts, send: emailSignedCopy }

const note: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-700)' }
const wrong: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-red-700)' }

/**
 * **Email the signed copy…** on a signed paper's record (punch list #458, call 15). The press opens three values on
 * their own lines: the address the copy goes to, opening on the one the paper kept and changed in place; the mobile a
 * walk-up gave, when they gave one; and when a copy last went. **Email the copy** sends the same PDF the signature
 * sends. Only the four roles that send a paper see it, and only on a signed agreement.
 */
export function SignedCopyEmailPress({ documentId, pressStyle, io = liveIo }: { documentId: string; pressStyle?: CSSProperties; io?: SignedCopyEmailIo }) {
  const { role, readOnly } = useAuth()
  const sees = seesSignedCopyEmail(role, readOnly)
  const [facts, setFacts] = useState<SignedCopyFacts | null>(null)
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  /** The press that opens the part, and whether the cursor is owed back to it. */
  const pressRef = useRef<HTMLButtonElement>(null)
  const cursorBack = useRef(false)

  useEffect(() => {
    if (!sees) return
    let alive = true
    setFacts(null)
    setOpen(false)
    setSaid(null)
    setFailed(null)
    void io
      .read(documentId)
      .then((read) => {
        if (!alive) return
        setFacts(read)
        setTo(copyEmailStart(read))
      })
      // The press is an extra on the record: a read that fails draws no press, and the record stands.
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [documentId, io, sees])

  /**
   * **Close** closes the part, and the press that was pressed is gone with it. The cursor fell to the page behind
   * (finding 790, punch list #482). It goes back to the press that opened the part, as soon as that press is drawn
   * again. The first draw, and a record that changes its paper, take no cursor.
   */
  useEffect(() => {
    if (open || !cursorBack.current) return
    cursorBack.current = false
    pressRef.current?.focus()
  }, [open])

  if (!sees || !paperTakesCopyEmail(facts)) return null

  async function send() {
    const address = copyResendAddress(to)
    if (!address) {
      setFailed(COPY_RESEND_REFUSALS.address)
      return
    }
    setBusy(true)
    setFailed(null)
    setSaid(null)
    try {
      const sent = await io.send(documentId, address)
      setFacts((f) => (f ? { ...f, sentAt: sent.sentAt } : f))
      setSaid(copyEmailedWords(sent.to))
    } catch (e) {
      setFailed(formatErrorMessage(e, COPY_RESEND_REFUSALS.failed))
    } finally {
      setBusy(false)
    }
  }

  const mobile = copyMobileWords(facts?.mobile)
  const press: CSSProperties = { padding: '0.35rem 0.8rem', fontWeight: 600, fontSize: '0.8125rem', ...pressStyle }

  if (!open) {
    return (
      <div style={{ marginBottom: '0.75rem' }} data-testid="signed-copy-email">
        <button type="button" ref={pressRef} onClick={() => setOpen(true)} style={press}>
          {W.press}
        </button>
      </div>
    )
  }

  return (
    <section aria-label={W.heading} data-testid="signed-copy-email" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.75rem 0.9rem', background: 'var(--bg-subtle)', marginBottom: '0.75rem', display: 'grid', gap: '0.6rem' }}>
      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{W.heading}</div>
      <ValueLines>
        <ValueLine label={W.to}>
          <ChangeableValue
            text={to || W.noAddress}
            label={W.toField}
            type="text"
            value={to}
            hint={W.toHint}
            startOpen={to === ''}
            check={(draft) => (copyResendAddress(draft) ? null : COPY_RESEND_REFUSALS.address)}
            onKeep={(v) => {
              setTo(copyResendAddress(v) ?? '')
              setFailed(null)
              setSaid(null)
            }}
          />
        </ValueLine>
        {mobile ? (
          <ValueLine label={W.mobile}>
            <WorkedOutValue>{mobile}</WorkedOutValue>
          </ValueLine>
        ) : null}
        <ValueLine label={W.last}>
          <WorkedOutValue>{copyLastSentWords(facts?.sentAt)}</WorkedOutValue>
        </ValueLine>
      </ValueLines>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" onClick={() => void send()} disabled={busy} style={press}>
          {busy ? W.sending : W.send}
        </button>
        <button
          type="button"
          onClick={() => {
            cursorBack.current = true
            setOpen(false)
          }}
          disabled={busy}
          style={{ ...press, fontWeight: 400 }}
        >
          {W.cancel}
        </button>
      </div>
      {said ? (
        <p role="status" style={note} data-testid="signed-copy-email-said">
          {said}
        </p>
      ) : null}
      {failed ? (
        <p role="alert" style={wrong} data-testid="signed-copy-email-failed">
          {failed}
        </p>
      ) : null}
    </section>
  )
}
