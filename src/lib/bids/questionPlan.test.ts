import { it, expect } from 'vitest'
import {
  initialSheet,
  questionFocus,
  questionHints,
  sheetChoices,
} from './questionPlan'
const label = (text: string) => ({
  x: 125,
  y: 145,
  width: 64,
  height: 12,
  text,
})
const room = label('103 Wellness')
const hints = questionHints('On P1 (PDF page 2), include Room 103?')
it('distinguishes sheet names, rooms and explicit one-based PDF citations', () => {
  expect(initialSheet(hints, [[label('P1')], [room]])).toBe(2)
  expect(
    initialSheet(questionHints('P1.2, room 103?'), [[room], [label('P1.2')]]),
  ).toBe(2)
  expect(
    initialSheet(questionHints('P1.2, room 103?'), [
      [label('P1.2')],
      [label('P1.2')],
    ]),
  ).toBeNull()
  expect(initialSheet(questionHints('Room 103?'), [[], [room]])).toBe(2)
  expect(initialSheet(questionHints('Room 103?'), [[room], [room]])).toBeNull()
  expect(initialSheet(questionHints('PDF page 3'), [[room]])).toBeNull()
  expect(initialSheet(questionHints('PDF page 0'), [[room]])).toBeNull()
  expect(
    initialSheet(questionHints('Include 2 fixtures?'), [[], []]),
  ).toBeNull()
  expect(
    initialSheet(questionHints('https://example.invalid/pdf/2'), [[], []]),
  ).toBeNull()
})
it('uses an unambiguous label, leaves room for context and clamps the crop to the sheet', () => {
  for (const pos of [{ x: 0, y: 0 }, { x: 930, y: 580 }, room]) {
    const focus = questionFocus(
      [{ ...room, ...pos }],
      hints.targets,
      1000,
      600,
    )!
    expect(focus.target.label).toBe('Room 103')
    expect(focus.x).toBeGreaterThanOrEqual(0)
    expect(focus.y).toBeGreaterThanOrEqual(0)
    expect(focus.x + focus.w).toBeLessThanOrEqual(1000)
    expect(focus.y + focus.h).toBeLessThanOrEqual(600)
    expect(focus.w).toBeGreaterThan(200)
  }
  for (const labels of [
    [],
    [room, room],
    [label('Room 103 is an alternate')],
    [{ ...room, x: -1 }],
    [label('1030')],
  ])
    expect(questionFocus(labels, hints.targets, 1000, 600)).toBeNull()
})
it('offers several cited drawings without assuming the first page is the answer', () => {
  const multi = questionHints('Compare P1.2 and P3.4 for Room 103')
  const pages = [
    [],
    [label('P1.2')],
    [room, label('P3.4')],
    [label('P1.2')],
    [],
  ]
  expect(initialSheet(multi, pages)).toBeNull()
  expect(initialSheet(multi, [[], [label('P1.2')]])).toBeNull()
  expect(sheetChoices(multi, pages).map((x) => x.page)).toEqual([3, 2, 4, 1, 5])
  expect(sheetChoices(multi, [[], [], []]).map((x) => x.page)).toEqual([
    1, 2, 3,
  ])
  const explicit = questionHints('PDF page 3 or PDF page 4?')
  expect(initialSheet(explicit, pages)).toBeNull()
  expect(sheetChoices(explicit, pages).map((x) => x.page)).toEqual([
    3, 4, 1, 2, 5,
  ])
})
