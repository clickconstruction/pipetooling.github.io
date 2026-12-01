import { useState, type CSSProperties } from 'react'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { PRINT_CODE_FULL_WORDS, PRINT_CODE_WORDS as W, printCodeEndConfirm, printCodeEndHold, printCodeLineWords, type PrintCodeLine } from '../../lib/contracts/printCode'
import { formatErrorMessage } from '../../utils/errorHandling'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

/**
 * The printed signing codes that still work, one a line (punch list #458, step 8): the paper, the site when the list
 * runs over more than one, the day the code works through, papers made of its limit and who made it. **End** stops a
 * code at once, after a confirm that says every sheet of it stops working. A code that has made every paper it may is
 * marked and stays until its day or **End**.
 *
 * The function ends a code for whoever made it, so another person's line names its maker in place of the press. A
 * press that fails says why and leaves the line: a sheet on a wall works until its code is ended.
 */

const quietRed: CSSProperties = { minHeight: 44, minWidth: 44, padding: '0 0.6rem', border: 'none', background: 'transparent', color: 'var(--text-red-700)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600 }
const muted: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }
const chip: CSSProperties = { padding: '0.1rem 0.5rem', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', border: '1px solid var(--border-amber)' }

export function PrintCodesList({
  lines,
  showSite = false,
  end,
  onEnded,
  testId = 'print-codes-list',
}: {
  lines: ReadonlyArray<PrintCodeLine>
  /** Each line says its site: for a list over every site. A site's own list leaves it out. */
  showSite?: boolean
  /** Ends one code. It throws with the reason when it cannot. */
  end: (codeId: string) => Promise<void>
  /** Told once a code is ended, so the list reads again. */
  onEnded: () => void
  testId?: string
}) {
  const confirmDialog = useConfirmDialog()
  const [busy, setBusy] = useState<string | null>(null)
  const [said, setSaid] = useState<{ wrong: boolean; words: string } | null>(null)

  async function endLine(line: PrintCodeLine) {
    if (busy) return
    if (!(await confirmDialog(printCodeEndConfirm(line)))) return
    setBusy(line.id)
    setSaid(null)
    try {
      await end(line.id)
      setSaid({ wrong: false, words: W.ended })
      onEnded()
    } catch (e) {
      setSaid({ wrong: true, words: formatErrorMessage(e, 'The app could not end the code. It still works.') })
    } finally {
      setBusy(null)
    }
  }

  if (lines.length === 0 && !said) return null
  return (
    <div style={{ display: 'grid', gap: '0.4rem' }} data-testid={testId}>
      {lines.length > 0 ? (
        <ul aria-label={W.listTitle} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.4rem' }}>
          {lines.map((line) => {
            const hold = printCodeEndHold(line)
            return (
              <li key={line.id} data-testid="print-code-line" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.1rem 0.5rem', alignItems: 'center', padding: '0.5rem 0.65rem', border: '1px solid var(--border)', borderRadius: 8 }}>
                <div style={{ display: 'grid', gap: '0.15rem', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <b style={{ color: 'var(--text-strong)', overflowWrap: 'anywhere' }}>{line.paper}</b>
                    {line.full ? <span style={chip}>{W.full}</span> : null}
                  </div>
                  {showSite ? <span style={{ fontSize: '0.8125rem', color: 'var(--text-700)', overflowWrap: 'anywhere' }}>{line.site}</span> : null}
                  <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                    <ValueSentence text={printCodeLineWords(line)} />
                  </span>
                  {line.full ? <span style={muted}>{PRINT_CODE_FULL_WORDS}</span> : null}
                  {hold ? <span style={muted}>{hold}</span> : null}
                </div>
                {hold ? null : (
                  <button type="button" style={quietRed} disabled={busy != null} aria-label={`${W.end} the printed code for ${line.paper}`} onClick={() => void endLine(line)}>
                    {busy === line.id ? W.ending : W.end}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      ) : null}
      {said ? (
        <p role={said.wrong ? 'alert' : 'status'} style={{ margin: 0, fontSize: '0.875rem', color: said.wrong ? 'var(--text-red-700)' : 'var(--text-700)' }} data-testid="print-codes-said">
          {said.words}
        </p>
      ) : null}
    </div>
  )
}

export default PrintCodesList
