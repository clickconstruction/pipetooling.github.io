import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { MY_NUMBERS, myNumberByKey, myNumbersSheet, type MyNumber } from './myNumbers'
import { MY_NUMBER_SOURCE } from './myNumbersIo'
import {
  MY_NUMBER_KEYS_READ,
  answeredReading,
  jobsWorkingReading,
  myNumberLine,
  myNumberTileName,
  myNumberValueNumber,
  myNumberValueWords,
  myNumbersDrawn,
  myNumbersSheetDrawn,
  readyToBillReading,
} from './myNumbersRead'

const number = (key: string): MyNumber => myNumberByKey(key)!

describe('a value as a tile prints it', () => {
  it('whole dollars, a whole percent, a count', () => {
    expect(myNumberValueWords({ kind: 'usd', amount: 48210.49 })).toBe('$48,210')
    expect(myNumberValueWords({ kind: 'usd', amount: -537.7 })).toBe('-$538')
    expect(myNumberValueWords({ kind: 'pct', pct: 81.6 })).toBe('82%')
    expect(myNumberValueWords({ kind: 'count', count: 1240 })).toBe('1,240')
  })

  it('dollars in the Bridge’s short form, compared as they are printed', () => {
    expect(myNumberValueWords({ kind: 'usdShort', amount: 41_512 })).toBe('$41.5k')
    expect(myNumberValueWords({ kind: 'usdShort', amount: 123_400 })).toBe('$123k')
    expect(myNumberValueWords({ kind: 'usdShort', amount: 640.4 })).toBe('$640')
    // $41,512 and $41,540 both print $41.5k: the same, never a green line over two numbers that read alike.
    expect(myNumberValueNumber({ kind: 'usdShort', amount: 41_512 })).toBe(myNumberValueNumber({ kind: 'usdShort', amount: 41_540 }))
    expect(myNumberValueNumber({ kind: 'usdShort', amount: 41_560 })).toBe(41_600)
  })
})

describe('a pile', () => {
  it('Ready to bill says its dollars and how many jobs, in grey, and no direction', () => {
    const reading = readyToBillReading({ count: 11, total: 48210.49 })
    expect(reading.value).toEqual({ kind: 'usd', amount: 48210.49 })
    expect(reading.before).toBeNull()
    expect(myNumberLine(number('ready-to-bill'), reading)).toEqual({ text: '11 jobs', tone: 'flat' })
    expect(readyToBillReading({ count: 1, total: 900 }).fact).toBe('1 job')
  })

  it('Jobs working says its count, and how many more wait to start', () => {
    const reading = jobsWorkingReading({ count: 36, total: 1 }, { count: 4, total: 1 })
    expect(reading.value).toEqual({ kind: 'count', count: 36 })
    expect(myNumberLine(number('jobs-working'), reading)).toEqual({ text: '4 more wait to start', tone: 'flat' })
    expect(jobsWorkingReading({ count: 2, total: 0 }, { count: 1, total: 0 }).fact).toBe('1 more waits to start')
  })

  it('never takes a direction, even handed an earlier value', () => {
    const line = myNumberLine(number('ready-to-bill'), { value: { kind: 'usd', amount: 10 }, before: { kind: 'usd', amount: 99 }, fact: '2 jobs' })
    expect(line).toEqual({ text: '2 jobs', tone: 'flat' })
  })
})

