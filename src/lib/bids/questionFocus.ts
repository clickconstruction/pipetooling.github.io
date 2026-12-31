import { citedPage, sheetParts, type SheetPage } from './citedSheet'
import {
  findSourceLabel,
  sourceReferences,
  type PageLabel,
} from './astraSource'

export type Box = { x: number; y: number; w: number; h: number }
export type Area = {
  phrase: string
  note: boolean
  boxes: Box[]
  suggested: boolean
}
export type Drawing = { sheet: string; page: number; areas: Area[] }

// Move the actual question to the front without inventing options or dropping context.
export function decisionText(text: string) {
  const end = text.indexOf('?') + 1
  if (!end || end - 1 !== text.lastIndexOf('?'))
    return { ask: text, context: '' }
  const before = text.slice(0, end)
  const boundary = Math.max(
    before.lastIndexOf('. '),
    before.lastIndexOf('! '),
    before.lastIndexOf('\n'),
  )
  const start = boundary + 1
  const ask = text.slice(start, end).trim()
  if (
    !ask ||
    ask.length < 6 ||
    /\b(?:no|fig|sq|ft|ref|approx|vs|dia)\.$/i.test(text.slice(0, start).trim())
  )
    return { ask: text, context: '' }
  return {
    ask,
    context: [text.slice(0, start).trim(), text.slice(end).trim()]
      .filter(Boolean)
      .join(' '),
  }
}

function labelBox(l: PageLabel, p: SheetPage): Box {
  return {
    x: l.x / p.width,
    y: l.y / p.height,
    w: l.width / p.width,
    h: l.height / p.height,
  }
}
function inside(b: Box) {
  return (
    b.x >= 0 &&
    b.y >= 0 &&
    b.w > 0 &&
    b.h > 0 &&
    b.x + b.w <= 1.000001 &&
    b.y + b.h <= 1.000001
  )
}

// Older questions have no visual coordinates. Use exact text only. A
// number elsewhere on a drawing isn't enough to identify a keyed note.
function labelAreas(text: string, p: SheetPage): Area[] {
  const areas: Area[] = []
  for (const target of sourceReferences(text).targets) {
    const label = findSourceLabel(p.labels, target)
    if (label && inside(labelBox(label, p)))
      areas.push({
        phrase: target.label,
        note: false,
        suggested: false,
        boxes: [labelBox(label, p)],
      })
  }
  const headers = p.labels.filter((l) =>
    /\b(?:KEY\s*NOTES|KEYED NOTES)\b/i.test(l.text),
  )
  for (const m of text.matchAll(
    /\b(?:key\s*note|keyed note|note)\s*#?(\d{1,3})\b/gi,
  )) {
    const numbers = p.labels.filter((l) => l.text.trim() === m[1])
    const notes = numbers.filter((n) =>
      headers.some(
        (h) =>
          n.y > h.y &&
          n.y - h.y < p.height * 0.26 &&
          Math.abs(n.x - h.x) < p.width * 0.035,
      ),
    )
    if (notes.length !== 1) continue
    const n = notes[0]!
    const line = p.labels.filter(
      (l) =>
        l.x > n.x &&
        l.x - n.x < p.width * 0.17 &&
        Math.abs(l.y - n.y) < n.height * 0.8 &&
        l.text.trim().length >= 4,
    )
    if (!line.length) continue
    const box = labelBox(
      { ...n, width: Math.max(...line.map((l) => l.x + l.width)) - n.x },
      p,
    )
    if (inside(box))
      areas.push({ phrase: m[0], note: true, suggested: false, boxes: [box] })
    const tags = numbers
      .filter(
        (l) =>
          l.x < n.x - p.width * 0.04 &&
          Math.abs(l.height - n.height) < n.height * 0.28,
      )
      .map((l) => labelBox(l, p))
      .filter(inside)
    if (tags.length && tags.length <= 16)
      areas.push({
        phrase: 'Possible tags · ' + m[1],
        note: false,
        suggested: false,
        boxes: tags,
      })
  }
  return areas.slice(0, 8)
}

export function drawingAreas(
  question: string,
  printed: (string | null)[],
  pages: SheetPage[],
  focus: unknown,
): Drawing[] {
  const parts = sheetParts(question)
  const sheets = new Set(parts.flatMap((p) => (p.sheet ? [p.sheet] : [])))
  const drawings: Drawing[] = []
  for (const sheet of sheets) {
    const page = citedPage(sheet, printed)
    if (!page || !pages[page - 1]) continue
    const areas: Area[] = []
    for (const pin of Array.isArray(focus) ? focus.slice(0, 16) : []) {
      if (
        pin?.sheet !== sheet ||
        pin.page !== page ||
        !['drawing', 'note'].includes(pin.role) ||
        typeof pin.phrase !== 'string' ||
        pin.phrase.trim().length < 2 ||
        pin.phrase.length > 90 ||
        !question.includes(pin.phrase) ||
        ![pin.x, pin.y, pin.w, pin.h].every(Number.isInteger) ||
        pin.w > 800 ||
        pin.h > 800
      )
        continue
      const box = {
        x: pin.x / 1000,
        y: pin.y / 1000,
        w: pin.w / 1000,
        h: pin.h / 1000,
      }
      if (!inside(box)) continue
      const note = pin.role === 'note'
      let area = areas.find((a) => a.phrase === pin.phrase && a.note === note)
      if (!area) {
        area = { phrase: pin.phrase, note, boxes: [], suggested: true }
        areas.push(area)
      }
      area.boxes.push(box)
    }
    if (!areas.length) {
      // Scope text to the relevant sheet in a multi-sheet comparison.
      const local =
        sheets.size === 1
          ? question
          : parts
              .flatMap((p, i) =>
                p.sheet === sheet ? [parts[i + 1]?.text ?? ''] : [],
              )
              .join(' ')
      areas.push(...labelAreas(local, pages[page - 1]!))
    }
    drawings.push({
      page,
      sheet,
      areas: areas.sort((a, b) => Number(a.note) - Number(b.note)),
    })
  }
  return drawings
}

export function crop(boxes: Box[], aspect: number, note: boolean): Box {
  if (!boxes.length) return { x: 0, y: 0, w: 1, h: 1 }
  const left = Math.min(...boxes.map((b) => b.x)),
    top = Math.min(...boxes.map((b) => b.y))
  const right = Math.max(...boxes.map((b) => b.x + b.w)),
    bottom = Math.max(...boxes.map((b) => b.y + b.h))
  const w = Math.min(
    1,
    Math.max(
      note ? 0.17 : 0.23,
      (right - left) * 1.3,
      ((bottom - top) / aspect) * 1.35,
    ),
  )
  const h = Math.min(
    1,
    Math.max((bottom - top) * 1.3, (w * aspect) / (note ? 4 : 1.75)),
  )
  return {
    x: Math.max(0, Math.min(1 - w, (left + right - w) / 2)),
    y: Math.max(0, Math.min(1 - h, (top + bottom - h) / 2)),
    w,
    h,
  }
}

// Only explicit complete reply lines are offered. Never guess at the split in free prose.
export function suggestedReplies(text: string) {
  const match =
    /\nOption A - ([^\n\r]{2,100})\r?\nOption B - ([^\n\r]{2,100})$/.exec(
      text.trim(),
    )
  if (!match?.[1] || !match[2] || match[1].trim() === match[2].trim()) return []
  return [match[1].trim(), match[2].trim()].filter(Boolean)
}
