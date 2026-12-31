import { expect, it } from 'vitest'
import {
  crop,
  decisionText,
  drawingAreas,
  suggestedReplies,
} from './questionFocus'

const sheet = { width: 1000, height: 700, labels: [] }
const pin = {
  phrase: 'branch',
  sheet: 'PP3',
  page: 2,
  role: 'drawing',
  x: 50,
  y: 200,
  w: 60,
  h: 20,
}
const question =
  'PP3 shows a branch. Should we carry this branch or exclude it? Keep the valve.'
it('leads with the decision and keeps surrounding information', () => {
  expect(decisionText(question)).toEqual({
    ask: 'Should we carry this branch or exclude it?',
    context: 'PP3 shows a branch. Keep the valve.',
  })
  expect(decisionText('Why? How?').ask).toBe('Why? How?')
  expect(suggestedReplies(question)).toEqual([])
  expect(
    suggestedReplies(
      question + '\nOption A - Carry branch\nOption B - Omit branch',
    ),
  ).toEqual(['Carry branch', 'Omit branch'])
})
it('keeps marks on the verified page and groups matching phrases', () => {
  const result = drawingAreas(
    question,
    ['A1', 'PP3'],
    [sheet, sheet],
    [
      pin,
      { ...pin, x: 550 },
      { ...pin, role: 'note', phrase: 'valve' },
      { ...pin, page: 1 },
      { ...pin, x: 999 },
      { ...pin, phrase: 'unknown' },
      { ...pin, h: -2 },
    ],
  )
  expect(result[0]?.areas.map((a) => [a.note, a.boxes.length])).toEqual([
    [false, 2],
    [true, 1],
  ])
  expect(drawingAreas(question, ['PP3', 'PP3'], [sheet, sheet], [pin])).toEqual(
    [],
  )
  expect(drawingAreas(question, ['PP3'], [sheet], [pin])[0]?.areas).toEqual([])
  expect(drawingAreas(question, [null], [sheet], [pin])).toEqual([])
})
it('does not transfer a detail between sheets', () => {
  const page = {
    ...sheet,
    labels: [{ text: 'Detail 3', x: 40, y: 100, width: 20, height: 10 }],
  }
  expect(
    drawingAreas('P1 detail 3 or P2?', ['P1', 'P2'], [page, page], []).map(
      (d) => d.areas.length,
    ),
  ).toEqual([1, 0])
})
it('matches a keyed note under a unique header and treats other numbers only as possible tags', () => {
  const label = (text: string, x: number, y: number) => ({
    text,
    x,
    y,
    width: 10,
    height: 10,
  })
  const page = {
    ...sheet,
    labels: [
      label('Plumbing Key Notes', 620, 10),
      label('7', 625, 45),
      label('Wall outlet', 642, 45),
      label('7', 200, 340),
    ],
  }
  const run = () =>
    drawingAreas('Read P1 keynote 7?', ['P1'], [page], null)[0]?.areas
  expect(run()?.map((a) => a.phrase)).toEqual([
    'Possible tags · 7',
    'keynote 7',
  ])
  page.labels.push(label('7', 626, 64))
  expect(run()).toEqual([])
})
it('fits all boxes within the displayed page, even at the edges', () => {
  const boxes = [
    { x: 0, y: 0.5, w: 0.1, h: 0.1 },
    { x: 0.9, y: 0.94, w: 0.1, h: 0.06 },
  ]
  const v = crop(boxes, 1.5, false)
  expect(v.x).toBe(0)
  expect(v.w).toBe(1)
  expect(v.y + v.h).toBe(1)
  expect(crop([], 2, true)).toEqual({ x: 0, y: 0, w: 1, h: 1 })
})
