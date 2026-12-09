/**
 * An estimate's number as a person reads it on the estimate's own page: `Estimate #229`.
 *
 * The bare `# 229` stood beside a change order's chip, a bid's number and a site's name, and read as any of
 * them. A change order keeps an estimate number too, so the words say which number this is.
 */
export function estimateNumberWords(estimateNumber: number | string | null | undefined): string {
  const n = estimateNumber == null ? '' : String(estimateNumber).trim()
  return n ? `Estimate #${n}` : 'Estimate'
}
