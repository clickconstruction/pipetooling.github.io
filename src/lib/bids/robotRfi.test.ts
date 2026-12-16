import { expect, it } from 'vitest'
import { robotRfiFields } from './robotRfi'

it('isolates the scope decision from quantities and internal pricing', () => {
  const draft = robotRfiFields('On sheet P1, should we include Alternate A in Room 103? My count is 3 at $300.')
  expect(draft.sheet_ref).toBe('P1 · Room 103')
  expect(draft.question).toContain('Alternate A')
  expect(draft.question).not.toContain('$')
  expect(robotRfiFields('What margin should I use?').question).toBe('')
  expect(robotRfiFields('Do we furnish the sinks?').sheet_ref).toBe('')
})
