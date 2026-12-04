import type { CSSProperties } from 'react'
import { LIBRARY_LOST_WORDS, type LibraryFormChange } from '../../lib/contracts/libraryUnsaved'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

/** Words a screen reader says and the eye does not need: *was* and *now*, where the eye has the arrow. */
const heardOnly: CSSProperties = { position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }
/** A value keeps to the window's width: a link or a long word breaks where it must. */
const valueWrap: CSSProperties = { overflowWrap: 'anywhere' }
/** *empty* is a word about the box, not a value out of it. */
const emptyWord: CSSProperties = { fontStyle: 'italic', fontWeight: 400, color: 'var(--text-muted)' }

/**
 * What the form would lose, under the ask's words (finding 793): one changed box a line, its name, then the old
 * words and the new with an arrow between. The old side is muted and the new one plain bold, so the eye can run
 * down the values. A long list scrolls inside its own box, so the two presses stay on a phone's screen.
 */
export function LibraryLostChanges({ changes, label = LIBRARY_LOST_WORDS.list }: { changes: LibraryFormChange[]; /** The list's name where it is not the ask's: words brought back to a form lose nothing (punch list #459, step 5). */ label?: string }) {
  return (
    <ul
      // Said outright: a list drawn with no bullets is read as plain lines by Safari's reader. The box takes the
      // cursor so the keys can scroll it when it is longer than its height.
      role="list"
      tabIndex={0}
      aria-label={label}
      data-library-lost-changes
      style={{ listStyle: 'none', margin: 0, padding: '0.5rem 0.625rem', maxHeight: 'min(40vh, 15rem)', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--bg-subtle)', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.8125rem', lineHeight: 1.45 }}
    >
      {changes.map((change) => (
        <li key={change.field} data-lost-field={change.field} style={{ position: 'relative' }}>
          <span style={{ display: 'block', color: 'var(--text-muted)' }}>{change.label}</span>
          {change.note ? (
            <span style={{ display: 'block' }}>{change.note}</span>
          ) : (
            <span style={{ display: 'block' }}>
              <span style={heardOnly}>{LIBRARY_LOST_WORDS.was} </span>
              <span data-lost-side="from" style={change.fromEmpty ? emptyWord : { ...valueWrap, color: 'var(--text-muted)' }}>
                {change.from}
              </span>
              <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
                {' → '}
              </span>
              <span style={heardOnly}>, {LIBRARY_LOST_WORDS.now} </span>
              {change.toEmpty ? (
                <span data-lost-side="to" style={emptyWord}>
                  {change.to}
                </span>
              ) : (
                <WorkedOutValue>
                  <span data-lost-side="to" style={valueWrap}>
                    {change.to}
                  </span>
                </WorkedOutValue>
              )}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
