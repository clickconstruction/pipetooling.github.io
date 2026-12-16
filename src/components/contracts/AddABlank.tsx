/**
 * **Add a blank**, under the box a library paper's words are typed in (punch list #459, over #457's step 2). One
 * press opens the short list of blanks the app fills, each by its plain name with where its value comes from. A pick
 * puts the blank's key in braces where the cursor stood in the box and hands the cursor back, just past it. Under the
 * press the form says so of braces nothing fills. Rules and words: `addABlank.ts`. The key itself is
 * `plainPaperBlanks.ts`'s, which this never writes.
 *
 * The press stands at the end of the strip of chips that names the paper's blanks (`PaperBlankChips`), both kinds:
 * the app's own, and a name in square brackets that nobody fills. A paper with no blank yet says how one is made.
 *
 * A chip's press opens its menu under the strip (`BlankChipMenu`): fill the blank from the app's list, rename it, or
 * take it out. This block keeps which chip is open and how, writes the words each act makes (`paperBlankEdits.ts`),
 * hands the cursor back to the box, and says what was done.
 */
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ADD_A_BLANK_IN_VIEW, ADD_A_BLANK_OPEN_MARK, ADD_A_BLANK_WORDS, blanksNote } from '../../lib/contracts/addABlank'
import { insertBlank, type PlainBlank } from '../../lib/contracts/plainPaperBlanks'
import { BLANK_CHIP_WORDS, blankChips, type BlankChip } from '../../lib/contracts/paperBlankChips'
import { BLANK_EDIT_WORDS, fillBlankFrom, renameBlank, renameRefusal, takeOutBlank, typedName, type BlankEdit } from '../../lib/contracts/paperBlankEdits'
import { BlankChipMenu, type BlankMenuMode } from './BlankChipMenu'
import { BlankPickList } from './BlankPickList'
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

/** The chip a person is working on, and how: its menu, the list a fill is picked from, its own field, or the ask. */
type ChipAct = { chipId: string; mode: BlankMenuMode | 'rename' }

