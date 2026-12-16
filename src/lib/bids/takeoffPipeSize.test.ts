import { expect, it } from 'vitest'
import { filterPartsByQuery, takeoffPipeSizeHint } from './takeoffPipeSize'

it('flags the two sizes on a footage line', () => {
  expect(takeoffPipeSizeHint('ft of 2" CW', '1/2IN COPPER')).toBe('Check size · 2″ run, 1/2″ part')
  expect(takeoffPipeSizeHint('ft of 2" CW', '1/2IN COPPER TEE')).toBeNull()
  expect(takeoffPipeSizeHint('ft of 2" CW below grade', '1/2IN FEET OF COPPER')).toBe('Check size · 2″ run, 1/2″ part')
})

it('leaves ambiguous sizes, matching sizes and fittings alone', () => {
  for (const part of ['2IN FEET OF COPPER', '1/2IN ELBOW', '1/2IN X 2IN FEET', 'COPPER', 'PIPE 20 FT']) {
    expect(takeoffPipeSizeHint('ft of 2" CW', part)).toBeNull()
  }
  expect(takeoffPipeSizeHint('ft of 1.5" CW', '11/2IN FEET OF COPPER')).toBeNull()
  expect(takeoffPipeSizeHint('WC-2', '1/2IN FEET OF COPPER')).toBeNull()
})

it('recognizes alternate inch marks and mixed numbers without comparing fittings', () => {
  expect(takeoffPipeSizeHint('ft of 1 1/2” CW', '1.5IN FEET OF COPPER')).toBeNull()
  expect(takeoffPipeSizeHint('ft of 2″ CW', '1 1/2in feet of pipe')).toBe('Check size · 2″ run, 1-1/2″ part')
  expect(takeoffPipeSizeHint('ft of 2″ CW', '1/2IN valve for 10 feet')).toBeNull()
  expect(takeoffPipeSizeHint('ft of 2″ CW', '1/2IN x 3/4IN pipe per ft')).toBeNull()
})

it('ranks matching inch sizes before the result limit and retains other substring results', () => {
  const small = { name: '1/2IN FEET OF COPPER' }
  const large = { name: '2IN COPPER' }
  const alternate = { name: 'Pipe 2" copper' }
  const parts = [...Array.from({ length: 51 }, () => small), large, alternate]
  expect(filterPartsByQuery(parts, '2IN').slice(0, 3)).toEqual([large, alternate, small])
  expect(filterPartsByQuery(parts, '2" copper', 2)).toEqual([large, alternate])
  expect(filterPartsByQuery(parts, '2 in', 1)).toEqual([large])
  expect(filterPartsByQuery(parts, '1/2"', 1)).toEqual([small])
  expect(filterPartsByQuery(parts, '2IN brass')).toEqual([])
  expect(filterPartsByQuery(parts, '2IN')).toHaveLength(50)
})

it('keeps empty and text searches in catalog order, including field matches', () => {
  const parts = [{ name: 'Pipe', notes: 'Raw' }, { name: 'Trim', manufacturer: 'Draw' }, { name: 'Box', part_types: { name: 'Drawer' } }]
  expect(filterPartsByQuery(parts, ' RAW ')).toEqual(parts)
  expect(filterPartsByQuery(parts, '', 2)).toEqual(parts.slice(0, 2))
})
