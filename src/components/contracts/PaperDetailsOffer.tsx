import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useToastContext } from '../../contexts/ToastContext'
import { batchOutcomeWords } from '../../lib/batchWords'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { canSendPartyPapers } from '../../lib/contracts/partyPapers'
import type { FormSchema, FormValues } from '../../lib/forms/formSchema'
import type { FormDetail } from '../../lib/forms/formDetails'
import { OFFER_NOTHING_NEW, hasOffer, offerBusinessTag, offerHeld, offerHeldWords, offerLead, offerPress, offerRows, offerVerdictWords, offerWrites, type OfferParty, type OfferPick, type OfferRow, type OfferVerdict } from '../../lib/forms/formOffer'
import { readOfferParty, writeOffer, type OfferWriteResult } from '../../lib/forms/formOfferIo'
import { formatErrorMessage } from '../../utils/errorHandling'

/**
 * **Their details and our records** (punch list #452): on a signed form's record, what an outside signer wrote about
 * themselves set beside what the record the paper was sent to holds. A line is new, the same, differs or stays on the
 * paper. One press adds what is new. A line that differs waits for **Keep ours** or **Use theirs**. Nothing is saved
 * before a press, and a write the database refuses is named with its reason while the rest go on.
 *
 * Drawn for the office's four roles, and only for a form that asked the signer about themselves.
 */