export function AddABlank({ boxId, body, format = 'plain', onChange, disabled = false }: { /** The id of the box the words are typed in. */ boxId: string; body: string; /** How the words are written, so HTML's tags and Markdown's links are never read as blanks. */ format?: string; onChange: (body: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const [act, setAct] = useState<ChipAct | null>(null)
  /** What the last act did, in words. */
  const [said, setSaid] = useState<string | null>(null)
  const listId = useId()
  const menuId = useId()
  const block = useRef<HTMLDivElement>(null)
  const press = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  /** What takes the cursor once the next draw is done: a chip by its id, or the open menu's first press. */
  const cursorNext = useRef<{ chip: string } | 'menu' | null>(null)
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
  // A chip's menu, its field and its ask take the key the same way: one step back for each press.
  const chips = useMemo(() => blankChips(body, format), [body, format])
  /** The chip being worked on. A chip the words no longer hold has no menu. */
  const chip = act ? (chips.find((c) => c.id === act.chipId) ?? null) : null
  const mode = chip && act ? act.mode : null
  const busy = open || mode != null

  useEffect(() => {
    if (!busy) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      e.stopPropagation()
      if (open) {
        setOpen(false)
        press.current?.focus()
        return
      }
      setAct((was) => {
        if (!was) return was
        // The list and the ask shut back to the menu. The menu and the field shut back to the chip.
        if (was.mode === 'fill' || was.mode === 'takeOut') {
          cursorNext.current = 'menu'
          return { ...was, mode: 'menu' }
        }
        cursorNext.current = { chip: was.chipId }
        return null
      })
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [busy, open])

  // After a draw: the cursor goes where the last press sent it, and a menu just opened comes into view.
  useEffect(() => {
    const next = cursorNext.current
    cursorNext.current = null
    if (next === 'menu') menu.current?.querySelector('button')?.focus()
    else if (next) {
      for (const el of block.current?.querySelectorAll<HTMLButtonElement>('[data-blank-chip]') ?? []) {
        if (el.getAttribute('data-blank-chip') === next.chip) el.focus()
      }
    }
  }, [act])

  const menuOpen = mode != null && mode !== 'rename'
  const menuFor = menuOpen ? act?.chipId : null
  useEffect(() => {
    if (menuFor) menu.current?.scrollIntoView?.(ADD_A_BLANK_IN_VIEW)
  }, [menuFor])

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

  /** A chip's press: its blank is shown in the words already. Its menu opens, and stays open while its places are walked. */
  function pick(picked: BlankChip, byKey: boolean) {
    if (disabled) return
    setOpen(false)
    setSaid(null)
    if (byKey) cursorNext.current = 'menu'
    setAct((was) => (was?.chipId === picked.id && was.mode !== 'rename' ? { ...was } : { chipId: picked.id, mode: 'menu' }))
  }

  /** The words an act made go to the form, the cursor to the box just past the first place, and the act is said. */
  function done(edit: BlankEdit | null, words: (places: number) => string) {
    setAct(null)
    if (!edit || edit.places === 0) {
      if (chip) cursorNext.current = { chip: chip.id }
      return
    }
    caret.current = edit.caret
    setSaid(words(edit.places))
    onChange(edit.body)
  }

  const note = blanksNote(body)

  return (
    <div ref={block} data-testid="contract-book-add-a-blank" {...(busy ? { [ADD_A_BLANK_OPEN_MARK]: '' } : {})} style={{ marginTop: '0.4rem' }}>
      {/* The strip: a chip a blank, the moment it is typed, and the press at its end. */}
      <div data-testid="contract-book-blanks" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
        <PaperBlankChips
          boxId={boxId}
          body={body}
          format={format}
          chips={chips}
          openId={menuOpen ? (chip?.id ?? null) : null}
          menuId={menuId}
          renamingId={mode === 'rename' ? (chip?.id ?? null) : null}
          onPick={pick}
          renameCheck={(typed) => (chip ? renameRefusal(body, format, chip.id, typed) : null)}
          onRenameKeep={(typed) => {
            if (chip) done(renameBlank(body, format, chip.id, typed), (places) => BLANK_EDIT_WORDS.did.renamed(chip.label, typedName(typed), places))
          }}
          onRenameCancel={() => {
            if (chip) cursorNext.current = { chip: chip.id }
            setAct(null)
          }}
        />
        <button
          ref={press}
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            setAct(null)
            setOpen((o) => !o)
          }}
          disabled={disabled}
          style={{ ...quietPress, cursor: disabled ? 'not-allowed' : 'pointer' }}
        >
          {ADD_A_BLANK_WORDS.press}
        </button>
      </div>
      {chip && menuOpen ? (
        <BlankChipMenu
          ref={menu}
          id={menuId}
          chip={chip}
          mode={mode}
          onMode={(next) => {
            // The ask's Cancel hands the cursor back to the menu it came from.
            if (mode === 'takeOut' && next === 'menu') cursorNext.current = 'menu'
            setAct({ chipId: chip.id, mode: next })
          }}
          onRename={() => setAct({ chipId: chip.id, mode: 'rename' })}
          onFill={(blank) => done(fillBlankFrom(body, format, chip.id, blank.key), (places) => BLANK_EDIT_WORDS.did.filled(chip.label, blank.label, places))}
          onTakeOut={() => done(takeOutBlank(body, format, chip.id), (places) => BLANK_EDIT_WORDS.did.takenOut(chip.label, places))}
          onClose={() => {
            cursorNext.current = { chip: chip.id }
            setAct(null)
          }}
        />
      ) : null}
      {said ? (
        <p role="status" data-testid="contract-book-blank-said" style={{ margin: '0.35rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
          {said}
        </p>
      ) : null}
      {chips.length === 0 ? (
        <p data-testid="contract-book-blanks-none" style={{ margin: '0.35rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
          {BLANK_CHIP_WORDS.none}
        </p>
      ) : null}
      {open ? <BlankPickList ref={list} id={listId} name={ADD_A_BLANK_WORDS.list} lead={ADD_A_BLANK_WORDS.lead} onPick={add} /> : null}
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
