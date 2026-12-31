import { crop, type Area } from './questionFocus'
import { getPdfLoadingTask } from '../pdfjsDocument'
import { planLabels } from './planLabels'
import { printedSheet, type SheetPage } from './citedSheet'

// Sheet addresses come only from the authorized file, never from the order of
// citations, numbers in the question or detail callouts on other sheets.
export async function readTitles(bytes: ArrayBuffer, signal: AbortSignal) {
  const task = await getPdfLoadingTask(bytes)
  const destroy = () => {
    void task.destroy()
  }
  signal.addEventListener('abort', destroy, { once: true })
  try {
    signal.throwIfAborted()
    const doc = await task.promise
    if (!doc.numPages || doc.numPages > 16) throw new Error('Plan size')
    const printed: (string | null)[] = []
    const pages: SheetPage[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      signal.throwIfAborted()
      const page = await doc.getPage(n)
      const { width, height } = page.getViewport({ scale: 1 })
      const details = { width, height, labels: await planLabels(page) }
      pages.push(details)
      printed.push(printedSheet(details))
    }
    return { printed, pages }
  } finally {
    signal.removeEventListener('abort', destroy)
    if (!signal.aborted) destroy()
  }
}

// Copy the selected page, preserving vector detail and orientation. Keep
// document metadata, external links and destinations to other pages out.
export async function oneSheetPdf(
  bytes: ArrayBuffer,
  page: number,
  area?: Area,
) {
  const { PDFDocument, PDFName } = await import('pdf-lib')
  const source = await PDFDocument.load(bytes, { updateMetadata: false })
  const result = await PDFDocument.create()
  const selected = source.getPage(page - 1)
  for (const key of [
    'Annots',
    'AA',
    'Metadata',
    'PieceInfo',
    'PresSteps',
    'B',
    'AF',
  ])
    selected.node.delete(PDFName.of(key))
  const [copy] = await result.copyPages(source, [page - 1])
  result.addPage(copy!)
  if (area) {
    // PDF coordinates run up from the bottom left. Evidence uses the
    // rotated, visible page from the top left, including any crop offset.
    const box = copy!.getCropBox()
    const rotation = ((copy!.getRotation().angle % 360) + 360) % 360
    const aspect = box.width / box.height
    const view = crop(
      area.boxes,
      rotation % 180 ? 1 / aspect : aspect,
      area.note,
    )
    const { x, y, w, h } = view
    const bounds =
      rotation === 90
        ? ([y, x, h, w] as const)
        : rotation === 180
          ? ([1 - x - w, y, w, h] as const)
          : rotation === 270
            ? ([1 - y - h, 1 - x - w, h, w] as const)
            : ([x, 1 - y - h, w, h] as const)
    copy!.setCropBox(
      box.x + box.width * bounds[0],
      box.y + box.height * bounds[1],
      box.width * bounds[2],
      box.height * bounds[3],
    )
  }
  const data = await result.save()
  if (data.length > 24 * 1024 * 1024) throw new Error('Sheet size')
  return new Uint8Array(data).buffer
}