const CHIP: Record<OfferVerdict, CSSProperties> = {
  new: { color: 'var(--text-green-700)', background: 'var(--bg-green-tint)', borderColor: 'var(--border-green)' },
  same: { color: 'var(--text-700)', background: 'var(--bg-subtle)', borderColor: 'var(--border)' },
  differs: { color: 'var(--text-amber-800)', background: 'var(--bg-amber-tint)', borderColor: 'var(--border-amber)' },
  stays: { color: 'var(--text-700)', background: 'var(--bg-subtle)', borderColor: 'var(--border)' },
}
const chip: CSSProperties = { fontSize: '0.6875rem', fontWeight: 600, padding: '0.05rem 0.45rem', borderRadius: 999, border: '1px solid', whiteSpace: 'nowrap', justifySelf: 'start' }
const small: CSSProperties = { padding: '0.25rem 0.6rem', fontSize: '0.75rem', fontWeight: 600, border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', cursor: 'pointer', fontFamily: 'inherit', minHeight: 30 }

type OfferProps = { documentId: string; schema: FormSchema; values: FormValues | null; onAddToList?: () => void }

export function PaperDetailsOffer(props: OfferProps) {
  // What the signer said about themselves, with no record yet: enough to know whether the card has anything to say.
  // A form that asked nothing about them draws nothing and reads nothing, not even who is signed in.
  const answered = useMemo(() => offerRows(props.schema, props.values, { business: null, person: null }), [props.schema, props.values])
  return hasOffer(answered) ? <OfferCard {...props} /> : null
}

function OfferCard({ documentId, schema, values, onAddToList }: OfferProps) {
  const { role } = useAuth()
  const { showToast } = useToastContext()
  const [party, setParty] = useState<OfferParty | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  const [picks, setPicks] = useState<Partial<Record<FormDetail, OfferPick>>>({})
  const [busy, setBusy] = useState(false)
  /** The writes of the last press that did not take, with their reasons. They stay until the next press. */
  const [failed, setFailed] = useState<Array<Extract<OfferWriteResult, { ok: false }>>>([])
  const mayWrite = canSendPartyPapers(role)

  const read = useCallback(async () => {
    try {
      setParty(await readOfferParty(documentId))
      setReadError(null)
    } catch (e) {
      setReadError(formatErrorMessage(e, 'Their record did not read.'))
    }
  }, [documentId])

  useEffect(() => {
    if (!mayWrite) return
    setParty(null)
    setPicks({})
    setFailed([])
    void read()
  }, [mayWrite, read])

  const rows = useMemo(() => (party ? offerRows(schema, values, party) : []), [schema, values, party])

  if (!mayWrite) return null

  async function add() {
    const writes = offerWrites(rows, picks)
    if (writes.length === 0 || busy) return
    setBusy(true)
    try {
      const results = await writeOffer(writes)
      const bad = results.filter((r): r is Extract<OfferWriteResult, { ok: false }> => !r.ok)
      setFailed(bad)
      const outcome = batchOutcomeWords({ verb: 'add', past: 'added', done: results.length - bad.length, failed: bad.length, noun: 'detail' })
      showToast(outcome.line, outcome.tone === 'warning' ? 'info' : outcome.tone)
      setPicks({})
      await read()
    } finally {
      setBusy(false)
    }
  }

  return (
    <PaperDetailsOfferView
      party={party}
      rows={rows}
      picks={picks}
      failed={failed}
      busy={busy}
      readError={readError}
      onPick={(key, pick) => setPicks((p) => ({ ...p, [key]: pick }))}
      onAdd={() => void add()}
      onReadAgain={() => void read()}
      onAddToList={onAddToList}
    />
  )
}

/** The card as it is drawn, from what its keeper read and holds. It reads and writes nothing itself. */
export function PaperDetailsOfferView({
  party,
  rows,
  picks,
  failed,
  busy,
  readError,
  onPick,
  onAdd,
  onReadAgain,
  onAddToList,
}: {
  party: OfferParty | null
  rows: ReadonlyArray<OfferRow>
  picks: Readonly<Partial<Record<FormDetail, OfferPick>>>
  failed: ReadonlyArray<Extract<OfferWriteResult, { ok: false }>>
  busy: boolean
  readError: string | null
  onPick: (key: FormDetail, pick: OfferPick) => void
  onAdd: () => void
  onReadAgain: () => void
  onAddToList?: () => void
}) {
  const press = offerPress(rows, picks)
  const held = offerHeld(rows, picks)
  const onNoList = party != null && !party.business && !party.person
  return (
    <div data-testid="paper-details-offer" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.85rem 1rem', background: 'var(--bg-subtle)', marginBottom: '0.75rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>Their details and our records</div>
        {party?.business ? <span style={{ ...chip, ...CHIP.same }}>{offerBusinessTag(party.business.table)}</span> : null}
      </div>
      {readError ? (
        <p role="alert" style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-red-700)' }}>
          {readError}{' '}
          <button type="button" onClick={onReadAgain} style={small}>
            Read it again
          </button>
        </p>
      ) : !party ? (
        <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Reading their record…</p>
      ) : (
        <>
          <p style={{ margin: '0 0 0.5rem', fontSize: '0.8125rem', color: 'var(--text-700)' }}>{offerLead(party)}</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 0.9fr) minmax(0, 1.3fr) minmax(0, 1.1fr) auto', gap: '0.4rem 0.75rem', alignItems: 'baseline', fontSize: '0.8125rem' }}>
            <span style={head}>Detail</span>
            <span style={head}>They wrote</span>
            <span style={head}>We have</span>
            <span />
            {rows.map((r) => (
              <div key={r.key} data-offer-row={r.key} data-offer-verdict={r.verdict} style={{ display: 'contents' }}>
                <span style={{ color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{r.label}</span>
                <span style={{ fontWeight: r.verdict === 'same' ? 400 : 700, overflowWrap: 'anywhere' }}>{r.theirs}</span>
                <span style={{ color: r.ours ? 'var(--text-base)' : 'var(--text-muted)', overflowWrap: 'anywhere' }}>
                  {r.ours ?? 'Nothing'}
                  {r.why ? <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{r.why}</span> : null}
                  {r.verdict === 'differs' ? (
                    <span style={{ display: 'flex', gap: '0.35rem', marginTop: '0.25rem', flexWrap: 'wrap' }}>
                      <button type="button" aria-pressed={picks[r.key] === 'ours'} onClick={() => onPick(r.key, 'ours')} style={{ ...small, boxShadow: picks[r.key] === 'ours' ? 'inset 0 0 0 1px var(--text-strong)' : 'none' }}>
                        Keep ours
                      </button>
                      <button type="button" aria-pressed={picks[r.key] === 'theirs'} onClick={() => onPick(r.key, 'theirs')} style={{ ...small, boxShadow: picks[r.key] === 'theirs' ? 'inset 0 0 0 1px var(--text-strong)' : 'none' }}>
                        Use theirs
                      </button>
                    </span>
                  ) : null}
                </span>
                <span style={{ ...chip, ...CHIP[r.verdict] }}>{offerVerdictWords(r.verdict)}</span>
              </div>
            ))}
          </div>
          {failed.length > 0 ? (
            <div role="alert" data-offer-failed style={{ marginTop: '0.5rem', fontSize: '0.8125rem', color: 'var(--text-red-700)' }}>
              {failed.map((f) => (
                <div key={`${f.write.table}.${f.write.column}`}>
                  {rows.find((r) => r.write?.table === f.write.table && r.write.column === f.write.column)?.label ?? f.write.column} was not added. {f.why}
                </div>
              ))}
            </div>
          ) : null}
          {onNoList ? (
            onAddToList ? (
              <div style={{ marginTop: '0.6rem', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" onClick={onAddToList} style={small}>
                  Add to a list
                </button>
              </div>
            ) : null
          ) : press.dead && held.length === 0 ? (
            <p data-offer-nothing style={{ margin: '0.6rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              {OFFER_NOTHING_NEW}
            </p>
          ) : (
            <div style={{ marginTop: '0.6rem', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
              {held.length > 0 ? (
                <span data-offer-held style={{ fontSize: '0.75rem', color: 'var(--text-700)', marginRight: 'auto' }}>
                  {offerHeldWords(held.length)}
                </span>
              ) : null}
              <button
                type="button"
                onClick={onAdd}
                disabled={press.dead || busy}
                style={{ padding: '0.4rem 0.9rem', fontSize: '0.8125rem', fontWeight: 700, borderRadius: 6, border: '1px solid transparent', fontFamily: 'inherit', cursor: press.dead || busy ? 'not-allowed' : 'pointer', background: press.dead || busy ? DEAD_PRESS_FILL : '#2563eb', color: press.dead || busy ? DEAD_PRESS_TEXT : '#fff' }}
              >
                {busy ? 'Adding…' : press.button}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

const head: CSSProperties = { fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)' }
