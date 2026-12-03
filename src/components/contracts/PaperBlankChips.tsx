/**
 * A paper's blanks as chips, under the box its words are typed in. A chip appears the moment a blank is typed: a
 * solid blue chip for a blank the app fills, with where its value comes from, and a dashed grey one for a name in
 * square brackets, which nobody fills and a signer reads as a ruled line. A chip's press shows that blank in the
 * words: the box takes the cursor with the blank picked out, and press after press walks every place it stands.
 * Rules and words: `paperBlankChips.ts`.
 *
 * It draws its pieces straight into the row its caller lays out, so **Add a blank** can stand at the strip's end.
 */
import { useRef, type CSSProperties } from 'react'
import { BLANK_CHIP_WORDS, nextPlaceOf, type BlankChip } from '../../lib/contracts/paperBlankChips'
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

export function PaperBlankChips({ boxId, body, format, chips }: { /** The id of the box the words are typed in. */ boxId: string; body: string; format: string; chips: readonly BlankChip[] }) {
  /** The chip last pressed and where its place ended, so the next press of the same chip shows its next place. */
  const last = useRef<{ id: string; end: number } | null>(null)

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
      {chips.map((chip) => (
        <button
          key={chip.id}
          type="button"
          data-blank-chip={chip.id}
          data-blank-kind={chip.kind === 'ruled' ? 'ruled' : chip.filled ? 'app' : 'unfilled'}
          title={chip.says}
          aria-label={`${chip.label}, ${chip.from}. ${BLANK_CHIP_WORDS.show(chip.places)}`}
          onClick={() => show(chip)}
          style={chipStyle(chip)}
        >
          <span style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{chip.label}</span>
          <span style={{ fontSize: '0.75rem', opacity: 0.9 }}>{chip.from}</span>
          {chip.places > 1 ? <span style={{ fontSize: '0.75rem', opacity: 0.9 }}>×{chip.places}</span> : null}
        </button>
      ))}
    </>
  )
}

export default PaperBlankChips
