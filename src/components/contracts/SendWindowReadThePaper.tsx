/**
 * **Read the paper**, in the send window (finding 604): one press that opens the paper's own words as they will go,
 * under the box that changes them for one send. The window showed the email and never the paper. Where the words come
 * from is `readThePaperViews` (`lib/contracts/readThePaper.ts`): words the window holds are drawn at once, and a saved
 * copy's are read at each opening, since a copy that waits can be rewritten. When the window asks which wording goes,
 * the panel offers both. It writes nothing.
 */
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { formatErrorMessage } from '../../utils/errorHandling'
import { READ_THE_PAPER, ruledBlanksNote, type PaperWordsToRead, type ReadThePaperView } from '../../lib/contracts/readThePaper'
import { renderContractBodyToSafeHtml } from '../../lib/renderContractBodyToSafeHtml'
import { ruledBlankNamesInHtml } from '../../../supabase/functions/_shared/paperRuledBlanks'
import { readPaperWords } from '../../lib/contracts/personPaperSendIo'
import { ContractBodyDisplay } from './ContractBodyDisplay'

const quietPress: CSSProperties = {
  padding: '0.35rem 0.7rem',
  fontSize: '0.8125rem',
  fontWeight: 600,
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--text-strong)',
  cursor: 'pointer',
  fontFamily: 'inherit',
}

type CopyRead = { docId: string; state: 'reading' } | { docId: string; state: 'read'; words: PaperWordsToRead } | { docId: string; state: 'failed'; why: string }

export function SendWindowReadThePaper({ views, pressFloor }: { views: ReadThePaperView[]; pressFloor?: CSSProperties }) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<ReadThePaperView['key'] | null>(null)
  const [copy, setCopy] = useState<CopyRead | null>(null)
  const view = views.find((v) => v.key === picked) ?? views[0] ?? null
  const copyId = open && view?.source.kind === 'copy' ? view.source.docId : null

  const read = useCallback(async (docId: string, stillWanted: () => boolean) => {
    setCopy({ docId, state: 'reading' })
    try {
      const words = await readPaperWords(docId)
      if (stillWanted()) setCopy({ docId, state: 'read', words })
    } catch (e) {
      if (stillWanted()) setCopy({ docId, state: 'failed', why: formatErrorMessage(e, READ_THE_PAPER.failed) })
    }
  }, [])

  // A saved copy is read each time the panel opens on it, never kept from an earlier opening.
  useEffect(() => {
    if (!copyId) return
    let wanted = true
    void read(copyId, () => wanted)
    return () => {
      wanted = false
    }
  }, [copyId, read])

  if (!view) return null
  const mine = view.source.kind === 'copy' && copy?.docId === view.source.docId ? copy : null
  const words = view.source.kind === 'held' ? view.source.words : mine?.state === 'read' ? mine.words : null
  // The paper is drawn as the signer reads it, a line for each blank nobody fills, so the names are said under it.
  const ruledNote = open && words ? ruledBlanksNote(ruledBlankNamesInHtml(renderContractBodyToSafeHtml(words.body, words.format))) : null

  return (
    <div data-testid="contract-send-read-the-paper" style={{ marginTop: '0.75rem' }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} style={{ ...quietPress, ...pressFloor }}>
        {open ? READ_THE_PAPER.close : READ_THE_PAPER.press}
      </button>
      {open ? (
        <div role="region" aria-label={views.length > 1 ? READ_THE_PAPER.titleOfTwo : READ_THE_PAPER.title} style={{ marginTop: '0.5rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.8125rem', fontWeight: 600 }}>{views.length > 1 ? READ_THE_PAPER.titleOfTwo : READ_THE_PAPER.title}</span>
            {views.length > 1
              ? views.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    aria-pressed={v.key === view.key}
                    onClick={() => setPicked(v.key)}
                    style={{ ...quietPress, ...pressFloor, ...(v.key === view.key ? { background: 'var(--bg-blue-tint)', border: '1px solid var(--border-blue)' } : null) }}
                  >
                    {v.label}
                  </button>
                ))
              : null}
          </div>
          {view.source.kind === 'copy' && (!mine || mine.state === 'reading') ? (
            <p role="status" style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }}>
              {READ_THE_PAPER.reading}
            </p>
          ) : mine?.state === 'failed' ? (
            <div role="alert" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', fontSize: '0.8125rem', color: 'var(--text-red-700)' }}>
              <span>{mine.why}</span>
              <button type="button" onClick={() => void read(mine.docId, () => true)} style={{ ...quietPress, ...pressFloor }}>
                {READ_THE_PAPER.tryAgain}
              </button>
            </div>
          ) : words && words.body.trim() ? (
            // Paper is light in either theme, as the signer's page draws it.
            <>
              <div data-testid="contract-send-paper-words" data-theme="light" style={{ maxHeight: 'min(46vh, 380px)', overflow: 'auto', border: '1px solid var(--border)', borderRadius: 6, padding: '0.75rem 0.85rem', background: 'var(--surface)', color: 'var(--text-base)' }}>
                <ContractBodyDisplay format={words.format} bodyHtml={words.body} ruleBlanks />
              </div>
              {ruledNote ? (
                <p data-testid="contract-send-ruled-blanks" style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0.4rem 0 0' }}>
                  {ruledNote}
                </p>
              ) : null}
            </>
          ) : (
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }}>{READ_THE_PAPER.noWords}</p>
          )}
        </div>
      ) : null}
    </div>
  )
}

export default SendWindowReadThePaper
