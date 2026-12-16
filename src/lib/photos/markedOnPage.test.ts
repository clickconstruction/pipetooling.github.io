import { describe, expect, it } from 'vitest'
import { asTakenOnPage, isMarkedOnPage, jobPhotoIdsOnPage, takenIdsOffPage } from './markedOnPage'

const job = (id: string) => ({ source: 'job' as const, id })
const report = (id: string) => ({ source: 'report' as const, id })

describe('markedOnPage (punch list #497, PR 3)', () => {
  const rows = [job('n9'), job('n1'), report('r1'), job('n8'), job('n9')]
  // n9 was drawn on n1, which is on the page. n8 was drawn on n0, which is not.
  const takenOf = new Map([
    ['n9', 'n1'],
    ['n8', 'n0'],
  ])

  it('asks the ties for the job photos shown, each once', () => {
    expect(jobPhotoIdsOnPage(rows)).toEqual(['n9', 'n1', 'n8'])
    expect(jobPhotoIdsOnPage([report('r1')])).toEqual([])
  })

  it('says marked on a job photo with a tie, and on nothing else', () => {
    expect(isMarkedOnPage(job('n9'), takenOf)).toBe(true)
    expect(isMarkedOnPage(job('n1'), takenOf)).toBe(false)
    // A report's photo that shares an id with a copy is not the copy.
    expect(isMarkedOnPage(report('n9'), takenOf)).toBe(false)
    expect(isMarkedOnPage(job('n9'), null)).toBe(false)
    expect(isMarkedOnPage(null, takenOf)).toBe(false)
  })

  it('reads by id only the photos as taken that are off the page', () => {
    expect(takenIdsOffPage(rows, takenOf)).toEqual(['n0'])
    expect(takenIdsOffPage(rows, null)).toEqual([])
  })

  it('goes to the photo as taken among the rows shown, by its place', () => {
    expect(asTakenOnPage({ rows, open: rows[0], takenOf, offPage: null })).toEqual({ kind: 'onPage', index: 1 })
  })

  it('goes to a photo read from off the page, by its row', () => {
    const n0 = job('n0')
    expect(asTakenOnPage({ rows, open: rows[3], takenOf, offPage: new Map([['n0', n0]]) })).toEqual({ kind: 'offPage', row: n0 })
  })

  it('offers no press when the photo is neither shown nor read, from the photo as taken, or from a report’s photo', () => {
    expect(asTakenOnPage({ rows, open: rows[3], takenOf, offPage: null })).toBeNull()
    expect(asTakenOnPage({ rows, open: rows[1], takenOf, offPage: null })).toBeNull()
    expect(asTakenOnPage({ rows, open: rows[2], takenOf, offPage: null })).toBeNull()
    expect(asTakenOnPage({ rows, open: undefined, takenOf, offPage: null })).toBeNull()
  })
})
