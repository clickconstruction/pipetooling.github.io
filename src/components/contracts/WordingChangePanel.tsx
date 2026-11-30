/**
 * What changed between two wordings of a paper, a paragraph at a time. Drawn on a paper's own page between two saved
 * versions (**See what changed**, v2.8992), and in the library's Edit form between the saved words and the typed ones
 * (**See what this save changes**, punch list #459, step 4). Moved here whole from `ContractPaperHistory.tsx`.
 */
import type { CSSProperties } from 'react'
import { WORDING_CHANGE_WORDS, wordingChange, wordingChangeCounts, wordingChangeShown, wordingChangeSummary } from '../../lib/contracts/wordingChange'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

const muted: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }

/**
 * What one save changed, a paragraph at a time: the ones taken out and the ones added, each said in words as well as
 * tinted, with the long runs between them folded.
 */
export function WordingChangePanel({ before, after }: { before: { title: string; body: string; format: string }; after: { title: string; body: string; format: string } }) {
  const lines = wordingChange(before, after)
  const counts = wordingChangeCounts(lines)
  const shown = wordingChangeShown(lines)
  const summary = wordingChangeSummary(counts)
  const nothing = summary.length === 0
  return (
    <div data-testid="contract-paper-history-change" style={{ marginTop: '0.6rem', paddingTop: '0.6rem', borderTop: '1px solid var(--border)', fontSize: '0.875rem', lineHeight: 1.5 }}>
      <p style={{ ...muted, margin: '0 0 0.5rem' }}>
        From <WorkedOutValue>{before.title}</WorkedOutValue> to <WorkedOutValue>{after.title}</WorkedOutValue>
        {nothing ? null : ': '}
        {summary.map((piece, at) => (
          <span key={piece.words}>
            {at > 0 ? ', ' : null}
            <WorkedOutValue>{String(piece.n)}</WorkedOutValue> {piece.words}
          </span>
        ))}
      </p>
      {/* A changed paragraph's marks are said in words, not by tint alone. */}
      {counts.changed > 0 ? <p style={{ ...muted, margin: '0 0 0.5rem' }}>{WORDING_CHANGE_WORDS.changedLegend}</p> : null}
      {nothing ? (
        <p style={{ ...muted, margin: 0 }}>{WORDING_CHANGE_WORDS.sameWords}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', maxHeight: 360, overflow: 'auto' }}>
          {shown.map((l, at) =>
            l.kind === 'gap' ? (
              <p key={at} style={{ ...muted, margin: 0, fontStyle: 'italic' }}>
                {l.count} {l.count === 1 ? 'paragraph' : 'paragraphs'} the same
              </p>
            ) : l.kind === 'same' ? (
              <p key={at} style={{ margin: 0, color: 'var(--text-muted)' }}>
                {l.text}
              </p>
            ) : l.kind === 'changed' ? (
              // One paragraph, drawn once: the words that went are struck through and the words that came underlined,
              // so a one-word edit in a long clause is found at a glance (finding 634).
              <p key={at} data-change="changed" style={{ margin: 0, padding: '0.25rem 0.5rem', borderRadius: 4, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-strong)' }}>
                <b style={{ display: 'inline-block', marginRight: '0.4rem' }}>{WORDING_CHANGE_WORDS.changed}:</b>
                {l.parts.map((part, k) => (
                  <span key={k}>
                    {k > 0 ? ' ' : null}
                    {part.kind === 'removed' ? (
                      <del style={{ background: 'var(--bg-red-tint)', color: 'var(--text-red-700)', textDecoration: 'line-through' }}>{part.text}</del>
                    ) : part.kind === 'added' ? (
                      <ins style={{ background: 'var(--bg-green-tint)', color: 'var(--text-green-700)', textDecoration: 'underline' }}>{part.text}</ins>
                    ) : (
                      part.text
                    )}
                  </span>
                ))}
              </p>
            ) : (
              <p
                key={at}
                data-change={l.kind}
                style={{
                  margin: 0,
                  padding: '0.25rem 0.5rem',
                  borderRadius: 4,
                  ...(l.kind === 'added' ? { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' } : { background: 'var(--bg-red-tint)', color: 'var(--text-red-700)', textDecoration: 'line-through' }),
                }}
              >
                <b style={{ textDecoration: 'none', display: 'inline-block', marginRight: '0.4rem' }}>{l.kind === 'added' ? WORDING_CHANGE_WORDS.added : WORDING_CHANGE_WORDS.removed}:</b>
                {l.text}
              </p>
            ),
          )}
        </div>
      )}
    </div>
  )
}

export default WordingChangePanel
