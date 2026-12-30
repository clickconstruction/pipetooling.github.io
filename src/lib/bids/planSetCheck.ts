import { getPdfLoadingTask } from '../pdfjsDocument'
import { matchesPlan } from './astraSource'

export const planSizeLimit = 12 * 1024 * 1024
export const planPageLimit = 16

export function planCandidates(files: File[]) {
  const pdfs = files.filter(file => /\.pdf$/i.test(file.name))
  const names = new Set<string>()
  const duplicates = new Set<string>()
  for (const pdf of pdfs) {
    const key = pdf.name.toLowerCase()
    if (names.has(key)) duplicates.add(key)
    names.add(key)
  }
  return pdfs.map(file => ({
    file,
    path: file.webkitRelativePath || file.name,
    duplicate: duplicates.has(file.name.toLowerCase()),
  }))
}

export async function checkPlanCopy(file: File, digest: string | undefined | null, signal: AbortSignal) {
  if (file.size > planSizeLimit) return 'Over 12 MB. Ask for a smaller copy with the same sheets and a page map.'
  const bytes = await file.arrayBuffer()
  if (!new TextDecoder().decode(bytes.slice(0, 5)).startsWith('%PDF-')) return 'The file does not start with a PDF header. Check the original.'
  signal.throwIfAborted()
  const comparison = digest
    ? await matchesPlan(bytes, digest)
      ? 'Matches the file Astra used.'
      : 'Different file from Astra’s. Check revisions, page order and missing sheets.'
    : 'No saved file to compare.'
  signal.throwIfAborted()
  const task = await getPdfLoadingTask(bytes)
  const cancel = () => { void task.destroy().catch(() => undefined) }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    signal.throwIfAborted()
    const doc = await task.promise
    if (doc.numPages > planPageLimit) {
      return doc.numPages + ' pages. Astra can read up to 16. Check scope before making a working copy. ' + comparison
    }
    if (!doc.numPages) return 'No pages found. Check the original.'
    for (let page = 1; page <= doc.numPages; page++) {
      signal.throwIfAborted()
      const sheet = await doc.getPage(page)
      sheet.cleanup()
    }
    return doc.numPages + (doc.numPages === 1 ? ' page' : ' pages') + ' opened within the file limits. ' + comparison
  } finally {
    signal.removeEventListener('abort', cancel)
    await task.destroy()
  }
}
