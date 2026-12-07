import { describe, expect, it } from 'vitest'
import { publishAudienceOptions, publishStartOf } from './formPublishStart'

describe('publishStartOf', () => {
  it('reads every value of the entry back: the packet, the name, the audience and the version date', () => {
    expect(publishStartOf({ template_id: 'p1', document_name: 'Site rules', audience: 'staff', book_version_date: '2026-11-03' })).toEqual({ packet: 'p1', name: 'Site rules', audience: 'staff', versionDate: '2026-11-03' })
  })
  it('a version date kept with a time is cut to its day, and none is an empty field', () => {
    expect(publishStartOf({ template_id: 'p1', document_name: 'A', audience: 'customer', book_version_date: '2026-11-03T00:00:00+00:00' }).versionDate).toBe('2026-11-03')
    expect(publishStartOf({ template_id: 'p1', document_name: 'A', audience: 'customer', book_version_date: null }).versionDate).toBe('')
  })
  it('an entry read without its audience says so, so the window keeps what it shows', () => {
    expect(publishStartOf({ template_id: 'p1', document_name: 'A' }).audience).toBeNull()
    expect(publishStartOf({ template_id: 'p1', document_name: 'A', audience: '  ' }).audience).toBeNull()
  })
})

describe('publishAudienceOptions', () => {
  it('offers the three, and the entry’s own audience when it is another', () => {
    expect(publishAudienceOptions('staff')).toEqual(['sub', 'staff', 'customer'])
    expect(publishAudienceOptions('all')).toEqual(['sub', 'staff', 'customer', 'all'])
    expect(publishAudienceOptions('')).toEqual(['sub', 'staff', 'customer'])
  })
})
