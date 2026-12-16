/**
 * Draw on a photo (punch list #497, PR 1): what a finger put on a photo, kept apart from the photo. A person draws
 * with no tool to pick, may add one word, and **Keep it** flattens both onto a copy that sits beside the photo as
 * taken. The photo as taken is never changed: a marked copy is a second row of `job_photo_notes` whose `marked_of`
 * names its original, and it keeps the original's time and place, since a drawing is never a new proof (#496).
 *
 * Every point is a fraction of the photo, 0 to 1 across and down, so the same drawing reads the same on a phone's
 * 350 px and on the 1600 px copy. `paintMarks` is the one painter: the screen's layer and the flattened copy both go
 * through it, so what the person saw is what the copy holds. Pure: the canvas is handed in. The decode and the JPEG
 * are `photoMarksIo.ts`.
 */
import { JOB_PHOTO_WORDS } from './jobPhotoNotes'

/** A point on the photo: a fraction of its width and of its height. */
export type MarkPoint = { x: number; y: number }

/** One stroke of the finger, from touch to lift. A single point is a dot. */
export type MarkLine = { points: MarkPoint[] }

/** The one word on the photo, centred on `at`. */
export type MarkWord = { text: string; at: MarkPoint }

/** What is on the photo, and the order it was put down in, for Undo. */
export type MarkDrawing = {
  lines: MarkLine[]
  word: MarkWord | null
  order: Array<'line' | 'word'>
}

export const NO_MARKS: MarkDrawing = { lines: [], word: null, order: [] }

/** The longest word the photo takes. */
export const MARK_WORD_MAX = 24

/**
 * The pen. Literal colours, written as rgb(): a canvas cannot read a theme token, and the copy is a picture the
 * office files, so it must not follow the dark theme. Red with a white edge reads on a dark crawl space and on a
 * white wall alike.
 */
export const MARK_INK = 'rgb(220, 38, 38)'
export const MARK_EDGE = 'rgb(255, 255, 255)'

export const MARK_WORDS = {
  /** Under a new photo's tile, beside Keep this spot on the job. */
  markIt: 'Mark it',
  markAgain: 'Mark it again',
  title: 'Show where',
  hint: 'Draw on the photo with your finger.',
  addWord: 'Add a word',
  changeWord: 'Change the word',
  undo: 'Undo',
  skip: 'Skip',
  /** The big press. The job's thread gets the marked copy as a note of its own once the photo is on the job (PR 2). */
  keep: 'Keep it and tell the job',
  keeping: 'Keeping…',
  /** The word box. */
  wordLabel: 'The word',
  wordPut: 'Put it on the photo',
  wordCancel: 'Cancel',
  /** On a marked copy, wherever it is drawn. */
  marked: JOB_PHOTO_WORDS.marked,
  asTaken: 'See it as taken',
  asMarked: 'See it marked',
  /** The copy did not draw: the photo is kept as taken and nothing is lost. */
  failed: 'The marked copy did not draw. The photo is kept as taken.',
} as const

function clamp01(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0
}

/** Where a touch is on the photo: the pointer's place inside the photo's box, held to the photo's edges. */
export function markPointAt(clientX: number, clientY: number, box: { left: number; top: number; width: number; height: number }): MarkPoint {
  if (!(box.width > 0) || !(box.height > 0)) return { x: 0.5, y: 0.5 }
  return { x: clamp01((clientX - box.left) / box.width), y: clamp01((clientY - box.top) / box.height) }
}

/** The closest two points of one stroke sit: a finger at rest adds nothing. */
export const MARK_POINT_GAP = 0.004

/** A stroke with one more point, unless the finger has barely moved. */
export function withMarkPoint(points: ReadonlyArray<MarkPoint>, next: MarkPoint): MarkPoint[] {
  const last = points[points.length - 1]
  if (last && Math.hypot(next.x - last.x, next.y - last.y) < MARK_POINT_GAP) return points as MarkPoint[]
  return [...points, { x: clamp01(next.x), y: clamp01(next.y) }]
}

