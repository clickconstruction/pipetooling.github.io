import type { PageLabel } from './astraSource'

// Keep the original visible characters, including case, punctuation and repeats.
// Skip URLs, fixture tags, rooms and prose. A sheet key is never a PDF ordinal.
const code =
  /\b(?:FP|PP|PL|MP|MEP|AD|ID|PD|PH|PS|MH|MD|FA|FS|LS|[PMEASCGT])[.-]?\d{1,4}(?:[.-]\d{1,4}){0,3}[A-Z]?\b(?![.-]\d)/gi

export function sheetParts(text: string) {
  const parts: { text: string; sheet?: string }[] = []
  let offset = 0
  const pattern = new RegExp(
    '(?:https?://|www\\.)\\S+|\\S+@\\S+|' + code.source,
    'gi',
  )
  for (const hit of text.matchAll(pattern)) {
    const token = hit[0]
    if (/[:/@]/.test(token) || /^www\./i.test(token)) continue
    const before = text.slice(0, hit.index)
    if (
      /\b(?:room|rm\.?|ref|detail|fixture|tag|type|unit|panel|grid|pdf)\s*#?\s*$/i.test(
        before,
      )
    )
      continue
    if (offset < hit.index) parts.push({ text: text.slice(offset, hit.index) })
    parts.push({ text: token, sheet: token.toUpperCase() })
    offset = hit.index + token.length
  }
  if (offset < text.length) parts.push({ text: text.slice(offset) })
  return parts
}

export type SheetPage = { labels: PageLabel[]; width: number; height: number }

// Compare whole title-block labels against each other, independently of the
// question. A repeated detail, index row or reference in the body cannot win.
export function printedSheet({
  labels,
  width,
  height,
}: SheetPage): string | null {
  const candidates = labels
    .flatMap((l) => {
      const x = (l.x + l.width / 2) / width
      const y = (l.y + l.height / 2) / height
      if (
        !(
          x >= 0.78 &&
          y >= 0.72 &&
          x <= 1 &&
          y <= 1 &&
          l.height > 0 &&
          l.width > 0
        )
      )
        return []
      const id = l.text
        .toUpperCase()
        .trim()
        .replace(/^(?:SHEET|DWG)\s*(?:NO\.?)?\s*[:#]?\s*/, '')
        .replace(/\s/g, '')
      return /^[A-Z]{1,3}[.-]?\d{1,4}(?:[.-]\d{1,4}){0,3}[A-Z]?$/.test(id)
        ? [{ id, height: l.height }]
        : []
    })
    .sort((a, b) => b.height - a.height)
  const first = candidates[0]
  if (
    !first ||
    candidates.some((c) => c.id !== first.id && c.height >= first.height * 0.95)
  )
    return null
  return first.id
}

export function citedPage(sheet: string, printed: (string | null)[]) {
  const matches = printed.flatMap((key, i) => (key === sheet ? [i + 1] : []))
  return matches.length === 1 ? matches[0] : undefined
}