describe('a span', () => {
  const answered = number('answered-within-hour')

  it('says which way it moved against the span before, in the good colour or the bad', () => {
    const up = myNumberLine(answered, answeredReading({ count: 9, of: 11, share: 9 / 11 }, { count: 5, of: 7, share: 5 / 7 }))
    expect(plainSentence(up.text)).toBe('up from 71% last week · 9 of 11')
    expect(up.tone).toBe('good')
    const down = myNumberLine(answered, answeredReading({ count: 3, of: 6, share: 0.5 }, { count: 9, of: 10, share: 0.9 }))
    expect(plainSentence(down.text)).toBe('down from 90% last week · 3 of 6')
    expect(down.tone).toBe('bad')
  })

  it('two shares that print alike are the same, in neither colour', () => {
    const line = myNumberLine(answered, answeredReading({ count: 714, of: 1000, share: 0.714 }, { count: 712, of: 1000, share: 0.712 }))
    expect(plainSentence(line.text)).toBe('the same as last week · 714 of 1,000')
    expect(line.tone).toBe('flat')
  })

  it('a week with no message has no number, and a first week has nothing to set it against', () => {
    const none = answeredReading({ count: 0, of: 0, share: null }, { count: 4, of: 5, share: 0.8 })
    expect(none.value).toBeNull()
    expect(myNumberLine(answered, none)).toEqual({ text: '', tone: 'flat' })
    const first = answeredReading({ count: 4, of: 5, share: 0.8 }, { count: 0, of: 0, share: null })
    expect(myNumberLine(answered, first)).toEqual({ text: '4 of 5', tone: 'flat' })
  })

  it('marks the earlier value, so the screen draws it apart from the words', () => {
    const line = myNumberLine(answered, answeredReading({ count: 9, of: 11, share: 9 / 11 }, { count: 5, of: 7, share: 5 / 7 }))
    expect(line.text).not.toBe(plainSentence(line.text))
  })
})

describe('what a tile is called', () => {
  it('names the number, its figure, its line and the page it opens', () => {
    const n = number('ready-to-bill')
    const reading = readyToBillReading({ count: 11, total: 48210 })
    expect(myNumberTileName(n, reading, myNumberLine(n, reading).text)).toBe('Ready to bill, $48,210, 11 jobs. Opens Pipeline.')
    expect(myNumberTileName(n, null, '')).toBe('Ready to bill. Opens Pipeline.')
    expect(myNumberTileName(number('answered-within-hour'), answeredReading({ count: 0, of: 0, share: null }, { count: 0, of: 0, share: null }), '')).toBe('Answered within the hour, None yet. Opens Messages.')
  })
})

describe('what the section can draw today', () => {
  it('every reading it draws has a source, and every source feeds a reading on the list', () => {
    for (const key of MY_NUMBER_KEYS_READ) expect(MY_NUMBER_SOURCE[key], key).toBeDefined()
    for (const key of Object.keys(MY_NUMBER_SOURCE)) {
      expect(myNumberByKey(key), key).not.toBeNull()
      expect(MY_NUMBER_KEYS_READ.has(key as MyNumber['key']), key).toBe(true)
    }
  })

  it('reads every reading on the list, and keeps the list’s order', () => {
    // A reading that joins the list with no read yet is left out of the section until its read lands.
    expect(myNumbersDrawn(MY_NUMBERS).map((n) => n.key)).toEqual(MY_NUMBERS.map((n) => n.key))
    expect(myNumbersDrawn([{ key: 'ready-to-bill' as const }, { key: 'not-read-yet' as unknown as MyNumber['key'] }])).toEqual([{ key: 'ready-to-bill' }])
  })
})

describe('the Change sheet a section can offer', () => {
  it('offers a number only once it has a read, keeps the order, and counts what is on over what is left', () => {
    const owner = { role: 'master_technician' as const, payApproved: true }
    const whole = myNumbersSheet(owner, [])
    const sheet = myNumbersSheetDrawn(whole)
    const rows = [...sheet.suggested, ...sheet.rest]
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => MY_NUMBER_KEYS_READ.has(r.number.key))).toBe(true)
    expect(sheet.suggested).toEqual(whole.suggested.filter((r) => MY_NUMBER_KEYS_READ.has(r.number.key)))
    expect(sheet.rest).toEqual(whole.rest.filter((r) => MY_NUMBER_KEYS_READ.has(r.number.key)))
    expect(sheet.on).toBe(rows.filter((r) => r.on).length)
  })
})
