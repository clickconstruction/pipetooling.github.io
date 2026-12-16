import { describe, expect, it } from 'vitest'
import { findSourceLabel, linkedReferences, matchesPlan, sourceReferences } from './astraSource'

describe('Astra plan references', () => {
  const refs = sourceReferences('P1.2, Detail 01, Fixture Locations. Room 101 and Room 103. Room 103 per Detail 02.')
  const label = (text: string) => ({ text, x: 1, y: 2, width: 80, height: 10 })
  it('keeps the sheet number intact and deduplicates rooms and details', () => {
    expect(refs.heading).toBe('P1.2, Detail 01, Fixture Locations')
    expect(refs.targets.map(t => t.label)).toEqual(['Detail 01', 'Room 101', 'Room 103', 'Detail 02'])
    expect(sourceReferences('https://example.org/P4').heading).toBe('')
  })
  it('preserves the full source while linking only explicit room and detail names', () => {
    const text = 'Room 101 checked on 12/12. See Detail 02. Room 101 again.'
    const parts = linkedReferences(text)
    expect(parts.map(t => t.part).join('')).toBe(text)
    expect(parts.map(t => t.target?.label).filter(Boolean)).toEqual(['Room 101', 'Detail 02', 'Room 101'])
  })
  it('finds an exact drawing label and skips notes and ambiguous references', () => {
    const room = label('103   Wellness')
    const detail = label('01 FIXTURE LOCATIONS')
    const sheet = [label('Room 103 is an option'), label('1030'), room, detail]
    expect(findSourceLabel(sheet, refs.targets[0]!)).toEqual(detail)
    expect(findSourceLabel(sheet, refs.targets[2]!)).toEqual(room)
    expect(findSourceLabel([...sheet, room], refs.targets[2]!)).toBeNull()
    expect(findSourceLabel(sheet, refs.targets[1]!)).toBeNull()
    expect(findSourceLabel([], refs.targets[1]!)).toBeNull()
  })
  it('refuses a changed plan or missing fingerprint', async () => {
    const bytes = new TextEncoder().encode('abc').buffer
    expect(await matchesPlan(bytes, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')).toBe(true)
    expect(await matchesPlan(bytes, 'a'.repeat(64))).toBe(false)
    expect(await matchesPlan(bytes, null)).toBe(false)
  })
})
