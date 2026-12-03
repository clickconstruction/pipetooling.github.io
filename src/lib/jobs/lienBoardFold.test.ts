import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { LIEN_BOARD_FOLD_PRESS, LIEN_BOARD_FOLD_STORAGE_KEY, LIEN_BOARD_UNFOLD_PRESS, lienBoardFoldCount, lienBoardFoldedLine, readLienBoardFolded, writeLienBoardFolded } from './lienBoardFold'

/** A store that keeps what it is given, as a browser's does. */
function store(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & { kept: Map<string, string> } {
  const kept = new Map<string, string>()
  return { kept, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) }
}
const bins = (...counts: number[]) => counts.map((n) => ({ chips: Array.from({ length: n }, (_, i) => i) }))

describe('the Board folded to its tiles (punch list #483 step 2, finding 863)', () => {
  it('the two presses say what each does', () => {
    expect([LIEN_BOARD_FOLD_PRESS, LIEN_BOARD_UNFOLD_PRESS]).toEqual(['Fold ▴', 'Show the flow ▾'])
  })

  it('counts every paper, and only the bins that hold one', () => {
    expect(lienBoardFoldCount(bins(5, 0, 12, 14, 0))).toEqual({ papers: 31, bins: 3 })
    expect(lienBoardFoldCount([])).toEqual({ papers: 0, bins: 0 })
  })

  it('the folded line says the flow is folded and counts what it holds', () => {
    expect(plainSentence(lienBoardFoldedLine(bins(5, 0, 12, 14)))).toBe('The flow is folded · 31 papers in 3 bins')
    expect(plainSentence(lienBoardFoldedLine(bins(1)))).toBe('The flow is folded · 1 paper in 1 bin')
    expect(plainSentence(lienBoardFoldedLine(bins(0, 0)))).toBe('The flow is folded · no paper is in it')
  })

  it('the Board starts open, and a fold is kept for the login that made it (the owner’s picks of 2026-12-03)', () => {
    const s = store()
    expect(readLienBoardFolded(s, 'u1')).toBe(false)
    writeLienBoardFolded(s, 'u1', true)
    expect(readLienBoardFolded(s, 'u1')).toBe(true)
    // Another login on the same device still opens on the bins.
    expect(readLienBoardFolded(s, 'u2')).toBe(false)
    expect([...s.kept.keys()]).toEqual([`${LIEN_BOARD_FOLD_STORAGE_KEY}:u1`])
    // Opened again, the entry is gone.
    writeLienBoardFolded(s, 'u1', false)
    expect(readLienBoardFolded(s, 'u1')).toBe(false)
    expect(s.kept.size).toBe(0)
  })

  it('no login, no store and a store that throws all read as open, and none of them throws', () => {
    const s = store()
    writeLienBoardFolded(s, null, true)
    expect(s.kept.size).toBe(0)
    expect(readLienBoardFolded(s, null)).toBe(false)
    expect(readLienBoardFolded(null, 'u1')).toBe(false)
    const broken = { getItem: () => { throw new Error('refused') }, setItem: () => { throw new Error('refused') }, removeItem: () => { throw new Error('refused') } }
    expect(readLienBoardFolded(broken, 'u1')).toBe(false)
    expect(() => writeLienBoardFolded(broken, 'u1', true)).not.toThrow()
    expect(() => writeLienBoardFolded(null, 'u1', true)).not.toThrow()
  })
})
