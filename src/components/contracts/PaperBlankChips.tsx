/**
 * A paper's blanks as chips, under the box its words are typed in. A chip appears the moment a blank is typed: a
 * solid blue chip for a blank the app fills, with where its value comes from, and a dashed grey one for a name in
 * square brackets, which nobody fills and a signer reads as a ruled line. A chip's press shows that blank in the
 * words: the box takes the cursor with the blank picked out, and press after press walks every place it stands.
 * The same press opens the chip's menu under the strip (`BlankChipMenu`), and its **Rename** turns the chip into its
 * own field right here, with Keep and Cancel. Rules and words: `paperBlankChips.ts`, `paperBlankEdits.ts`.
 *
 * It draws its pieces straight into the row its caller lays out, so **Add a blank** can stand at the strip's end.
 */
import { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react'
import { BLANK_CHIP_WORDS, nextPlaceOf, type BlankChip } from '../../lib/contracts/paperBlankChips'
import { BLANK_EDIT_WORDS } from '../../lib/contracts/paperBlankEdits'
import { VALUE_FIELD_WORDS } from '../../lib/valuesInPlace'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

const chipBase: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'baseline',
  gap: '0.35rem',
  minHeight: 32,
  maxWidth: '100%',
  padding: '0.2rem 0.6rem',
  borderRadius: 999,
  fontFamily: 'inherit',
  fontSize: '0.8125rem',
  lineHeight: 1.3,
  textAlign: 'left',
  cursor: 'pointer',
}
/** A blank the app fills: a blue press under white words. */
const appChip: CSSProperties = { ...chipBase, border: '1px solid #2563eb', background: '#2563eb', color: 'white' }
/** A key the app knows and nothing fills yet: amber, as its pill is in the signer's view. */
const unfilledChip: CSSProperties = { ...chipBase, border: '1px dashed var(--text-amber-700)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-700)' }
/** A blank nobody fills: dashed, on the muted ground. */
const ruledChip: CSSProperties = { ...chipBase, border: '1px dashed var(--border-strong)', background: 'var(--bg-muted)', color: 'var(--text-700)' }

const chipStyle = (chip: BlankChip): CSSProperties => (chip.kind === 'ruled' ? ruledChip : chip.filled ? appChip : unfilledChip)

/**
 * How far down a box's words a place stands, in pixels. A box does not scroll to a place picked out by a script in
 * every browser, so the words up to the place are laid out once more, the box's own way, and measured.
 */
function topOfPlace(box: HTMLTextAreaElement, at: number): number {
  const made = getComputedStyle(box)
  const twin = document.createElement('div')
  const s = twin.style
  s.position = 'absolute'
  s.visibility = 'hidden'
  s.top = '0'
  s.left = '-9999px'
  s.whiteSpace = 'pre-wrap'
  s.overflowWrap = 'break-word'
  s.boxSizing = 'border-box'
  s.width = `${box.clientWidth}px`
  s.fontFamily = made.fontFamily
  s.fontSize = made.fontSize
  s.fontWeight = made.fontWeight
  s.lineHeight = made.lineHeight
  s.letterSpacing = made.letterSpacing
  s.padding = made.padding
  twin.textContent = box.value.slice(0, at)
  const mark = document.createElement('span')
  mark.textContent = '​'
  twin.appendChild(mark)
  document.body.appendChild(twin)
  const top = mark.offsetTop
  twin.remove()
  return top
}

/**
 * A chip as its own field: the blank's name, with Keep and Cancel. Enter keeps. Escape cancels, through the block's
 * own listener, so a window round the form stays. A name that cannot be kept says why under the field, with what was
 * typed still in it.
 */
