import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { sitePapersCountSentence, type SitePaperLine } from '../../lib/addresses/sitePapers'
import { PARTY_PAPER_TONE_COLORS } from '../../lib/contracts/partyPapers'
import { paperNamePress } from '../../lib/documents/agreementsPhonePress'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

const PersonContractSignedRecordModal = lazy(() => import('../contracts/PersonContractSignedRecordModal').then((m) => ({ default: m.PersonContractSignedRecordModal })))

/**
 * The lines of a site's papers (punch list #439, piece 3), drawn the same on a job's Documents tab and on a
 * development's page: one line that counts the signed, then each paper with its company first, the paper and who
 * signs under it, and a state chip with its day.
 *
 * A signed paper's name opens its signed record, the window Documents → Agreements and a company's own page open:
 * who signed, the day, the words and **Open the PDF**. So the copy a client is shown is one press from the site's own
 * list. Only a reader who opens signed records gets the press (`opensRecords`, by `canOpenSignedRecord`): for anyone
 * else, and for a paper not yet signed, the name is plain words. Nothing here sends, changes or removes a paper.
 */

const quiet: CSSProperties = { margin: 0, color: 'var(--text-muted)', fontSize: '0.8125rem' }
const line: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.2rem 0.75rem', padding: '0.45rem 0', borderTop: '1px solid var(--border)' }
const subLine: CSSProperties = { display: 'block', color: 'var(--text-muted)', fontSize: '0.8125rem', marginTop: '0.1rem', overflowWrap: 'anywhere' }
const stateChip: CSSProperties = { padding: '0.08rem 0.5rem', borderRadius: 999, fontSize: '0.7rem', fontWeight: 600, whiteSpace: 'nowrap' }

/** The paper's name as a press: the page's own type, a link's colour, and a fingertip tall on a phone. */
function namePress(narrow: boolean): CSSProperties {
  return { ...paperNamePress(narrow), padding: 0, border: 'none', background: 'none', color: 'var(--text-link)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit', fontWeight: 600, textAlign: 'left', overflowWrap: 'anywhere' }
}

export function SitePapersList({
  lines,
  lead,
  testId,
  opensRecords = false,
  onOverlayOpenChange,
}: {
  lines: ReadonlyArray<SitePaperLine>
  lead: string
  testId: string
  /** The reader opens a signed paper's record from its name. */
  opensRecords?: boolean
  /** Told while a signed record is open: a window under the list, as a job's, then leaves Escape to the record (finding 564). */
  onOverlayOpenChange?: (open: boolean) => void
}) {
  const narrow = useNarrowViewport640()
  const [signedDocId, setSignedDocId] = useState<string | null>(null)
  // The record closes on Escape by itself. A job's window under it closed on the same press, so three windows
  // became none (finding 564). The window is told the record is up, and holds its own Escape until it is gone.
  const tellOverlay = useRef(onOverlayOpenChange)
  tellOverlay.current = onOverlayOpenChange
  const recordOpen = signedDocId != null
  useEffect(() => {
    if (!recordOpen) return
    tellOverlay.current?.(true)
    return () => tellOverlay.current?.(false)
  }, [recordOpen])
  if (lines.length === 0) return null
  return (
    <>
      <p style={quiet}>{lead}</p>
      <p style={quiet} data-testid={`${testId}-count`}>
        <ValueSentence text={sitePapersCountSentence(lines)} />
      </p>
      <div>
        {lines.map((l) => {
          const colors = PARTY_PAPER_TONE_COLORS[l.state.tone]
          return (
            <div key={l.id} style={line} data-testid={`${testId.replace(/s$/, '')}-row`}>
              <div style={{ minWidth: 0, flex: '1 1 14rem' }}>
                <span style={{ fontWeight: 600, color: 'var(--text-strong)', overflowWrap: 'anywhere' }}>{l.company}</span>
                {l.opens && opensRecords ? (
                  <span style={subLine}>
                    <button type="button" style={namePress(narrow)} onClick={() => setSignedDocId(l.id)} aria-label={`Open the signed copy of ${l.name}, ${l.company}`}>
                      {l.name}
                    </button>
                    {l.signer ? ` · ${l.signer}` : ''}
                  </span>
                ) : (
                  <span style={subLine}>{[l.name, l.signer].filter(Boolean).join(' · ')}</span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexShrink: 0 }}>
                <span style={{ ...stateChip, background: colors.background, color: colors.color }}>{l.state.words}</span>
                {l.day ? (
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem', whiteSpace: 'nowrap' }}>
                    <ValueSentence text={l.day} />
                  </span>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>
      {signedDocId != null ? (
        <Suspense fallback={null}>
          <PersonContractSignedRecordModal open onClose={() => setSignedDocId(null)} documentId={signedDocId} />
        </Suspense>
      ) : null}
    </>
  )
}

export default SitePapersList
