import { useId, useState, type CSSProperties } from 'react'
import type { LibraryFormChange } from '../../lib/contracts/libraryUnsaved'
import { TYPED_WORDS, asideEndsAt, formatTypedWordsDay, formatTypedWordsTime, formatTypedWordsWhen, type TypedPaperWords } from '../../lib/contracts/typedWords'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { LibraryLostChanges } from './LibraryLostChanges'

const note: CSSProperties = { margin: 0, fontSize: '0.8125rem', lineHeight: 1.45, color: 'var(--text-700)' }
/** A press of these panels: as tall as a finger needs, and it keeps its words on one line. */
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
 * The panel on top of an Edit form that opened on words kept on this computer. **Carry on writing** puts the panel
 * away. **See how they differ** lists each changed box against the saved paper. **Put my words aside** opens the
 * saved paper and keeps the words one press away.
 */
export function TypedWordsBack({ keptAt, savedSince, changes, onCarryOn, onPutAside, disabled }: { keptAt: string; savedSince: boolean; changes: () => LibraryFormChange[]; onCarryOn: () => void; onPutAside: () => void; disabled?: boolean }) {
  const [differ, setDiffer] = useState(false)
  const lead = useId()
  const list = differ ? changes() : []
  return (
    <div role="group" aria-labelledby={lead} data-typed-words-back style={{ border: '1px solid var(--border-strong)', borderRadius: 8, background: 'var(--bg-blue-tint)', padding: '0.65rem 0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <p id={lead} role="status" style={{ ...note, fontSize: '0.9375rem', color: 'var(--text-strong)' }}>
        {TYPED_WORDS.backLead} <WorkedOutValue>{formatTypedWordsWhen(keptAt)}</WorkedOutValue> {TYPED_WORDS.backTail}
      </p>
      <p style={note}>{TYPED_WORDS.backWhy}</p>
      {savedSince ? (
        <p data-typed-words-saved-since style={{ ...note, color: 'var(--text-amber-800)' }}>
          {TYPED_WORDS.backSavedSince}
        </p>
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        <button type="button" onClick={onCarryOn} disabled={disabled} style={press}>
          {TYPED_WORDS.carryOn}
        </button>
        <button type="button" aria-expanded={differ} onClick={() => setDiffer((d) => !d)} disabled={disabled} style={press}>
          {differ ? TYPED_WORDS.hideDiffer : TYPED_WORDS.seeDiffer}
        </button>
        <button type="button" onClick={onPutAside} disabled={disabled} style={press}>
          {TYPED_WORDS.putAside}
        </button>
      </div>
      {differ && list.length > 0 ? <LibraryLostChanges changes={list} label={TYPED_WORDS.differList} /> : null}
      <p style={{ ...note, color: 'var(--text-muted)' }}>{TYPED_WORDS.putAsideHelp}</p>
    </div>
  )
}

/** The line of a set put aside, on its paper's Edit form: when it was typed, the day it is dropped, and the press that brings it back. */
export function TypedWordsAsideLine({ aside, formUnsaved, onBringBack, disabled }: { aside: NonNullable<TypedPaperWords['aside']>; formUnsaved: boolean; onBringBack: () => void; disabled?: boolean }) {
  return (
    <div data-typed-words-aside style={{ border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-subtle)', padding: '0.5rem 0.75rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem 0.75rem' }}>
      <p style={{ ...note, flex: '1 1 14rem' }}>
        {TYPED_WORDS.asideLead} <WorkedOutValue>{formatTypedWordsWhen(aside.keptAt)}</WorkedOutValue> {TYPED_WORDS.asideMid} <WorkedOutValue>{formatTypedWordsDay(asideEndsAt(aside.asideAt))}</WorkedOutValue>.
        {formUnsaved ? <> {TYPED_WORDS.bringBackSwap}</> : null}
      </p>
      <button type="button" onClick={onBringBack} disabled={disabled} style={press}>
        {TYPED_WORDS.bringBack}
      </button>
    </div>
  )
}

/** The quiet line under a form that holds unsaved words: that they are kept here and when, or why they are not. */
export function TypedWordsQuietLine({ keptAt, mayKeep, refused }: { keptAt: string | null; mayKeep: boolean; refused: boolean }) {
  if (!mayKeep) {
    return (
      <p data-typed-words-quiet="secrecy" style={{ ...note, color: 'var(--text-muted)' }}>
        {TYPED_WORDS.quietSecrecy}
      </p>
    )
  }
  if (refused) {
    return (
      <p data-typed-words-quiet="refused" role="status" style={{ ...note, color: 'var(--text-amber-800)' }}>
        {TYPED_WORDS.quietRefused}
      </p>
    )
  }
  if (!keptAt) return null
  return (
    <p data-typed-words-quiet="kept" style={{ ...note, color: 'var(--text-muted)' }}>
      {TYPED_WORDS.quiet} {TYPED_WORDS.quietAt} <WorkedOutValue>{formatTypedWordsTime(keptAt)}</WorkedOutValue>.
    </p>
  )
}

/** A row's note that its paper has words on this computer: unsaved ones, or a set put aside. */
export function TypedWordsRowNote({ paper }: { paper: TypedPaperWords | undefined }) {
  if (!paper?.live && !paper?.aside) return null
  return (
    <span data-typed-words-row={paper.live ? 'live' : 'aside'} style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-amber-800)' }}>
      {paper.live ? TYPED_WORDS.rowLive : TYPED_WORDS.rowAside}
    </span>
  )
}
