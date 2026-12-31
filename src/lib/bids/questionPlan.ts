import {
  findSourceLabel,
  sourceReferences,
  type PageLabel,
  type SourceTarget,
} from './astraSource'

// A sheet number is not a PDF page. Only an explicit PDF citation selects
// a numeric page. All other hints need a unique match in the actual file.
export function questionHints(question: string) {
  question = question.replace(/https?:\/\/\S+/gi, ' ')
  const pages = new Set<number>()
  for (const m of question.matchAll(
    /\bPDF\s*(?:pages?|pp?\.?)?\s*#?\s*(\d+)\b(?![.]\d)/gi,
  ))
    pages.add(Number(m[1]))
  const sheets = new Set<string>()
  for (const m of question
    .toUpperCase()
    .matchAll(
      /\b(?:[PMEASC]|FP|PL|MP|MEP|AD|ID)[.-]?\d{1,4}(?:[.-]\d+)*[A-Z]?\b/g,
    ))
    sheets.add(m[0])
  return {
    pages: [...pages],
    sheets: [...sheets],
    targets: sourceReferences(question).targets,
  }
}

export function initialSheet(
  hints: ReturnType<typeof questionHints>,
  labels: PageLabel[][],
) {
  const { pages, sheets, targets } = hints
  if (pages.length > 1) return null
  if (pages.length)
    return pages[0]! > 0 && pages[0]! <= labels.length ? pages[0]! : null
  if (sheets.length > 1 && labels.length > 1) return null
  const matches = labels.flatMap((list, i) => {
    const found = sheets.length
      ? list.some((item) => sheets.includes(item.text.trim().toUpperCase()))
      : targets.some((t) => findSourceLabel(list, t))
    return found ? [i + 1] : []
  })
  return matches.length === 1 ? matches[0]! : labels.length === 1 ? 1 : null
}

export function questionFocus(
  labels: PageLabel[],
  targets: SourceTarget[],
  width: number,
  height: number,
) {
  for (const target of targets) {
    const hit = findSourceLabel(labels, target)
    if (
      !hit ||
      !(
        hit.width > 0 &&
        hit.height > 0 &&
        hit.x >= 0 &&
        hit.y >= 0 &&
        hit.x + hit.width <= width &&
        hit.y + hit.height <= height
      )
    )
      continue
    // Keep space for symbols above a room label. Coordinates are PDF viewport units.
    const w = Math.min(
      width,
      Math.max(width * 0.28, hit.height * 23, hit.width * 1.7),
    )
    const h = Math.min(height, w * 0.54)
    const x = Math.max(0, Math.min(width - w, hit.x + hit.width / 2 - w / 2))
    const y = Math.max(
      0,
      Math.min(
        height - h,
        hit.y + hit.height / 2 - h * (target.kind === 'room' ? 0.67 : 0.32),
      ),
    )
    return { target, hit, x, y, w, h }
  }
  return null
}

// A cited sheet ID can appear in a cross-reference on another drawing.
// Rank matching text for browsing without asserting that it is the sheet title.
export function sheetChoices(
  hints: ReturnType<typeof questionHints>,
  pages: PageLabel[][],
) {
  return pages
    .map((labels, i) => {
      const page = i + 1
      const target = hints.targets.find((t) => findSourceLabel(labels, t))
      const sheet = hints.sheets.find((key) =>
        labels.some((l) => l.text.trim().toUpperCase() === key),
      )
      const score =
        (hints.pages.includes(page) ? 4 : 0) +
        (target ? 2 : 0) +
        (sheet ? 1 : 0)
      return { page, sheet, score }
    })
    .sort((a, b) => b.score - a.score || a.page - b.page)
}
