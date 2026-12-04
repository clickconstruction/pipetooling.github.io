import { useId, useState, type CSSProperties } from 'react'
import { HELD_SAVE_WORDS } from '../../lib/contracts/heldSave'
import type { LibraryFormChange } from '../../lib/contracts/libraryUnsaved'
import { formatTypedWordsWhen } from '../../lib/contracts/typedWords'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { LibraryLostChanges } from './LibraryLostChanges'

const note: CSSProperties = { margin: 0, fontSize: '0.8125rem', lineHeight: 1.45, color: 'var(--text-700)' }
const press: CSSProperties = {
  minHeight: 44,
  padding: '0.4rem 0.85rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--text-strong)',
  fontFamily: 'inherit',
  fontSize: '0.875rem',
  fontWeight: 600,
  cursor: 'pointer',
}

/**
 * The panel of a save that was held because the paper was saved again since the form opened (punch list #459,
 * step 5). It says when, and that the form still holds the person's words. **Save mine over that save** writes
 * them: the other save stays in the paper's history. **See both sets of changes** lists what that save changed
 * and what the form's words change, each against the paper as the form opened on it. `theirs` is null for words
 * typed before that save and kept on the computer: the paper they were typed over is not at hand. **Keep mine as a copy**
 * opens a new paper on the form's words and leaves this paper as the other save left it.
 */
export function HeldSavePanel({ savedAt, theirs, mine, onSaveOver, onKeepCopy, busy }: { savedAt: string | null; theirs: (() => LibraryFormChange[]) | null; mine: () => LibraryFormChange[]; onSaveOver: () => void; onKeepCopy?: () => void; busy?: boolean }) {
  const [both, setBoth] = useState(false)
  const lead = useId()
  const theirList = both && theirs ? theirs() : []
  const myList = both ? mine() : []
  return (
    <div role="group" aria-labelledby={lead} data-held-save style={{ border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--bg-amber-100)', padding: '0.65rem 0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <p id={lead} role="alert" style={{ ...note, fontSize: '0.9375rem', color: 'var(--text-strong)' }}>
        {HELD_SAVE_WORDS.lead} <WorkedOutValue>{savedAt ? formatTypedWordsWhen(savedAt) : ''}</WorkedOutValue>, {HELD_SAVE_WORDS.leadTail}
      </p>
      <p style={note}>{HELD_SAVE_WORDS.safe}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        <button type="button" aria-expanded={both} onClick={() => setBoth((b) => !b)} disabled={busy} style={press}>
          {both ? HELD_SAVE_WORDS.hideBoth : HELD_SAVE_WORDS.seeBoth}
        </button>
        <button type="button" onClick={onSaveOver} disabled={busy} style={press}>
          {HELD_SAVE_WORDS.saveOver}
        </button>
        {onKeepCopy ? (
          <button type="button" onClick={onKeepCopy} disabled={busy} style={press}>
            {HELD_SAVE_WORDS.keepCopy}
          </button>
        ) : null}
      </div>
      {both ? (
        <div data-held-save-both style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {theirs ? (
            <>
              <p style={{ ...note, fontWeight: 600 }}>{HELD_SAVE_WORDS.theirs}</p>
              {theirList.length > 0 ? <LibraryLostChanges changes={theirList} label={HELD_SAVE_WORDS.theirs} /> : <p style={note}>{HELD_SAVE_WORDS.theirsNothing}</p>}
            </>
          ) : (
            <p data-held-save-theirs-unknown style={note}>
              {HELD_SAVE_WORDS.theirsUnknown}
            </p>
          )}
          <p style={{ ...note, fontWeight: 600 }}>{HELD_SAVE_WORDS.mine}</p>
          {myList.length > 0 ? <LibraryLostChanges changes={myList} label={HELD_SAVE_WORDS.mine} /> : <p style={note}>{HELD_SAVE_WORDS.mineNothing}</p>}
        </div>
      ) : null}
      <p style={{ ...note, color: 'var(--text-muted)' }}>
        {HELD_SAVE_WORDS.saveOverHelp}
        {onKeepCopy ? <> {HELD_SAVE_WORDS.keepCopyHelp}</> : null}
      </p>
    </div>
  )
}
