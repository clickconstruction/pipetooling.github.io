/**
 * A library paper's words beside what the signer reads (punch list #459, step 3). It wraps the form's own box, so the
 * box keeps its label, its value and its place in the form. The signer's view is drawn from `renderContractBodyToSafeHtml`,
 * the function the signing page's own display uses, on the light ground a signer's page stands on. Rules and words: `readBeside.ts`.
 *
 * A blank is drawn as its plain name in a pill (`blanksAsPills`, punch list #459): no signer reads braces, and the
 * library holds no signer or site to take a value from. A blank nobody fills, a name in square brackets, is drawn as
 * the ruled line a signer reads, with its name riding on it here alone (`ruledLinesWithNames`).
 */
import { useDeferredValue, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { contractBodyHasRenderableDisplay, type ContractBodyFormat } from '../../lib/contractBodyFormat'
import { READ_BESIDE_WORDS, WORDS_VIEWS, pdfDiffersFromPage, type WordsView } from '../../lib/contracts/readBeside'
import { blanksAsPills } from '../../lib/contracts/addABlank'
import { blankChips, readNoteFor, ruledLinesWithNames } from '../../lib/contracts/paperBlankChips'
import { renderContractBodyToSafeHtml } from '../../lib/renderContractBodyToSafeHtml'

const press = (on: boolean): CSSProperties => ({
  padding: '0.25rem 0.6rem',
  fontSize: '0.8125rem',
  fontWeight: 600,
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  background: on ? 'var(--bg-blue-tint)' : 'var(--surface)',
  color: on ? 'var(--text-blue-700)' : 'var(--text-700)',
  cursor: 'pointer',
})

export function PaperWordsWithRead({ body, format, name, children }: { body: string; format: ContractBodyFormat; /** `add` or `edit`: names the pane for a test and a screen reader. */ name: string; children: ReactNode }) {
  const [view, setView] = useState<WordsView>('both')
  // A long paper kept as HTML is cleaned on every draw: the typing stays quick and the view follows a beat behind.
  const shown = useDeferredValue(body)
  const hasWords = contractBodyHasRenderableDisplay(shown, format)
  // The signing page's own cleaned HTML, with each blank as a pill in place of its braces.
  const read = useMemo(() => ruledLinesWithNames(blanksAsPills(renderContractBodyToSafeHtml(shown, format))), [shown, format])
  const readNote = useMemo(() => readNoteFor(blankChips(shown, format)), [shown, format])
  return (
    <div data-words-view={view}>
      <div role="group" aria-label={READ_BESIDE_WORDS.group} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: '0.4rem' }}>
        {WORDS_VIEWS.map((v) => (
          <button key={v.view} type="button" aria-pressed={view === v.view} onClick={() => setView(v.view)} style={press(view === v.view)}>
            {v.label}
          </button>
        ))}
      </div>
      {/* Side by side where there is room, the signer's view under the box where there is not. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'stretch' }}>
        {/* The box stays mounted on Read, so its words and its cursor are kept. */}
        <div data-testid={`contract-book-${name}-write`} style={{ flex: '1 1 20rem', minWidth: 0, display: view === 'read' ? 'none' : 'block' }}>{children}</div>
        {view !== 'write' ? (
          <section
            aria-label={READ_BESIDE_WORDS.heading}
            data-testid={`contract-book-${name}-read`}
            data-theme="light"
            style={{ flex: '1 1 20rem', minWidth: 0, maxHeight: '32rem', overflow: 'auto', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'var(--text-base)', padding: '0.5rem 0.75rem', boxSizing: 'border-box' }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.4rem' }}>{READ_BESIDE_WORDS.heading}</div>
            {hasWords ? (
              // eslint-disable-next-line react/no-danger -- output of renderContractBodyToSafeHtml (escaped plain text / allowlist-sanitized html), with blanks swapped for escaped names
              <div style={{ fontSize: '0.875rem', lineHeight: 1.5 }} dangerouslySetInnerHTML={{ __html: read }} />
            ) : (
              <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>{READ_BESIDE_WORDS.empty}</p>
            )}
            {hasWords && readNote ? <p data-testid={`contract-book-${name}-read-blanks`} style={{ margin: '0.5rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{readNote}</p> : null}
          </section>
        ) : null}
      </div>
      {pdfDiffersFromPage(format, hasWords) ? <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.35rem 0 0', lineHeight: 1.45 }}>{READ_BESIDE_WORDS.pdfPrintsPlain}</p> : null}
    </div>
  )
}

export default PaperWordsWithRead