/** The finger lifted: its stroke joins the drawing. A stroke with no point adds nothing. */
export function withMarkLine(drawing: MarkDrawing, points: ReadonlyArray<MarkPoint>): MarkDrawing {
  if (points.length === 0) return drawing
  return { ...drawing, lines: [...drawing.lines, { points: [...points] }], order: [...drawing.order, 'line'] }
}

/** The word as the photo keeps it: one line, trimmed, cut at the cap. */
export function markWordTrimmed(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MARK_WORD_MAX)
}

/**
 * Where a new word lands: just under the end of the last stroke, where the finger was, held in from the photo's
 * edges so it is never cut. With nothing drawn, the middle of the photo.
 */
export function markWordPlace(lines: ReadonlyArray<MarkLine>): MarkPoint {
  const last = lines[lines.length - 1]?.points
  const end = last?.[last.length - 1]
  if (!end) return { x: 0.5, y: 0.5 }
  const under = end.y + 0.08 <= 0.92 ? end.y + 0.08 : end.y - 0.08
  return { x: Math.min(0.8, Math.max(0.2, end.x)), y: Math.min(0.92, Math.max(0.08, under)) }
}

/**
 * **Add a word**: the photo takes one word. A new word lands by the last stroke; a changed word keeps its place and
 * its turn in the order; an empty word takes the word off.
 */
export function withMarkWord(drawing: MarkDrawing, text: string): MarkDrawing {
  const word = markWordTrimmed(text)
  if (!word) return drawing.word ? { ...drawing, word: null, order: drawing.order.filter((o) => o !== 'word') } : drawing
  if (drawing.word) return { ...drawing, word: { ...drawing.word, text: word } }
  return { ...drawing, word: { text: word, at: markWordPlace(drawing.lines) }, order: [...drawing.order, 'word'] }
}

/** A finger dragged the word. Not a step of its own: Undo still takes back the word, not the drag. */
export function withMarkWordAt(drawing: MarkDrawing, at: MarkPoint): MarkDrawing {
  if (!drawing.word) return drawing
  return { ...drawing, word: { ...drawing.word, at: { x: clamp01(at.x), y: clamp01(at.y) } } }
}

/** **Undo**: the last thing put down comes off, a stroke or the word. */
export function markUndone(drawing: MarkDrawing): MarkDrawing {
  const last = drawing.order[drawing.order.length - 1]
  if (!last) return drawing
  const order = drawing.order.slice(0, -1)
  if (last === 'word') return { ...drawing, word: null, order }
  return { ...drawing, lines: drawing.lines.slice(0, -1), order }
}

/** Whether anything is on the photo: with nothing, **Keep it** and **Undo** are dead. */
export function hasMarks(drawing: MarkDrawing): boolean {
  return drawing.lines.length > 0 || drawing.word != null
}

/** The pen and the word at a photo's size: fractions of its long edge, so the screen and the copy match. */
export function markSizes(width: number, height: number): { ink: number; edge: number; wordPx: number; wordEdge: number } {
  const long = Math.max(1, width, height)
  const ink = Math.max(2, long * 0.009)
  const wordPx = Math.max(12, long * 0.05)
  return { ink, edge: ink + Math.max(2, long * 0.006), wordPx, wordEdge: Math.max(2, wordPx * 0.16) }
}

/** The word's font at a size, for the painter and for whoever measures the word. */
export function markWordFont(wordPx: number): string {
  return `700 ${Math.round(wordPx * 100) / 100}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`
}

/** The half-width and half-height of the word's box as fractions, for a finger landing on it. A guess by letters when nothing measured it. */
export function markWordReach(word: MarkWord, width: number, height: number, measuredPx?: number): { x: number; y: number } {
  const { wordPx } = markSizes(width, height)
  const wide = measuredPx ?? word.text.length * wordPx * 0.6
  // A finger is wider than a letter: the box is never smaller than 44 px each way on the screen that asks.
  return { x: Math.max(22, wide / 2 + wordPx * 0.3) / Math.max(1, width), y: Math.max(22, wordPx * 0.8) / Math.max(1, height) }
}

