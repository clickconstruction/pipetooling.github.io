/**
 * State roll → Screen (punch list #450, PR 10): the press that carries a licensed plumber from the state's roll onto
 * the Hiring board. The roll was a list to read: the owner's funnels drew it as the first step of Hires, Identify,
 * with nothing carrying a person on to Decide. **Add to Screen** on a person's sheet makes their candidate card, on
 * Screen, with the license and what the state says of it in the card's notes.
 *
 * Pure: the card the press writes and the words around it. The read and the write are `rollToScreenIo.ts`'s.
 *
 * A card made here carries the license as *Journeyman 12345* in its license box, and that is how a second press
 * knows the person is on the board already. A card typed by hand with the license written another way is not
 * found, and the press then makes a second card, which the board's own duplicate chip catches by name.
 */
import { classWords, companyWords, countyWords, expiresWords, personName, phoneWords, type EveryoneRow } from './everyone'

/** The card's Source, so Source success counts the roll as one way in. */
export const ROLL_SOURCE = 'State roll'

/** Screen, where the card lands. */
export const SCREEN_HREF = '/prospects?tab=team&stage=screen'

export const ROLL_TO_SCREEN = {
  press: 'Add to Screen',
  adding: 'Adding…',
  door: 'Open Screen',
  added: 'They are on Screen, under Unsorted.',
  failed: 'They were not added to Screen.',
} as const

/** The license as the card keeps it: *Journeyman 12345*. */
export function rollLicenseWords(row: Pick<EveryoneRow, 'license_class' | 'license_number'>): string {
  return `${classWords(row.license_class)} ${row.license_number.trim()}`
}

/** What the state says of them, for the card's notes. Each sentence is the state's, and says so. */
export function rollCandidateNotes(row: EveryoneRow): string {
  const lines = [`From the state roll: ${rollLicenseWords(row)}, ${row.status === 'current' ? 'current' : 'lapsed'}, expires ${expiresWords(row.expires_on)}.`, `County on the state's row: ${countyWords(row.county)}.`]
  if (row.license_class === 'responsible_master' && row.company.trim()) {
    lines.push(`Answers for ${companyWords(row.company)}.`)
    if (row.business_phone.trim()) lines.push(`The company's phone, as the state lists it: ${phoneWords(row.business_phone)}.`)
  }
  return lines.join(' ')
}

/** The `team_prospects` row the press inserts, as the board's own Add candidate fills one. */
export type RollCandidateInsert = {
  master_user_id: string
  created_by: string
  name: string
  phone_number: null
  email: null
  trade: string
  source: typeof ROLL_SOURCE
  notes: string
  license: string
  status: 'active'
  role_id: null
  rank_order: number
}

/**
 * The card: their name as a person writes it, Plumbing, the license, and no number, since the state's file holds
 * no cell for anyone. It lands under Unsorted, where the office gives it a column. A find a search turned up and a
 * person here checked (punch list #454) goes in the notes with its source. A company's line never fills the phone.
 */
export function candidateFromRoll(
  row: EveryoneRow,
  by: { userId: string; masterUserId: string },
  rank: number,
  /** The checked finds as sentences (`findNoteLines`), each with its source. They go in the notes, never in the phone. */
  findLines: readonly string[] = [],
): RollCandidateInsert {
  return {
    master_user_id: by.masterUserId,
    created_by: by.userId,
    name: personName(row),
    phone_number: null,
    email: null,
    trade: 'Plumbing',
    source: ROLL_SOURCE,
    notes: [rollCandidateNotes(row), ...findLines].join(' '),
    license: rollLicenseWords(row),
    status: 'active',
    role_id: null,
    rank_order: rank,
  }
}

const STAGE_WORDS: Record<string, string> = { calling: 'in Interview', trial: 'on a Try-out', hired: 'hired', passed: 'passed on' }

/** What the sheet says of a person who has a card already, by where the card stands. */
export function onBoardWords(card: { status: string }): string {
  const where = STAGE_WORDS[card.status]
  return where ? `On the Hiring board already, ${where}.` : 'On the Hiring board already, on Screen.'
}
