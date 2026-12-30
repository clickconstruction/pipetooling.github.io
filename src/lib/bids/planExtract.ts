import { planPageLimit, planSizeLimit } from './planSetCheck'

// Local preparation only. A shared original still has to pass the worker's
// normal file checks. Never merge folders, skip duplicates or change order.
export const sourceLimit = 64 * 1024 * 1024

export function selectedPages(text: string) {
  const chosen: number[] = []
  for (const part of text.split(',')) {
    const match = /^\s*([1-9]\d{0,5})(?:\s*-\s*([1-9]\d{0,5}))?\s*$/.exec(part)
    if (!match) return []
    const from = Number(match[1])
    const to = Number(match[2] ?? from)
    if (from <= (chosen[chosen.length - 1] ?? 0) || to < from || chosen.length + to - from >= planPageLimit)
      return []
    for (let i = from; i <= to; i++) chosen.push(i)
  }
  return chosen
}

async function fingerprint(bytes: ArrayBuffer) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, (n) => n.toString(16).padStart(2, '0')).join('')
}

export async function prepareExtract(file: File, selection: string, signal: AbortSignal) {
  const pages = selectedPages(selection)
  if (!pages.length || file.size > sourceLimit) throw new Error('Check the file and page list.')
  signal.throwIfAborted()
  const { PDFDocument } = await import('pdf-lib')
  const original = await file.arrayBuffer()
  signal.throwIfAborted()
  const source = await PDFDocument.load(original, { updateMetadata: false })
  const total = source.getPageCount()
  if (pages.some((page) => page > total))
    return { problem: 'This original has only ' + total + ' pages. Check the last page number.' } as const
  const copy = await PDFDocument.create()
  signal.throwIfAborted()
  const sheets = await copy.copyPages(
    source,
    pages.map((n) => n - 1),
  )
  for (const sheet of sheets) copy.addPage(sheet)
  copy.setTitle('Working copy · verify against original')
  const bytes = (await copy.save()).slice().buffer
  signal.throwIfAborted()
  if (bytes.byteLength > planSizeLimit)
    return { problem: 'This selection exceeds 12 MB. Check the scope and ask for a smaller file.' } as const
  const digest = await fingerprint(bytes)
  const name = 'Working-copy-' + digest.slice(0, 12)
  const map = [
    'Working copy · confirm the source, revision, notes and addenda before use.',
    'Original file · ' + file.name.replace(/[\r\n]/g, ' '),
    'Original SHA-256 · ' + (await fingerprint(original)),
    'Copy SHA-256 · ' + digest,
    pages.length + ' of ' + total + ' pages · ' + (total - pages.length) + ' omitted',
    ...pages.map((n, i) => 'Copy page ' + (i + 1) + ' → original PDF page ' + n),
  ].join('\n')
  return { name, map, bytes, total } as const
}
