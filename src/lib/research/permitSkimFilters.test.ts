import { expect, it } from 'vitest'
import { clearSkim, isNarrowed, matchesSkim, projectLocation, roughPlumbing, type SkimFilters } from './permitSkimFilters'

const row = { lat: 29.50, lng: -98.49, declared_value: 500000, work_type: 'New commercial', project_name: 'Complex Plans - Hope' }
const opts: SkimFilters = { ...clearSkim, work: ['Remodel', 'New build'], area: 'North', miles: 10, complex: true, hideSite: true, rate: 4, minimum: 20000 }

it('combines location, work, literal title and a plumbing minimum inclusively', () => {
  expect(matchesSkim(row, opts)).toBe(true)
  expect(matchesSkim({ ...row, work_type: 'Commercial remodel' }, opts)).toBe(true)
  for (const patch of [{ lat: null }, { lat: 30 }, { lat: 29.4241 }, { work_type: 'Commercial site work' }, { project_name: 'A complex project' }, { declared_value: 499999 }]) {
    expect(matchesSkim({ ...row, ...patch }, opts)).toBe(false)
  }
  expect(projectLocation({ lat: 29.4241, lng: -98.4936 })).toEqual({ area: 'Central', miles: 0 })
  expect(projectLocation({ lat: 0, lng: 0 }).area).toBe('Unlocated')
  expect(projectLocation(row).miles).toBeCloseTo(5.25, 1)
})
it('leaves unknowns separate and never sizes site work', () => {
  const unknown = { ...row, declared_value: null }
  expect(isNarrowed({ ...clearSkim, rate: 4 })).toBe(false)
  expect(matchesSkim(unknown, opts)).toBe(false)
  expect(matchesSkim(unknown, { ...opts, keepUnknown: true })).toBe(true)
  expect(matchesSkim(unknown, { ...opts, keepUnknown: true, value: 'known' })).toBe(false)
  expect(matchesSkim({ ...row, declared_value: 0 }, { ...clearSkim, value: 'missing' })).toBe(true)
  const site = { ...row, work_type: 'Commercial site work' }
  expect(roughPlumbing(site, 4)).toBeNull()
  expect(matchesSkim(site, { ...clearSkim, rate: 4, minimum: 1000, keepUnknown: true })).toBe(false)
  expect(matchesSkim(site, clearSkim)).toBe(true)
})
it('sizes at all nine slider stops and rejects invalid percentages', () => {
  for (let rate = 2; rate <= 6; rate += 0.5) expect(roughPlumbing(row, rate)).toBe(5000 * rate)
  for (const rate of [0, 1, 3.1, 7, NaN]) expect(roughPlumbing(row, rate)).toBeNull()
})
