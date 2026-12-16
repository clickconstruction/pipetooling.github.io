import { signedRecordRecordedDay } from './signedRecordWords'

/**
 * The day a paper was signed, for a row or a sentence (finding 840): `Dec 1, 2026`, the same words the record's
 * **Recorded:** reads. A row read `signed 2026-12-01` and the record's own sentence read `on 2026-12-01` under a line
 * that said `Dec 1, 2026`. A day that does not read is given back as it is kept, so nothing on file goes unsaid.
 */
export function paperSignedDay(signedAt: string | null | undefined): string {
  return signedRecordRecordedDay(signedAt) || (signedAt ?? '').trim()
}

/** The record's sentence under a form that was filed from paper: the day in words, then who signed. */
export function signedOnPaperSentence(input: { signedAt?: string | null; printedName?: string | null }): string {
  const day = paperSignedDay(input.signedAt)
  const name = (input.printedName ?? '').trim()
  return `Signed on paper${day ? ` on ${day}` : ''}${name ? ` by ${name}` : ''}; the signature is on the scan, not typed.`
}