/** Whether a touch lands on the word, to drag it instead of drawing. */
export function markPointOnWord(point: MarkPoint, word: MarkWord | null, width: number, height: number, measuredPx?: number): boolean {
  if (!word) return false
  const reach = markWordReach(word, width, height, measuredPx)
  return Math.abs(point.x - word.at.x) <= reach.x && Math.abs(point.y - word.at.y) <= reach.y
}

/** The part of a 2D canvas the painter uses, so a test can hand in a recorder. */
export interface MarkCanvas {
  lineCap: string
  lineJoin: string
  lineWidth: number
  strokeStyle: unknown
  fillStyle: unknown
  font: string
  textAlign: string
  textBaseline: string
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void
  arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): void
  stroke(): void
  fill(): void
  strokeText(text: string, x: number, y: number): void
  fillText(text: string, x: number, y: number): void
}

function traceLine(ctx: MarkCanvas, points: ReadonlyArray<MarkPoint>, width: number, height: number) {
  const px = points.map((p) => ({ x: p.x * width, y: p.y * height }))
  const first = px[0]!
  ctx.beginPath()
  ctx.moveTo(first.x, first.y)
  if (px.length === 2) ctx.lineTo(px[1]!.x, px[1]!.y)
  // Through the midpoints, each point the bend: a finger's jitter reads as one curve.
  for (let i = 1; i < px.length - 1; i += 1) {
    const here = px[i]!
    const next = px[i + 1]!
    const last = i === px.length - 2
    ctx.quadraticCurveTo(here.x, here.y, last ? next.x : (here.x + next.x) / 2, last ? next.y : (here.y + next.y) / 2)
  }
  ctx.stroke()
}

/**
 * Paint the drawing at a size: every stroke's white edge first, then every stroke's red, so a crossing reads as one
 * line over another and never as a white gap; the word last, over the lines. `live` is the stroke under the finger.
 */
export function paintMarks(ctx: MarkCanvas, drawing: MarkDrawing, width: number, height: number, live: ReadonlyArray<MarkPoint> = []): void {
  const size = markSizes(width, height)
  const lines = live.length ? [...drawing.lines, { points: live as MarkPoint[] }] : drawing.lines
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const pass of [
    { style: MARK_EDGE, wide: size.edge },
    { style: MARK_INK, wide: size.ink },
  ]) {
    ctx.strokeStyle = pass.style
    ctx.fillStyle = pass.style
    ctx.lineWidth = pass.wide
    for (const line of lines) {
      const first = line.points[0]
      if (!first) continue
      if (line.points.length === 1) {
        ctx.beginPath()
        ctx.arc(first.x * width, first.y * height, pass.wide / 2, 0, Math.PI * 2)
        ctx.fill()
      } else traceLine(ctx, line.points, width, height)
    }
  }
  if (!drawing.word) return
  ctx.font = markWordFont(size.wordPx)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = size.wordEdge
  ctx.strokeStyle = MARK_EDGE
  ctx.strokeText(drawing.word.text, drawing.word.at.x * width, drawing.word.at.y * height)
  ctx.fillStyle = MARK_INK
  ctx.fillText(drawing.word.text, drawing.word.at.x * width, drawing.word.at.y * height)
}

/** A row that may be a marked copy: `marked_of` names the photo as taken. */
export type MarkedTie = { id: string; marked_of: string | null }

/** Whether a photo is a marked copy. */
export function isMarkedCopy(row: Pick<MarkedTie, 'marked_of'> | null | undefined): boolean {
  return Boolean(row?.marked_of)
}

/** The marked copy of each photo as taken, by the original's id; of several, the last in the rows as handed in (oldest first gives the newest). */
export function markedCopiesByOriginal<T extends MarkedTie>(rows: ReadonlyArray<T>): Map<string, T> {
  const by = new Map<string, T>()
  for (const r of rows) if (r.marked_of) by.set(r.marked_of, r)
  return by
}
