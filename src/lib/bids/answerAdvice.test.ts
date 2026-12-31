import { expect, it } from 'vitest'
import {
  comparisonAdvice,
  fableSource,
  questionAdvice,
  questionBody,
  planAdvice,
  workerAdvice,
} from './answerAdvice'
import { request } from '../../../supabase/functions/fable-estimate/estimate'
import { type Item, type Row } from './fableReview'
import { robotRfiFields } from './robotRfi'
const q =
  'Which material governs? P2 lacks the detail.\nRecommend B (Medium) - P3 shows the listed material.\nOption A - Wait for direction.\nOption B - Carry the P3 material.'
it('keeps full worker replies, exact evidence and the explicit recommendation separate', () => {
  const a = questionAdvice(q)
  expect(a.by).toBe('Astra')
  expect(a.recommended).toBe('Carry the P3 material.')
  expect(a.confidence).toBe('Medium')
  expect(questionBody(q)).toBe('Which material governs? P2 lacks the detail.')
  expect(robotRfiFields(q).question).toBe('Which material governs?')
  expect(questionBody(q.replace(/\n/g, '\r\n'))).toBe(questionBody(q))
})
it('rejects incomplete, repeated or unsupported recommendations', () => {
  for (const value of [
    q.replace('Medium', '100%'),
    q.replace('B (', 'C ('),
    q.replace('Carry the P3 material.', 'Wait for direction.'),
    q + ' extra\nmore',
    q.split('Option B')[0]!,
    q.replace('Recommend B', 'Possible choice B'),
  ]) {
    expect(workerAdvice(value)).toBeUndefined()
    expect(questionBody(value)).toBe(value)
    expect(questionAdvice(value).by).toBe('Review guide')
  }
})
it('keeps both legacy buttons and avoids guessing at unrelated wording', () => {
  const a = questionAdvice('Which?\nOption A - First choice\nOption B - Second choice')
  expect(a.options.slice(1).map((o) => o.text)).toEqual(['First choice', 'Second choice'])
  expect(questionAdvice('Do we carry four pipes or two?').options.every((o) => o.qty == null)).toBe(true)
  expect(
    questionAdvice(
      'A keynote calls for grease stub-ups at all five bays but piping reaches only two bays. Which?',
    ).options[0]?.qty,
  ).toBe(5)
  expect(questionAdvice('Are two bays enough for the grease stub-ups?').options[0]?.qty).toBeUndefined()
})
it('a conflict is provisional, with the existing count still available', () => {
  const a = planAdvice({
    count: 3,
    name: 'Unit',
    page: 3,
    source: 'P3',
    amount: null,
    rate: null,
    book: null,
    planCheck: { discrepancy: 'P4 shows two.' },
  })
  expect(a.confidence).toBe('Low')
  expect(a.why).toContain('P4 shows two')
  expect(a.options[1]?.text).toContain('Keep 3')
})
const item: Item = {
  item: 'Basin',
  qty: 2,
  unit: 'ea',
  method: 'counted',
  page: 1,
  source: 'P1',
  section: 'fixture',
  entry: 'Basin',
  amount: 120,
  rate: 60,
  hours: 2,
  match: 'direct',
}
const row: Row = { item: item.item, unit: item.unit, rate: 60, astra: [item], fable: [item] }
it('comparison rules do not give either estimator access to the other or count missing work as zero', () => {
  expect(comparisonAdvice(row)).toMatchObject({ confidence: 'High', recommended: 'Both estimates · 2 ea' })
  for (const r of [
    { ...row, fable: [] },
    { ...row, mine: 5 },
    { ...row, fable: [{ ...item, qty: 4 }] },
    { ...row, astra: [{ ...item, match: 'proxy' as const }] },
  ]) {
    const advice = comparisonAdvice(r)
    expect(advice.confidence).toBe('Low')
    expect(advice.recommended).toBe('Reconcile the drawings')
    expect(advice.options.some((o) => o.qty === 0)).toBe(false)
  }
})
it('reads the independent line recommendation only on complete structured evidence', () => {
  const why = 'The riser shows this pair. Confirm the alternate.'
  expect(fableSource('P4\nAdvice (Low) - ' + why)).toEqual({ source: 'P4', why, confidence: 'Low' })
  expect(fableSource('P2 only')).toEqual({ source: 'P2 only' })
  const body = JSON.stringify(request('test', { entries: [], miles: 1 }, 1))
  expect(body).toContain('Advice (Medium)')
  expect(body).not.toContain('Astra')
})
