// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { drawFinalCheck } from './courseContent'
import { findCourse } from './courseRegistry'
import { forgetFinal, keepFinal, pendingFinal, restoreFinal, type FinalScope } from './finalRecovery'

const course = findCourse('osha-30-refresher')!
const scope: FinalScope = { userId: 'learner-a', course, retakeFrom: null, latestId: null }
const draw = drawFinalCheck(course, 23)
const picks = Object.fromEntries(draw.map((q) => [q.id, q.options.findIndex((o) => o.right)]))
const make = () => pendingFinal(scope, 23, picks, draw, 20)
afterEach(() => sessionStorage.clear())

it('isolates the learner, course, content version, retake and previous pass', () => {
  const a = make()
  keepFinal(scope, a)
  expect(restoreFinal({ ...scope, userId: 'learner-b' })).toBeNull()
  expect(restoreFinal({ ...scope, course: findCourse('intro-hvac')! })).toBeNull()
  expect(restoreFinal({ ...scope, course: { ...course, contentVersion: 'ffffffff' } })).toBeNull()
  expect(restoreFinal({ ...scope, retakeFrom: '2026-12-15' })).toBeNull()
  expect(restoreFinal({ ...scope, latestId: 'a newer pass' })).toBeNull()
  expect(restoreFinal({ ...scope, latestId: a.id })).toEqual(a)
})

it('rejects corrupted drafts and never clears a later attempt on a delayed response', () => {
  const a = make()
  const b = make()
  expect(b.id).not.toBe(a.id)
  for (const invalid of [{ score: 14 }, { picks: {} }, { seed: 99 }, { id: '' }, { draw: 'bad' }]) {
    keepFinal(scope, { ...a, ...invalid })
    expect(restoreFinal(scope)).toBeNull()
  }
  keepFinal(scope, b)
  forgetFinal(scope, a.id)
  expect(restoreFinal(scope)).toEqual(b)
})
