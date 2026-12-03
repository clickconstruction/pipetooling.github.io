/**
 * A paper's blanks in the send window, each as a chip against the value it will read (the last step of the way the
 * owner picked for a paper's blanks, **Yes, build B**). The library's strip says what each blank is
 * (`paperBlankChips.ts`). This one says what a signer will read in its place: the value in bold with where it comes
 * from, amber with its door when it has none, and a line to fill by pen for a blank nobody fills.
 *
 * It changes no rule of the send. The press already refuses a paper with an empty blank (`blankHoldForSend` in
 * `personPaperSendIo.ts`), in the words of `blankSendHold.ts`. This shows the same thing early, and follows the
 * window's **Signer name** and **Title** boxes as they are typed (the owner's words: *stays live but should be
 * reactive*). So the press stays live, and its answer is never a surprise.
 *
 * A send with no row yet (a quick-send pick, a party's first paper) shows what is known now, the owner's pick: the
 * signer's two blanks from the boxes and the company's two from Settings. A blank the site fills cannot be read until
 * the paper is made, and its chip says so.
 *
 * Pure: no React, no supabase.
 */
import { blankDoor, type BlankHoldFacts } from './blankSendHold'
import { blankChips } from './paperBlankChips'
import type { PlainBlank } from './plainPaperBlanks'

/** What the window read before anything was typed: the copy's values, or what is known of a send with no row. */
export interface SendBlankGround {
  /** True when the send lands on a saved copy, whose row every value was read from. */
  hasRow: boolean
  /** Each blank's value by its key, read as the signer's page reads it. A blank with none is left out. */
  values: Readonly<Record<string, string>>
  facts: BlankHoldFacts
}

/** A send with no row and nothing read yet: only the typed boxes are known. */
export const NO_ROW_GROUND: SendBlankGround = { hasRow: false, values: {}, facts: { siteNamed: false, addressCanPrint: false } }

/**
 * The values with the window's two boxes laid over them, as the send lays them over the copy's row: a typed name
 * wins and an empty box keeps the name the row had, and the title is the box alone.
 */
export function withTypedSigner(values: Readonly<Record<string, string>>, typed: { name: string; title: string }): Record<string, string> {
  const out: Record<string, string> = { ...values }
  const name = typed.name.trim()
  if (name) out.signer_name = name
  const title = typed.title.trim()
  if (title) out.signer_title = title
  else delete out.signer_title
  return out
}

interface ChipBase {
  id: string
  label: string
  /** Where the value comes from, in the few words a chip has room for. */
  from: string
}

export type SendBlankChip =
  | (ChipBase & { kind: 'app'; blank: PlainBlank; state: 'filled'; value: string })
  /** No value: the send is held for it, and `door` says where a person sets it. */
  | (ChipBase & { kind: 'app'; blank: PlainBlank; state: 'empty'; door: string })
  /** A blank the site fills, on a send with no row yet: its value shows once the paper is made. */
  | (ChipBase & { kind: 'app'; blank: PlainBlank; state: 'later' })
  /** A name in square brackets: nobody fills it, and the signer reads a line. */
  | (ChipBase & { kind: 'ruled' })

export const SEND_BLANK_WORDS = {
  heading: 'Blanks in this paper',
  /** In a ruled blank's value place. */
  byPen: 'a line to fill by pen',
  /** In the value place of a blank with no value. */
  noValue: 'no value yet',
  /** In the value place of a site's blank before the paper is made. */
  later: 'shows once the paper is made',
  /** Beside the press, after how many blanks are empty. */
  heldLead: 'Send email will hold this paper.',
} as const

/** The chips of a send: each blank once, in the order it is first typed, against the value it reads now. */
export function sendBlankChips(body: string | null | undefined, format: string | null | undefined, ground: SendBlankGround, typed: { name: string; title: string }): SendBlankChip[] {
  const values = withTypedSigner(ground.values, typed)
  return blankChips(body, format).map((chip): SendBlankChip => {
    if (chip.kind === 'ruled') return { kind: 'ruled', id: chip.id, label: chip.label, from: chip.from }
    const base = { kind: 'app' as const, id: chip.id, label: chip.label, from: chip.from, blank: chip.blank }
    const value = values[chip.blank.key]
    if (value) return { ...base, state: 'filled', value }
    if (!ground.hasRow && chip.filled && chip.blank.source === 'site') return { ...base, state: 'later' }
    return { ...base, state: 'empty', door: blankDoor(chip.blank, ground.facts) }
  })
}

/**
 * The line beside the press while a blank is known to be empty, or null when none is. Each chip says its own door, so
 * this says only how many and what the press will do. A site's blank on a send with no row is not counted: nothing is
 * known of it yet.
 */
export function sendBlankHeldLine(chips: readonly SendBlankChip[]): string | null {
  const empty = chips.filter((c) => c.kind === 'app' && c.state === 'empty').length
  if (empty === 0) return null
  return `${empty === 1 ? '1 blank has' : `${empty} blanks have`} no value yet. ${SEND_BLANK_WORDS.heldLead}`
}

/** A chip as one sentence, for a screen reader: `The signer’s name: Dana Example, from the send.` */
export function sendBlankChipSays(chip: SendBlankChip): string {
  if (chip.kind === 'ruled') return `${chip.label}: ${SEND_BLANK_WORDS.byPen}.`
  if (chip.state === 'filled') return `${chip.label}: ${chip.value}, ${chip.from}.`
  if (chip.state === 'later') return `${chip.label}: ${SEND_BLANK_WORDS.later}.`
  return `${chip.label}: ${SEND_BLANK_WORDS.noValue}. ${chip.door}`
}
