import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { SEND_PROOF_WORDS as S, type ProofContact, nobodyToSendWords, noAddressWords, proofContacts, sendProofConfirm, sentProofWords } from '../../lib/addresses/siteProofSend'
import { readClientPeople, sendProofToClient } from '../../lib/addresses/siteProofSendIo'
import type { ProofPacket } from '../../lib/addresses/siteProofPdf'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { formatErrorMessage } from '../../utils/errorHandling'
import OfflineRetryPanel from '../OfflineRetryPanel'

/**
 * **Send to the client**, under the packet window's presses (punch list #439, piece 5, the owner's pick of 2026-11-30:
 * a contact picked from the customer's record, shown in a confirm before it goes).
 *
 * Two steps, in place, so the packet stays on the screen behind them. First **Who gets it?**: the people on file at
 * the site's client who have an email. No address is typed here. Then the confirm: who gets it and at which address,
 * what the PDF holds, and that an email cannot be taken back. Its press names the act and the person. Nothing is read
 * of the papers and nothing is made until that press: the packet is then built as **Download** builds it and handed
 * to `send-site-proof-email`, which reads the address from the record again.
 *
 * A send that fails says why and leaves the confirm up, to press again. A read that fails offers Retry.
 */

const muted: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }
const strong: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-strong)', margin: 0, overflowWrap: 'anywhere' }
const plainPress: CSSProperties = { minHeight: 44, padding: '0.5rem 0.9rem', fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600, borderRadius: 7, cursor: 'pointer', border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)' }
const bluePress: CSSProperties = { ...plainPress, border: '1px solid #2563eb', background: '#2563eb', color: '#fff' }
const deadPress: CSSProperties = { ...plainPress, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, border: '1px solid var(--border-strong)', cursor: 'wait' }
const personRow: CSSProperties = { display: 'block', width: '100%', minHeight: 44, padding: '0.45rem 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text-strong)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600, textAlign: 'left', boxSizing: 'border-box' }

export type SiteProofSendIo = { readPeople: typeof readClientPeople; send: typeof sendProofToClient }
const liveIo: SiteProofSendIo = { readPeople: readClientPeople, send: sendProofToClient }

export function SiteProofSend({
  customerId,
  clientName,
  siteName,
  developmentId,
  signed,
  title,
  fileName,
  makePacket,
  onClose,
  io = liveIo,
}: {
  /** The site's client, or null when the page knows none. */
  customerId: string | null
  clientName?: string | null
  siteName?: string | null
  /** The development the site is, for the kept copy. Null for a lone job's address. */
  developmentId: string | null
  /** How many companies signed: what the confirm says the PDF holds. */
  signed: number
  /** What the kept copy says about itself. */
  title: string
  fileName: string
  /** Builds the packet as Download builds it. */
  makePacket: () => Promise<ProofPacket>
  onClose: () => void
  io?: SiteProofSendIo
}) {
  const [people, setPeople] = useState<Awaited<ReturnType<typeof readClientPeople>> | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [picked, setPicked] = useState<ProofContact | null>(null)
  const [busy, setBusy] = useState<null | 'making' | 'sending'>(null)
  const [why, setWhy] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)

  useEffect(() => {
    if (!customerId) return
    let live = true
    setFailure(null)
    io.readPeople(customerId).then(
      (rows) => live && setPeople(rows),
      (e: unknown) => live && setFailure(recoveryFailureFromError(e, 'Who is on file at the client did not read.')),
    )
    return () => {
      live = false
    }
  }, [customerId, attempt, io])

  const { contacts, noAddress } = useMemo(() => proofContacts(people ?? []), [people])
  const confirm = picked ? sendProofConfirm({ contact: picked, siteName, signed }) : null

  const send = async () => {
    if (!picked || busy) return
    setWhy(null)
    setBusy('making')
    try {
      const packet = await makePacket()
      setBusy('sending')
      const went = await io.send({ contactId: picked.id, developmentId, siteName: siteName ?? null, title, fileName, signedCopies: packet.attached, blob: packet.blob })
      setSent(sentProofWords({ toName: went.toName || picked.name, to: went.to || picked.email, attached: packet.attached, held: packet.held }))
    } catch (e) {
      setWhy(formatErrorMessage(e, 'The packet was not sent.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div role="group" aria-label="Send to the client" data-testid="site-proof-send" style={{ flexBasis: '100%', display: 'grid', gap: 8, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
      {sent ? (
        <>
          <p role="status" style={muted} data-testid="site-proof-send-outcome">
            {sent}
          </p>
          <div>
            <button type="button" style={plainPress} onClick={onClose}>
              Done
            </button>
          </div>
        </>
      ) : !customerId ? (
        <>
          <p style={muted}>{S.noClient}</p>
          <div>
            <button type="button" style={plainPress} onClick={onClose}>
              {S.cancel}
            </button>
          </div>
        </>
      ) : confirm && picked ? (
        <>
          {confirm.lines.map((line) => (
            <p key={line} style={strong} data-testid="site-proof-send-confirm">
              {line}
            </p>
          ))}
          {why ? (
            <p role="alert" style={{ ...muted, color: 'var(--text-red-700)' }} data-testid="site-proof-send-why">
              {why}
            </p>
          ) : null}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={busy ? deadPress : bluePress} disabled={busy != null} onClick={() => void send()}>
              {busy === 'making' ? S.making : busy === 'sending' ? S.sending : confirm.confirmLabel}
            </button>
            <button
              type="button"
              style={plainPress}
              disabled={busy != null}
              onClick={() => {
                setWhy(null)
                setPicked(null)
              }}
            >
              {S.back}
            </button>
            <button type="button" style={plainPress} disabled={busy != null} onClick={onClose}>
              {S.cancel}
            </button>
          </div>
        </>
      ) : (
        <>
          <b style={{ fontSize: '0.8125rem' }}>{S.who}</b>
          {failure ? <OfflineRetryPanel failure={failure} onRetry={() => setAttempt((n) => n + 1)} surface="site-proof-send" idempotent /> : null}
          {!failure && people == null ? <p style={muted}>{S.reading}</p> : null}
          {people != null && contacts.length === 0 ? (
            <p style={muted} data-testid="site-proof-send-nobody">
              {nobodyToSendWords(clientName, noAddress)}
            </p>
          ) : null}
          {contacts.map((c) => (
            <button key={c.id} type="button" style={personRow} onClick={() => setPicked(c)} data-testid="site-proof-send-person">
              {c.name}
              <span style={{ display: 'block', fontWeight: 400, color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{c.email}</span>
            </button>
          ))}
          {contacts.length > 0 && noAddress > 0 ? <p style={muted}>{noAddressWords(noAddress)}</p> : null}
          <div>
            <button type="button" style={plainPress} onClick={onClose}>
              {S.cancel}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export default SiteProofSend
