/**
 * The Contract library's find box and a copy's lead lines (the contract editor's design of 2026-11-29, changes 1 and
 * 2). Drawn by `ContractBookModal.tsx`; the rules and the words are `src/lib/contracts/libraryCopy.ts`.
 */
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { FIND_A_PAPER_HINT, copyFormWords, libraryFindCount } from '../../lib/contracts/libraryCopy'
import { EmptyState } from '../EmptyState'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

/**
 * The find box above the list. It keeps the papers whose name, tags or packet hold every word typed. While something
 * is typed it says how many papers it keeps, the two counts apart from their words.
 */
export function LibraryFindBox({ value, onChange, kept, all, disabled }: { value: string; onChange: (typed: string) => void; kept: number; all: number; disabled?: boolean }) {
  const typed = value.trim() !== ''
  const count = libraryFindCount(kept, all)
  return (
    <div data-testid="contract-book-find" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-label={FIND_A_PAPER_HINT}
        placeholder={FIND_A_PAPER_HINT}
        autoComplete="off"
        style={{ flex: '1 1 14rem', minWidth: 0, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box', fontSize: '0.875rem', fontFamily: 'inherit', background: 'var(--surface)', color: 'inherit' }}
      />
      {typed ? (
        <span data-testid="contract-book-find-count" role="status" style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          <WorkedOutValue>{count.kept}</WorkedOutValue> of <WorkedOutValue>{count.all}</WorkedOutValue> {count.noun}
        </span>
      ) : null}
    </div>
  )
}

/** What the list says when the find box keeps no paper, with the press that clears the box. */
export function LibraryFindEmpty({ typed, onClear }: { typed: string; onClear: () => void }) {
  return (
    <div data-testid="contract-book-find-empty" style={{ marginBottom: '0.75rem' }}>
      <EmptyState compact {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'papers', query: typed }), { onPress: onClear })} />
    </div>
  )
}

/**
 * The lead of the new-paper form when it was opened by **Make a copy**: whose copy it is, that the first paper stays,
 * and what the copy left behind, one fact a line.
 */
export function CopyFormLead({ sourceName, leftBehind, versionTitle }: { sourceName: string; leftBehind: ReadonlyArray<string>; versionTitle?: string | null }) {
  const words = copyFormWords(sourceName, versionTitle)
  return (
    <div data-testid="contract-book-copy-lead" style={{ marginBottom: '0.65rem' }}>
      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{words.title}</div>
      <p style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>{words.lead}</p>
      {leftBehind.map((line) => (
        <p key={line} style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
          {line}
        </p>
      ))}
    </div>
  )
}
