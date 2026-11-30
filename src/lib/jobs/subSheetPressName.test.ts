import { describe, expect, it } from 'vitest'
import { subSheetPressName } from './subSheetPressName'

// Made-up people, jobs and addresses.
describe('subSheetPressName (finding 593)', () => {
  it('begins with the words of the press, then says whose sheet and which job', () => {
    expect(subSheetPressName('More', { sub: 'Dana Whitfield', jobNumber: '1139', jobName: 'Kingsbury Clinic', address: '12 Alder Row' })).toBe('More for Dana Whitfield, job 1139 Kingsbury Clinic')
    expect(subSheetPressName('More', { sub: 'Dana Whitfield', jobNumber: '1139', jobName: null, address: null })).toBe('More for Dana Whitfield, job 1139')
  })

  it('two rows read apart: another job, or another sub on the same job', () => {
    const a = subSheetPressName('More', { sub: 'Dana Whitfield', jobNumber: '1139', jobName: 'Kingsbury Clinic', address: null })
    const b = subSheetPressName('More', { sub: 'Dana Whitfield', jobNumber: '1140', jobName: 'Alder Row Lofts', address: null })
    const c = subSheetPressName('More', { sub: 'Theo Marsh', jobNumber: '1139', jobName: 'Kingsbury Clinic', address: null })
    expect(new Set([a, b, c]).size).toBe(3)
  })

  it('a sheet with no job number is told by its job’s name or its address', () => {
    expect(subSheetPressName('More', { sub: 'Dana Whitfield', jobNumber: null, jobName: 'Alder Row Lofts', address: '12 Alder Row' })).toBe('More for Dana Whitfield, Alder Row Lofts')
    expect(subSheetPressName('More', { sub: 'Dana Whitfield', jobNumber: '  ', jobName: '', address: '12 Alder Row' })).toBe('More for Dana Whitfield, 12 Alder Row')
  })

  it('a sheet that names nothing still says more than More', () => {
    expect(subSheetPressName('More', { sub: null, jobNumber: null, jobName: null, address: null })).toBe('More for this sheet')
    expect(subSheetPressName('More', { sub: 'Dana Whitfield', jobNumber: null, jobName: null, address: null })).toBe('More for Dana Whitfield')
  })
})
