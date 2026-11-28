/**
 * A login with no People file (punch list #439): the words and the doors. Pure.
 *
 * A person signs a job's paper as the roster person their login is tied to (`people.account_user_id`). A login tied
 * to no file cannot sign, so the job stays shut to them. Before this file the prompt said *Ask the office to link it
 * on People* and the office's roster said *Link it on People*, and neither named a press or offered one. The fix
 * lives on the person's desk: **Create roster row**, or **Link account** when a roster row shares the login's email.
 * So each line now names those two presses, and each has a door: the person's desk, in a new tab so the prompt and
 * the roster stay where they are, or a call to the office for someone who cannot open People.
 */
import { personDeskLink } from '../people/personKey'

export const NO_FILE_WORDS = {
  /** On the prompt, for someone who cannot open People. */
  crew: 'Your login is not tied to your file yet. Ask the office to open your desk on People and press Create roster row or Link account. Then you can sign.',
  /** On the prompt, for the office: their own desk is one press away. */
  office: 'Your login is not tied to your file yet. Open your desk and press Create roster row or Link account. Then come back here and sign.',
  /** The office's own door on the prompt. */
  openYourDesk: 'Open your desk',
  /** The crew's door on the prompt, the press a job's lookup card already carries. */
  callOffice: 'Call office',
  /** On the office's roster, at the end of a row whose login has no file. */
  rosterHasLogin: 'No file is tied to this login. On their desk, press Create roster row or Link account. Then they can sign.',
  /** On the office's roster, for someone with no login and no file. */
  rosterNoLogin: 'Not on the roster yet. Add them on People, then they can sign.',
  /** The roster's door to the person. */
  openTheirDesk: 'Open their desk',
} as const

/** The address that opens a person's desk on People, by their login: `/people?person=u:<id>`. Null with no id. */
export function deskHrefForLogin(userId: string | null | undefined): string | null {
  const search = personDeskLink({ userId: userId ?? null })
  return search ? `/people${search}` : null
}

/** `Dana Reyes`, `Dana Reyes and Lee Ortiz`, `Dana Reyes, Lee Ortiz and 2 more`: at most two names, then a count. */
export function namesInShort(names: ReadonlyArray<string>): string {
  const clean = names.map((n) => n.trim()).filter(Boolean)
  if (clean.length <= 2) return clean.join(' and ')
  return `${clean[0]}, ${clean[1]} and ${clean.length - 2} more`
}

/**
 * The roster's line over its table when someone on it cannot sign yet, or null when everyone can. It tells the office
 * who, before anybody calls: `Cannot sign yet: Dana Reyes and Lee Ortiz. Each login has no file tied to it.`
 */
export function cannotSignWords(names: ReadonlyArray<string>): string | null {
  const who = namesInShort(names)
  if (!who) return null
  const n = names.filter((x) => x.trim()).length
  return `Cannot sign yet: ${who}. ${n === 1 ? 'Their login has no file tied to it.' : 'Each login has no file tied to it.'}`
}
