/**
 * Unsaved words in the Contract library's Add and Edit forms (finding 755). The window used to close on Escape or
 * **Close** with no look at the form, so a paper's words, typed and not yet saved, went with it. These are the pure
 * parts: what a form holds as one mark, whether it changed since it opened, and the words of the ask.
 *
 * A form counts as changed only when a box reads differently from how the form opened. A copy's form opens on the
 * first paper's words, and an Edit form on the paper's own, so neither asks until something in it is changed, and a
 * change put back by hand asks nothing.
 */

/** Every box of the Add or Edit form, as the form holds it. */
export type LibraryFormFields = {
  name: string
  body: string
  format: string
  tags: string
  audience: string
  secrecy: boolean
  link: string
  versionDate: string
  /** The Add form's packet pick, and the name typed for a new packet. An Edit form has neither. */
  packet?: string
  newPacket?: string
}

/** What a form holds, as one word that differs when any box does. */
export function libraryFormMark(f: LibraryFormFields): string {
  return JSON.stringify([f.name, f.body, f.format, f.tags, f.audience, f.secrecy, f.link, f.versionDate, f.packet ?? '', f.newPacket ?? ''])
}

/** The form that is open and what it held when it opened. `key` names the form and the time it was opened. */
export type LibraryFormStart = { key: string; mark: string }

/**
 * True when the open form holds something it did not open with. No form open, or a form whose opening mark is not
 * read yet, holds nothing unsaved.
 */
export function libraryFormUnsaved(start: LibraryFormStart | null, key: string | null, mark: string | null): boolean {
  if (key == null || mark == null || start == null || start.key !== key) return false
  return start.mark !== mark
}

/** The ask before the window closes on a changed form. The red press names the act. */
export const LIBRARY_CLOSE_ASK_WORDS = {
  title: 'Close without saving?',
  body: 'This form holds changes that are not saved. Closing drops them.',
  confirm: 'Close without saving',
  cancel: 'Keep editing',
} as const