function BlankRenameField({ chip, check, onKeep, onCancel }: { chip: BlankChip; check: (typed: string) => string | null; onKeep: (typed: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(chip.label)
  const [why, setWhy] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const noteId = useId()

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  function keep() {
    const no = check(draft)
    if (no) {
      setWhy(no)
      input.current?.focus()
      return
    }
    onKeep(draft)
  }

  return (
    <span className="vipField" data-value="field" data-blank-rename={chip.id} style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem', maxWidth: '100%' }}>
      <input
        ref={input}
        className="vipInput"
        type="text"
        aria-label={BLANK_EDIT_WORDS.renameField(chip.label)}
        aria-describedby={why ? noteId : undefined}
        aria-invalid={why ? true : undefined}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value)
          setWhy(null)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          // Enter keeps the name. It never saves the form the field sits in.
          e.preventDefault()
          e.stopPropagation()
          keep()
        }}
      />
      <button type="button" className="vipKeep" onClick={keep}>
        {VALUE_FIELD_WORDS.keep}
      </button>
      <button type="button" className="vipCancel" onClick={onCancel}>
        {VALUE_FIELD_WORDS.cancel}
      </button>
      {why ? (
        <span id={noteId} role="alert" style={{ flexBasis: '100%', fontSize: '0.8125rem', color: 'var(--text-red-700)', lineHeight: 1.45 }}>
          {why}
        </span>
      ) : null}
    </span>
  )
}

export interface PaperBlankChipsProps {
  /** The id of the box the words are typed in. */
  boxId: string
  body: string
  format: string
  chips: readonly BlankChip[]
  /** The chip whose menu is open, and the menu's id. */
  openId?: string | null
  menuId?: string
  /** The chip that is its own field just now. */
  renamingId?: string | null
  /** A chip was pressed, after its blank was shown in the words. `byKey` is a press made with the keyboard. */
  onPick?: (chip: BlankChip, byKey: boolean) => void
  /** Why a typed name cannot be kept for the chip that is its own field, or null. */
  renameCheck?: (typed: string) => string | null
  onRenameKeep?: (typed: string) => void
  onRenameCancel?: () => void
}

export function PaperBlankChips({ boxId, body, format, chips, openId = null, menuId, renamingId = null, onPick, renameCheck, onRenameKeep, onRenameCancel }: PaperBlankChipsProps) {
  /** The chip last pressed and where its place ended, so the next press of the same chip shows its next place. */
  const last = useRef<{ id: string; end: number } | null>(null)

  function press(chip: BlankChip, e: ReactMouseEvent) {
    show(chip)
    // A press with the keyboard carries no click count.
    onPick?.(chip, e.detail === 0)
  }

  function show(chip: BlankChip) {
    const box = document.getElementById(boxId)
    if (!(box instanceof HTMLTextAreaElement)) return
    const from = last.current?.id === chip.id ? last.current.end : 0
    const place = nextPlaceOf(body, format, chip.id, from)
    if (!place) return
    last.current = { id: chip.id, end: place.end }
    box.focus()
    box.setSelectionRange(place.start, place.end)
    // A third of the box above the place, so the words that lead to it show too.
    box.scrollTop = Math.max(0, topOfPlace(box, place.start) - box.clientHeight / 3)
    box.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }

  if (chips.length === 0) return null
  return (
    <>
      <span data-testid="contract-book-blanks-count" style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
        {BLANK_CHIP_WORDS.heading} · <WorkedOutValue>{String(chips.length)}</WorkedOutValue>
      </span>
      {chips.map((chip) =>
        chip.id === renamingId && renameCheck && onRenameKeep && onRenameCancel ? (
          <BlankRenameField key={chip.id} chip={chip} check={renameCheck} onKeep={onRenameKeep} onCancel={onRenameCancel} />
        ) : (
        <button
          key={chip.id}
          type="button"
          data-blank-chip={chip.id}
          {...(onPick ? { 'aria-expanded': chip.id === openId, 'aria-controls': menuId } : {})}
          data-blank-kind={chip.kind === 'ruled' ? 'ruled' : chip.filled ? 'app' : 'unfilled'}
          title={chip.says}
          aria-label={`${chip.label}, ${chip.from}. ${BLANK_CHIP_WORDS.show(chip.places)}`}
          onClick={(e) => press(chip, e)}
          style={chipStyle(chip)}
        >
          <span style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{chip.label}</span>
          <span style={{ fontSize: '0.75rem', opacity: 0.9 }}>{chip.from}</span>
          {chip.places > 1 ? <span style={{ fontSize: '0.75rem', opacity: 0.9 }}>×{chip.places}</span> : null}
        </button>
        ),
      )}
    </>
  )
}

export default PaperBlankChips
