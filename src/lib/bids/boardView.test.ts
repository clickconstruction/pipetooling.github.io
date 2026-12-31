import { describe, expect, it } from 'vitest'
import { boardView } from './boardView'

describe('Bid Board view preferences', () => {
  it.each([null, 'team', 'consolidated', 'unknown'])('opens Consolidated for eligible users with %s saved', saved => {
    expect(boardView(true, saved)).toBe('consolidated')
  })

  it('honors an explicit Classic preference', () => {
    expect(boardView(true, 'classic')).toBe('classic')
  })

  it.each([null, 'team', 'classic', 'consolidated', 'unknown'])('keeps the role restriction with %s saved', saved => {
    expect(boardView(false, saved)).toBe('classic')
  })
})
