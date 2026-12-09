/**
 * An address in two lines, for the documents the Bids builders write. In a file of its own with no browser
 * global (punch list #491, PR 9), so a kernel the edge copies can import it. `htmlDoc.ts` exports it again.
 */

/** Split address on first comma into [street, city/state/zip] for combined documents. */
export function addressLines(addr: string): string[] {
  const trimmed = (addr ?? '').trim()
  if (!trimmed) return ['']
  const commaIdx = trimmed.indexOf(',')
  if (commaIdx < 0) return [trimmed]
  return [trimmed.slice(0, commaIdx).trim(), trimmed.slice(commaIdx + 1).trim()]
}
