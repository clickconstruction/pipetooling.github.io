import type { PDFPageProxy } from 'pdfjs-dist'
import type { PageLabel } from './astraSource'

export async function planLabels(sheet: PDFPageProxy) {
  const original = sheet.getViewport({ scale: 1 })
  const labels: PageLabel[] = []
  if (original.rotation !== 0) return labels
  const text = await sheet.getTextContent().catch(() => null)
  for (const item of text?.items ?? []) {
    if (!('str' in item) || !item.str.trim()) continue
    const [a, b, c, d, x, y] = item.transform
    if (b || c || a <= 0 || d <= 0) continue
    const [left, baseline] = original.convertToViewportPoint(x, y)
    labels.push({
      text: item.str,
      x: left,
      y: baseline - item.height,
      width: item.width,
      height: item.height * 1.3,
    })
  }
  return labels
}
