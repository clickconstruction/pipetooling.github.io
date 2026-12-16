/**
 * **Change the words for this send only** (the contract editor's design of 2026-11-29, change 6): the block a send
 * window draws under the paper it is about to send. It holds no words of its own and writes nothing: the window keeps
 * `words` (null while the copy goes with the library's words) and hands them to its send through
 * `sourceWithWordsForThisSend`. The rules and the words are `src/lib/contracts/wordsForThisSend.ts`.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { type ContractBodyFormat } from '../../lib/contractBodyFormat'
import { WORDS_FOR_THIS_SEND, wordsForThisSendRefusal, wordsKeptForThisSend } from '../../lib/contracts/wordsForThisSend'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { paperPressFloor } from '../../lib/documents/agreementsPhonePress'

const quietPress: CSSProperties = {
  padding: '0.3rem 0.6rem',
  fontSize: '0.8125rem',
  fontWeight: 600,
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'inherit',
  cursor: 'pointer',
}
const muted: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45, margin: '0 0 0.4rem' }
const FORMAT_WORDS: Record<ContractBodyFormat, string> = { html: 'HTML', plain: 'Plain text', markdown: 'Markdown' }

export function PaperWordsForThisSend({
  documentName,
  libraryWords,
  format,
  words,
  onChange,
  disabled = false,
}: {
  documentName: string
  /** The library paper's words today: what the copy goes with while nothing is kept. */
  libraryWords: string
  format: ContractBodyFormat
  /** The words kept for this send, or null while the copy goes with the library's. */
  words: string | null
  onChange: (words: string | null) => void
  disabled?: boolean
}) {
  /** A phone: each press stands a fingertip tall, as the send window's own do (finding 636: this one stood 28 px beside presses of 44). */
  const pressFloor = paperPressFloor(useNarrowViewport640())
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [refusal, setRefusal] = useState<string | null>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  // The box is why the press was made: the cursor goes into it (a walk of 2026-11-29).
  useEffect(() => {
    if (editing) box.current?.focus()
  }, [editing])

  const start = () => {
    setDraft(words ?? libraryWords)
    setRefusal(null)
    setEditing(true)
  }
  const keep = () => {
    const held = wordsForThisSendRefusal(draft, format)
    if (held) {
      setRefusal(held)
      return
    }
    onChange(wordsKeptForThisSend(libraryWords, draft, format))
    setEditing(false)
  }

  if (editing) {
    return (
      <div data-testid="words-for-this-send" style={{ border: '1px solid var(--border-strong)', borderRadius: 8, padding: '0.75rem', background: 'var(--bg-subtle)' }}>
        <label htmlFor="words-for-this-send-box" style={{ display: 'block', fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.25rem' }}>
          {WORDS_FOR_THIS_SEND.title}
        </label>
        <p style={muted}>
          {WORDS_FOR_THIS_SEND.lead} {documentName.trim() ? `${documentName.trim()} is written as ${FORMAT_WORDS[format]}.` : null}
        </p>
        <textarea
          ref={box}
          id="words-for-this-send-box"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            setRefusal(null)
          }}
          rows={10}
          disabled={disabled}
          aria-describedby="words-for-this-send-says"
          style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, resize: 'vertical', fontFamily: 'inherit', fontSize: '0.875rem', boxSizing: 'border-box', background: 'var(--surface)', color: 'inherit' }}
        />
        <p id="words-for-this-send-says" style={{ ...muted, margin: '0.35rem 0 0.5rem' }}>
          {WORDS_FOR_THIS_SEND.historySays}
        </p>
        {refusal ? (
          <p role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.8125rem', margin: '0 0 0.5rem' }}>
            {refusal}
          </p>
        ) : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" onClick={() => setEditing(false)} disabled={disabled} style={{ ...quietPress, ...pressFloor }}>
            {WORDS_FOR_THIS_SEND.cancel}
          </button>
          <button type="button" onClick={keep} disabled={disabled} style={{ ...quietPress, border: 'none', background: '#2563eb', color: '#fff', ...pressFloor }}>
            {WORDS_FOR_THIS_SEND.keep}
          </button>
        </div>
      </div>
    )
  }

  if (words != null) {
    return (
      <div data-testid="words-for-this-send" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <span data-words-changed style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-strong)' }}>
          {WORDS_FOR_THIS_SEND.changedLine}
        </span>
        <button type="button" onClick={start} disabled={disabled} style={{ ...quietPress, ...pressFloor }}>
          {WORDS_FOR_THIS_SEND.again}
        </button>
        <button type="button" onClick={() => onChange(null)} disabled={disabled} style={{ ...quietPress, ...pressFloor }}>
          {WORDS_FOR_THIS_SEND.putBack}
        </button>
      </div>
    )
  }

  return (
    <div data-testid="words-for-this-send">
      <button type="button" onClick={start} disabled={disabled} style={{ ...quietPress, ...pressFloor }}>
        {WORDS_FOR_THIS_SEND.press}
      </button>
    </div>
  )
}

export default PaperWordsForThisSend
