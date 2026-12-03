/**
 * **Add a blank**, under the box a library paper's words are typed in (punch list #459, over #457's step 2). One
 * press opens the short list of blanks the app fills, each by its plain name with where its value comes from. A pick
 * puts the blank's key in braces where the cursor stood in the box and hands the cursor back, just past it. Under the
 * press the form says so of braces nothing fills. Rules and words: `addABlank.ts`. The key itself is
 * `plainPaperBlanks.ts`'s, which this never writes.
 *
 * The press stands at the end of the strip of chips that names the paper's blanks (`PaperBlankChips`), both kinds:
 * the app's own, and a name in square brackets that nobody fills. A paper with no blank yet says how one is made.
 */
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ADD_A_BLANK_IN_VIEW, ADD_A_BLANK_OPEN_MARK, ADD_A_BLANK_WORDS, blankRowSays, blanksNote, blanksOffered } from '../../lib/contracts/addABlank'
import { insertBlank, type PlainBlank } from '../../lib/contracts/plainPaperBlanks'
import { BLANK_CHIP_WORDS, blankChips } from '../../lib/contracts/paperBlankChips'
import { PaperBlankChips } from './PaperBlankChips'

const quietPress: CSSProperties = {
  padding: '0.25rem 0.6rem',
  fontSize: '0.8125rem',
  fontWeight: 600,
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--text-700)',
}

const rowPress: CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'left',
  padding: '0.4rem 0.6rem',
  border: '1px dashed var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--text-700)',
  fontFamily: 'inherit',
}

export function AddABlank({ boxId, body, format = 'plain', onChange, disabled = false }: { /** The id of the box the words are typed in. */ boxId: string; body: string; /** How the words are written, so HTML's tags and Markdown's links are never read as blanks. */ format?: string; onChange: (body: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const press = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  /** Where the cursor goes once the box holds the blank just put in. */
  const caret = useRef<number | null>(null)

  useEffect(() => {
    const at = caret.current
    if (at == null) return
    caret.current = null
    const box = document.getElementById(boxId)
    if (!(box instanceof HTMLTextAreaElement)) return
    box.focus()
    box.setSelectionRange(at, at)
  }, [body, boxId])

  // Escape shuts the list and nothing around it, wherever the cursor is (finding 730). The press keeps the cursor
  // after it opens the list, and a browser may leave it on nothing at all, so a listener on the list's own box never
  // heard the key and the window round the form closed, with the words typed in it. This one hears the key on its way
  // down and takes it: the library's listener sees a key that was taken, and the Contract Book's reads the mark on
  // this block (`ADD_A_BLANK_OPEN_MARK`) and leaves the key alone.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      press.current?.focus()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])

  // The list comes into view when it opens (finding 754). On a phone the press sits at the foot of the screen, so
  // the list opened under the fold: nothing seemed to happen, and a second press shut it. A list already in view
  // moves nothing.
  useEffect(() => {
    if (open) list.current?.scrollIntoView?.(ADD_A_BLANK_IN_VIEW)
  }, [open])

  function add(blank: PlainBlank) {
    const box = document.getElementById(boxId)
    // A box keeps where its cursor stood after it loses it. A box never touched takes the blank at its end.
    const at = box instanceof HTMLTextAreaElement ? { start: box.selectionStart ?? body.length, end: box.selectionEnd ?? body.length } : { start: body.length, end: body.length }
    const next = insertBlank(body, blank.key, at)
    caret.current = next.caret
    setOpen(false)
    onChange(next.body)
  }

  const note = blanksNote(body)
  const chips = useMemo(() => blankChips(body, format), [body, format])

  return (
    <div data-testid="contract-book-add-a-blank" {...(open ? { [ADD_A_BLANK_OPEN_MARK]: '' } : {})} style={{ marginTop: '0.4rem' }}>
      {/* The strip: a chip a blank, the moment it is typed, and the press at its end. */}
      <div data-testid="contract-book-blanks" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
        <PaperBlankChips boxId={boxId} body={body} format={format} chips={chips} />
        <button ref={press} type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((o) => !o)} disabled={disabled} style={{ ...quietPress, cursor: disabled ? 'not-allowed' : 'pointer' }}>
          {ADD_A_BLANK_WORDS.press}
        </button>
      </div>
      {chips.length === 0 ? (
        <p data-testid="contract-book-blanks-none" style={{ margin: '0.35rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
          {BLANK_CHIP_WORDS.none}
        </p>
      ) : null}
      {open ? (
        <div
          ref={list}
          id={listId}
          role="group"
          aria-label={ADD_A_BLANK_WORDS.list}
          style={{ marginTop: '0.4rem', border: '1px solid var(--border)', borderRadius: 6, padding: '0.5rem 0.6rem', background: 'var(--bg-subtle)' }}
        >
          <p style={{ margin: '0 0 0.45rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{ADD_A_BLANK_WORDS.lead}</p>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(14rem, 1fr))', gap: '0.4rem' }}>
            {blanksOffered().map((blank) => (
              <li key={blank.key}>
                <button type="button" data-blank-key={blank.key} aria-label={blank.label} aria-describedby={`${listId}-${blank.key}`} onClick={() => add(blank)} style={{ ...rowPress, cursor: 'pointer' }}>
                  <span style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-strong)' }}>{blank.label}</span>
                  <span id={`${listId}-${blank.key}`} style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                    {blankRowSays(blank)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {note?.noSource ? (
        <p role="status" data-testid="contract-book-blanks-no-source" style={{ margin: '0.3rem 0 0', fontSize: '0.8125rem', color: 'var(--text-amber-700)', lineHeight: 1.45 }}>
          {note.noSource}
        </p>
      ) : null}
      {note?.other ? (
        <p data-testid="contract-book-blanks-other" style={{ margin: '0.3rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
          {note.other}
        </p>
      ) : null}
    </div>
  )
}

export default AddABlank
