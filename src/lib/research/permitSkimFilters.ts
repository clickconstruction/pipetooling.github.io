import { permitCity } from '../../../supabase/functions/_shared/permitCities'
import { haversineMeters } from '../jobTravelEstimate'
import type { ResearchPermitRow } from './permitResearch'

type Row = Pick<ResearchPermitRow, 'work_type' | 'project_name' | 'declared_value' | 'lat' | 'lng'>
const center = permitCity('San Antonio')?.center
export const areas = ['Central', 'North', 'East', 'South', 'West', 'Unlocated'] as const
export const kinds = ['Remodel', 'New build', 'Addition', 'Unclassified'] as const
export type SkimFilters = {
  work: (typeof kinds[number])[]
  hideSite: boolean
  complex: boolean
  value: 'all' | 'known' | 'missing'
  area: typeof areas[number] | ''
  miles: number
  rate: number
  minimum: number
  keepUnknown: boolean
}
export const clearSkim: SkimFilters = { work: [], hideSite: false, complex: false, value: 'all', area: '', miles: 0, rate: 0, minimum: 0, keepUnknown: false }

export function projectLocation({ lat, lng }: Pick<Row, 'lat' | 'lng'>): { area: typeof areas[number]; miles: number | null } {
  if (!center || lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < 25 || lat > 37 || lng < -107 || lng > -93)
    return { area: 'Unlocated', miles: null }
  const miles = haversineMeters(center, { lat, lng }) / 1609.344
  const y = lat - center.lat
  const x = (lng - center.lng) * Math.cos(center.lat * Math.PI / 180)
  return { miles, area: miles <= 2 ? 'Central' : Math.abs(y) >= Math.abs(x) ? y > 0 ? 'North' : 'South' : x > 0 ? 'East' : 'West' }
}

export function projectWork(row: Pick<Row, 'work_type'>) {
  switch (row.work_type?.trim().toLowerCase()) {
    case 'commercial site work': case 'site work': return 'Site work'
    case 'commercial remodel': case 'remodel': return 'Remodel'
    case 'commercial addition': case 'addition': return 'Addition'
    case 'new commercial': case 'new construction': case 'new building': return 'New build'
    default: return 'Unclassified'
  }
}
export function roughPlumbing(row: Pick<Row, 'declared_value' | 'work_type'>, rate: number) {
  const value = row.declared_value
  if (projectWork(row) === 'Site work' || value == null || !Number.isFinite(value) || value <= 0 || !Number.isInteger(rate * 2) || rate < 2 || rate > 6) return null
  return value * rate / 100
}

export function isNarrowed(f: SkimFilters) {
  return Boolean(f.work.length || f.hideSite || f.complex || f.value !== 'all' || f.area || f.miles || (f.rate && f.minimum))
}

export function matchesSkim(row: Row, f: SkimFilters) {
  const work = projectWork(row)
  if (work === 'Site work' ? f.hideSite || f.work.length > 0 : f.work.length && !f.work.includes(work)) return false
  if (f.complex && !/^\s*complex plans\b/i.test(row.project_name ?? '')) return false
  const known = row.declared_value != null && Number.isFinite(row.declared_value) && row.declared_value > 0
  if (f.value === 'known' && !known || f.value === 'missing' && known) return false
  if (f.area || f.miles) {
    const loc = projectLocation(row)
    if (f.area && loc.area !== f.area || f.miles && (loc.miles == null || loc.miles > f.miles)) return false
  }
  if (f.rate && f.minimum) {
    const amount = roughPlumbing(row, f.rate)
    return amount == null ? f.keepUnknown && work !== 'Site work' : amount >= f.minimum
  }
  return true
}
