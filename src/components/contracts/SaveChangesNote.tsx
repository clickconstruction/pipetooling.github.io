/**
 * **What this save changes**, in the library's Edit form, before **Save** (punch list #459, step 4). One line says
 * how many paragraphs differ from the saved words. A press opens the marks **See what changed** draws, and who signed
 * the words about to change, read only when the press is pressed. It writes nothing. Rules and words:
 * `saveChanges.ts`; who signed: `paperSigners` in `paperHistory.ts`.
 */
import { useDeferredValue, useMemo, useState, type CSSProperties } from 'react'
import { formatErrorMessage } from '@/utils/errorHandling'
import { paperCopyLines, paperSigners, paperVersionLines, type PaperEarlierSigner, type PaperToday } from '../../lib/contracts/paperHistory'
import { readPaperHistory } from '../../lib/contracts/paperHistoryIo'
import { SAVE_CHANGES_WORDS, saveChangeSaid, signersBeforeSaveWords } from '../../lib/contracts/saveChanges'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { WordingChangePanel } from './WordingChangePanel'

const quietPress: CSSProperties = { padding: '0.25rem 0.55rem', fontSize: '0.8125rem', fontWeight: 600, border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'inherit', cursor: 'pointer' }
const muted: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }

type Signers = { state: 'idle' } | { state: 'reading' } | { state: 'read'; signers: PaperEarlierSigner[] } | { state: 'failed'; why: string }

export function SaveChangesNote({ paper, typedBody, typedFormat }: { paper: PaperToday; typedBody: string; typedFormat: string }) {
  const [open, setOpen] = useState(false)
  const [signers, setSigners] = useState<Signers>({ state: 'idle' })
  const [listOpen, setListOpen] = useState(false)
  // A long paper is compared a beat behind the typing, so the typing stays quick.
  const typed = useDeferredValue(typedBody)
  const saved = useMemo(() => ({ title: SAVE_CHANGES_WORDS.before, body: paper.book_body_html ?? '', format: paper.book_body_format }), [paper.book_body_html, paper.book_body_format])
  const said = useMemo(() => saveChangeSaid(saved, { body: typed, format: typedFormat }), [saved, typed, typedFormat])

  const readSigners = async () => {
    setSigners({ state: 'reading' })
    try {
      const read = await readPaperHistory({ id: paper.id, document_name: paper.document_name })
      const versions = paperVersionLines(read.versions, paper)
      const lines = paperCopyLines({ paper, versions, copies: read.copies, removed: read.removed })
      setSigners({ state: 'read', signers: paperSigners(lines.versions, lines.copies) })
    } catch (e) {
      setSigners({ state: 'failed', why: formatErrorMessage(e, 'Who signed this paper did not read.') })
    }
  }

  if (said.kind === 'none') return null
  const count = signers.state === 'read' ? signersBeforeSaveWords(signers.signers.length) : null
  return (
    <div data-testid="contract-book-save-changes" style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '0.5rem 0.65rem', background: 'var(--surface)', fontSize: '0.875rem', lineHeight: 1.5 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <span>
          {said.kind === 'layout' ? (
            SAVE_CHANGES_WORDS.layoutOnly
          ) : (
            <>
              This save changes the words:{' '}
              {said.summary.map((piece, at) => (
                <span key={piece.words}>
                  {at > 0 ? ', ' : null}
                  <WorkedOutValue>{String(piece.n)}</WorkedOutValue> {piece.words}
                </span>
              ))}
              .
            </>
          )}
        </span>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            if (!open && signers.state === 'idle') void readSigners()
            setOpen((o) => !o)
          }}
          style={{ ...quietPress, marginLeft: 'auto' }}
        >
          {open ? SAVE_CHANGES_WORDS.close : SAVE_CHANGES_WORDS.press}
        </button>
      </div>
      {open ? (
        <>
          <WordingChangePanel before={saved} after={{ title: SAVE_CHANGES_WORDS.after, body: typed, format: typedFormat }} />
          <div data-testid="contract-book-save-signers" style={{ marginTop: '0.6rem', paddingTop: '0.6rem', borderTop: '1px solid var(--border)' }}>
            {signers.state === 'reading' || signers.state === 'idle' ? <p style={{ ...muted, margin: 0 }}>{SAVE_CHANGES_WORDS.reading}</p> : null}
            {signers.state === 'failed' ? (
              <div role="alert">
                <p style={{ color: 'var(--text-red-700)', margin: '0 0 0.4rem' }}>{signers.why}</p>
                <button type="button" onClick={() => void readSigners()} style={quietPress}>
                  {SAVE_CHANGES_WORDS.tryAgain}
                </button>
              </div>
            ) : null}
            {signers.state === 'read' && signers.signers.length === 0 ? <p style={{ ...muted, margin: 0 }}>{SAVE_CHANGES_WORDS.nobodySigned}</p> : null}
            {signers.state === 'read' && count && signers.signers.length > 0 ? (
              <>
                <p style={{ margin: 0 }}>
                  <WorkedOutValue>{String(count.n)}</WorkedOutValue> {count.words} {SAVE_CHANGES_WORDS.keep}
                </p>
                <button type="button" aria-expanded={listOpen} onClick={() => setListOpen((o) => !o)} style={{ ...quietPress, marginTop: '0.4rem' }}>
                  {listOpen ? SAVE_CHANGES_WORDS.hideSigners : SAVE_CHANGES_WORDS.seeSigners}
                </button>
                {listOpen ? (
                  <ul data-testid="contract-book-save-signers-list" style={{ listStyle: 'none', margin: '0.5rem 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    {signers.signers.map((e) => (
                      <li key={e.copyId} style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '0.4rem' }}>
                        <strong style={{ overflowWrap: 'anywhere' }}>{e.who}</strong>
                        {e.signer ? <span style={muted}>{e.signer} signs</span> : null}
                        <span style={{ marginLeft: 'auto' }}>
                          {e.received ? 'received' : 'signed'} <WorkedOutValue>{e.version}</WorkedOutValue>
                          {e.signedOn ? (
                            <>
                              {' '}
                              on <WorkedOutValue>{e.signedOn}</WorkedOutValue>
                            </>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  )
}

export default SaveChangesNote
