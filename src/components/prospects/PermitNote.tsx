/**
 * Permits, the research note on the skim's card (punch list #464, step 4, the mock-up's section 4): what a
 * robot read about the name on a permit before a person opened it. Four small pieces, each drawn from the
 * kernel's words (`researchNote.ts`, `researchNoteWords.ts`): the violet chip with the time, the one violet
 * line under a card's three band lines, the list of facts with each source in small grey words and
 * *Could not find* last, and the count of how many a run read. Nothing here reads or writes.
 */
import type { CSSProperties } from 'react'
import { NOTE_FACT_LABELS, NOTE_LINE_HEAD, type ResearchNote, type RunRow } from '../../lib/research/researchNote'
import { COULD_NOT_FIND_LABEL, couldNotFindWords, noteChipWords, runLine } from '../../lib/research/researchNoteWords'
import { ValueLine, ValueLines, ValueSentence } from '../valuesInPlace/ValuesInPlace'

const VIOLET = 'var(--text-violet-800)'
const chip: CSSProperties = { display: 'inline-block', borderRadius: 999, padding: '2px 9px', fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap', background: 'var(--bg-violet-100)', color: VIOLET }
const source: CSSProperties = { fontSize: '0.75rem', color: 'var(--text-muted)' }

/** The violet chip beside the band's: *Read by a robot, 6:12 AM*. */
export function NoteChip({ readAt, todayYmd }: { readAt: string; todayYmd: string }) {
  return <span style={chip}>{noteChipWords(readAt, todayYmd)}</span>
}

/** The one violet line under a card's three band lines. Nothing when the note has nothing short to say. */
export function NoteLine({ note, style }: { note: Pick<ResearchNote, 'line'>; style?: CSSProperties }) {
  const line = note.line.trim()
  if (line === '') return null
  return (
    <div style={style}>
      <b style={{ color: VIOLET }}>{NOTE_LINE_HEAD}</b> {line}
    </div>
  )
}

/** The list of facts: a label at the left, the fact at the right with its source, and what could not be found last. */
export function NoteFacts({ note }: { note: ResearchNote }) {
  const missing = couldNotFindWords(note.couldNotFind)
  if (note.facts.length === 0 && !missing) return null
  return (
    <ValueLines>
      {note.facts.map((f) => (
        <ValueLine key={f.key} label={NOTE_FACT_LABELS[f.key]}>
          <ValueSentence text={f.words} /> <span style={source}>· {f.source}</span>
        </ValueLine>
      ))}
      {missing && <ValueLine label={COULD_NOT_FIND_LABEL}>{missing}</ValueLine>}
    </ValueLines>
  )
}

/** The count on the page: how many a robot read and how many wait, and a quiet tail of what it covers and when. */
export function NoteRunLine({ run, todayYmd }: { run: RunRow; todayYmd: string }) {
  const line = runLine(run, todayYmd)
  return (
    <div style={{ fontSize: '0.8125rem', lineHeight: 1.45, color: line.failed ? 'var(--text-red-700)' : 'var(--text)' }}>
      <ValueSentence text={line.words} /> <span style={{ color: 'var(--text-muted)' }}>{line.tail}</span>
    </div>
  )
}
