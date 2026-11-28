import { describe, expect, it } from 'vitest'
import { companyPermitKeys, companyPermitLines, companyPermitTotal, foldCompanyPermits, permitDay, type CompanyPermits } from './companyPermits'
import { nameKey } from '../../../supabase/functions/_shared/permitLookup'
import { sentenceParts } from '../valuesInPlace'

// Every company, city count, day and phone here is made up.
const plain = (text: string) => sentenceParts(text).map((p) => (typeof p === 'string' ? p : p.text)).join('')
const values = (text: string) => sentenceParts(text).filter((p) => typeof p !== 'string').map((p) => (p as { text: string }).text)

describe('companyPermitKeys', () => {
  it('keys a company the way the permit ledger keys a name', () => {
    expect(companyPermitKeys('SAMPLE PLUMBING LLC')).toEqual([nameKey('Sample Plumbing')!])
    expect(companyPermitKeys('Sample Plumbing, LLC')).toEqual(['sampleplumbing'])
    // The key is the ledger's own, quirks and all: whatever `nameKey` makes of a name is what a permit was stored under.
    expect(companyPermitKeys('Sample Plumbing, L.L.C.')).toEqual([nameKey('Sample Plumbing, L.L.C.')!])
  })
  it('looks under each side of a DBA, since a city writes the trading name alone', () => {
    expect(companyPermitKeys('PAT SAMPLE JR DBA SAMPLE SERVICES')).toEqual(['patsamplejrsampleservices', 'patsamplejr', 'sampleservices'])
    expect(companyPermitKeys('PAT SAMPLE D/B/A SAMPLE SERVICES')).toContain('sampleservices')
    // DBA inside a word is not a DBA.
    expect(companyPermitKeys('ADOBA PLUMBING')).toEqual(['adobaplumbing'])
  })
  it('drops a key too short to tell one company from another, and a blank', () => {
    expect(companyPermitKeys('ABC LLC')).toEqual([])
    expect(companyPermitKeys('AB DBA SAMPLE DRAINS')).toEqual(['absampledrains', 'sampledrains'])
    expect(companyPermitKeys('   ')).toEqual([])
    expect(companyPermitKeys('')).toEqual([])
  })
})

describe('foldCompanyPermits', () => {
  it('keeps the cities that hold a permit, most first, and each phone once in the order met', () => {
    const found = foldCompanyPermits(
      [
        { city: 'Sample City', count: 2, newest: '2026-10-09' },
        { city: 'Other Town', count: 0, newest: null },
        { city: 'Big City', count: 12, newest: '2026-11-16' },
      ],
      [{ contact_phone: '5125550177' }, { contact_phone: null }, { contact_phone: ' 5125550177 ' }, { contact_phone: '5125550142' }],
    )
    expect(found.cities.map((c) => c.city)).toEqual(['Big City', 'Sample City'])
    expect(found.phones).toEqual(['5125550177', '5125550142'])
    expect(companyPermitTotal(found)).toBe(14)
  })
  it('takes the day a permit was issued, else the day it was applied for', () => {
    expect(permitDay({ issued_on: '2026-11-16', submitted_on: '2026-11-01' })).toBe('2026-11-16')
    expect(permitDay({ issued_on: null, submitted_on: '2026-11-01' })).toBe('2026-11-01')
    expect(permitDay({ issued_on: null, submitted_on: null })).toBeNull()
  })
})

describe('companyPermitLines', () => {
  const some: CompanyPermits = {
    cities: [
      { city: 'Big City', count: 1204, newest: '2026-11-16' },
      { city: 'Sample City', count: 2, newest: '2026-11-20' },
    ],
    phones: ['5125550177'],
  }
  it('says the count a city, the newest day and the phone', () => {
    const by = Object.fromEntries(companyPermitLines(some, '').map((l) => [l.label, l]))
    expect(plain(by['Plumbing permits']!.text)).toBe('1,204 in Big City, 2 in Sample City')
    expect(values(by['Plumbing permits']!.text)).toEqual(['1,204', 'Big City', '2', 'Sample City'])
    expect(plain(by.Newest!.text)).toBe('Nov 20, 2026')
    expect(plain(by['Phone on a permit']!.text)).toBe('(512) 555-0177')
  })
  it('says when the one phone is the number the state lists', () => {
    const by = Object.fromEntries(companyPermitLines(some, '5125550177').map((l) => [l.label, l]))
    expect(plain(by['Phone on a permit']!.text)).toBe('(512) 555-0177, the same number the state lists')
    expect(values(by['Phone on a permit']!.text)).toEqual(['(512) 555-0177'])
  })
  it('draws three phones and counts the rest', () => {
    const many = { ...some, phones: ['5125550101', '5125550102', '5125550103', '5125550104', '5125550105'] }
    const line = companyPermitLines(many, '5125550101').find((l) => l.label === 'Phones on permits')!
    expect(plain(line.text)).toBe('(512) 555-0101, (512) 555-0102, (512) 555-0103, and 2 more')
  })
  it('draws no phone line when no feed listed one, and no Newest when no day is known', () => {
    const lines = companyPermitLines({ cities: [{ city: 'Big City', count: 3, newest: null }], phones: [] }, '5125550177')
    expect(lines.map((l) => l.label)).toEqual(['Plumbing permits'])
  })
  it('says so in one line when no permit names the company', () => {
    expect(companyPermitLines({ cities: [], phones: [] }, '').map((l) => plain(l.text))).toEqual(['No permit we hold names this company'])
  })
})
